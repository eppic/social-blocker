/* Block page: warning → hold the box with random confirmations → unlock. */
"use strict";

(() => {
  const M = Motivation;
  const MOUSE = matchMedia("(hover: hover) and (pointer: fine)").matches;

  // Set from the settings in init().
  let CONFIG = SB.DEFAULT_SETTINGS;
  let HOLD_MS = 0;
  let PROMPT_MS = 0;
  let TEXT = null;

  /** Texts for mouse or finger, in the current language. */
  function texts(c) {
    const { t } = I18N;
    const mode = MOUSE ? "mouse" : "touch";
    return {
      instructions:
        t(`hold.instructions.${mode}`, { n: c.holdSeconds }) +
        (c.maxPrompts ? t(`hold.prompts.${mode}`, { n: c.promptSeconds }) : ""),
      idle: t(`hold.idle.${mode}`),
      restart: t(`hold.restart.${mode}`),
      restartShort: t(`hold.restartShort.${mode}`),
      running: t(`hold.running.${mode}`),
      fail: {
        left: t(`hold.fail.left.${mode}`),
        missed: t("hold.fail.missed"),
        away: t("hold.fail.away"),
      },
    };
  }

  const $ = (id) => document.getElementById(id);
  const send = (msg) => browser.runtime.sendMessage(msg);
  const sendQuietly = (msg) => send(msg).catch(() => {});

  const params = new URLSearchParams(location.search);
  // ?mode=settings: the same hold round, used to briefly unlock the settings for loosening.
  const SETTINGS_MODE = params.get("mode") === "settings";
  const OPTIONS_PAGE = browser.runtime.getURL("src/options.html");
  const settingsSite = () => ({
    id: "settings",
    name: I18N.t("settings.site"),
    activity: { [I18N.lang]: I18N.t("settings.activity") },
    color: "#8b5cf6",
    home: OPTIONS_PAGE,
  });
  let site = null;
  let target = "";
  let pageTitle = ""; // <title> of the blocked page, if known
  let gate = null; // daily limit, cooldown, hold time for this site (from the background)
  let cooldownTimer = 0;
  let pending = []; // reasons of the staged changes (only ?mode=settings)
  let freeSkipped = 0; // end of the free time this site was locked early in (0 = none)
  let DEV = false; // loaded temporarily (about:debugging, web-ext run): Tab jumps to the last 5 seconds
  const stat = (kind) => !SETTINGS_MODE && sendQuietly({ type: "stat", kind });

  let phase = "warning"; // warning | hold | resisted | done
  let rotateTimer = 0;

  /** Only redirect back to an http(s) URL of the blocked site. */
  function safeTarget(raw, sites) {
    const match = SB.siteForUrl(raw || "", sites);
    return match && match.id === site.id ? new URL(raw).href : site.home;
  }

  function prettyUrl(url) {
    const u = new URL(url);
    const text = (u.hostname + u.pathname + u.search).replace(/\/$/, "");
    return text.length > 70 ? `${text.slice(0, 69)}…` : text;
  }

  /**
   * Reads the <title> of the destination when the background didn't know it (fresh navigation).
   * Without cookies unless the setting allows them, and only up to the title: YouTube puts it about 900 KB into the page.
   */
  async function fetchTitle(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(url, {
        credentials: CONFIG.titleCookies ? "include" : "omit",
        signal: controller.signal,
      });
      if (!res.ok || !res.body) return "";
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let html = "";
      while (html.length < 4_000_000) {
        const { done, value } = await reader.read();
        if (done) break;
        const from = Math.max(0, html.length - 16);
        html += decoder.decode(value, { stream: true });
        if (!/<\/title\s*>/i.test(html.slice(from))) continue;
        const raw = /<title[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html)?.[1] ?? "";
        // A <title> is plain text: parsing it alone decodes the entities and runs nothing.
        return new DOMParser().parseFromString(`<title>${raw}</title>`, "text/html").title;
      }
      return "";
    } catch {
      return "";
    } finally {
      clearTimeout(timer);
      controller.abort(); // stops the rest of the download
    }
  }

  /** Tab title "🔒 <page title>", and the page title above the URL under "Destination". */
  function renderTitle() {
    const title = pageTitle || I18N.t("blocked.title", { site: site.name });
    document.title = I18N.t(phase === "done" ? "done.tabTitle" : "blocked.tabTitle", { title });
    $("target-title").textContent = pageTitle;
    $("target-title").hidden = !pageTitle;
  }

  /** The title as shown: if the site only gives its own name, with what the URL says (setting). */
  const shownTitle = (raw) => (raw && CONFIG.titleFromUrl ? SB.titleFromUrl(raw, target) : raw);

  async function loadTitle() {
    const known = SB.pageTitle(params.get("title"), target);
    pageTitle = shownTitle(known);
    renderTitle();
    if (known) return;
    const fetched = SB.pageTitle(await fetchTitle(target), target);
    if (!fetched) return;
    pageTitle = shownTitle(fetched);
    renderTitle();
    // Keep it for reloads of the block page.
    params.set("title", fetched);
    history.replaceState(history.state, "", `${location.pathname}?${params}`);
  }

  function showStep(name) {
    phase = name;
    for (const step of document.querySelectorAll(".step")) step.hidden = step.id !== `step-${name}`;
    window.scrollTo(0, 0);
  }

  /* ---------- Step 1: warning ---------- */

  function renderQuestion() {
    // Question with the activity inserted; the site name in it is highlighted.
    const [before, after] = I18N.t("question", { activity: SB.activityOf(site) }).split("{name}");
    const name = document.createElement("span");
    name.className = "site-name";
    name.textContent = site.name;
    $("question").replaceChildren(before, name, after ?? "");
  }

  function resist() {
    stopHold();
    stat("resisted");
    const list = $("alternatives");
    list.replaceChildren(
      ...M.pickSome(M.ALTERNATIVES, 3).map((text) => {
        const li = document.createElement("li");
        li.textContent = text;
        return li;
      })
    );
    M.fill($("resisted-motivation"), { scene: M.pick(["trophy", "summit", "stairs"]) });
    $("btn-back").hidden = history.length < 2;
    showStep("resisted");
  }

  /* ---------- Step 2: holding ---------- */

  const zone = $("hold-zone");
  const hold = {
    running: false, // currently holding
    armed: true, // may (re)start – after an abort only once the box has been left
    progress: 0, // held time in ms
    schedule: [], // points in time (ms of hold time) of the confirmations
    next: 0,
    prompt: null, // { el, deadline }
    attempts: 1,
    last: 0,
    shownSecs: -1,
  };

  // Active pointers: the mouse counts while it is in the window; fingers/pens only while touching.
  const pointers = new Map();

  function trackPointer(e) {
    if (e.pointerType === "mouse") pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, mouse: true });
    else if (e.type === "pointerdown" || pointers.has(e.pointerId))
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, mouse: false });
  }
  document.addEventListener("pointerdown", trackPointer, true);
  document.addEventListener("pointermove", trackPointer, true);
  document.addEventListener("pointerup", (e) => e.pointerType !== "mouse" && pointers.delete(e.pointerId), true);
  document.addEventListener("pointercancel", (e) => pointers.delete(e.pointerId), true);
  document.addEventListener(
    "pointerout",
    (e) => e.pointerType === "mouse" && !e.relatedTarget && pointers.delete(e.pointerId),
    true
  );

  function pointerInZone() {
    const r = zone.getBoundingClientRect();
    for (const p of pointers.values()) {
      if (p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom) return true;
    }
    return false;
  }

  function startHold() {
    pointers.clear(); // the mouse position from clicking "Yes" doesn't count
    hold.attempts = 1;
    resetAttempt();
    hold.armed = true;
    $("attempt").textContent = hold.attempts;
    $("hold-instructions").textContent = TEXT.instructions + (DEV ? I18N.t("hold.dev") : "");
    zone.setAttribute("aria-valuemax", String(HOLD_MS / 1000));
    setStatus("");
    M.fill($("hold-motivation"));
    showStep("hold");
    clearInterval(rotateTimer);
    rotateTimer = setInterval(() => M.fill($("hold-motivation")), 12000);
    hold.last = 0;
    requestAnimationFrame(frame);
  }

  function stopHold() {
    clearInterval(rotateTimer);
    hold.running = false;
    clearPrompt();
  }

  function resetAttempt() {
    hold.running = false;
    hold.progress = 0;
    hold.schedule = SB.makePromptSchedule({ ...CONFIG, holdSeconds: HOLD_MS / 1000 });
    hold.next = 0;
    clearPrompt();
    zone.classList.remove("is-holding");
  }

  function frame(now) {
    if (phase !== "hold") return;
    const dt = hold.last ? Math.min(now - hold.last, 100) : 0; // throttled frames don't count fully
    hold.last = now;
    const inside = pointerInZone();

    if (!hold.running) {
      if (!inside) hold.armed = true;
      else if (hold.armed) begin();
    } else if (!inside) {
      fail("left");
    } else {
      hold.progress = Math.min(HOLD_MS, hold.progress + dt);
      if (hold.prompt && now > hold.prompt.deadline) {
        fail("missed");
      } else {
        if (!hold.prompt && hold.next < hold.schedule.length && hold.progress >= hold.schedule[hold.next]) {
          hold.next++;
          showPrompt(now);
        }
        if (hold.progress >= HOLD_MS && !hold.prompt) {
          render();
          complete();
          return;
        }
      }
    }
    render();
    requestAnimationFrame(frame);
  }

  function begin() {
    hold.running = true;
    hold.armed = false;
    zone.classList.add("is-holding");
    setStatus(TEXT.running);
  }

  function fail(reason) {
    if (!hold.running) return;
    hold.attempts++;
    resetAttempt();
    hold.armed = false;
    $("attempt").textContent = hold.attempts;
    restartAnimation(zone, "is-failed");
    setStatus(TEXT.fail[reason], `${M.pick(M.QUIPS)} ${TEXT.restart}`, "bad");
    stat("aborted");
    M.fill($("hold-motivation"));
  }

  function render() {
    const p = hold.progress / HOLD_MS;
    zone.style.setProperty("--p", p.toFixed(4));
    const secs = Math.ceil((HOLD_MS - hold.progress) / 1000);
    if (secs !== hold.shownSecs) {
      hold.shownSecs = secs;
      $("hold-secs").textContent = secs;
      zone.setAttribute("aria-valuenow", String(HOLD_MS / 1000 - secs));
    }
    const hint = hold.running ? I18N.t("hold.seconds") : hold.armed ? TEXT.idle : TEXT.restartShort;
    if ($("hold-hint").textContent !== hint) $("hold-hint").textContent = hint;
  }

  /* ---------- Confirmations ---------- */

  function showPrompt(now) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "prompt";
    const label = document.createElement("span");
    label.textContent = M.pick(M.PROMPTS);
    const timer = document.createElement("span");
    timer.className = "prompt-timer";
    btn.append(label, timer);
    btn.style.setProperty("--prompt-ms", `${PROMPT_MS}ms`);
    // pointerdown instead of click: counts immediately, also with a second finger, and doesn't interrupt holding.
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      resolvePrompt(btn);
    });
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
    zone.append(btn);
    placePrompt(btn);
    hold.prompt = { el: btn, deadline: now + PROMPT_MS };
    setStatus(I18N.t("hold.confirm", { n: CONFIG.promptSeconds }), "", "warn");
  }

  /** Random position in the box, as far as possible from the current pointers/fingers. */
  function placePrompt(el) {
    const r = zone.getBoundingClientRect();
    const pad = 10;
    const maxX = Math.max(pad, r.width - el.offsetWidth - pad);
    const maxY = Math.max(pad, r.height - el.offsetHeight - pad);
    const points = [...pointers.values()].map((p) => ({ x: p.x - r.left, y: p.y - r.top }));
    let best = { x: pad, y: pad };
    let bestDistance = -1;
    for (let i = 0; i < 40; i++) {
      const x = pad + Math.random() * (maxX - pad);
      const y = pad + Math.random() * (maxY - pad);
      const cx = x + el.offsetWidth / 2;
      const cy = y + el.offsetHeight / 2;
      const distance = points.length ? Math.min(...points.map((p) => Math.hypot(p.x - cx, p.y - cy))) : Infinity;
      if (distance > bestDistance) {
        best = { x, y };
        bestDistance = distance;
      }
      if (distance >= 110) break;
    }
    el.style.left = `${best.x}px`;
    el.style.top = `${best.y}px`;
  }

  function resolvePrompt(el) {
    if (!hold.prompt || hold.prompt.el !== el) return;
    hold.prompt = null;
    el.classList.add("is-done");
    setTimeout(() => el.remove(), 400);
    setStatus(I18N.t("hold.confirmed"), "", "ok");
  }

  function clearPrompt() {
    hold.prompt = null;
    for (const el of zone.querySelectorAll(".prompt")) el.remove();
  }

  /* ---------- Unlocking ---------- */

  async function complete() {
    stopHold();
    M.fill($("done-motivation"));
    showStep("done"); // before unlocking, so storage.onChanged doesn't redirect right away
    if (!SETTINGS_MODE) renderTitle(); // 🔓
    zone.classList.add("is-complete");
    try {
      if (SETTINGS_MODE) {
        await send({ type: "unlockSettings" });
      } else {
        await send({ type: "unlock", siteId: site.id });
        if (gate.limit) {
          const left = gate.remaining - 1;
          $("done-lead").textContent += left ? I18N.tn("done.left", left) : I18N.t("done.last");
        }
      }
    } catch (err) {
      showStep("hold");
      if (!SETTINGS_MODE) renderTitle();
      setStatus(I18N.t("hold.unlockFailed"), String(err && err.message), "bad");
      resetAttempt();
      requestAnimationFrame(frame);
      return;
    }
    setTimeout(() => location.replace(target), SETTINGS_MODE ? 1500 : 3500);
  }

  /** Dev mode only: Tab sets the countdown to 5 seconds. */
  function devSkip(e) {
    if (e.key !== "Tab" || phase !== "hold") return;
    e.preventDefault();
    const skipTo = Math.max(hold.progress, HOLD_MS - 5000);
    hold.progress = skipTo;
    while (hold.next < hold.schedule.length && hold.schedule[hold.next] < skipTo) hold.next++;
    setStatus(I18N.t("hold.devDone"), "", "warn");
    render();
  }

  /* ---------- Helpers ---------- */

  function setStatus(main, sub = "", tone = "") {
    const status = $("status");
    const strong = document.createElement("strong");
    strong.textContent = main;
    const nodes = [strong];
    if (sub) {
      const small = document.createElement("small");
      small.textContent = sub;
      nodes.push(small);
    }
    status.replaceChildren(...nodes);
    status.className = "status";
    if (tone) restartAnimation(status, tone);
  }

  function restartAnimation(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  /* ---------- Daily limit and cooldown ---------- */

  function renderGate() {
    const box = $("gate");
    const yes = $("btn-yes");
    clearInterval(cooldownTimer);
    yes.disabled = false;
    yes.hidden = false;
    yes.textContent = I18N.t("blocked.yes");
    box.classList.remove("stop");
    if (SETTINGS_MODE) {
      box.textContent = pending.length ? I18N.t("gate.pending", { list: pending.join(", ") }) : "";
      box.hidden = !pending.length;
      return;
    }
    if (!gate) {
      box.hidden = true;
      return;
    }
    const parts = [];
    // Free time is running, but "Lock now" ended it early for this site – say so, otherwise it looks broken.
    const skipped =
      freeSkipped > Date.now()
        ? I18N.t("gate.freeSkipped", { time: SB.formatClock(freeSkipped, Date.now(), { end: true }), site: site.name })
        : "";
    if (skipped) parts.push(skipped);
    if (gate.limit) parts.push(I18N.t("gate.used", { count: gate.count, limit: gate.limit }));
    if (gate.holdSeconds > CONFIG.holdSeconds) parts.push(I18N.t("gate.hold", { n: gate.holdSeconds }));

    if (gate.blocked === "limit") {
      box.classList.add("stop");
      I18N.render(box, [I18N.t("gate.limit", { site: site.name, n: gate.count }), skipped].join(" ").trim());
      box.hidden = false;
      yes.hidden = true;
      return;
    }
    if (gate.blocked === "cooldown") {
      box.classList.add("stop");
      I18N.render(box, [I18N.t("gate.pause", { site: site.name }), ...parts].join(" "));
      box.hidden = false;
      yes.disabled = true;
      const tick = () => {
        const left = gate.cooldownUntil - Date.now();
        if (left > 0) {
          yes.textContent = I18N.t("gate.pauseButton", { time: SB.formatRemaining(left) });
          return;
        }
        gate = { ...gate, cooldownUntil: 0, blocked: null };
        renderGate();
      };
      tick();
      cooldownTimer = setInterval(tick, 1000);
      return;
    }
    box.textContent = parts.join(" ");
    box.hidden = !parts.length;
  }

  /* ---------- Start ---------- */

  /** Site open (unlocked, free time or turned off)? Then go straight to the destination. */
  function isOpen(state) {
    if (SETTINGS_MODE) return state.settingsUnlockedUntil > Date.now() || !state.settings.protectSettings;
    const entry = state.sites.find((s) => s.id === site.id);
    return !entry || !entry.enabled || Boolean(state.open[site.id]);
  }

  function applyState(state) {
    CONFIG = state ? state.settings : SB.DEFAULT_SETTINGS;
    gate = SETTINGS_MODE || !state ? null : state.gates[site.id] || null;
    freeSkipped = (!SETTINGS_MODE && state?.freeSkipped?.[site.id]) || 0;
    pending = SETTINGS_MODE && state?.pendingSettings ? SB.looseningReasons(CONFIG, state.pendingSettings) : [];
    const holdSeconds = SETTINGS_MODE ? CONFIG.settingsHoldSeconds : gate ? gate.holdSeconds : CONFIG.holdSeconds;
    HOLD_MS = holdSeconds * 1000;
    PROMPT_MS = CONFIG.promptSeconds * 1000;
    TEXT = texts({ ...CONFIG, holdSeconds });
  }

  async function init() {
    const state = await send({ type: "getState" }).catch(() => null);
    I18N.setLang(state ? state.settings.language : "auto");
    SB.setTimeFormat(state ? state.settings.timeFormat : "auto");
    I18N.apply();
    const sites = state ? state.sites : SB.allSites();
    if (SETTINGS_MODE) {
      site = settingsSite();
      target = OPTIONS_PAGE;
    } else {
      site = SB.siteById(params.get("site"), sites) || SB.siteForUrl(params.get("url") || "", sites) || sites[0];
      target = safeTarget(params.get("url"), sites);
    }
    if (state && isOpen(state) && !(SETTINGS_MODE && state.pendingSettings)) {
      location.replace(target);
      return;
    }
    applyState(state);
    DEV = await browser.management
      .getSelf()
      .then((self) => self.installType === "development")
      .catch(() => false);

    document.documentElement.style.setProperty("--accent", site.color);
    if (SETTINGS_MODE) {
      const minutes = SB.SETTINGS_UNLOCK_MINUTES;
      document.title = $("eyebrow-text").textContent = I18N.t("settings.title");
      $("target").hidden = true;
      $("done-title").textContent = pending.length
        ? I18N.t("settings.applied")
        : I18N.t("settings.unlocked", { n: minutes });
      $("done-lead").textContent = I18N.t("settings.doneLead", { n: minutes });
    } else {
      $("eyebrow-text").textContent = I18N.t("blocked.title", { site: site.name });
      $("target-url").textContent = prettyUrl(target);
      loadTitle();
      $("done-title").textContent = I18N.t("done.title", { site: site.name, n: CONFIG.unlockMinutes });
      $("done-lead").textContent = I18N.t("done.lead");
    }
    renderQuestion();
    renderGate();
    $("backdrop").append(M.sceneElement());
    M.fill($("warning-motivation"));

    $("btn-no").addEventListener("click", resist);
    $("btn-yes").addEventListener("click", startHold);
    $("btn-giveup").addEventListener("click", resist);
    $("btn-back").addEventListener("click", () => history.back());
    $("btn-close").addEventListener("click", () => send({ type: "closeTab" }).catch(() => window.close()));
    $("btn-continue").addEventListener("click", () => location.replace(target));

    zone.addEventListener("contextmenu", (e) => e.preventDefault());
    if (DEV) document.addEventListener("keydown", devSkip);
    document.addEventListener("visibilitychange", () => document.hidden && fail("away"));
    window.addEventListener("blur", () => fail("away"));

    // Unlocked in another tab, free time started, site turned off or limits changed?
    const WATCHED = ["unlocks", "freeUntil", "settings", "usage", "lastEnds", "settingsUnlockedUntil"];
    browser.storage.onChanged.addListener(async (changes, area) => {
      if (area !== "local" || phase === "done" || !WATCHED.some((key) => key in changes)) return;
      const fresh = await send({ type: "getState" }).catch(() => null);
      if (!fresh || phase === "done") return;
      if (isOpen(fresh)) {
        location.replace(target);
        return;
      }
      if (phase === "warning") {
        applyState(fresh);
        renderGate();
      }
    });

    showStep("warning");
    stat("blocked");
  }

  init();
})();
