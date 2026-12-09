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
  const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
  const NEW_FREE_TIME = { from: "20:00", to: "23:00", days: ALL_DAYS, sites: null };
  const TIME_STEP = 15; // minutes between the choices in the time lists
  const SETTINGS_CHALLENGE = `${browser.runtime.getURL("src/blocked.html")}?mode=settings`;

  let settings = SB.normalizeSettings({}); // what is shown right now (draft)
  let saved = settings; // last saved state: the baseline for what counts as loosening
  let pendingReasons = []; // why the draft loosens the block – nothing is saved while this isn't empty
  let unlockedUntil = 0; // until when loosening changes are allowed
  let sending = Promise.resolve();
  let savedTimer = 0;
  let clockFormat = "24h"; // resolved time format: "24h" | "12h"
  let editing = null; // free-time period being edited: { index (-1 = new), draft, times, sites }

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
    renderFreeStatus(); // the status shows what is in effect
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
    const freeChanged = pending && differs(settings.freeTimes, saved.freeTimes);
    $("card-free").classList.toggle("changed", freeChanged);
    $("free-note").hidden = !freeChanged;
    const savedPeriods = new Set(saved.freeTimes.map((w) => JSON.stringify(w)));
    for (const li of document.querySelectorAll("#free-list .free-item[data-index]")) {
      const w = settings.freeTimes[li.dataset.index];
      li.classList.toggle("changed", freeChanged && Boolean(w) && !savedPeriods.has(JSON.stringify(w)));
    }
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
    applyLocale();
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
    for (const h2 of document.querySelectorAll(".card h2")) h2.dataset.badge = t("pending.badge");
    renderInfoIcons();
  }

  /** Language and time format of the draft ("auto" for the time format depends on the language). */
  function applyLocale() {
    I18N.setLang(settings.language);
    clockFormat = SB.setTimeFormat(settings.timeFormat);
    applyLanguage();
  }

  $("language").addEventListener("change", (e) => {
    settings.language = e.target.value;
    applyLocale();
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
  // The list shows each period as one line; "Edit" opens it in an editor. Changes only count with "Done",
  // so half-entered times are never saved (and can't tighten the block by accident on the way).

  const isAllDay = (w) => w.from === "00:00" && w.to === "00:00";

  function chip(text, pressed, onClick) {
    const btn = el("button", { type: "button", className: "day", textContent: text });
    btn.setAttribute("aria-pressed", String(pressed));
    btn.addEventListener("click", onClick);
    return btn;
  }

  /** "Mon–Fri", "Sat, Sun", "Mon, Wed–Fri", "Every day" (Monday first). */
  function daysText(days) {
    if (days.length === 7) return t("free.everyDay");
    if (!days.length) return t("free.noDays");
    const runs = [];
    for (const [pos, day] of DAY_ORDER.entries()) {
      if (!days.includes(day)) continue;
      const last = runs.at(-1);
      if (last && last.end === pos - 1) last.end = pos;
      else runs.push({ start: pos, end: pos });
    }
    const name = (pos) => t(`day${DAY_ORDER[pos]}`);
    return runs
      .map(({ start, end }) =>
        end - start >= 2 ? `${name(start)}–${name(end)}` : start === end ? name(start) : `${name(start)}, ${name(end)}`
      )
      .join(", ");
  }

  /** End of a period as text: midnight is "24:00", earlier than the start means the next day. */
  function endText(from, to) {
    if (to === 0) return SB.formatTime(1440);
    return to > from ? SB.formatTime(to) : t("free.nextDay", { time: SB.formatTime(to) });
  }

  /** "17:00 – 24:00", "22:00 – 02:00 (next day)" or "All day". */
  function timesText(w) {
    if (isAllDay(w)) return t("free.allDay");
    const from = SB.parseTime(w.from);
    return t("free.range", { from: SB.formatTime(from), to: endText(from, SB.parseTime(w.to)) });
  }

  function sitesText(w) {
    if (w.sites == null) return t("free.all");
    return SB.allSites(settings)
      .filter((s) => w.sites.includes(s.id))
      .map((s) => s.name)
      .join(", ");
  }

  /** Label in the time lists. With AM/PM, noon and midnight are spelled out. */
  function choiceLabel(minutes) {
    if (clockFormat === "12h") {
      if (minutes === 0 || minutes === 1440) return t("clock.midnightAt", { time: SB.formatTime(0) });
      if (minutes === 720) return t("clock.noonAt", { time: SB.formatTime(720) });
    }
    return SB.formatTime(minutes);
  }

  /** Every TIME_STEP minutes, plus `extra` values that aren't on that grid (e.g. from older versions). */
  function timeGrid(...extra) {
    const values = new Set(extra);
    for (let m = 0; m < 1440; m += TIME_STEP) values.add(m);
    return [...values];
  }

  function fillSelect(select, choices, value) {
    select.replaceChildren(...choices.map(([v, label]) => el("option", { value: v, textContent: label })));
    select.value = value;
  }

  /**
   * Start: 00:00 … 23:45. End: in order from just after the start up to 24 hours later, with
   * midnight as "24:00" and times after midnight marked as "next day".
   */
  function fillTimes(fromSelect, toSelect, d) {
    const from = SB.parseTime(d.from);
    const to = SB.parseTime(d.to);
    fillSelect(
      fromSelect,
      timeGrid(from)
        .sort((a, b) => a - b)
        .map((m) => [SB.timeString(m), choiceLabel(m)]),
      d.from
    );
    const ends = timeGrid(to, from)
      .map((m) => ({ m, rel: (m - from + 1440) % 1440 || 1440 }))
      .sort((a, b) => a.rel - b.rel)
      .map(({ m, rel }) => {
        const at = from + rel;
        return [SB.timeString(m), at <= 1440 ? choiceLabel(at) : t("free.nextDay", { time: SB.formatTime(at - 1440) })];
      });
    fillSelect(toSelect, ends, d.to);
  }

  function draftProblems(d) {
    const problems = [];
    if (!d.days.length) problems.push(t("free.needDays"));
    if (d.sites && !d.sites.length) problems.push(t("free.needSites"));
    return problems;
  }

  function renderFormat() {
    for (const btn of document.querySelectorAll("#time-format button"))
      btn.setAttribute("aria-pressed", String(btn.dataset.format === clockFormat));
  }

  $("time-format").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-format]");
    if (!btn || btn.dataset.format === clockFormat) return;
    settings.timeFormat = btn.dataset.format;
    clockFormat = SB.setTimeFormat(settings.timeFormat);
    save();
    renderFree();
  });

  function renderFree() {
    if (editing) {
      if (editing.index >= settings.freeTimes.length) editing.index = -1; // e.g. discarded in the meantime
      const known = new Set(SB.allSites(settings).map((s) => s.id));
      if (editing.draft.sites) editing.draft.sites = editing.draft.sites.filter((id) => known.has(id));
    }
    const items = settings.freeTimes.map((w, i) => (editing?.index === i ? freeEditor() : freeItem(w, i)));
    if (editing?.index === -1) items.push(freeEditor());
    $("free-list").replaceChildren(...items);
    $("add-free").hidden = Boolean(editing) || settings.freeTimes.length >= SB.MAX_FREE_TIMES;
    renderFormat();
    renderFreeStatus();
    renderWeek();
    renderPending();
  }

  /** A saved period as one line: days, times, sites – and "Edit". */
  function freeItem(w, index) {
    const li = el("li", { className: "free-item" });
    li.dataset.index = index;
    const summary = el(
      "div",
      { className: "free-summary" },
      el("span", { className: "free-when" }, el("b", {}, daysText(w.days)), " ", el("span", {}, timesText(w))),
      el("span", { className: "free-for" }, sitesText(w))
    );
    if (!w.days.length) summary.append(el("p", { className: "free-warn" }, t("free.warnDays")));
    if (w.sites && !w.sites.length) summary.append(el("p", { className: "free-warn" }, t("free.none")));
    const edit = el("button", { type: "button", className: "btn small ghost edit", textContent: t("free.edit") });
    edit.setAttribute("aria-label", t("free.editLabel", { summary: `${daysText(w.days)}, ${timesText(w)}` }));
    edit.disabled = Boolean(editing);
    edit.addEventListener("click", () => startEdit(index));
    li.append(summary, edit);
    return li;
  }

  function startEdit(index) {
    const source = index >= 0 ? settings.freeTimes[index] : NEW_FREE_TIME;
    editing = { index, draft: structuredClone(source), times: null, sites: null };
    renderFree();
    const editor = $("free-list").querySelector(".editing");
    editor.scrollIntoView({ block: "nearest" });
    editor.querySelector("button").focus({ preventScroll: true });
  }

  /** Close the editor and put the focus back on the period's line (or "Add"). */
  function stopEdit(index) {
    editing = null;
    renderFree();
    const line = index >= 0 && $("free-list").querySelector(`[data-index="${index}"] .edit`);
    (line || $("add-free")).focus({ preventScroll: true });
  }

  function commitEdit() {
    const { index, draft } = editing;
    if (draftProblems(draft).length) return;
    const period = { from: draft.from, to: draft.to, days: [...draft.days], sites: draft.sites ? [...draft.sites] : null };
    if (index >= 0) settings.freeTimes[index] = period;
    else settings.freeTimes.push(period);
    const at = index >= 0 ? index : settings.freeTimes.length - 1;
    editing = null;
    save();
    stopEdit(at);
  }

  function deletePeriod(index) {
    settings.freeTimes.splice(index, 1);
    editing = null;
    save();
    stopEdit(-1);
  }

  let scopeCount = 0; // unique names for the radio buttons

  /** Editor for `editing.draft`. Controls are updated in place so the focus stays where it is. */
  function freeEditor() {
    const d = editing.draft;
    const isNew = editing.index < 0;
    const li = el("li", { className: "free-item editing" });
    const field = (labelKey, ...children) =>
      el("div", { className: "free-field" }, el("span", { className: "free-label" }, t(labelKey)), ...children);

    // Days, with shortcuts
    const dayChips = DAY_ORDER.map((day) => {
      const btn = chip(t(`day${day}`), false, () => {
        d.days = d.days.includes(day) ? d.days.filter((x) => x !== day) : [...d.days, day];
        update();
      });
      btn.dataset.day = day;
      return btn;
    });
    const days = el("div", { className: "days", role: "group" }, ...dayChips);
    days.setAttribute("aria-label", t("free.days"));
    const preset = (key, list) => {
      const btn = el("button", { type: "button", className: "preset", textContent: t(key) });
      btn.addEventListener("click", () => {
        d.days = [...list];
        update();
      });
      return btn;
    };
    const presets = el(
      "div",
      { className: "presets" },
      preset("free.everyDay", ALL_DAYS),
      preset("free.workdays", [1, 2, 3, 4, 5]),
      preset("free.weekend", [6, 0])
    );

    // Times
    const fromSelect = el("select", { className: "time" });
    const toSelect = el("select", { className: "time" });
    fromSelect.setAttribute("aria-label", t("free.start"));
    toSelect.setAttribute("aria-label", t("free.end"));
    fromSelect.addEventListener("change", () => {
      d.from = fromSelect.value;
      update();
    });
    toSelect.addEventListener("change", () => {
      d.to = toSelect.value;
      update();
    });
    const allDay = el("input", { type: "checkbox" });
    allDay.addEventListener("change", () => {
      if (allDay.checked) {
        editing.times = { from: d.from, to: d.to };
        d.from = d.to = "00:00";
      } else {
        const back = editing.times && !isAllDay(editing.times) ? editing.times : NEW_FREE_TIME;
        d.from = back.from;
        d.to = back.to;
      }
      update();
    });
    const times = el(
      "div",
      { className: "times" },
      el("span", { className: "time-pair" }, el("span", {}, t("free.from")), fromSelect),
      el("span", { className: "time-pair" }, el("span", {}, t("free.to")), toSelect),
      el("label", { className: "all-day" }, allDay, el("span", {}, t("free.allDay")))
    );
    const overnight = el("p", { className: "free-hint" });

    // Sites
    const name = `free-scope-${++scopeCount}`;
    const radio = (value, key) => {
      const input = el("input", { type: "radio", name, value });
      input.addEventListener("change", () => {
        if (!input.checked) return;
        if (value === "all") {
          editing.sites = d.sites;
          d.sites = null;
        } else {
          d.sites = editing.sites ?? [];
        }
        update();
      });
      return el("label", { className: "radio" }, input, el("span", {}, t(key)));
    };
    const scopeAll = radio("all", "free.all");
    const scopeSome = radio("some", "free.some");
    const siteChips = SB.allSites(settings).map((site) => {
      const btn = chip(site.name, false, () => {
        d.sites = d.sites.includes(site.id) ? d.sites.filter((id) => id !== site.id) : [...d.sites, site.id];
        update();
      });
      btn.dataset.id = site.id;
      btn.classList.toggle("off", !site.enabled);
      return btn;
    });
    const siteBox = el("div", { className: "free-sites", role: "group" }, ...siteChips);
    siteBox.setAttribute("aria-label", t("free.some"));
    const scopeLabel = el("span", { className: "free-label" }, t("free.appliesTo"), infoIcon("info.appliesTo"));

    // Problems and buttons
    const warn = el("p", { className: "free-warn" });
    const done = el("button", { type: "button", className: "btn small", textContent: t(isNew ? "free.addDone" : "free.done") });
    done.addEventListener("click", commitEdit);
    const cancel = el("button", { type: "button", className: "btn small ghost", textContent: t("free.cancel") });
    cancel.addEventListener("click", () => stopEdit(editing.index));
    const actions = el("div", { className: "free-actions" });
    if (!isNew) {
      const del = el("button", { type: "button", className: "btn small danger", textContent: t("free.delete") });
      del.addEventListener("click", () => deletePeriod(editing.index));
      actions.append(del);
    }
    actions.append(el("span", { className: "spacer" }), el("span", { className: "free-buttons" }, cancel, done));

    li.addEventListener("keydown", (e) => {
      if (e.key === "Escape") stopEdit(editing.index);
    });
    li.append(
      field("free.days", days, presets),
      field("free.time", times, overnight),
      el("div", { className: "free-field" }, scopeLabel, el("div", { className: "scope" }, scopeAll, scopeSome), siteBox),
      warn,
      actions
    );

    function update() {
      for (const btn of dayChips) btn.setAttribute("aria-pressed", String(d.days.includes(Number(btn.dataset.day))));
      const whole = isAllDay(d);
      allDay.checked = whole;
      fillTimes(fromSelect, toSelect, d);
      fromSelect.disabled = toSelect.disabled = whole;
      const from = SB.parseTime(d.from);
      const to = SB.parseTime(d.to);
      overnight.hidden = whole || to === 0 || to > from;
      overnight.textContent = t("free.overnight", { time: SB.formatTime(to) });
      scopeAll.firstChild.checked = d.sites == null;
      scopeSome.firstChild.checked = d.sites != null;
      siteBox.hidden = d.sites == null;
      for (const btn of siteChips) btn.setAttribute("aria-pressed", String(Boolean(d.sites?.includes(btn.dataset.id))));
      const problems = draftProblems(d);
      warn.textContent = problems.join(" ");
      warn.hidden = !problems.length;
      done.disabled = problems.length > 0;
      renderWeek();
    }
    update();
    return li;
  }

  $("add-free").addEventListener("click", () => startEdit(-1));

  /** Week overview: one bar per day from 0 to 24 h, including the period being edited. */
  function renderWeek() {
    const week = $("free-week");
    const others = settings.freeTimes.filter((_, i) => editing?.index !== i);
    week.hidden = !others.length && !editing;
    if (week.hidden) return;
    const layers = [
      ["some", SB.daySpans(others.filter((w) => w.sites?.length))],
      ["all", SB.daySpans(others.filter((w) => w.sites == null))],
      ["edit", SB.daySpans(editing ? [editing.draft] : [])],
    ];
    const now = new Date();
    const rows = DAY_ORDER.map((day) => {
      const track = el("div", { className: "week-track" });
      for (const [kind, spans] of layers) {
        for (const [a, b] of spans[day]) {
          const seg = el("span", { className: `seg ${kind}` });
          seg.style.left = `${(a / 1440) * 100}%`;
          seg.style.width = `${((b - a) / 1440) * 100}%`;
          seg.title = `${t(`day${day}`)} ${t("free.range", { from: SB.formatTime(a), to: SB.formatTime(b) })}`;
          track.append(seg);
        }
      }
      const today = day === now.getDay();
      if (today) {
        const marker = el("span", { className: "now" });
        marker.style.left = `${((now.getHours() * 60 + now.getMinutes()) / 1440) * 100}%`;
        track.append(marker);
      }
      return el("div", { className: `week-row${today ? " today" : ""}` }, el("span", { className: "week-day" }, t(`day${day}`)), track);
    });
    const ticks = el(
      "div",
      { className: "week-ticks" },
      ...[0, 6, 12, 18, 24].map((h) => {
        const tick = el("span", {}, SB.formatHour(h));
        tick.style.left = `${(h / 24) * 100}%`;
        return tick;
      })
    );
    const legend = el("div", { className: "week-legend" });
    for (const [kind, spans] of layers) {
      if (!spans.some((list) => list.length)) continue;
      const key = { all: "free.legendAll", some: "free.legendSome", edit: "free.legendEdit" }[kind];
      legend.append(el("span", {}, el("i", { className: `swatch ${kind}` }), t(key)));
    }
    week.replaceChildren(...rows, el("div", { className: "week-row axis" }, el("span"), ticks), legend);
  }

  /** What is in effect right now (saved settings, sites that are turned on) – not the draft. */
  function renderFreeStatus() {
    const now = Date.now();
    const sites = SB.enabledSites(saved);
    const periodsOf = (site) => SB.freeTimesFor(saved.freeTimes, site.id);
    const running = sites.map((s) => [s, SB.freeUntil(periodsOf(s), now)]).filter(([, end]) => end);
    const until = (end) => SB.formatClock(end, now, { end: true });
    let text;
    if (running.length) {
      const groups = new Map(); // end → site names
      for (const [site, end] of running) groups.set(end, [...(groups.get(end) || []), site.name]);
      text =
        running.length === sites.length && groups.size === 1
          ? t("free.now", { time: until(running[0][1]) })
          : t("free.nowSites", {
              list: [...groups].map(([end, names]) => t("free.siteUntil", { sites: names.join(", "), time: until(end) })).join("; "),
            });
    } else {
      const starts = sites.map((s) => SB.nextFreeStart(periodsOf(s), now)).filter(Boolean);
      text = starts.length
        ? t("free.next", { time: SB.formatClock(Math.min(...starts), now) })
        : t(saved.freeTimes.length ? "free.inactive" : "free.empty");
    }
    $("free-status").textContent = text;
  }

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
      pendingReasons = state.pendingSettings ? SB.looseningReasons(saved, settings) : [];
    }
    applyLocale();
    renderAll();
  }

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !("settingsUnlockedUntil" in changes)) return;
    unlockedUntil = changes.settingsUnlockedUntil.newValue || 0;
    renderProtect();
    if (pendingReasons.length && isUnlocked()) save(); // unlocked in another tab
  });
  setInterval(renderProtect, 1000);
  setInterval(() => {
    renderFreeStatus();
    renderWeek(); // moves the "now" marker
  }, 30 * 1000);
  reload();
})();
