/* Runs on the blocked sites: shows the time left with motivation and blocks again when it runs out. */
"use strict";

(() => {
  if (window !== window.top) return;
  // Default sites get the script via the manifest, custom sites dynamically – never run twice.
  if (globalThis.__esbContent) return;
  globalThis.__esbContent = true;

  const M = Motivation;
  const PEEK_EVERY_MS = 4 * 60 * 1000; // how often the motivation card opens by itself
  const PEEK_FOR_MS = 12 * 1000;

  let site = null;
  let open = null; // { until, reason: "unlock" | "free" }
  let peekAllowed = true; // setting "Open motivation automatically"
  let enforcing = false;
  let ui = null;
  let ticker = 0;
  let peekTimer = 0;
  let collapseTimer = 0;
  let pinned = false; // opened by the user → don't close automatically

  const isFree = () => open?.reason === "free";
  // Never during free time, otherwise only if enabled in the settings.
  const mayPeek = () => peekAllowed && !isFree();

  async function sync() {
    let state;
    try {
      state = await browser.runtime.sendMessage({ type: "getState" });
    } catch {
      return;
    }
    const lang = I18N.lang;
    I18N.setLang(state.settings.language);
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
    peekAllowed = state.settings.peekMotivation;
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

      const pill = el("button", "esb-pill");
      pill.type = "button";
      pill.title = I18N.t("widget.show");
      const icon = el("span", "esb-icon");
      const time = el("span", "esb-time");
      pill.append(icon, time, el("span", "esb-site", site.name));

      root.append(card, pill);
      ui = { root, art, quote, by, info, time, icon };

      pill.addEventListener("click", () => {
        if (root.classList.contains("esb-collapsed")) expand(true);
        else collapse();
      });
      closeBtn.addEventListener("click", collapse);
      lockBtn.addEventListener("click", () => {
        lockBtn.textContent = I18N.t("widget.locking");
        browser.runtime.sendMessage({ type: "lock", siteId: site.id }).catch(() => {});
      });

      if (mayPeek()) expand(false);
      peekTimer = setInterval(() => !pinned && mayPeek() && expand(false), PEEK_EVERY_MS);
    }
    if (!ui.root.isConnected) document.documentElement.append(ui.root);
    if (!ticker) ticker = setInterval(tick, 1000);
    tick();
  }

  function unmount() {
    clearInterval(ticker);
    clearInterval(peekTimer);
    clearTimeout(collapseTimer);
    ticker = peekTimer = collapseTimer = 0;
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
    ui.root.classList.add("esb-collapsed");
  }

  function tick() {
    if (!ui) return;
    const left = open ? open.until - Date.now() : 0;
    if (left <= 0) {
      ui.time.textContent = "0:00";
      enforce();
      return;
    }
    const text = SB.formatRemaining(left);
    ui.time.textContent = text;
    ui.icon.textContent = isFree() ? "🌙" : "⏳";
    ui.info.textContent = isFree()
      ? I18N.t("widget.free", { time: SB.formatClock(open.until), site: site.name })
      : I18N.t("widget.left", { time: text, site: site.name });
    ui.root.classList.toggle("esb-urgent", left <= 60 * 1000);
    if (!ui.root.isConnected && document.documentElement) document.documentElement.append(ui.root);
  }

  const WATCHED = ["unlocks", "freeUntil", "freeSkips", "settings"];
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && WATCHED.some((key) => key in changes)) sync();
  });

  // Check pages restored from the back/forward cache again.
  window.addEventListener("pageshow", (e) => e.persisted && sync());

  sync();
})();
