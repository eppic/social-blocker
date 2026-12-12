/* Background: blocks the sites and manages settings, unlocks, limits, free time and stats. */
"use strict";

const BLOCKED_PAGE = browser.runtime.getURL("src/blocked.html");
const OPTIONS_PAGE = browser.runtime.getURL("src/options.html");
const ALARM_PREFIX = "expire:";
const FREE_ALARM = "free";
const STAT_KINDS = ["blocked", "resisted", "aborted", "unlocked"];
const CONTENT_FILES = {
  js: [{ file: "src/i18n.js" }, { file: "src/common.js" }, { file: "src/motivation.js" }, { file: "src/content.js" }],
  css: [{ file: "src/content.css" }],
};

let settings = SB.normalizeSettings({});
let sites = SB.enabledSites(settings); // enabled sites only
let unlocks = {}; // siteId -> timestamp (ms) until which the site is open
let lastEnds = {}; // siteId -> end of the last unlock (for the cooldown)
let usage = { day: "", counts: {} }; // unlocks today per site (daily limit, increasing hold time)
let freeSkips = {}; // siteId -> end of the free time that was ended early for this site
let settingsUnlockedUntil = 0; // until when loosening settings is allowed
let pendingSettings = null; // loosening changes applied after the next hold round
let stats = {}; // "YYYY-MM-DD" -> { blocked, resisted, aborted, unlocked }
let hiddenWidgets = {}; // siteId -> { until, at }: widget hidden at `at` during the open period ending at `until`

const STORED = [
  "settings",
  "unlocks",
  "lastEnds",
  "usage",
  "freeSkips",
  "settingsUnlockedUntil",
  "pendingSettings",
  "stats",
  "hiddenWidgets",
];

const ready = (async () => {
  try {
    const data = await browser.storage.local.get(STORED);
    settings = SB.normalizeSettings(data.settings);
    unlocks = data.unlocks || {};
    lastEnds = data.lastEnds || {};
    usage = data.usage || usage;
    freeSkips = data.freeSkips || {};
    settingsUnlockedUntil = data.settingsUnlockedUntil || 0;
    pendingSettings = data.pendingSettings ? SB.normalizeSettings(data.pendingSettings) : null;
    stats = data.stats || {};
    hiddenWidgets = data.hiddenWidgets || {};
  } catch (err) {
    console.error("Eppic's Social Blocker: could not read storage", err);
  }
  I18N.setLang(settings.language);
  sites = SB.enabledSites(settings);
  const known = SB.allSites(settings);
  const now = Date.now();
  for (const [id, until] of Object.entries(unlocks)) {
    if (SB.siteById(id, known) && until > now) scheduleExpiry(id, until);
    else delete unlocks[id];
  }
  await saveUnlocks();
  await updateFree({ kick: false });
  await registerContentScripts();
})();

function store(values) {
  return browser.storage.local.set(values).catch((err) => console.error(err));
}

/* ---------- State ---------- */

function siteFreeEnd(siteId, now = Date.now()) {
  return SB.freeUntil(SB.freeTimesFor(settings.freeTimes, siteId), now);
}

/** Until when and why a site is open right now – or null if it is blocked. */
function openState(siteId, now = Date.now()) {
  const unlocked = unlocks[siteId] > now ? unlocks[siteId] : 0;
  const freeEnd = siteFreeEnd(siteId, now);
  const free = freeEnd > now && freeSkips[siteId] !== freeEnd ? freeEnd : 0;
  if (!unlocked && !free) return null;
  return free > unlocked ? { until: free, reason: "free" } : { until: unlocked, reason: "unlock" };
}

function isOpen(siteId) {
  return openState(siteId) !== null;
}

function unlocksToday(siteId) {
  return usage.day === SB.todayKey() ? usage.counts[siteId] || 0 : 0;
}

/**
 * May the site be unlocked right now, and how long does it have to be held?
 * blocked: "limit" (daily limit reached), "cooldown" (cooldown running) or null.
 */
function gate(siteId, now = Date.now()) {
  const count = unlocksToday(siteId);
  const limit = settings.dailyLimit;
  const remaining = limit ? Math.max(0, limit - count) : null;
  const cooldownEnd = (lastEnds[siteId] || 0) + settings.cooldownMinutes * 60 * 1000;
  const cooldownUntil = settings.cooldownMinutes && cooldownEnd > now ? cooldownEnd : 0;
  return {
    count,
    limit,
    remaining,
    cooldownUntil,
    holdSeconds: SB.effectiveHoldSeconds(settings, count),
    blocked: remaining === 0 ? "limit" : cooldownUntil ? "cooldown" : null,
  };
}

function saveUnlocks() {
  return store({ unlocks });
}

function saveStats() {
  return store({ stats });
}

function scheduleExpiry(siteId, until) {
  browser.alarms.create(ALARM_PREFIX + siteId, { when: until });
}

async function unlock(site) {
  const now = Date.now();
  const check = gate(site.id, now);
  if (check.blocked === "limit") throw new Error(I18N.t("err.limit"));
  if (check.blocked === "cooldown")
    throw new Error(I18N.t("err.cooldown", { time: SB.formatRemaining(check.cooldownUntil - now) }));
  const until = now + settings.unlockMinutes * 60 * 1000;
  unlocks[site.id] = until;
  lastEnds[site.id] = until;
  const day = SB.todayKey();
  if (usage.day !== day) usage = { day, counts: {} };
  usage.counts[site.id] = (usage.counts[site.id] || 0) + 1;
  scheduleExpiry(site.id, until);
  await store({ unlocks, lastEnds, usage });
  await bump("unlocked");
  return until;
}

async function lock(site) {
  const now = Date.now();
  if (unlocks[site.id] > now) lastEnds[site.id] = now; // cooldown counts from now
  delete unlocks[site.id];
  await browser.alarms.clear(ALARM_PREFIX + site.id);
  const freeEnd = siteFreeEnd(site.id, now);
  if (freeEnd) freeSkips[site.id] = freeEnd; // "Lock now" also works during free time
  await store({ unlocks, lastEnds, freeSkips });
  await kickTabs(site);
}

/** Sends all open tabs of a site back to the block page. */
async function kickTabs(site) {
  const tabs = await browser.tabs.query({ url: [...site.patterns] }).catch(() => []);
  await Promise.all(
    tabs.map((tab) =>
      browser.tabs.update(tab.id, { url: SB.blockedPageUrl(site.id, tab.url, tab.title) }).catch(() => {})
    )
  );
}

function kickClosedSites() {
  return Promise.all(sites.filter((s) => !isOpen(s.id)).map(kickTabs));
}

/** Next start of free time for any enabled site, otherwise 0. */
function nextFreeStart(now = Date.now()) {
  const starts = sites
    .map((s) => SB.nextFreeStart(SB.freeTimesFor(settings.freeTimes, s.id), now))
    .filter(Boolean);
  return starts.length ? Math.min(...starts) : 0;
}

/**
 * Re-evaluates free time: sets the alarm to the next end or start, stores the state for the block page
 * and content scripts, and sends tabs of blocked sites back.
 */
async function updateFree({ kick = true } = {}) {
  const now = Date.now();
  const freeUntil = {};
  const changes = [];
  for (const site of sites) {
    const end = siteFreeEnd(site.id, now);
    if (end) freeUntil[site.id] = end;
    const next = end || SB.nextFreeStart(SB.freeTimesFor(settings.freeTimes, site.id), now);
    if (next) changes.push(next);
  }
  for (const [id, end] of Object.entries(freeSkips)) if (end <= now) delete freeSkips[id];
  if (changes.length) browser.alarms.create(FREE_ALARM, { when: Math.min(...changes) });
  else await browser.alarms.clear(FREE_ALARM);
  await store({ freeUntil, freeSkips });
  if (kick) await kickClosedSites();
}

function bump(kind) {
  if (!STAT_KINDS.includes(kind)) return;
  const day = SB.todayKey();
  const today = (stats[day] ||= Object.fromEntries(STAT_KINDS.map((k) => [k, 0])));
  today[kind] = (today[kind] || 0) + 1;
  const days = Object.keys(stats).sort();
  while (days.length > 30) delete stats[days.shift()];
  return saveStats();
}

/* ---------- Settings and custom sites ---------- */

async function applySettings(next) {
  const nextIds = new Set(next.customSites.map((s) => s.id));
  const removed = SB.allSites(settings).filter((s) => s.custom && !nextIds.has(s.id));
  settings = next;
  I18N.setLang(settings.language);
  sites = SB.enabledSites(settings);
  await browser.storage.local.set({ settings });
  // give up access to removed custom sites
  for (const site of removed) await browser.permissions.remove({ origins: [...site.patterns] }).catch(() => false);
  await registerContentScripts();
  await updateFree(); // also sends tabs of newly added sites to the block page
}

function hasAccess(site) {
  return browser.permissions.contains({ origins: [...site.patterns] }).catch(() => false);
}

// The default sites are fixed in the manifest. Custom sites get their content script here,
// but only if access to the domain has been granted.
let registered = null; // { key, handle }
let registering = Promise.resolve();

function registerContentScripts() {
  registering = registering.then(doRegister, doRegister);
  return registering;
}

async function doRegister() {
  if (!browser.contentScripts) return;
  const matches = [];
  for (const site of sites.filter((s) => s.custom)) if (await hasAccess(site)) matches.push(...site.patterns);
  const key = matches.join(" ");
  if ((registered?.key ?? "") === key) return;
  if (registered) await registered.handle.unregister().catch(() => {});
  registered = null;
  if (!matches.length) return;
  try {
    const handle = await browser.contentScripts.register({ matches, ...CONTENT_FILES, runAt: "document_start" });
    registered = { key, handle };
  } catch (err) {
    console.error("Eppic's Social Blocker: could not register content scripts", err);
  }
}

async function accessChanged() {
  await ready;
  await registerContentScripts();
  await kickClosedSites();
}
browser.permissions.onAdded?.addListener(accessChanged);
browser.permissions.onRemoved?.addListener(accessChanged);

/* ---------- Blocking ---------- */

// Only fires for URLs the extension has access to: the default sites and granted custom sites.
browser.webRequest.onBeforeRequest.addListener(
  async (details) => {
    await ready;
    const site = SB.siteForUrl(details.url, sites);
    if (!site || isOpen(site.id)) return {};
    return { redirectUrl: SB.blockedPageUrl(site.id, details.url) };
  },
  { urls: ["*://*/*"], types: ["main_frame"] },
  ["blocking"]
);

browser.alarms.onAlarm.addListener(async (alarm) => {
  await ready;
  if (alarm.name === FREE_ALARM) {
    await updateFree(); // fired too early → sets the same alarm again
    return;
  }
  if (!alarm.name.startsWith(ALARM_PREFIX)) return;
  const id = alarm.name.slice(ALARM_PREFIX.length);
  if (unlocks[id] > Date.now()) {
    scheduleExpiry(id, unlocks[id]); // fired too early or extended
    return;
  }
  delete unlocks[id];
  await saveUnlocks();
  const site = SB.siteById(id, sites);
  if (site && !isOpen(id)) await kickTabs(site);
});

/* ---------- Messages from the block page, popup, settings and content scripts ---------- */

function requireSite(msg) {
  const site = SB.siteById(msg.siteId, sites);
  if (!site) throw new Error(`Unbekannte Seite: ${msg.siteId}`);
  return site;
}

function requireSender(sender, page) {
  if (!sender.url || !sender.url.startsWith(page)) throw new Error(I18N.t("err.notAllowed"));
}

const handlers = {
  getState() {
    const now = Date.now();
    const today = stats[SB.todayKey()] || {};
    const open = {};
    const hidden = {}; // siteId -> when the widget was hidden during the current open period
    const gates = {};
    const freeSkipped = {}; // siteId -> end of the free time that was ended early with "Lock now"
    for (const site of sites) {
      const state = openState(site.id, now);
      if (state) open[site.id] = state;
      const freeEnd = siteFreeEnd(site.id, now);
      if (freeEnd > now && freeSkips[site.id] === freeEnd) freeSkipped[site.id] = freeEnd;
      const h = hiddenWidgets[site.id];
      if (state && h?.until === state.until) hidden[site.id] = h.at;
      gates[site.id] = gate(site.id, now);
    }
    return {
      settings,
      sites: SB.allSites(settings),
      open,
      hidden,
      gates,
      freeSkipped,
      nextFree: nextFreeStart(now),
      settingsUnlockedUntil: settingsUnlockedUntil > now ? settingsUnlockedUntil : 0,
      pendingSettings,
      today: Object.fromEntries(STAT_KINDS.map((k) => [k, today[k] || 0])),
    };
  },

  unlock(msg, sender) {
    requireSender(sender, BLOCKED_PAGE); // Only the block page itself may unlock.
    return unlock(requireSite(msg));
  },

  lock(msg) {
    return lock(requireSite(msg));
  },

  // The user clicked the X on the widget: hidden in all tabs of the site until the open period ends
  // (the motivation card and the last minutes bring it back).
  hideWidget(msg) {
    const site = requireSite(msg);
    const now = Date.now();
    const open = openState(site.id, now);
    if (!open) return;
    for (const [id, h] of Object.entries(hiddenWidgets)) if (!(h?.until > now)) delete hiddenWidgets[id];
    hiddenWidgets[site.id] = { until: open.until, at: now };
    return store({ hiddenWidgets });
  },

  // The motivation card opened by itself: show the widget again.
  showWidget(msg) {
    const site = requireSite(msg);
    if (!Object.hasOwn(hiddenWidgets, site.id)) return;
    delete hiddenWidgets[site.id];
    return store({ hiddenWidgets });
  },

  // Stage loosening changes; they are applied after the hold round (unlockSettings).
  async stageSettings(msg, sender) {
    requireSender(sender, OPTIONS_PAGE);
    pendingSettings = SB.normalizeSettings(msg.settings);
    await store({ pendingSettings });
    return SB.looseningReasons(settings, pendingSettings);
  },

  async discardPending(msg, sender) {
    requireSender(sender, OPTIONS_PAGE);
    pendingSettings = null;
    await store({ pendingSettings });
  },

  // After a hold round on the block page (?mode=settings): apply staged changes
  // and keep the settings open for loosening for a few minutes.
  async unlockSettings(msg, sender) {
    requireSender(sender, BLOCKED_PAGE);
    settingsUnlockedUntil = Date.now() + SB.SETTINGS_UNLOCK_MINUTES * 60 * 1000;
    await store({ settingsUnlockedUntil });
    if (pendingSettings) {
      const next = pendingSettings;
      pendingSettings = null;
      await store({ pendingSettings });
      await applySettings(next);
    }
    return settingsUnlockedUntil;
  },

  async lockSettings(msg, sender) {
    requireSender(sender, OPTIONS_PAGE);
    settingsUnlockedUntil = 0;
    await store({ settingsUnlockedUntil });
  },

  async saveSettings(msg, sender) {
    requireSender(sender, OPTIONS_PAGE);
    const next = SB.normalizeSettings(msg.settings);
    const reasons = SB.looseningReasons(settings, next);
    if (settings.protectSettings && reasons.length && !(settingsUnlockedUntil > Date.now()))
      throw new Error(I18N.t("err.protected", { reasons: reasons.join(", ") }));
    await applySettings(next);
    return settings;
  },

  // Content script reports: the site is open but not (or no longer) unlocked.
  async enforce(msg, sender) {
    const site = SB.siteForUrl(sender.url || "", sites);
    if (!sender.tab || !site || isOpen(site.id)) return false;
    await browser.tabs.update(sender.tab.id, { url: SB.blockedPageUrl(site.id, sender.url, sender.tab.title) });
    return true;
  },

  stat(msg) {
    if (msg.kind === "unlocked") return; // only the background counts this itself
    return bump(msg.kind);
  },

  closeTab(msg, sender) {
    if (sender.tab) return browser.tabs.remove(sender.tab.id);
  },
};

browser.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || !Object.hasOwn(handlers, msg.type)) return undefined;
  return ready.then(() => handlers[msg.type](msg, sender));
});
