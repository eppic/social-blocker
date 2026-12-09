/* Popup: site status, free time, today's stats, lock again right away. */
"use strict";

(() => {
  const $ = (id) => document.getElementById(id);
  const rows = new Map(); // siteId -> { li, status, lock }
  let state = null;
  let filled = false; // motivational picture only after the language is loaded

  function row(site) {
    if (rows.has(site.id)) return rows.get(site.id);
    const li = document.createElement("li");
    li.style.setProperty("--site", site.color);
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = site.name;
    const status = document.createElement("span");
    status.className = "status";
    const lock = document.createElement("button");
    lock.type = "button";
    lock.textContent = I18N.t("popup.lock");
    lock.addEventListener("click", async () => {
      lock.disabled = true;
      await browser.runtime.sendMessage({ type: "lock", siteId: site.id }).catch(() => {});
      await refresh();
      lock.disabled = false;
    });
    li.append(name, status, lock);
    const entry = { li, status, lock };
    rows.set(site.id, entry);
    return entry;
  }

  function render() {
    if (!state) return;
    const now = Date.now();
    const enabled = state.sites.filter((s) => s.enabled);
    const list = $("sites");
    const key = enabled.map((s) => s.id).join(" ");
    // Only rebuild when the sites changed – otherwise clicks get lost.
    if (list.dataset.key !== key) {
      list.dataset.key = key;
      list.replaceChildren(...enabled.map((site) => row(site).li));
    }
    for (const site of enabled) {
      const { li, status, lock } = row(site);
      const open = state.open[site.id];
      const isOpen = Boolean(open && open.until > now);
      li.classList.toggle("open", isOpen);
      li.classList.toggle("is-free", isOpen && open.reason === "free");
      status.textContent = isOpen
        ? open.reason === "free"
          ? I18N.t("popup.free", { time: SB.formatClock(open.until, now, { end: true }) })
          : I18N.t("popup.open", { time: SB.formatRemaining(open.until - now) })
        : state.freeSkipped?.[site.id] > now
          ? I18N.t("popup.skipped", { time: SB.formatClock(state.freeSkipped[site.id], now, { end: true }) })
          : lockedText(state.gates[site.id], now);
      lock.hidden = !isOpen;
    }
    $("empty").hidden = enabled.length > 0;

    // If free time is running somewhere, the site's row says so; otherwise show the next one.
    const anyFree = Object.values(state.open).some((o) => o.reason === "free" && o.until > now);
    const free = $("free");
    free.hidden = anyFree || !state.nextFree || state.nextFree <= now;
    if (!free.hidden) free.textContent = I18N.t("popup.nextFree", { time: SB.formatClock(state.nextFree, now) });
  }

  function lockedText(gate, now) {
    const { t } = I18N;
    if (!gate) return t("popup.locked");
    if (gate.limit && gate.count >= gate.limit) return t("popup.limit");
    if (gate.cooldownUntil > now) return t("popup.pause", { time: SB.formatRemaining(gate.cooldownUntil - now) });
    return gate.limit ? t("popup.lockedLeft", { n: gate.limit - gate.count }) : t("popup.locked");
  }

  async function refresh() {
    state = await browser.runtime.sendMessage({ type: "getState" });
    const lang = I18N.lang;
    I18N.setLang(state.settings.language);
    SB.setTimeFormat(state.settings.timeFormat);
    if (lang !== I18N.lang || !filled) {
      // The language is only known now: redo static texts, rows and quote
      I18N.apply();
      rows.clear();
      $("sites").dataset.key = "";
      Motivation.fill($("motivation"));
      filled = true;
    }
    $("stat-resisted").textContent = state.today.resisted;
    $("stat-blocked").textContent = state.today.blocked;
    $("stat-unlocked").textContent = state.today.unlocked;
    $("foot").textContent =
      I18N.t("popup.foot", { hold: state.settings.holdSeconds, n: state.settings.unlockMinutes }) +
      (state.settings.dailyLimit ? I18N.t("popup.footLimit", { n: state.settings.dailyLimit }) : "");
    render();
  }

  $("btn-options").addEventListener("click", () => {
    browser.runtime.openOptionsPage();
    window.close();
  });
  browser.storage.onChanged.addListener((changes, area) => area === "local" && refresh());
  setInterval(render, 1000);
  refresh();
})();
