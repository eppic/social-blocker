/*
 * Settings page: protection, sites, free time, unlocking, limits.
 * Tightening is saved right away. Loosening changes stay visible (marked yellow), are staged in the background
 * with "Apply" and applied after the hold round.
 */
"use strict";

(() => {
  const $ = (id) => document.getElementById(id);
  const { t } = I18N;
  const NUMBER_KEYS = Object.keys(SB.LIMITS);
  const BOOLEAN_KEYS = [...document.querySelectorAll("[data-bool]")].map((input) => input.dataset.bool);
  const RESET_KEYS = ["holdSeconds", "unlockMinutes", "promptSeconds", "minPrompts", "maxPrompts", "peekMotivation", "peekSeconds"];
  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
  const NEW_FREE_TIME = { from: "20:00", to: "23:00", days: [0, 1, 2, 3, 4, 5, 6], sites: null };
  const MAX_FREE_TIMES = 20;
  const SETTINGS_CHALLENGE = `${browser.runtime.getURL("src/blocked.html")}?mode=settings`;

  let settings = SB.normalizeSettings({}); // what is shown right now (draft)
  let saved = settings; // last saved state: the baseline for what counts as loosening
  let pendingReasons = []; // why the draft loosens the block – nothing is saved while this isn't empty
  let unlockedUntil = 0; // until when loosening changes are allowed
  let sending = Promise.resolve();
  let savedTimer = 0;

  /* ---------- Saving ---------- */

  const isUnlocked = () => !saved.protectSettings || unlockedUntil > Date.now();

  /**
   * After every change: check the draft. If it only tightens (or settings are unlocked), save right away.
   * If it loosens, it stays as "not applied yet". Returns true if it was saved.
   */
  function save() {
    settings = SB.normalizeSettings(settings);
    pendingReasons = isUnlocked() ? [] : SB.looseningReasons(saved, settings);
    renderNumbers();
    renderFreeStatus();
    renderProtect();
    renderPending();
    if (pendingReasons.length) return Promise.resolve(false);
    showProtectError("");
    saved = structuredClone(settings);
    renderPending();
    const snapshot = structuredClone(settings);
    sending = sending.then(() =>
      browser.runtime.sendMessage({ type: "saveSettings", settings: snapshot }).then(
        () => {
          flash(t("opt.saved"));
          return true;
        },
        async (err) => {
          flash(t("opt.notSaved"), true);
          showProtectError(err.message);
          await reload(); // show the background's state again
          return false;
        }
      )
    );
    return sending;
  }

  /** Bottom bar and yellow markers for everything that differs from the saved state. */
  function renderPending() {
    const pending = pendingReasons.length > 0;
    $("pending-bar").hidden = !pending;
    I18N.render($("pending-text"), t("pending.text", { reasons: pendingReasons.join(", ") }));
    $("btn-apply").textContent = t("pending.apply", { n: saved.settingsHoldSeconds });
    const differs = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
    for (const key of [...NUMBER_KEYS, ...BOOLEAN_KEYS]) {
      const input = $(key);
      const target = input.type === "checkbox" ? input.closest(".check") : input;
      target.classList.toggle("changed", pending && settings[key] !== saved[key]);
    }
    const before = new Map(SB.allSites(saved).map((s) => [s.id, s.enabled]));
    for (const li of document.querySelectorAll("#site-list li")) {
      const now = SB.allSites(settings).find((s) => s.id === li.dataset.id);
      li.classList.toggle("changed", pending && (!before.has(li.dataset.id) || before.get(li.dataset.id) !== now?.enabled));
    }
    $("card-sites").classList.toggle(
      "changed",
      pending && (differs(settings.customSites, saved.customSites) || differs(settings.disabledSites, saved.disabledSites))
    );
    $("card-free").classList.toggle("changed", pending && differs(settings.freeTimes, saved.freeTimes));
  }

  $("btn-apply").addEventListener("click", async () => {
    $("btn-apply").disabled = true;
    try {
      await browser.runtime.sendMessage({ type: "stageSettings", settings: structuredClone(settings) });
      location.assign(SETTINGS_CHALLENGE);
    } catch (err) {
      showProtectError(err.message);
      $("btn-apply").disabled = false;
    }
  });

  $("btn-discard").addEventListener("click", async () => {
    await browser.runtime.sendMessage({ type: "discardPending" }).catch(() => {});
    settings = structuredClone(saved);
    pendingReasons = [];
    renderAll();
  });

  function flash(text, bad = false) {
    const el = $("saved");
    el.textContent = text;
    el.classList.toggle("bad", bad);
    el.classList.add("show");
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => el.classList.remove("show"), bad ? 6000 : 1800);
  }

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.assign(node, props);
    node.append(...children);
    return node;
  }

  /* ---------- Info icons with tooltip ---------- */

  const SVG_NS = "http://www.w3.org/2000/svg";

  function infoIcon(key) {
    const text = t(key);
    const btn = el("button", { type: "button", className: "info" });
    btn.dataset.tip = text;
    btn.setAttribute("aria-label", `${t("info.label")}: ${text}`);
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("aria-hidden", "true");
    const circle = document.createElementNS(SVG_NS, "circle");
    for (const [k, v] of Object.entries({ cx: 8, cy: 8, r: 6.6, fill: "none", stroke: "currentColor", "stroke-width": 1.4 }))
      circle.setAttribute(k, v);
    const dot = document.createElementNS(SVG_NS, "circle");
    for (const [k, v] of Object.entries({ cx: 8, cy: 5, r: 1, fill: "currentColor" })) dot.setAttribute(k, v);
    const bar = document.createElementNS(SVG_NS, "path");
    for (const [k, v] of Object.entries({ d: "M8 7.4v4.2", stroke: "currentColor", "stroke-width": 1.6, "stroke-linecap": "round" }))
      bar.setAttribute(k, v);
    svg.append(circle, dot, bar);
    btn.append(svg);
    return btn;
  }

  function renderInfoIcons() {
    for (const slot of document.querySelectorAll("[data-info]")) slot.replaceChildren(infoIcon(slot.dataset.info));
  }

  // One shared tooltip: on hover (mouse) and focus (tap on phones), always kept inside the viewport.
  function showTip(btn) {
    const tip = $("tooltip");
    tip.textContent = btn.dataset.tip;
    tip.hidden = false;
    const r = btn.getBoundingClientRect();
    const width = tip.offsetWidth;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - width / 2), innerWidth - width - 8);
    const above = r.top - tip.offsetHeight - 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${above >= 8 ? above : r.bottom + 8}px`;
  }
  const hideTip = () => ($("tooltip").hidden = true);
  for (const type of ["mouseover", "focusin"])
    document.addEventListener(type, (e) => {
      const btn = e.target.closest?.(".info");
      if (btn) showTip(btn);
    });
  document.addEventListener("mouseout", (e) => e.target.closest?.(".info") && hideTip());
  document.addEventListener("focusout", (e) => e.target.closest?.(".info") && hideTip());
  document.addEventListener("click", (e) => e.target.closest?.(".info") && e.preventDefault());
  addEventListener("scroll", hideTip, { passive: true });

  /** Static texts, info icons and everything rendered, in the current language. */
  function applyLanguage() {
    I18N.apply();
    document.title = t("opt.docTitle");
    for (const h2 of document.querySelectorAll(".card > h2")) h2.dataset.badge = t("pending.badge");
    renderInfoIcons();
  }

  $("language").addEventListener("change", (e) => {
    settings.language = e.target.value;
    I18N.setLang(settings.language);
    applyLanguage();
    save();
    renderAll();
  });

  function renderAll() {
    renderProtect();
    renderSites();
    renderFree();
    renderNumbers();
    renderPending();
  }

  /* ---------- Protection ---------- */

  function renderProtect() {
    const status = $("protect-status");
    const unlocked = unlockedUntil > Date.now();
    $("btn-lock-settings").hidden = !saved.protectSettings || !unlocked;
    if (!saved.protectSettings) {
      I18N.render(status, t("protect.off"));
    } else if (unlocked) {
      I18N.render(status, t("protect.unlocked", { time: SB.formatRemaining(unlockedUntil - Date.now()) }));
    } else {
      I18N.render(status, t("protect.locked", { n: saved.settingsHoldSeconds }));
    }
  }

  function showProtectError(text) {
    const error = $("protect-error");
    error.textContent = text;
    error.hidden = !text;
  }
  $("btn-lock-settings").addEventListener("click", async () => {
    await browser.runtime.sendMessage({ type: "lockSettings" }).catch(() => {});
    unlockedUntil = 0;
    renderProtect();
  });

  /* ---------- Sites ---------- */

  function renderSites() {
    const list = $("site-list");
    const sites = SB.allSites(settings);
    list.replaceChildren(...sites.map(siteRow));
    for (const site of sites.filter((s) => s.custom)) checkAccess(site, list.querySelector(`[data-id="${site.id}"]`));
    renderPending();
  }

  function siteRow(site) {
    const li = el("li");
    li.dataset.id = site.id;
    li.style.setProperty("--site", site.color);
    li.classList.toggle("off", !site.enabled);

    const toggle = el("input", { type: "checkbox", checked: site.enabled });
    toggle.setAttribute("aria-label", t("sites.toggle", { site: site.name }));
    toggle.addEventListener("change", () => {
      const disabled = new Set(settings.disabledSites);
      if (toggle.checked) disabled.delete(site.id);
      else disabled.add(site.id);
      settings.disabledSites = [...disabled];
      li.classList.toggle("off", !toggle.checked);
      save();
    });
    const sw = el("label", { className: "switch", title: t(site.enabled ? "sites.on" : "sites.off") }, toggle, el("span"));

    const info = el(
      "span",
      { className: "site-info" },
      el("b", {}, site.name, " ", el("span", { className: "tag" }, t(site.custom ? "sites.custom" : "sites.default"))),
      el("small", {}, site.domains.join(", "))
    );
    li.append(sw, info);

    if (site.custom) {
      const remove = el("button", { type: "button", className: "btn small danger", textContent: t("sites.remove") });
      remove.addEventListener("click", () => removeSite(site));
      li.append(remove);
    }
    return li;
  }

  /** Custom site without access? Then show a notice and a button to grant it. */
  async function checkAccess(site, li) {
    const ok = await browser.permissions.contains({ origins: [...site.patterns] }).catch(() => false);
    if (ok || !li || !li.isConnected) return;
    const grant = el("button", { type: "button", className: "btn small", textContent: t("sites.grant") });
    // permissions.request must happen directly in the click, without an await before it.
    grant.addEventListener("click", () =>
      browser.permissions.request({ origins: [...site.patterns] }).then(renderSites, (err) => flash(err.message, true))
    );
    li.append(
      el("p", { className: "site-warn" }, `${t("sites.noAccess")} `),
      grant
    );
  }

  async function removeSite(site) {
    settings.customSites = settings.customSites.filter((s) => s.id !== site.id);
    settings.disabledSites = settings.disabledSites.filter((id) => id !== site.id);
    for (const w of settings.freeTimes) if (w.sites) w.sites = w.sites.filter((id) => id !== site.id);
    await save();
    renderSites();
    renderFree();
  }

  function showSiteError(text) {
    const error = $("site-error");
    error.textContent = text || "";
    error.hidden = !text;
  }

  $("add-site").addEventListener("submit", (e) => {
    e.preventDefault();
    const parsed = SB.parseDomains($("site-domains").value, SB.allSites(settings));
    if (parsed.error) {
      showSiteError(parsed.error);
      return;
    }
    const name = $("site-name").value.trim().slice(0, 40) || parsed.domains[0];
    // Ask directly in the submit event, otherwise Firefox rejects the request.
    browser.permissions.request({ origins: SB.patternsFor(parsed.domains) }).then(
      (granted) => {
        if (!granted) {
          showSiteError(t("sites.denied"));
          return;
        }
        settings.customSites.push({ id: SB.customIdFor(parsed.domains[0]), name, domains: parsed.domains });
        $("add-site").reset();
        showSiteError("");
        save();
        renderSites();
        renderFree();
      },
      (err) => showSiteError(t("sites.requestFailed", { msg: err.message }))
    );
  });
  $("site-domains").addEventListener("input", () => showSiteError(""));

  /* ---------- Free time ---------- */

  function renderFree() {
    $("free-list").replaceChildren(...settings.freeTimes.map((_, i) => freeRow(i)));
    $("add-free").hidden = settings.freeTimes.length >= MAX_FREE_TIMES;
    renderFreeStatus();
    renderPending();
  }

  function chip(text, pressed, onClick) {
    const btn = el("button", { type: "button", className: "day", textContent: text });
    btn.setAttribute("aria-pressed", String(pressed));
    btn.addEventListener("click", onClick);
    return btn;
  }

  // Rows access their period by index: save() replaces the objects with validated copies.
  function freeRow(index) {
    const w = settings.freeTimes[index];
    // Firefox decides the format (24 h or AM/PM) based on its language settings.
    const timeInput = (key, label) => {
      const input = el("input", { type: "time", className: "time", value: w[key], required: true });
      input.setAttribute("aria-label", label);
      input.addEventListener("change", () => {
        if (SB.parseTime(input.value) == null) return; // partly cleared → don't save
        settings.freeTimes[index][key] = input.value;
        save();
      });
      return input;
    };
    const times = el(
      "span",
      { className: "times" },
      timeInput("from", t("free.start")),
      el("span", {}, t("free.to")),
      timeInput("to", t("free.end"))
    );

    const days = el("span", { className: "days", role: "group" });
    days.setAttribute("aria-label", t("free.days"));
    for (const day of DAY_ORDER) {
      const btn = chip(t(`day${day}`), w.days.includes(day), () => {
        const current = new Set(settings.freeTimes[index].days);
        if (current.has(day)) current.delete(day);
        else current.add(day);
        settings.freeTimes[index].days = [...current];
        btn.setAttribute("aria-pressed", String(current.has(day)));
        save();
      });
      days.append(btn);
    }

    // Which sites does the period apply to? Default: all.
    const label = el("span", { className: "label" }, t("free.appliesTo"), infoIcon("info.appliesTo"));
    const sites = el("span", { className: "free-sites", role: "group" }, label);
    sites.setAttribute("aria-label", t("free.appliesTo"));
    sites.append(
      chip(t("free.all"), w.sites == null, () => {
        settings.freeTimes[index].sites = null;
        save().then(renderFree);
      })
    );
    for (const site of SB.allSites(settings)) {
      sites.append(
        chip(site.name, Boolean(w.sites?.includes(site.id)), () => {
          const current = settings.freeTimes[index].sites;
          settings.freeTimes[index].sites =
            current == null ? [site.id] : current.includes(site.id) ? current.filter((id) => id !== site.id) : [...current, site.id];
          save().then(renderFree);
        })
      );
    }

    const remove = el("button", { type: "button", className: "btn small danger remove", textContent: "✕", title: t("free.remove") });
    remove.setAttribute("aria-label", t("free.remove"));
    remove.addEventListener("click", () => {
      settings.freeTimes.splice(index, 1);
      save();
      renderFree();
    });

    const row = el("li", {}, times, days, remove, sites);
    if (w.sites && !w.sites.length)
      row.append(el("p", { className: "free-warn" }, t("free.none")));
    return row;
  }

  function renderFreeStatus() {
    const now = Date.now();
    const until = SB.freeUntil(settings.freeTimes, now);
    const next = SB.nextFreeStart(settings.freeTimes, now);
    $("free-status").textContent = until
      ? t("free.now", { time: SB.formatClock(until, now) })
      : next
        ? t("free.next", { time: SB.formatClock(next, now) })
        : t(settings.freeTimes.length ? "free.noDays" : "free.empty");
  }

  $("add-free").addEventListener("click", async () => {
    settings.freeTimes.push(structuredClone(NEW_FREE_TIME));
    await save();
    renderFree();
  });

  /* ---------- Unlocking and limits ---------- */

  function renderNumbers() {
    for (const key of NUMBER_KEYS) {
      const input = $(key);
      [input.min, input.max] = SB.LIMITS[key].map(String);
      input.value = settings[key];
    }
    for (const key of BOOLEAN_KEYS) $(key).checked = settings[key];
    $("language").value = settings.language;
    $("escalateSeconds").disabled = !settings.escalate;
    document.querySelector(".escalate-field").classList.toggle("off", !settings.escalate);
    $("peekSeconds").disabled = !settings.peekMotivation;
    document.querySelector(".peek-field").classList.toggle("off", !settings.peekMotivation);
    // Not all confirmations fit into a short hold time.
    const fits = SB.makePromptSchedule({ ...settings, minPrompts: settings.maxPrompts }).length;
    const hint = $("prompt-hint");
    hint.hidden = fits >= settings.maxPrompts;
    hint.textContent = I18N.tn("unlock.fits", fits, { hold: settings.holdSeconds });
  }

  for (const key of NUMBER_KEYS) {
    $(key).addEventListener("change", (e) => {
      const value = Number(e.target.value);
      if (e.target.value === "" || !Number.isFinite(value)) {
        renderNumbers(); // empty → restore the old value
        return;
      }
      settings[key] = value;
      if (key === "maxPrompts" && value < settings.minPrompts) settings.minPrompts = value;
      save();
    });
  }

  for (const key of BOOLEAN_KEYS) {
    $(key).addEventListener("change", (e) => {
      settings[key] = e.target.checked;
      save();
    });
  }

  $("reset").addEventListener("click", () => {
    for (const key of RESET_KEYS) settings[key] = SB.DEFAULT_SETTINGS[key];
    save();
  });

  /* ---------- Start ---------- */

  async function reload() {
    const state = await browser.runtime.sendMessage({ type: "getState" }).catch(() => null);
    if (state) {
      saved = structuredClone(state.settings);
      unlockedUntil = state.settingsUnlockedUntil;
      // Show staged changes (e.g. after an aborted hold round) as the draft again
      settings = state.pendingSettings ? state.pendingSettings : state.settings;
      I18N.setLang(settings.language);
      pendingReasons = state.pendingSettings ? SB.looseningReasons(saved, settings) : [];
    }
    applyLanguage();
    renderAll();
  }

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !("settingsUnlockedUntil" in changes)) return;
    unlockedUntil = changes.settingsUnlockedUntil.newValue || 0;
    renderProtect();
    if (pendingReasons.length && isUnlocked()) save(); // unlocked in another tab
  });
  setInterval(renderProtect, 1000);
  setInterval(renderFreeStatus, 30 * 1000);
  reload();
})();
