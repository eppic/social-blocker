/* Shared settings, site list and helpers for the background, pages and content scripts. */
"use strict";

(function (root) {
  const t = (key, vars) => root.I18N.t(key, vars); // i18n.js must be loaded first

  // Pinterest also runs under country domains (pinterest.de, …); the common ones.
  const PINTEREST_DOMAINS = Object.freeze([
    "pinterest.com", "pin.it", "pinterest.de", "pinterest.at", "pinterest.ch", "pinterest.co.uk", "pinterest.fr",
    "pinterest.es", "pinterest.it", "pinterest.ca", "pinterest.com.au", "pinterest.com.mx", "pinterest.jp",
  ]);

  // `activity` is inserted into the question "Are you sure you want to …?"; {name} gets highlighted.
  const DEFAULT_SITES = Object.freeze([
    site("youtube", "YouTube", { en: "watch {name}", de: "{name} schauen" }, "#ff3b30", ["youtube.com", "youtu.be"], "https://www.youtube.com/"),
    site("reddit", "Reddit", { en: "hang out on {name}", de: "auf {name} rumhängen" }, "#ff5700", ["reddit.com", "redd.it"], "https://www.reddit.com/"),
    site("twitter", "Twitter", { en: "scroll through {name}", de: "durch {name} scrollen" }, "#1d9bf0", ["twitter.com", "x.com"], "https://x.com/"),
    site("instagram", "Instagram", { en: "scroll through {name}", de: "durch {name} scrollen" }, "#e1306c", ["instagram.com"], "https://www.instagram.com/"),
    site("facebook", "Facebook", { en: "scroll through {name}", de: "durch {name} scrollen" }, "#1877f2", ["facebook.com", "fb.com", "fb.watch"], "https://www.facebook.com/"),
    site("tiktok", "TikTok", { en: "swipe through {name}", de: "durch {name} wischen" }, "#fe2c55", ["tiktok.com"], "https://www.tiktok.com/"),
    site("threads", "Threads", { en: "scroll through {name}", de: "durch {name} scrollen" }, "#d4d4d8", ["threads.com", "threads.net"], "https://www.threads.com/"),
    site("bluesky", "Bluesky", { en: "scroll through {name}", de: "durch {name} scrollen" }, "#1185fe", ["bsky.app"], "https://bsky.app/"),
    site("linkedin", "LinkedIn", { en: "scroll through {name}", de: "durch {name} scrollen" }, "#378fe9", ["linkedin.com"], "https://www.linkedin.com/", { off: true }),
    site("pinterest", "Pinterest", { en: "browse {name}", de: "auf {name} stöbern" }, "#e60023", PINTEREST_DOMAINS, "https://www.pinterest.com/"),
    site("tumblr", "Tumblr", { en: "scroll through {name}", de: "durch {name} scrollen" }, "#00b8ff", ["tumblr.com"], "https://www.tumblr.com/"),
    site("ninegag", "9GAG", { en: "scroll through {name}", de: "durch {name} scrollen" }, "#a1a1aa", ["9gag.com"], "https://9gag.com/"),
    site("twitch", "Twitch", { en: "watch streams on {name}", de: "auf {name} Streams schauen" }, "#a970ff", ["twitch.tv"], "https://www.twitch.tv/"),
    site("kick", "Kick", { en: "watch streams on {name}", de: "auf {name} Streams schauen" }, "#53fc18", ["kick.com"], "https://kick.com/"),
  ]);
  // Default sites from before `knownSites` existed (up to 1.2.x). A newer default site with `off` starts turned off.
  const LEGACY_IDS = Object.freeze(["youtube", "reddit", "twitter", "instagram"]);
  const CUSTOM_ACTIVITY = Object.freeze({ en: "visit {name}", de: "auf {name} gehen" });
  const DEFAULT_IDS = Object.freeze(DEFAULT_SITES.map((s) => s.id));

  /** Default settings. Everything here can be changed on the settings page. */
  const DEFAULT_SETTINGS = Object.freeze({
    holdSeconds: 50, // how long the box has to be held
    unlockMinutes: 15, // how long a site stays open after a successful hold
    promptSeconds: 5, // time to click a confirmation that pops up while holding
    minPrompts: 2, // confirmations per attempt (random within this range)
    maxPrompts: 6,
    dailyLimit: 3, // unlocks per day and site (0 = no limit)
    cooldownMinutes: 10, // break after an unlock before the same site can be unlocked again (0 = off)
    escalate: false, // every further unlock on the same day extends the hold time …
    escalateSeconds: 10, // … by this many seconds
    language: "auto", // auto (Firefox language) | en | de
    timeFormat: "auto", // auto (from the language) | 24h | 12h (AM/PM)
    peekMotivation: true, // open the motivation card on unlocked sites every now and then …
    peekSeconds: 240, // … this long after it closed (also brings back a hidden widget)
    protectSettings: true, // loosening settings requires a hold round …
    settingsHoldSeconds: 30, // … that lasts this long
    titleFromUrl: true, // block page: if a site's title is just its name ("Reddit"), add what the URL says
    titleCookies: false, // block page: load the page title with the user's cookies (logged in)
    disabledSites: Object.freeze(DEFAULT_SITES.filter((s) => s.off).map((s) => s.id)), // IDs of sites that are turned off
    knownSites: DEFAULT_IDS, // default sites these settings already know; a new one with `off` starts turned off
    customSites: Object.freeze([]), // { id, name, domains }
    // { from: "20:00", to: "23:00", days: [0..6] (0 = Sunday), sites: null (all sites) or [IDs] }
    freeTimes: Object.freeze([]),
  });

  const BOOLEAN_KEYS = Object.freeze(["escalate", "peekMotivation", "protectSettings", "titleFromUrl", "titleCookies"]);
  const TIME_FORMATS = Object.freeze(["auto", "24h", "12h"]);

  /** How long settings stay open for loosening after a hold round. */
  const SETTINGS_UNLOCK_MINUTES = 5;

  /** Allowed ranges of the numeric settings. */
  const LIMITS = Object.freeze({
    holdSeconds: [10, 600],
    unlockMinutes: [1, 240],
    promptSeconds: [2, 30],
    minPrompts: [0, 10],
    maxPrompts: [0, 10],
    dailyLimit: [0, 50],
    cooldownMinutes: [0, 240],
    escalateSeconds: [1, 120],
    peekSeconds: [10, 3600],
    settingsHoldSeconds: [10, 600],
  });

  const MAX_CUSTOM_SITES = 50;
  const MAX_FREE_TIMES = 20;
  const DAY = 24 * 60 * 60 * 1000;

  /** A site's activity in the current language. */
  function activityOf(site) {
    return site.activity[root.I18N.lang] || site.activity.en;
  }

  // Colors for custom sites, fixed per domain.
  const CUSTOM_COLORS = ["#8b5cf6", "#14b8a6", "#f59e0b", "#ec4899", "#22c55e", "#0ea5e9", "#f97316", "#a855f7"];

  /** `off`: a default site that starts turned off. */
  function site(id, name, activity, color, domains, home, { custom = false, off = false } = {}) {
    return Object.freeze({
      id,
      name,
      activity: Object.freeze({ ...activity }),
      color,
      home,
      custom,
      off,
      domains: Object.freeze([...domains]),
      patterns: Object.freeze(patternsFor(domains)),
    });
  }

  /** "*://*.example.com/*" matches example.com and all subdomains (www., m., old., …). */
  function patternsFor(domains) {
    return domains.map((d) => `*://*.${d}/*`);
  }

  function customSite({ id, name, domains }) {
    const color = CUSTOM_COLORS[hash(domains[0]) % CUSTOM_COLORS.length];
    return site(id, name, CUSTOM_ACTIVITY, color, domains, `https://${domains[0]}/`, { custom: true });
  }

  function hash(text) {
    let h = 0;
    for (const ch of text) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return h;
  }

  /* ---------- Sites ---------- */

  /** All sites (default + custom) with an `enabled` flag. */
  function allSites(settings = DEFAULT_SETTINGS) {
    const disabled = new Set(settings.disabledSites);
    return [...DEFAULT_SITES, ...settings.customSites.map(customSite)].map((s) => ({
      ...s,
      enabled: !disabled.has(s.id),
    }));
  }

  function enabledSites(settings = DEFAULT_SETTINGS) {
    return allSites(settings).filter((s) => s.enabled);
  }

  function siteById(id, sites = DEFAULT_SITES) {
    return sites.find((s) => s.id === id) || null;
  }

  function hostOf(url) {
    let u;
    try {
      u = new URL(url);
    } catch {
      return null;
    }
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.hostname.toLowerCase().replace(/\.$/, "");
  }

  function coversHost(domain, host) {
    return host === domain || host.endsWith("." + domain);
  }

  function siteForUrl(url, sites = DEFAULT_SITES) {
    const host = hostOf(url);
    if (!host) return null;
    return sites.find((s) => s.domains.some((d) => coversHost(d, host))) || null;
  }

  /**
   * Turns input like "https://www.TikTok.com/foryou" into the domain "tiktok.com".
   * Returns null if it isn't a usable domain.
   */
  function normalizeDomain(input) {
    let text = String(input || "").trim().toLowerCase();
    if (!text) return null;
    if (!/^[a-z][a-z0-9+.-]*:\/\//.test(text)) text = `https://${text}`;
    const host = hostOf(text);
    if (!host) return null;
    const domain = host.replace(/^www\./, "");
    const label = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
    const parts = domain.split(".");
    if (domain.length > 253 || parts.length < 2 || !parts.every((p) => label.test(p))) return null;
    if (!/[a-z]/.test(parts.at(-1))) return null; // no IP addresses
    return domain;
  }

  /** Validates comma-separated domains. Returns { domains } or { error }. */
  function parseDomains(input, sites = []) {
    const raw = String(input || "")
      .split(/[\s,;]+/)
      .filter(Boolean);
    if (!raw.length) return { error: t("err.domainEmpty") };
    const domains = [];
    for (const item of raw) {
      const domain = normalizeDomain(item);
      if (!domain) return { error: t("err.domainInvalid", { item }) };
      if (!domains.includes(domain)) domains.push(domain);
    }
    for (const domain of domains) {
      const other = domains.find((d) => d !== domain && coversHost(d, domain));
      if (other) return { error: t("err.domainDup", { domain, other }) };
      for (const s of sites) {
        if (s.domains.some((d) => coversHost(d, domain) || coversHost(domain, d)))
          return { error: t("err.domainOverlap", { domain, site: s.name }) };
      }
    }
    return { domains };
  }

  function customIdFor(domain) {
    return `c-${domain.replace(/[^a-z0-9]+/g, "-")}`;
  }

  /* ---------- Validating settings ---------- */

  function clampInt(value, [min, max], fallback) {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  }

  function parseTime(text) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(text || ""));
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }

  /** Minutes since midnight → "HH:MM" (1440 and more wrap around: 1440 → "00:00"). */
  function timeString(minutes) {
    const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  }

  /** Turns stored or entered settings into a valid shape. */
  function normalizeSettings(raw) {
    const input = raw && typeof raw === "object" ? raw : {};
    const out = {};
    for (const [key, range] of Object.entries(LIMITS)) out[key] = clampInt(input[key], range, DEFAULT_SETTINGS[key]);
    if (out.minPrompts > out.maxPrompts) out.maxPrompts = out.minPrompts;
    for (const key of BOOLEAN_KEYS)
      out[key] = typeof input[key] === "boolean" ? input[key] : DEFAULT_SETTINGS[key];
    out.language = root.I18N.LANGUAGES.includes(input.language) ? input.language : DEFAULT_SETTINGS.language;
    out.timeFormat = TIME_FORMATS.includes(input.timeFormat) ? input.timeFormat : DEFAULT_SETTINGS.timeFormat;

    // Default sites added in an update take over custom sites with the same domains:
    // old custom site ID -> ID of the default site, so its on/off state and free times carry over.
    const seen = new Set(Array.isArray(input.knownSites) ? input.knownSites : LEGACY_IDS);
    const aliases = new Map();
    out.customSites = [];
    const known = [...DEFAULT_SITES];
    for (const entry of Array.isArray(input.customSites) ? input.customSites : []) {
      if (out.customSites.length >= MAX_CUSTOM_SITES || !entry || typeof entry !== "object") continue;
      const text = Array.isArray(entry.domains) ? entry.domains.join(",") : "";
      const parsed = parseDomains(text, known);
      if (parsed.error) {
        const own = parseDomains(text).domains;
        const taken = own && DEFAULT_SITES.find((s) => !seen.has(s.id) && parseDomains(own.join(","), [s]).error);
        if (taken) aliases.set(customIdFor(own[0]), taken.id);
        continue;
      }
      const id = customIdFor(parsed.domains[0]);
      if (known.some((s) => s.id === id)) continue;
      const name = String(entry.name || "").trim().slice(0, 40) || parsed.domains[0];
      const cleaned = { id, name, domains: parsed.domains };
      out.customSites.push(cleaned);
      known.push(customSite(cleaned));
    }

    const ids = new Set(known.map((s) => s.id));
    const alias = (id) => aliases.get(id) || id;
    const disabled = new Set((Array.isArray(input.disabledSites) ? input.disabledSites : []).map(alias));
    const taken = new Set(aliases.values());
    for (const s of DEFAULT_SITES) if (s.off && !seen.has(s.id) && !taken.has(s.id)) disabled.add(s.id);
    out.disabledSites = [...disabled].filter((id) => ids.has(id));
    out.knownSites = [...DEFAULT_IDS];

    out.freeTimes = [];
    for (const entry of Array.isArray(input.freeTimes) ? input.freeTimes : []) {
      if (out.freeTimes.length >= MAX_FREE_TIMES || !entry || typeof entry !== "object") continue;
      if (parseTime(entry.from) == null || parseTime(entry.to) == null) continue;
      const days = [...new Set(Array.isArray(entry.days) ? entry.days : [])]
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        .sort((a, b) => a - b);
      // null = all sites; a list applies to those sites only (empty = none)
      const sites = Array.isArray(entry.sites) ? [...new Set(entry.sites.map(alias))].filter((id) => ids.has(id)) : null;
      out.freeTimes.push({ from: entry.from, to: entry.to, days, sites });
    }
    return out;
  }

  /* ---------- Detecting loosening ---------- */

  const WEEK_MINUTES = 7 * 1440;

  /** Which minutes of a week are free time? (Ignores DST details; only used for comparing.) */
  function coverage(freeTimes) {
    const week = new Uint8Array(WEEK_MINUTES);
    for (const w of freeTimes) {
      const from = parseTime(w.from);
      const to = parseTime(w.to);
      const length = to > from ? to - from : to - from + 1440;
      for (const day of w.days) {
        const start = day * 1440 + from;
        for (let i = 0; i < length; i++) week[(start + i) % WEEK_MINUTES] = 1;
      }
    }
    return week;
  }

  /**
   * Free minutes per weekday (index 0 = Sunday) as merged [start, end] pairs in minutes 0–1440,
   * including the part of overnight periods that spills into the next day. Used for the week overview.
   */
  function daySpans(freeTimes) {
    const week = coverage(freeTimes);
    return Array.from({ length: 7 }, (_, day) => {
      const spans = [];
      for (let m = 0; m < 1440; m++) {
        if (!week[day * 1440 + m]) continue;
        const last = spans.at(-1);
        if (last && last[1] === m) last[1] = m + 1;
        else spans.push([m, m + 1]);
      }
      return spans;
    });
  }

  function coversAll(outer, inner) {
    for (let i = 0; i < WEEK_MINUTES; i++) if (inner[i] && !outer[i]) return false;
    return true;
  }

  const limitValue = (n) => (n === 0 ? Infinity : n);

  /**
   * Reasons why `next` loosens the block compared to `prev`. Empty list = nothing gets looser.
   * Both must already have gone through normalizeSettings.
   */
  function looseningReasons(prev, next) {
    const reasons = [];
    if (next.holdSeconds < prev.holdSeconds) reasons.push(t("reason.hold"));
    if (next.unlockMinutes > prev.unlockMinutes) reasons.push(t("reason.unlock"));
    if (next.promptSeconds > prev.promptSeconds) reasons.push(t("reason.promptTime"));
    if (next.minPrompts < prev.minPrompts || next.maxPrompts < prev.maxPrompts) reasons.push(t("reason.prompts"));
    if (limitValue(next.dailyLimit) > limitValue(prev.dailyLimit)) reasons.push(t("reason.limit"));
    if (next.cooldownMinutes < prev.cooldownMinutes) reasons.push(t("reason.cooldown"));
    if (prev.escalate && (!next.escalate || next.escalateSeconds < prev.escalateSeconds))
      reasons.push(t("reason.escalate"));
    if (prev.protectSettings && !next.protectSettings) reasons.push(t("reason.protect"));
    if (next.settingsHoldSeconds < prev.settingsHoldSeconds) reasons.push(t("reason.settingsHold"));
    const stillBlocked = new Set(enabledSites(next).map((s) => s.id));
    const dropped = enabledSites(prev).filter((s) => !stillBlocked.has(s.id));
    if (dropped.length) reasons.push(t("reason.dropped", { sites: dropped.map((s) => s.name).join(", ") }));
    const ids = new Set([...allSites(prev), ...allSites(next)].map((s) => s.id));
    for (const id of ids) {
      const before = coverage(freeTimesFor(prev.freeTimes, id));
      const after = coverage(freeTimesFor(next.freeTimes, id));
      if (!coversAll(before, after)) {
        reasons.push(t("reason.free"));
        break;
      }
    }
    return reasons;
  }

  /* ---------- Free time ---------- */

  /** Periods that apply to a site. */
  function freeTimesFor(freeTimes, siteId) {
    return freeTimes.filter((w) => w.sites == null || w.sites.includes(siteId));
  }

  /**
   * A period starting on day `dayStart` (local midnight).
   * If it ends before or at the same time, it runs past midnight (same time = 24 hours).
   */
  function occurrence(window, dayStart) {
    if (!window.days.includes(dayStart.getDay())) return null;
    const from = parseTime(window.from);
    const to = parseTime(window.to);
    const y = dayStart.getFullYear();
    const m = dayStart.getMonth();
    const d = dayStart.getDate();
    const start = new Date(y, m, d, Math.floor(from / 60), from % 60).getTime();
    const end = new Date(y, m, d + (to > from ? 0 : 1), Math.floor(to / 60), to % 60).getTime();
    return { start, end };
  }

  function occurrencesAround(freeTimes, now, fromDay, toDay) {
    const base = new Date(now);
    const list = [];
    for (let offset = fromDay; offset <= toDay; offset++) {
      const day = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
      for (const w of freeTimes) {
        const occ = occurrence(w, day);
        if (occ) list.push(occ);
      }
    }
    return list;
  }

  /** Is it free time right now? Then its end (adjacent periods are merged), otherwise 0. */
  function freeUntil(freeTimes, now = Date.now()) {
    let end = 0;
    let t = now;
    for (let i = 0; i < 8; i++) {
      const covering = occurrencesAround(freeTimes, t, -1, 0).filter((o) => o.start <= t && t < o.end);
      if (!covering.length) break;
      end = Math.max(...covering.map((o) => o.end));
      t = end;
    }
    return end;
  }

  /** Next start of a free-time period after `now` (within a week), otherwise 0. */
  function nextFreeStart(freeTimes, now = Date.now()) {
    const starts = occurrencesAround(freeTimes, now, 0, 7)
      .map((o) => o.start)
      .filter((s) => s > now);
    return starts.length ? Math.min(...starts) : 0;
  }

  /* ---------- Holding ---------- */

  /** Hold time for the next unlock if the site has already been unlocked `unlocksToday` times today. */
  function effectiveHoldSeconds(settings, unlocksToday) {
    const extra = settings.escalate ? settings.escalateSeconds * unlocksToday : 0;
    return Math.min(LIMITS.holdSeconds[1], settings.holdSeconds + extra);
  }

  /**
   * Random points in time (ms of hold time) for the confirmations.
   * Two confirmations are always further apart than their time window, so never two are open at once,
   * and the last one is done before the hold time ends.
   * If not all fit into a short hold time, there are fewer.
   */
  function makePromptSchedule(settings = DEFAULT_SETTINGS, random = Math.random) {
    const holdMs = settings.holdSeconds * 1000;
    const promptMs = settings.promptSeconds * 1000;
    const first = 4000;
    const last = holdMs - promptMs - 1000;
    const gap = promptMs + 1500;
    const fits = last >= first ? Math.floor((last - first) / gap) + 1 : 0;
    const wanted = settings.minPrompts + Math.floor(random() * (settings.maxPrompts - settings.minPrompts + 1));
    const count = Math.min(wanted, fits);
    const slack = Math.max(0, last - first - (count - 1) * gap);
    return Array.from({ length: count }, () => random() * slack)
      .sort((a, b) => a - b)
      .map((offset, i) => Math.round(first + offset + i * gap));
  }

  /* ---------- Display ---------- */

  function formatRemaining(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = String(total % 60).padStart(2, "0");
    return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
  }

  /* ---------- Clock times: 24 h or AM/PM ---------- */

  let hour12 = false;

  /** "24h" or "12h". "auto": German → 24 h, otherwise what the browser's locale uses. */
  function resolveTimeFormat(setting) {
    if (setting === "24h" || setting === "12h") return setting;
    if (root.I18N.lang === "de") return "24h";
    try {
      return new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12 ? "12h" : "24h";
    } catch {
      return "24h";
    }
  }

  /** Sets the format for formatTime/formatClock in this context (call after I18N.setLang). */
  function setTimeFormat(setting) {
    const format = resolveTimeFormat(setting);
    hour12 = format === "12h";
    return format;
  }

  /**
   * Minutes since midnight (0–1440) as a clock time: "17:00" / "5:00 PM".
   * 1440 is the end of the day: "24:00", or "midnight" with AM/PM (instead of the confusing "12:00 AM").
   */
  function formatTime(minutes) {
    if (!hour12) return minutes === 1440 ? "24:00" : timeString(minutes);
    if (minutes === 1440) return t("clock.midnight");
    const m = ((minutes % 1440) + 1440) % 1440;
    const h = Math.floor(m / 60);
    return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${t(h < 12 ? "clock.am" : "clock.pm")}`;
  }

  /** Full hours for axis labels: "18" / "6 PM". */
  function formatHour(hour) {
    if (!hour12) return String(hour);
    return `${hour % 12 || 12} ${t(hour % 24 < 12 ? "clock.am" : "clock.pm")}`;
  }

  /**
   * "22:00", "tomorrow 06:00" or "Sat 10:00". With `end: true` midnight counts as the end of the
   * previous day: "24:00" instead of "tomorrow 00:00".
   */
  function formatClock(ts, now = Date.now(), { end = false } = {}) {
    let d = new Date(ts);
    let minutes = d.getHours() * 60 + d.getMinutes();
    if (end && minutes === 0) {
      d = new Date(ts - 1);
      minutes = 1440;
    }
    const time = formatTime(minutes);
    const today = new Date(now);
    const days = Math.round(
      (new Date(d.getFullYear(), d.getMonth(), d.getDate()) -
        new Date(today.getFullYear(), today.getMonth(), today.getDate())) /
        DAY
    );
    if (days === 0) return time;
    if (days === 1) return t("clock.tomorrow", { time });
    return `${t(`day${d.getDay()}`)} ${time}`;
  }

  /** In the last minutes of an open period the widget comes back, even during free time or after hiding it. */
  const WIDGET_FINAL_MINUTES = 5;

  /**
   * Should the widget with the time left be visible on an open site? `open` = { until, reason },
   * `hiddenAt` = when the user hid it during this open period (0 = not hidden),
   * `peekMs` = the motivation card brings it back this long after hiding (0 = never, e.g. turned off).
   * Free time: only in the last minutes. Hidden: until the card comes back or the last minutes begin.
   */
  function widgetVisible(open, hiddenAt, peekMs = 0, now = Date.now()) {
    const final = open.until - WIDGET_FINAL_MINUTES * 60 * 1000;
    if (open.reason === "free" && now < final) return false;
    if (!hiddenAt) return true;
    if (hiddenAt < final && now >= final) return true;
    return open.reason !== "free" && peekMs > 0 && now >= hiddenAt + peekMs;
  }

  /** Title of a tab worth showing, or "" (Firefox shows the URL as title while a page has none). */
  function pageTitle(title, url = "") {
    const text = typeof title === "string" ? title.replace(/\s+/g, " ").trim().slice(0, 300) : "";
    const bare = (s) => s.replace(/^[a-z]+:\/\//i, "").replace(/\/$/, "");
    return text && bare(text) !== bare(url) ? text : "";
  }

  /**
   * If a page's title is just its domain name ("Reddit" on reddit.com), adds what the URL says:
   * the last slug ("firefox_146_is_out" → "firefox 146 is out") or else the last lowercase word ("mozilla").
   */
  function titleFromUrl(title, url) {
    let u;
    try {
      u = new URL(url);
    } catch {
      return title;
    }
    const name = title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    if (!name || !u.hostname.toLowerCase().split(".").includes(name)) return title;
    const parts = u.pathname.split("/").map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    });
    const slug = parts.findLast((p) => /^[\p{L}\p{N}]+(?:[-_]+[\p{L}\p{N}]+)+$/u.test(p) && /\p{L}{2}/u.test(p));
    const word = slug ? slug.replace(/[-_]+/g, " ") : parts.findLast((p) => /^\p{Ll}{2,}$/u.test(p));
    return word ? `${word} · ${title}` : title;
  }

  /** Block page for a URL; `title` is the page's title, if it is already known (tab that was open). */
  function blockedPageUrl(siteId, targetUrl, title = "") {
    const query = new URLSearchParams({ site: siteId, url: targetUrl });
    const known = pageTitle(title, targetUrl);
    if (known) query.set("title", known);
    return `${browser.runtime.getURL("src/blocked.html")}?${query}`;
  }

  function todayKey(d = new Date()) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  root.SB = Object.freeze({
    DEFAULT_SETTINGS,
    LIMITS,
    TIME_FORMATS,
    MAX_FREE_TIMES,
    SETTINGS_UNLOCK_MINUTES,
    DEFAULT_SITES,
    DEFAULT_IDS,
    DEFAULT_PATTERNS: Object.freeze(DEFAULT_SITES.flatMap((s) => s.patterns)),
    activityOf,
    allSites,
    enabledSites,
    siteById,
    siteForUrl,
    patternsFor,
    normalizeDomain,
    parseDomains,
    customIdFor,
    normalizeSettings,
    looseningReasons,
    parseTime,
    timeString,
    daySpans,
    freeTimesFor,
    freeUntil,
    nextFreeStart,
    makePromptSchedule,
    effectiveHoldSeconds,
    formatRemaining,
    resolveTimeFormat,
    setTimeFormat,
    formatTime,
    formatHour,
    formatClock,
    WIDGET_FINAL_MINUTES,
    widgetVisible,
    pageTitle,
    titleFromUrl,
    blockedPageUrl,
    todayKey,
  });
})(globalThis);
