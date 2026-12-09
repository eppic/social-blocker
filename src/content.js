/* Runs on the blocked sites: shows the time left with motivation and blocks again when it runs out. */
"use strict";

(() => {
  if (window !== window.top) return;
  // Default sites get the script via the manifest, custom sites dynamically – never run twice.
  if (globalThis.__esbContent) return;
  globalThis.__esbContent = true;

  const M = Motivation;
  const PEEK_FOR_MS = 12 * 1000; // how long the motivation card stays open when it opened by itself

  let site = null;
  let open = null; // { until, reason: "unlock" | "free" }
  let hiddenAt = 0; // when the user hid the widget during this open period (0 = not hidden)
  let peekAllowed = true; // setting "Open motivation automatically" …
  let peekMs = SB.DEFAULT_SETTINGS.peekSeconds * 1000; // … this long after the card closed or the widget was hidden
  let closedAt = 0; // when the card last closed
  let enforcing = false;
  let ui = null;
  let ticker = 0;
  let collapseTimer = 0;
  let pinned = false; // opened by the user → don't close automatically

  const isFree = () => open?.reason === "free";
  // Never during free time, otherwise only if enabled in the settings.
  const mayPeek = () => peekAllowed && !isFree();
  // Free time: only in the last minutes. Hidden: until the card comes back or the last minutes begin.
  const visible = (now = Date.now()) => SB.widgetVisible(open, hiddenAt, mayPeek() ? peekMs : 0, now);
  const isCollapsed = () => ui.root.classList.contains("esb-collapsed");

  async function sync() {
    let state;
    try {
      state = await browser.runtime.sendMessage({ type: "getState" });
    } catch {
      return;
    }
    const lang = I18N.lang;
    I18N.setLang(state.settings.language);
    SB.setTimeFormat(state.settings.timeFormat);
    if (ui && lang !== I18N.lang) unmount(); // language changed → rebuild the widget
    site = SB.siteForUrl(
      location.href,
      state.sites.filter((s) => s.enabled)
    );
    if (!site) {
      unmount(); // site was turned off
      return;
    }
    open = state.open[site.id] || null;
    hiddenAt = state.hidden[site.id] || 0;
    peekAllowed = state.settings.peekMotivation;
    peekMs = state.settings.peekSeconds * 1000;
    if (ui && !pinned && !mayPeek()) collapse();
    if (!open || open.until <= Date.now()) {
      enforce();
      return;
    }
    enforcing = false;
    whenReady(mount);
  }

  function enforce() {
    if (enforcing) return;
    enforcing = true;
    browser.runtime
      .sendMessage({ type: "enforce" })
      .then((redirected) => {
        if (!redirected) enforcing = false;
      })
      .catch(() => {
        enforcing = false;
      });
  }

  function whenReady(fn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn, { once: true });
    else fn();
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function mount() {
    if (!site || !open) return;
    if (!ui) {
      const root = el("div");
      root.id = "esb-root";
      root.lang = I18N.lang;
      root.className = "esb-collapsed";

      const card = el("div", "esb-card");
      const art = el("div", "esb-art");
      const body = el("div", "esb-body");
      const quote = el("span", "esb-quote");
      const by = el("span", "esb-by");
      const info = el("span", "esb-info");
      const actions = el("div", "esb-actions");
      const lockBtn = el("button", "esb-btn esb-lock", I18N.t("widget.lock"));
      const closeBtn = el("button", "esb-btn esb-close", I18N.t("widget.minimize"));
      lockBtn.type = closeBtn.type = "button";
      actions.append(lockBtn, closeBtn);
      body.append(quote, by, info, actions);
      card.append(art, body);

      const pill = el("div", "esb-pill");
      const toggle = el("button", "esb-toggle");
      toggle.title = I18N.t("widget.show");
      const icon = el("span", "esb-icon");
      const time = el("span", "esb-time");
      toggle.append(icon, time, el("span", "esb-site", site.name));
      const hideBtn = el("button", "esb-hide", "×");
      hideBtn.title = I18N.t("widget.hide");
      hideBtn.setAttribute("aria-label", I18N.t("widget.hide"));
      toggle.type = hideBtn.type = "button";
      pill.append(toggle, hideBtn);

      root.append(card, pill);
      ui = { root, art, quote, by, info, time, icon };

      toggle.addEventListener("click", () => {
        if (root.classList.contains("esb-collapsed")) expand(true);
        else collapse();
      });
      hideBtn.addEventListener("click", hide);
      // A middle click anywhere on the widget hides it too.
      root.addEventListener("mousedown", (e) => e.button === 1 && e.preventDefault()); // no autoscroll
      root.addEventListener("auxclick", (e) => {
        if (e.button !== 1) return;
        e.preventDefault();
        e.stopPropagation();
        hide();
      });
      closeBtn.addEventListener("click", collapse);
      lockBtn.addEventListener("click", () => {
        lockBtn.textContent = I18N.t("widget.locking");
        browser.runtime.sendMessage({ type: "lock", siteId: site.id }).catch(() => {});
      });

      // The card opens on every page load, but a hidden widget stays hidden until it is due again.
      closedAt = Date.now();
      if (mayPeek() && visible()) expand(false);
    }
    if (!ui.root.isConnected) document.documentElement.append(ui.root);
    if (!ticker) ticker = setInterval(tick, 1000);
    tick();
  }

  function unmount() {
    clearInterval(ticker);
    clearTimeout(collapseTimer);
    ticker = collapseTimer = 0;
    ui?.root.remove();
    ui = null;
  }

  function refreshMotivation() {
    const q = M.pick(M.QUOTES);
    ui.quote.textContent = M.quoteText(q);
    ui.by.textContent = q.by ? `– ${q.by}` : "";
    ui.art.replaceChildren(M.sceneElement());
  }

  function expand(byUser) {
    pinned = byUser;
    refreshMotivation();
    ui.root.classList.remove("esb-collapsed");
    clearTimeout(collapseTimer);
    if (!byUser) collapseTimer = setTimeout(collapse, PEEK_FOR_MS);
  }

  function collapse() {
    pinned = false;
    clearTimeout(collapseTimer);
    if (!isCollapsed()) closedAt = Date.now();
    ui.root.classList.add("esb-collapsed");
  }

  /** The X or a middle click: hides the widget until the card comes back or the last minutes begin. */
  function hide() {
    hiddenAt = Date.now();
    collapse();
    tick();
    browser.runtime.sendMessage({ type: "hideWidget", siteId: site.id }).catch(() => {});
  }

  function tick() {
    if (!ui) return;
    const now = Date.now();
    const left = open ? open.until - now : 0;
    if (left <= 0) {
      ui.time.textContent = "0:00";
      enforce();
      return;
    }
    const text = SB.formatRemaining(left);
    ui.time.textContent = text;
    ui.icon.textContent = isFree() ? "🌙" : "⏳";
    ui.info.textContent = isFree()
      ? I18N.t("widget.free", { time: SB.formatClock(open.until, now, { end: true }), site: site.name })
      : I18N.t("widget.left", { time: text, site: site.name });
    ui.root.classList.toggle("esb-urgent", left <= 60 * 1000);
    if (hiddenAt && visible(now)) {
      // Hidden, but due again: show it in all tabs of the site – with the card, unless only the last minutes began.
      const peekDue = mayPeek() && now >= hiddenAt + peekMs;
      hiddenAt = 0;
      browser.runtime.sendMessage({ type: "showWidget", siteId: site.id }).catch(() => {});
      if (peekDue) expand(false);
      else closedAt = now;
    } else if (!hiddenAt && mayPeek() && isCollapsed() && now >= closedAt + peekMs) {
      expand(false); // the card opens by itself every now and then
    }
    const shown = visible(now);
    ui.root.classList.toggle("esb-hidden", !shown);
    if (!shown && !isCollapsed()) collapse();
    if (!ui.root.isConnected && document.documentElement) document.documentElement.append(ui.root);
  }

  const WATCHED = ["unlocks", "freeUntil", "freeSkips", "settings", "hiddenWidgets"];
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && WATCHED.some((key) => key in changes)) sync();
  });

  // Check pages restored from the back/forward cache again.
  window.addEventListener("pageshow", (e) => e.persisted && sync());

  sync();
})();
