/*
 * End-to-end test in a real (headless) Firefox with the extension as a temporary add-on.
 * External sites go through a local proxy that serves a dummy page for every http URL.
 *
 *   pnpm install && pnpm test:browser            (takes about 4 minutes)
 *   FIREFOX=/path/to/firefox pnpm test:browser   (different Firefox)
 *
 * Screenshots of the main steps end up in web-ext-artifacts/browser-test/.
 * Starts with a fresh profile; none of this touches your normal Firefox.
 */
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const EXT = path.resolve(import.meta.dirname, "..");
const SHOTS = path.join(EXT, "web-ext-artifacts", "browser-test");
const UUID = "e2e00000-0000-4000-8000-000000000001";
const BASE = `moz-extension://${UUID}/src/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log("•", ...a);
fs.mkdirSync(SHOTS, { recursive: true });

const proxy = http.createServer((req, res) => {
  // A cookie like a login (SameSite=Lax like on real sites); /cookie-check says in the title whether it came back.
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "set-cookie": "esb=1; Path=/; SameSite=Lax" });
  const { pathname } = new URL(req.url);
  const name = `Dummy ${req.headers.host}${pathname}`;
  const cookie = /\besb=1\b/.test(req.headers.cookie || "") ? " (cookie)" : " (no cookie)";
  // Instagram only gives its own name as title, like the real one without login
  const title =
    req.headers.host === "www.instagram.com" ? "Instagram" : `${name} &amp; co${pathname === "/cookie-check" ? cookie : ""}`;
  res.end(`<!doctype html><html><head><title>${title}</title></head><body style="background:#fff"><h1>${name}</h1></body></html>`);
});
await new Promise((r) => proxy.listen(0, "127.0.0.1", r));
const PORT = proxy.address().port;

const browser = await puppeteer.launch({
  browser: "firefox",
  executablePath: process.env.FIREFOX || "/usr/bin/firefox",
  headless: true,
  env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" },
  defaultViewport: { width: 1100, height: 1000 },
  extraPrefsFirefox: {
    "extensions.webextensions.uuids": JSON.stringify({ "social-blocker@eppic.github.io": UUID }),
    "extensions.webextOptionalPermissionPrompts": false, // grant optional permissions without a dialog
    "network.proxy.type": 1,
    "network.proxy.http": "127.0.0.1",
    "network.proxy.http_port": PORT,
    "network.proxy.ssl": "127.0.0.1",
    "network.proxy.ssl_port": PORT,
    "dom.security.https_only_mode": false,
    "dom.security.https_first": false,
    "dom.security.https_first_schemeless": false,
    "network.stricttransportsecurity.preloadlist": false, // otherwise youtube.com & co. are forced to https
    "browser.fixup.fallback-to-https": false,
    "intl.regional_prefs.use_os_locales": false,
    "intl.locale.requested": "de-DE",
  },
});

let failures = 0;
async function step(name, fn) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (err) {
    failures++;
    console.log(`FAIL ${name}\n     ${err.stack.split("\n").slice(0, 3).join("\n     ")}`);
  }
}

try {
  const id = await browser.installExtension(EXT);
  log("Extension installed:", id);
  const page = await browser.newPage();
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
  const visibleStep = () =>
    page.evaluate(() => [...document.querySelectorAll(".step")].find((s) => !s.hidden)?.id).catch(() => null);
  // Only page.evaluate and mouse actions: element handles get lost when switching web <-> extension.
  const text = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent.trim() ?? null, sel);
  const prop = (sel, name) => page.evaluate((s, n) => document.querySelector(s)?.[n], sel, name);
  const widgetHas = (cls) => page.evaluate((c) => document.getElementById("esb-root")?.classList.contains(c) ?? null, cls);
  /** Real mouse click on the widget's X. */
  async function hideWidget() {
    const x = await center("#esb-root .esb-hide");
    await page.mouse.click(x.x, x.y);
    await sleep(500);
  }
  const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
  const clickText = (sel, label) =>
    page.evaluate((s, l) => [...document.querySelectorAll(s)].find((el) => el.textContent === l).click(), sel, label);
  const center = (sel) =>
    page.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      let r = el.getBoundingClientRect();
      // below the fold (long site list)? Only then scroll, so a running hold round doesn't move
      if (r.top < 0 || r.bottom > innerHeight) {
        el.scrollIntoView({ block: "center" });
        r = el.getBoundingClientRect();
      }
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, sel);
  async function waitFor(sel, ms = 6000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await page.evaluate((s) => Boolean(document.querySelector(s)), sel).catch(() => false)) return;
      await sleep(200);
    }
    throw new Error(`${sel} not found on ${await href()}`);
  }
  async function waitUntil(check, ms, what) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await check().catch(() => false)) return;
      await sleep(250);
    }
    throw new Error(`timed out after ${ms} ms: ${what}`);
  }
  const widgetBack = (ms) => waitUntil(async () => (await widgetHas("esb-hidden")) === false, ms, "widget back");
  // page.url() stays put on redirects to moz-extension pages → read location.href.
  const href = () => page.evaluate(() => location.href).catch(() => "");
  const go = async (url) => {
    await page.goto(url, { waitUntil: "load", timeout: 3000 }).catch(() => {});
    await sleep(700);
  };
  const state = async () => {
    if (!(await href()).startsWith(`moz-extension://${UUID}/`)) await go(`${BASE}options.html`);
    return page.evaluate(() => browser.runtime.sendMessage({ type: "getState" }));
  };

  /** Click "Yes", move the mouse into the box, click confirmations until done. */
  async function holdThrough(maxSeconds, { devSkip = false } = {}) {
    await click("#btn-yes");
    await sleep(300);
    const zone = await center("#hold-zone");
    await page.mouse.move(zone.x, zone.y);
    if (devSkip) {
      assert.match(await text("#hold-instructions"), /DEV: Tab/);
      await sleep(1000);
      await page.keyboard.press("Tab");
    }
    const end = Date.now() + maxSeconds * 1000;
    let prompts = 0;
    while (Date.now() < end) {
      const current = await visibleStep();
      if (current !== "step-hold") return { step: current, prompts };
      const prompt = await center(".prompt:not(.is-done)");
      if (prompt) {
        await page.mouse.click(prompt.x, prompt.y).catch(() => {});
        prompts++;
      }
      await sleep(250);
    }
    throw new Error(`holding not finished: ${await text("#status")}`);
  }

  async function setNumber(idName, value) {
    await page.evaluate(
      (id, v) => {
        const el = document.getElementById(id);
        el.value = String(v);
        el.dispatchEvent(new Event("change", { bubbles: true }));
      },
      idName,
      value
    );
    await sleep(300);
  }

  await step("Blocked site lands on the block page, with daily limit note and 50 s", async () => {
    await go("http://www.youtube.com/watch?v=abc");
    assert.ok((await href()).startsWith(`${BASE}blocked.html?site=youtube`), (await href()));
    assert.equal(await visibleStep(), "step-warning");
    // Default: Firefox language – the test Firefox is English
    assert.equal(await text("#question"), "Are you sure you want to watch YouTube?");
    assert.equal(await text("#gate"), "0 of 3 unlocks used today.");
    // Fresh navigation: the block page reads the destination's title itself
    await waitUntil(async () => (await text("#target-title")) === "Dummy www.youtube.com/watch & co", 6000, "page title");
    assert.equal(await page.evaluate(() => document.title), "🔒 Dummy www.youtube.com/watch & co");
    assert.equal(await text("#target-url"), "www.youtube.com/watch?v=abc");
    await shot("01-sperrseite-englisch");
  });

  await step("Switch the language to German in the settings, info tooltip", async () => {
    await go(`${BASE}options.html`);
    assert.equal(await text("h1"), "Settings");
    await page.evaluate(() => {
      const select = document.getElementById("language");
      select.value = "de";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await sleep(500);
    assert.equal(await text("h1"), "Einstellungen");
    assert.equal((await page.evaluate(() => browser.runtime.sendMessage({ type: "getState" }))).settings.language, "de");
    // info next to "Time per confirmation"
    await page.evaluate(() =>
      document.querySelector('[data-info="info.promptSeconds"] .info').scrollIntoView({ block: "center" })
    );
    await sleep(200);
    const info = await center('[data-info="info.promptSeconds"] .info');
    await page.mouse.move(info.x, info.y);
    await sleep(300);
    assert.equal(await prop("#tooltip", "hidden"), false);
    assert.match(await text("#tooltip"), /gelbe Buttons/);
    await page.screenshot({ path: path.join(SHOTS, "01b-tooltip.png") }); // viewport only, with the tooltip
    await page.mouse.move(5, 5);
    await go("http://www.youtube.com/");
    assert.equal(await text("#question"), "Bist du dir sicher, dass du YouTube schauen willst?");
    assert.equal(await text("#gate"), "Heute 0 von 3 Freischaltungen genutzt.");
  });

  await step("Settings: tightening applies right away, loosening stays marked", async () => {
    await go(`${BASE}options.html`);
    assert.match(await text("#protect-status"), /Geschützt\. .*\(30 s\)/);
    assert.equal(await prop("#holdSeconds", "value"), "50");
    await setNumber("holdSeconds", 60); // tightening works right away
    assert.equal((await state()).settings.holdSeconds, 60);
    assert.equal(await prop("#pending-bar", "hidden"), true);
    await setNumber("holdSeconds", 10);
    await setNumber("cooldownMinutes", 0);
    await page.evaluate(() => document.querySelector('#site-list [data-id="youtube"] input').click());
    await sleep(400);
    // visibly changed but not saved
    assert.equal(await prop("#holdSeconds", "value"), "10");
    assert.equal(await page.evaluate(() => document.getElementById("holdSeconds").classList.contains("changed")), true);
    assert.equal(await page.evaluate(() => document.querySelector('#site-list [data-id="youtube"] input').checked), false);
    assert.equal(await page.evaluate(() => document.querySelector('#site-list [data-id="youtube"]').classList.contains("changed")), true);
    assert.equal(await prop("#pending-bar", "hidden"), false);
    assert.equal((await text("#pending-text")).split("Sperre: ")[1], "kürzere Haltezeit, kürzere Abkühlzeit, YouTube nicht mehr gesperrt");
    assert.equal(await text("#btn-apply"), "Übernehmen – 30 s halten");
    assert.equal(await page.evaluate(() => scrollY), 0, "page must not jump");
    assert.equal((await page.evaluate(() => browser.runtime.sendMessage({ type: "getState" }))).settings.holdSeconds, 60);
    await shot("02-einstellungen-ausstehend");
  });

  await step("Apply via hold round (DEV: Tab jumps to 5 s), then unlocked for 5 minutes", async () => {
    await click("#btn-apply");
    await sleep(900);
    assert.ok((await href()).startsWith(`${BASE}blocked.html?mode=settings`), await href());
    assert.match(await text("#question"), /Einstellungen lockern/);
    assert.equal(await text("#gate"), "Wird übernommen: kürzere Haltezeit, kürzere Abkühlzeit, YouTube nicht mehr gesperrt.");
    assert.equal(await prop("#target", "hidden"), true);
    await shot("03-einstellungen-halte-runde");
    const t0 = Date.now();
    const result = await holdThrough(40, { devSkip: true });
    assert.equal(result.step, "step-done");
    assert.ok(Date.now() - t0 < 15000, `Tab didn't shorten it: ${Date.now() - t0} ms`);
    log(`Hold round with Tab done after ${Math.round((Date.now() - t0) / 1000)} s`);
    assert.equal(await text("#done-title"), "Änderungen übernommen.");
    await sleep(2200); // redirects after 1.5 s
    assert.ok((await href()).startsWith(`${BASE}options.html`), await href());
    await sleep(500);
    assert.match(await text("#protect-status"), /Entsperrt – noch 4:/);
    assert.equal(await prop("#pending-bar", "hidden"), true);
    let s = (await state()).settings;
    assert.deepEqual([s.holdSeconds, s.cooldownMinutes, s.disabledSites], [10, 0, ["linkedin", "youtube"]]);
    // turn YouTube back on (tightening)
    await page.evaluate(() => document.querySelector('#site-list [data-id="youtube"] input').click());
    await sleep(400);
    s = (await state()).settings;
    assert.deepEqual(s.disabledSites, ["linkedin"]); // LinkedIn starts turned off
  });

  await step("Free time for Reddit only, starting now – editor, 24 h / AM/PM", async () => {
    await go(`${BASE}options.html`);
    const pressedFormat = () => page.evaluate(() => document.querySelector('#time-format [aria-pressed="true"]')?.dataset.format);
    assert.equal(await pressedFormat(), "24h"); // German → 24 h
    assert.equal(await text("#free-status"), "Noch keine Freizeit eingestellt.");
    await click("#add-free");
    await sleep(300);
    assert.equal(await page.evaluate(() => document.querySelectorAll("#free-list .editing").length), 1);
    assert.equal(await prop("#add-free", "hidden"), true);
    // times on the 15-minute grid: from an hour ago until 90 minutes from now
    const grid = new Date();
    grid.setMinutes(Math.floor(grid.getMinutes() / 15) * 15, 0, 0);
    const hm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const from = hm(new Date(grid.getTime() - 60 * 60 * 1000));
    const to = hm(new Date(grid.getTime() + 90 * 60 * 1000));
    const labels = await page.evaluate(
      ([a, b]) => {
        const [start, end] = document.querySelectorAll("#free-list .editing select.time");
        start.value = a;
        start.dispatchEvent(new Event("change", { bubbles: true }));
        end.value = b;
        end.dispatchEvent(new Event("change", { bubbles: true }));
        const label = (value) => [...end.options].find((o) => o.value === value).textContent;
        return { start: start.value, end: end.value, midnight: label("00:00") };
      },
      [from, to]
    );
    assert.deepEqual([labels.start, labels.end], [from, to]);
    assert.equal(labels.midnight, "24:00");
    // switch to AM/PM: the editor keeps its draft, midnight is spelled out
    await click('#time-format [data-format="12h"]');
    await sleep(400);
    assert.equal(await pressedFormat(), "12h");
    assert.equal((await state()).settings.timeFormat, "12h");
    const ampm = await page.evaluate(() => {
      const [start, end] = document.querySelectorAll("#free-list .editing select.time");
      return { start: start.selectedOptions[0].textContent, midnight: [...end.options].find((o) => o.value === "00:00").textContent };
    });
    assert.match(ampm.start, /^\d{1,2}:\d\d (AM|PM)/);
    assert.equal(ampm.midnight, "12:00 AM (Mitternacht)");
    await page.evaluate(() => document.querySelector("#free-list .editing").scrollIntoView({ block: "center" }));
    await page.screenshot({ path: path.join(SHOTS, "04a-freizeit-editor-ampm.png") });
    await click('#time-format [data-format="24h"]');
    await sleep(400);
    assert.equal(await pressedFormat(), "24h");
    // only selected sites: nothing picked yet → "Done" is disabled
    await page.evaluate(() => document.querySelector('#free-list .editing input[type=radio][value="some"]').click());
    await sleep(200);
    const doneButton = "#free-list .editing .free-buttons .btn:last-child";
    assert.equal(await prop(doneButton, "disabled"), true);
    assert.equal(await text("#free-list .editing .free-warn"), "Wähl mindestens eine Seite.");
    await clickText("#free-list .editing .free-sites .day", "Reddit");
    await sleep(200);
    assert.equal(await prop(doneButton, "disabled"), false);
    assert.equal(await text(doneButton), "Hinzufügen");
    await click(doneButton);
    await sleep(600);
    const s = (await state()).settings;
    assert.deepEqual(s.freeTimes.map((w) => [w.from, w.to, w.sites]), [[from, to, ["reddit"]]]);
    assert.equal(await page.evaluate(() => document.querySelectorAll("#free-list .editing").length), 0);
    assert.equal(await text("#free-list .free-item .free-for"), "Reddit");
    assert.match(await text("#free-list .free-item .free-when"), /^Täglich \d\d:\d\d – /);
    assert.match(await text("#free-status"), /^🌙 Gerade läuft Freizeit für Reddit bis \d\d:\d\d\.$/);
    assert.equal(await prop("#free-week", "hidden"), false);
    assert.ok(await page.evaluate(() => document.querySelectorAll("#free-week .seg.some").length >= 7));
    // Edit + Cancel changes nothing
    await click("#free-list .free-item .edit");
    await sleep(300);
    await clickText("#free-list .editing .preset", "Mo–Fr");
    await clickText("#free-list .editing .free-actions .btn", "Abbrechen");
    await sleep(400);
    assert.deepEqual((await state()).settings.freeTimes[0].days, [0, 1, 2, 3, 4, 5, 6]);
    await go(`${BASE}options.html`);
    await shot("04-einstellungen-freizeit");
  });

  await step("Reddit is open during free time, widget hidden (not in the last 5 minutes yet)", async () => {
    await go("http://www.reddit.com/r/de");
    assert.ok((await href()).startsWith("http://www.reddit.com/"), (await href()));
    await waitFor("#esb-root");
    assert.equal(await widgetHas("esb-hidden"), true);
    assert.equal(await widgetHas("esb-collapsed"), true);
    assert.equal(await text("#esb-root .esb-icon"), "🌙");
    await shot("05-reddit-freizeit");
    // YouTube stays blocked
    await go("http://www.youtube.com/");
    assert.ok((await href()).startsWith(`${BASE}blocked.html?site=youtube`), (await href()));
  });

  await step("Tightening without unlocking: daily limit 2, increasing hold time +15 s", async () => {
    await go(`${BASE}options.html`);
    await click("#btn-lock-settings");
    await sleep(300);
    assert.match(await text("#protect-status"), /Geschützt/);
    await setNumber("dailyLimit", 2);
    await click("#escalate");
    await sleep(300);
    await setNumber("escalateSeconds", 15);
    const s = (await state()).settings;
    assert.deepEqual([s.dailyLimit, s.escalate, s.escalateSeconds], [2, true, 15]);
    // and loosening is blocked again
    await setNumber("dailyLimit", 5);
    assert.equal((await page.evaluate(() => browser.runtime.sendMessage({ type: "getState" }))).settings.dailyLimit, 2);
    assert.equal((await text("#pending-text")).split("Sperre: ")[1], "höheres Tageslimit");
    await click("#btn-discard");
    await sleep(300);
    assert.equal(await prop("#dailyLimit", "value"), "2");
  });

  await step("Unlock YouTube (10 s), widget opens, X hides it, increasing hold time is 25 s afterwards", async () => {
    await go("http://www.youtube.com/");
    assert.equal(await text("#gate"), "Heute 0 von 2 Freischaltungen genutzt.");
    const result = await holdThrough(30);
    assert.equal(result.step, "step-done");
    assert.match(await text("#done-lead"), /Heute noch 1 Freischaltung übrig/);
    await sleep(4200);
    assert.ok((await href()).startsWith("http://www.youtube.com/"), (await href()));
    await waitFor("#esb-root");
    assert.equal(await page.evaluate(() => document.getElementById("esb-root").classList.contains("esb-collapsed")), false);
    assert.equal(await text("#esb-root .esb-icon"), "⏳");
    assert.equal(await widgetHas("esb-hidden"), false);
    await shot("06-youtube-offen-widget");
    // the X hides the widget, also after reloading the page
    await hideWidget();
    assert.equal(await widgetHas("esb-hidden"), true);
    await go("http://www.youtube.com/");
    await waitFor("#esb-root");
    assert.equal(await widgetHas("esb-hidden"), true);
    assert.equal(await widgetHas("esb-collapsed"), true);
    const g = (await state()).gates.youtube;
    assert.deepEqual([g.count, g.remaining, g.holdSeconds], [1, 1, 25]);
  });

  await step("Card every 10 s brings the hidden widget back, middle click hides it too", async () => {
    await go(`${BASE}options.html`);
    assert.equal(await prop("#peekSeconds", "value"), "240");
    await setNumber("peekSeconds", 10);
    assert.equal((await state()).settings.peekSeconds, 10);
    // hidden in the previous step → back with the card 10 s after hiding, page loads don't matter
    await go("http://www.youtube.com/");
    await waitFor("#esb-root");
    await widgetBack(12000);
    assert.equal(await widgetHas("esb-collapsed"), false);
    // hide again on the same page: stays away for a while, then comes back with the card
    await hideWidget();
    assert.equal(await widgetHas("esb-hidden"), true);
    await sleep(6000);
    assert.equal(await widgetHas("esb-hidden"), true);
    await widgetBack(7000);
    assert.equal(await widgetHas("esb-collapsed"), false);
    await shot("06b-youtube-widget-zurueck");
    // a middle click on the widget hides it just like the X
    const pill = await center("#esb-root .esb-time");
    await page.mouse.click(pill.x, pill.y, { button: "middle" });
    await sleep(500);
    assert.equal(await widgetHas("esb-hidden"), true);
  });

  await step("Auto-open motivation off: the hidden widget stays away", async () => {
    await go(`${BASE}options.html`);
    await click("#peekMotivation");
    await sleep(300);
    assert.equal((await state()).settings.peekMotivation, false);
    assert.equal(await prop("#peekSeconds", "disabled"), true);
    await go("http://www.youtube.com/");
    await waitFor("#esb-root");
    await sleep(11000); // longer than the 10 s interval
    assert.equal(await widgetHas("esb-hidden"), true);
    assert.equal(await widgetHas("esb-collapsed"), true);
  });

  await step("Lock now → second unlock with 25 s → daily limit reached", async () => {
    await go("http://www.youtube.com/");
    await waitFor("#esb-root .esb-lock");
    await click("#esb-root .esb-lock");
    await sleep(1200);
    assert.ok((await href()).startsWith(`${BASE}blocked.html?site=youtube`), (await href()));
    // Open tab sent back: the background passes on the tab's title
    assert.match(await href(), /&title=Dummy\+www\.youtube\.com%2F\+%26\+co$/);
    assert.equal(await page.evaluate(() => document.title), "🔒 Dummy www.youtube.com/ & co");
    assert.match(await text("#gate"), /Heute 1 von 2 Freischaltungen genutzt\. Haltezeit diesmal: 25 Sekunden\./);
    const t0 = Date.now();
    const result = await holdThrough(60);
    assert.equal(result.step, "step-done");
    assert.ok(Date.now() - t0 >= 24000, `too fast: ${Date.now() - t0} ms`);
    assert.match(await text("#done-lead"), /letzte Freischaltung für heute/);
    await sleep(4200);
    await waitFor("#esb-root .esb-lock");
    assert.equal(await widgetHas("esb-hidden"), false, "a new unlock shows the widget again");
    await click("#esb-root .esb-lock");
    await sleep(1200);
    assert.ok((await href()).startsWith(`${BASE}blocked.html?site=youtube`), (await href()));
    // Open tab sent back: the background passes on the tab's title
    assert.match(await href(), /&title=Dummy\+www\.youtube\.com%2F\+%26\+co$/);
    assert.equal(await page.evaluate(() => document.title), "🔒 Dummy www.youtube.com/ & co");
    assert.match(await text("#gate"), /Tageslimit erreicht/);
    assert.equal(await prop("#btn-yes", "hidden"), true);
    await shot("07-tageslimit");
  });

  await step("Cooldown: Instagram pauses after unlocking and locking", async () => {
    await go(`${BASE}options.html`);
    await setNumber("cooldownMinutes", 5); // tightening works without unlocking
    await go("http://www.instagram.com/");
    const result = await holdThrough(30);
    assert.equal(result.step, "step-done");
    await sleep(4200);
    await waitFor("#esb-root .esb-lock");
    await click("#esb-root .esb-lock");
    await sleep(1500);
    assert.ok((await href()).startsWith(`${BASE}blocked.html?site=instagram`), (await href()));
    assert.match(await text("#gate"), /Pause\./);
    assert.equal(await prop("#btn-yes", "disabled"), true);
    assert.match(await text("#btn-yes"), /Pause – noch 4:5\d/);
    await shot("08-abkuehlzeit");
  });

  await step("Add a custom site: vimeo.com gets blocked (open tabs too)", async () => {
    const other = await browser.newPage();
    await other.goto("http://vimeo.com/123", { timeout: 3000 }).catch(() => {});
    await go(`${BASE}options.html`);
    await page.evaluate(() => {
      document.getElementById("site-domains").value = "https://www.Vimeo.com/channels";
      document.getElementById("site-name").value = "Vimeo";
    });
    // permissions.request needs a real click (user gesture), not el.click()
    const submit = await center("#add-site button[type=submit]");
    await page.mouse.click(submit.x, submit.y);
    await sleep(1500);
    const s = (await state()).settings;
    assert.deepEqual(s.customSites, [{ id: "c-vimeo-com", name: "Vimeo", domains: ["vimeo.com"] }]);
    await sleep(500);
    assert.ok((await other.evaluate(() => location.href)).startsWith(`${BASE}blocked.html?site=c-vimeo-com`), `open tab: ${(await other.evaluate(() => location.href))}`);
    await other.close();
    await go("http://player.vimeo.com/video/1");
    assert.ok((await href()).startsWith(`${BASE}blocked.html?site=c-vimeo-com`), (await href()));
    assert.match(await text("#question"), /auf Vimeo gehen/);
    await shot("09-vimeo-gesperrt");
    // removing loosens → protected
    await go(`${BASE}options.html`);
    await click('#site-list [data-id="c-vimeo-com"] .danger');
    await sleep(500);
    assert.equal((await text("#pending-text")).split("Sperre: ")[1], "Vimeo nicht mehr gesperrt");
    assert.equal((await page.evaluate(() => browser.runtime.sendMessage({ type: "getState" }))).settings.customSites.length, 1);
    await click("#btn-discard");
    await sleep(300);
    assert.equal(await prop("#pending-bar", "hidden"), true);
    assert.ok(await page.evaluate(() => Boolean(document.querySelector('#site-list [data-id="c-vimeo-com"]'))));
  });

  await step("Popup shows limit, break and free time", async () => {
    await go(`${BASE}popup.html`);
    await sleep(500);
    const rows = await page.evaluate(() =>
      [...document.querySelectorAll("#sites li")].map((li) => li.textContent.replace(/\s+/g, " ").trim())
    );
    log(rows.join(" | "));
    assert.ok(rows.some((r) => r.startsWith("YouTube") && r.includes("Tageslimit erreicht")));
    assert.ok(rows.some((r) => r.startsWith("Instagram") && /Pause · noch 4:/.test(r)));
    assert.ok(rows.some((r) => r.startsWith("Reddit") && r.includes("Freizeit")));
    assert.ok(rows.some((r) => r.startsWith("Twitter") && r.includes("noch 2× heute")));
    await shot("10-popup");
    const links = () => page.evaluate(() => [...document.querySelectorAll(".links a")].map((a) => [a.textContent, a.href]));
    const expected = [
      ["Installationsseite", "https://eppic.github.io/social-blocker/"],
      ["GitHub", "https://github.com/eppic/social-blocker"],
    ];
    assert.deepEqual(await links(), expected);
    await go(`${BASE}options.html`);
    assert.deepEqual(await links(), expected);
    assert.equal(await page.evaluate(() => document.querySelector(".sub a").href), "https://eppic.github.io/social-blocker/");
  });

  await step("Advanced: page title from the URL, page titles with cookies", async () => {
    // Instagram only gives its name as title → the block page adds what the URL says
    await go("http://www.instagram.com/some_profile/");
    assert.ok((await href()).startsWith(`${BASE}blocked.html?site=instagram`), await href());
    await waitUntil(async () => (await text("#target-title")) === "some profile · Instagram", 6000, "title from the URL");
    assert.equal(await page.evaluate(() => document.title), "🔒 some profile · Instagram");
    await shot("10b-titel-aus-url");
    // Without cookies by default, although YouTube has set one since the unlock
    await go("http://www.youtube.com/cookie-check?a");
    await waitUntil(
      async () => (await text("#target-title")) === "Dummy www.youtube.com/cookie-check & co (no cookie)",
      6000,
      "title without cookie"
    );
    await go(`${BASE}options.html`);
    await click("#titleFromUrl");
    await click("#titleCookies");
    await sleep(500);
    const s = (await state()).settings;
    assert.equal(s.titleFromUrl, false);
    assert.equal(s.titleCookies, true);
    await go("http://www.instagram.com/some_profile/");
    await waitUntil(async () => (await text("#target-title")) === "Instagram", 6000, "title as the site gives it");
    await go("http://www.youtube.com/cookie-check?b");
    await waitUntil(
      async () => (await text("#target-title")) === "Dummy www.youtube.com/cookie-check & co (cookie)",
      6000,
      "title with cookie"
    ).catch(async (err) => {
      throw new Error(`${err.message}, got: ${await text("#target-title")}`);
    });
  });

  await step("Last 5 minutes of free time: Reddit widget shows up, X hides it", async () => {
    await go(`${BASE}options.html`);
    const now = new Date();
    const hm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const to = hm(new Date(now.getTime() + 3 * 60 * 1000)); // shorter free time = tightening, no hold round
    // not on the 15-minute grid of the editor → save directly as the settings page would
    await page.evaluate(async (b) => {
      const { settings } = await browser.runtime.sendMessage({ type: "getState" });
      settings.freeTimes[0].to = b;
      await browser.runtime.sendMessage({ type: "saveSettings", settings });
    }, to);
    await sleep(500);
    assert.equal((await state()).settings.freeTimes[0].to, to);
    await go("http://www.reddit.com/r/de");
    await waitFor("#esb-root");
    assert.equal(await widgetHas("esb-hidden"), false);
    assert.equal(await widgetHas("esb-collapsed"), true);
    assert.equal(await text("#esb-root .esb-icon"), "🌙");
    await page.screenshot({ path: path.join(SHOTS, "12-reddit-freizeit-ende.png") });
    await hideWidget();
    assert.equal(await widgetHas("esb-hidden"), true);
    await go("http://www.reddit.com/r/de");
    await waitFor("#esb-root");
    assert.equal(await widgetHas("esb-hidden"), true);
  });

  await go(`${BASE}options.html`);
  await shot("11-einstellungen-ende");
} finally {
  await browser.close();
  proxy.close();
}
console.log(failures ? `\n${failures} step(s) failed` : "\nAll browser steps passed");
process.exit(failures ? 1 : 0);
