/* Fast logic tests without a browser: `node tests/run.js` */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
require(path.join(root, "src/i18n.js"));
require(path.join(root, "src/common.js"));
require(path.join(root, "src/motivation.js"));
const { SB, Motivation, I18N } = globalThis;
I18N.setLang("de"); // most tests check German texts

const vm = require("node:vm");

const plain = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x))); // make objects from the VM context comparable
const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

test("Manifest patterns match the site list", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
  const patterns = [...SB.DEFAULT_PATTERNS].sort();
  const hostPermissions = manifest.permissions.filter((p) => p.includes("://")).sort();
  assert.deepEqual(hostPermissions, patterns);
  assert.deepEqual([...manifest.content_scripts[0].matches].sort(), patterns);
  // Custom sites: access is only requested when adding them
  assert.deepEqual(manifest.optional_permissions, ["*://*/*"]);
  assert.ok(fs.existsSync(path.join(root, manifest.options_ui.page)));
  // Content scripts in the manifest and the dynamically registered ones for custom sites use the same files
  const bg = fs.readFileSync(path.join(root, "src/background.js"), "utf8");
  for (const file of [...manifest.content_scripts[0].js, ...manifest.content_scripts[0].css])
    assert.ok(bg.includes(`{ file: "${file}" }`), `${file} fehlt in CONTENT_FILES`);
  // Self-hosted updates: must be HTTPS and match where scripts/release.mjs puts the files
  assert.match(manifest.browser_specific_settings.gecko.update_url, /^https:\/\/.+\/updates\.json$/);
});

test("Sites are recognized correctly", () => {
  const cases = {
    "https://www.youtube.com/watch?v=abc": "youtube",
    "https://m.youtube.com/": "youtube",
    "https://youtube.com/shorts/x": "youtube",
    "https://youtu.be/abc": "youtube",
    "https://old.reddit.com/r/de": "reddit",
    "https://www.reddit.com/": "reddit",
    "https://redd.it/abc": "reddit",
    "https://x.com/home": "twitter",
    "https://mobile.twitter.com/": "twitter",
    "https://www.instagram.com/reels/": "instagram",
    "https://www.youtube.com./": "youtube",
    "https://m.facebook.com/": "facebook",
    "https://fb.watch/abc": "facebook",
    "https://vm.tiktok.com/abc": "tiktok",
    "https://www.threads.net/@x": "threads",
    "https://www.threads.com/": "threads",
    "https://bsky.app/profile/x": "bluesky",
    "https://de.linkedin.com/in/x": "linkedin",
    "https://www.pinterest.de/pin/1": "pinterest",
    "https://www.pinterest.co.uk/": "pinterest",
    "https://pin.it/abc": "pinterest",
    "https://x.tumblr.com/": "tumblr",
    "https://9gag.com/hot": "ninegag",
    "https://m.twitch.tv/x": "twitch",
    "https://kick.com/x": "kick",
  };
  for (const [url, id] of Object.entries(cases)) assert.equal(SB.siteForUrl(url)?.id, id, url);

  const none = [
    "https://notyoutube.com/",
    "https://example.com/?u=youtube.com",
    "https://youtube.com.evil.example/",
    "https://xx.com/",
    "javascript:alert(1)//youtube.com",
    "moz-extension://abc/youtube.com",
    "kein url",
    "",
  ];
  for (const url of none) assert.equal(SB.siteForUrl(url), null, url);
});

test("Confirmation times are random, never overlap and end before the hold time is over", () => {
  const configs = [
    SB.DEFAULT_SETTINGS,
    { ...SB.DEFAULT_SETTINGS, holdSeconds: 60 },
    { ...SB.DEFAULT_SETTINGS, holdSeconds: 10 },
    { ...SB.DEFAULT_SETTINGS, holdSeconds: 20, promptSeconds: 2, minPrompts: 0, maxPrompts: 10 },
    { ...SB.DEFAULT_SETTINGS, holdSeconds: 15, promptSeconds: 30 },
    { ...SB.DEFAULT_SETTINGS, holdSeconds: 600, promptSeconds: 30, minPrompts: 10, maxPrompts: 10 },
  ];
  for (const config of configs) {
    const { holdSeconds, promptSeconds, minPrompts, maxPrompts } = config;
    const counts = new Set();
    for (let run = 0; run < 5000; run++) {
      const s = SB.makePromptSchedule(config);
      counts.add(s.length);
      assert.ok(s.length <= maxPrompts, `count ${s.length}`);
      s.forEach((t, i) => {
        assert.ok(t >= 3000, `too early: ${t}`);
        assert.ok(t + promptSeconds * 1000 <= holdSeconds * 1000, `window runs past the end: ${t}`);
        if (i) assert.ok(t - s[i - 1] > promptSeconds * 1000, `overlap: ${s[i - 1]} → ${t}`);
      });
    }
    // edge cases of the random generator
    for (const r of [() => 0, () => 0.999999]) SB.makePromptSchedule(config, r);
    if (config === SB.DEFAULT_SETTINGS) assert.equal(counts.size, maxPrompts - minPrompts + 1, "not all counts occur");
  }
  assert.equal(SB.DEFAULT_SETTINGS.holdSeconds, 50);
  assert.equal(SB.makePromptSchedule({ ...SB.DEFAULT_SETTINGS, holdSeconds: 10 }, () => 0.999).length, 1);
  assert.equal(SB.makePromptSchedule({ ...SB.DEFAULT_SETTINGS, holdSeconds: 15, promptSeconds: 30 }).length, 0);
});

test("Remaining time is formatted", () => {
  assert.equal(SB.formatRemaining(15 * 60 * 1000), "15:00");
  assert.equal(SB.formatRemaining(61_000), "1:01");
  assert.equal(SB.formatRemaining(400), "0:01");
  assert.equal(SB.formatRemaining(-5), "0:00");
  assert.equal(SB.formatRemaining(2 * 3600 * 1000 + 5 * 60 * 1000 + 7000), "2:05:07");
});

test("Page titles for the block page: trimmed, the bare URL doesn't count", () => {
  const url = "https://www.youtube.com/watch?v=jNQXAC9IVRw";
  assert.equal(SB.pageTitle("  me at the zoo -\n YouTube ", url), "me at the zoo - YouTube");
  assert.equal(SB.pageTitle(url, url), "");
  assert.equal(SB.pageTitle("www.youtube.com/watch?v=jNQXAC9IVRw", url), "");
  assert.equal(SB.pageTitle("", url), "");
  assert.equal(SB.pageTitle(undefined, url), "");
  assert.equal(SB.pageTitle("x".repeat(500), url).length, 300);
});

test("Page title from the URL only when the title is just the domain name", () => {
  const post = "https://www.reddit.com/r/firefox/comments/1hbx9yq/firefox_146_is_out/";
  assert.equal(SB.titleFromUrl("Reddit", post), "firefox 146 is out · Reddit");
  assert.equal(SB.titleFromUrl("Reddit", "https://www.reddit.com/r/firefox/"), "firefox · Reddit");
  assert.equal(SB.titleFromUrl("Instagram", "https://www.instagram.com/mozilla/"), "mozilla · Instagram");
  assert.equal(SB.titleFromUrl("TikTok", "https://www.tiktok.com/@x/video/123-cute-cat-video"), "123 cute cat video · TikTok");
  assert.equal(SB.titleFromUrl("Reddit", "https://www.reddit.com/r/Fire%C3%BCfox_Ä-und-Ö/"), "Fireüfox Ä und Ö · Reddit");
  // Nothing readable in the URL: IDs, mixed case, single letters, UUIDs
  assert.equal(SB.titleFromUrl("Instagram", "https://www.instagram.com/p/DDTxQjNsJcv/"), "Instagram");
  assert.equal(SB.titleFromUrl("Instagram", "https://www.instagram.com/"), "Instagram");
  assert.equal(SB.titleFromUrl("X", "https://x.com/i/550e8400-e29b-41d4-a716-446655440000"), "X");
  // Real titles stay as they are
  assert.equal(SB.titleFromUrl("Me at the zoo - YouTube", "https://www.youtube.com/watch?v=x"), "Me at the zoo - YouTube");
  assert.equal(SB.titleFromUrl("Welcome to Reddit", post), "Welcome to Reddit");
  assert.equal(SB.titleFromUrl("Reddit", "not a url"), "Reddit");
  // Settings: on and off by default, booleans only
  const d = SB.normalizeSettings({});
  assert.equal(d.titleFromUrl, true);
  assert.equal(d.titleCookies, false);
  const s = SB.normalizeSettings({ titleFromUrl: false, titleCookies: "yes" });
  assert.equal(s.titleFromUrl, false);
  assert.equal(s.titleCookies, false);
  assert.deepEqual(SB.looseningReasons(d, { ...d, titleFromUrl: false, titleCookies: true }), []);
});

test("Widget: free time only in the last 5 minutes, hidden until the card comes back or the last 5 minutes", () => {
  const MIN = 60 * 1000;
  const until = 100 * MIN;
  const unlock = { until, reason: "unlock" };
  const free = { until, reason: "free" };
  const peek = 4 * MIN;
  const visible = (open, hiddenAt, peekMs, now) => SB.widgetVisible(open, hiddenAt, peekMs, now);
  assert.equal(SB.WIDGET_FINAL_MINUTES, 5);
  assert.equal(SB.DEFAULT_SETTINGS.peekSeconds, 240);
  // unlock: always visible unless hidden
  assert.equal(visible(unlock, 0, 0, 10 * MIN), true);
  assert.equal(visible(unlock, 0, peek, 99 * MIN), true);
  // free time: only in the last 5 minutes
  assert.equal(visible(free, 0, 0, 10 * MIN), false);
  assert.equal(visible(free, 0, 0, 95 * MIN - 1), false);
  assert.equal(visible(free, 0, 0, 95 * MIN), true);
  // hidden before the last 5 minutes, without the card: back once they begin
  for (const open of [unlock, free]) {
    assert.equal(visible(open, 20 * MIN, 0, 30 * MIN), false, open.reason);
    assert.equal(visible(open, 20 * MIN, 0, 95 * MIN - 1), false, open.reason);
    assert.equal(visible(open, 20 * MIN, 0, 95 * MIN), true, open.reason);
    // hidden during the last 5 minutes: stays hidden
    assert.equal(visible(open, 96 * MIN, 0, 96 * MIN), false, open.reason);
    assert.equal(visible(open, 96 * MIN, 0, 99 * MIN), false, open.reason);
  }
  // with the card: back `peek` after hiding, also within the last 5 minutes
  assert.equal(visible(unlock, 20 * MIN, peek, 24 * MIN - 1), false);
  assert.equal(visible(unlock, 20 * MIN, peek, 24 * MIN), true);
  assert.equal(visible(unlock, 95 * MIN, peek, 98 * MIN), false);
  assert.equal(visible(unlock, 95 * MIN, peek, 99 * MIN), true);
  // never a card during free time
  assert.equal(visible(free, 96 * MIN, peek, 99 * MIN + 59999), false);
  // unlock shorter than 5 minutes: hiding sticks right away
  assert.equal(visible({ until: 3 * MIN, reason: "unlock" }, 1 * MIN, 0, 2 * MIN), false);
});

test("Domains are parsed from input and validated", () => {
  const ok = {
    "tiktok.com": "tiktok.com",
    "  https://www.TikTok.com/foryou ": "tiktok.com",
    "WWW.Twitch.tv": "twitch.tv",
    "news.ycombinator.com/item?id=1": "news.ycombinator.com",
    "bücher.de": "xn--bcher-kva.de",
    "9gag.com.": "9gag.com",
  };
  for (const [input, domain] of Object.entries(ok)) assert.equal(SB.normalizeDomain(input), domain, input);
  for (const bad of ["", "com", "localhost", "192.168.0.1", "-bad.com", "a..b", "ftp://x.com", "javascript:alert(1)", "*.x.com"])
    assert.equal(SB.normalizeDomain(bad), null, bad);

  assert.deepEqual(plain(SB.parseDomains("tiktok.com, www.tiktok.com vm.tiktok.com")), { error: "vm.tiktok.com gehört schon zu tiktok.com. Eine der beiden reicht." });
  assert.deepEqual(plain(SB.parseDomains("vimeo.com; vimeocdn.com", SB.DEFAULT_SITES)), { domains: ["vimeo.com", "vimeocdn.com"] });
  assert.match(SB.parseDomains("vm.tiktok.com", SB.DEFAULT_SITES).error, /TikTok/);
  assert.match(SB.parseDomains("music.youtube.com", SB.DEFAULT_SITES).error, /YouTube/);
  assert.match(SB.parseDomains("x.com", SB.DEFAULT_SITES).error, /Twitter/);
  assert.match(SB.parseDomains(" ", SB.DEFAULT_SITES).error, /Domain/);
});

test("Default sites added in an update: LinkedIn starts off, custom sites carry over", () => {
  assert.deepEqual(plain(SB.DEFAULT_SETTINGS.disabledSites), ["linkedin"]);
  assert.deepEqual(plain(SB.normalizeSettings({}).disabledSites), ["linkedin"]);
  // Settings from 1.2.x (no knownSites): LinkedIn is new and starts off, the others are on
  const old = SB.normalizeSettings({ disabledSites: ["reddit"] });
  assert.deepEqual(plain(old.disabledSites), ["reddit", "linkedin"]);
  assert.deepEqual(plain(old.knownSites), plain(SB.DEFAULT_IDS));
  // Turned on once, LinkedIn stays on
  assert.deepEqual(plain(SB.normalizeSettings({ ...plain(old), disabledSites: [] }).disabledSites), []);
  // Custom sites that are now default sites: replaced, on/off state and free times go to the default site
  const migrated = SB.normalizeSettings({
    customSites: [
      { name: "TikTok", domains: ["tiktok.com", "tiktokv.com"] },
      { name: "LinkedIn", domains: ["linkedin.com"] },
      { name: "Vimeo", domains: ["vimeo.com"] },
    ],
    disabledSites: ["c-tiktok-com"],
    freeTimes: [{ from: "20:00", to: "21:00", days: [1], sites: ["c-tiktok-com", "c-linkedin-com", "c-vimeo-com"] }],
  });
  assert.deepEqual(plain(migrated.customSites), [{ id: "c-vimeo-com", name: "Vimeo", domains: ["vimeo.com"] }]);
  assert.deepEqual(plain(migrated.disabledSites), ["tiktok"]); // LinkedIn was blocked as a custom site: stays on
  assert.deepEqual(plain(migrated.freeTimes[0].sites), ["tiktok", "linkedin", "c-vimeo-com"]);
  assert.deepEqual(plain(SB.normalizeSettings(plain(migrated))), plain(migrated));
  // After the update a custom site can no longer overlap a default site
  const known = SB.normalizeSettings({ knownSites: [...SB.DEFAULT_IDS], customSites: [{ domains: ["twitch.tv"] }] });
  assert.deepEqual(plain(known.customSites), []);
});

test("Settings are validated and repaired", () => {
  assert.deepEqual(plain(SB.normalizeSettings(undefined)), plain(SB.DEFAULT_SETTINGS));
  const s = SB.normalizeSettings({
    holdSeconds: "5000",
    unlockMinutes: 0,
    promptSeconds: "abc",
    minPrompts: 4,
    maxPrompts: 1,
    peekMotivation: false,
    customSites: [
      { name: "Vimeo", domains: ["https://www.vimeo.com/"] },
      { name: "Doppelt", domains: ["vimeo.com"] },
      { name: "Überschneidung", domains: ["m.youtube.com"] },
      { name: "", domains: ["mastodon.social"] },
      { domains: "kein-array.com" },
      null,
    ],
    disabledSites: ["youtube", "youtube", "c-mastodon-social", "gibtsnicht"],
    freeTimes: [
      { from: "20:00", to: "23:30", days: [1, 1, 5, 9, "2"] },
      { from: "25:00", to: "01:00", days: [1] },
      { from: "22:00", to: "06:00", days: [] },
    ],
  });
  assert.equal(s.holdSeconds, 600);
  assert.equal(s.unlockMinutes, 1);
  assert.equal(s.promptSeconds, 5);
  assert.equal(s.minPrompts, 4);
  assert.equal(s.maxPrompts, 4);
  assert.equal(s.peekMotivation, false);
  assert.deepEqual(plain(s.customSites), [
    { id: "c-vimeo-com", name: "Vimeo", domains: ["vimeo.com"] },
    { id: "c-mastodon-social", name: "mastodon.social", domains: ["mastodon.social"] },
  ]);
  assert.deepEqual(plain(s.disabledSites), ["youtube", "c-mastodon-social", "linkedin"]); // LinkedIn starts turned off
  assert.deepEqual(plain(s.freeTimes), [
    { from: "20:00", to: "23:30", days: [1, 5], sites: null },
    { from: "22:00", to: "06:00", days: [], sites: null },
  ]);
  const all = SB.allSites(s);
  assert.deepEqual(all.map((x) => x.id), [...SB.DEFAULT_IDS, "c-vimeo-com", "c-mastodon-social"]);
  assert.deepEqual(
    SB.enabledSites(s).map((x) => x.id),
    [...SB.DEFAULT_IDS.filter((id) => id !== "youtube" && id !== "linkedin"), "c-vimeo-com"]
  );
  const vimeo = SB.siteForUrl("https://player.vimeo.com/abc", all);
  assert.equal(vimeo.id, "c-vimeo-com");
  assert.deepEqual([...vimeo.patterns], ["*://*.vimeo.com/*"]);
  assert.equal(vimeo.home, "https://vimeo.com/");
  assert.ok(vimeo.activity.en.includes("{name}"));
  // stored settings stay the same when validated again
  assert.deepEqual(plain(SB.normalizeSettings(plain(s))), plain(s));
});

test("Free time: periods, past midnight, whole day, weekdays", () => {
  const at = (d, h, m = 0) => new Date(2026, 0, d, h, m).getTime(); // 2026-01-05 is a Monday
  const evening = [{ from: "20:00", to: "23:00", days: [1, 2, 3, 4, 5] }];
  assert.equal(SB.freeUntil(evening, at(5, 19, 59)), 0);
  assert.equal(SB.freeUntil(evening, at(5, 20)), at(5, 23));
  assert.equal(SB.freeUntil(evening, at(5, 23)), 0);
  assert.equal(SB.nextFreeStart(evening, at(5, 21)), at(6, 20));
  assert.equal(SB.nextFreeStart(evening, at(9, 23)), at(12, 20)); // late Friday → Monday
  assert.equal(SB.freeUntil(evening, at(10, 21)), 0); // not on Saturday

  const night = [{ from: "22:00", to: "06:00", days: [5] }]; // Friday night until early Saturday
  assert.equal(SB.freeUntil(night, at(9, 23)), at(10, 6));
  assert.equal(SB.freeUntil(night, at(10, 5, 59)), at(10, 6));
  assert.equal(SB.freeUntil(night, at(10, 22)), 0);

  const weekend = [{ from: "00:00", to: "00:00", days: [0, 6] }]; // Sat + Sun all day, adjacent to each other
  assert.equal(SB.freeUntil(weekend, at(10, 12)), at(12, 0));
  assert.equal(SB.freeUntil(weekend, at(9, 23, 59)), 0);
  assert.equal(SB.nextFreeStart(weekend, at(9, 12)), at(10, 0));

  const chained = [
    { from: "18:00", to: "20:00", days: [1] },
    { from: "20:00", to: "21:00", days: [1] },
  ];
  assert.equal(SB.freeUntil(chained, at(5, 19)), at(5, 21));
  assert.equal(SB.nextFreeStart([], at(5, 12)), 0);
  assert.equal(SB.nextFreeStart([{ from: "10:00", to: "11:00", days: [] }], at(5, 12)), 0);

  assert.equal(SB.formatClock(at(5, 22), at(5, 21)), "22:00");
  assert.equal(SB.formatClock(at(6, 6, 5), at(5, 21)), "morgen 06:05");
  assert.equal(SB.formatClock(at(10, 10), at(5, 21)), "Sa 10:00");
});

test("Clock times: 24 h or AM/PM, midnight as the end of the day", () => {
  const at = (d, h, m = 0) => new Date(2026, 0, d, h, m).getTime(); // 2026-01-05 is a Monday
  assert.equal(SB.DEFAULT_SETTINGS.timeFormat, "auto");
  assert.deepEqual([...SB.TIME_FORMATS], ["auto", "24h", "12h"]);
  assert.equal(SB.normalizeSettings({ timeFormat: "12h" }).timeFormat, "12h");
  assert.equal(SB.normalizeSettings({ timeFormat: "13h" }).timeFormat, "auto");
  assert.equal(SB.resolveTimeFormat("auto"), "24h"); // German → 24 h
  assert.deepEqual(plain(SB.looseningReasons(SB.normalizeSettings({}), SB.normalizeSettings({ timeFormat: "12h" }))), []);
  assert.equal(SB.timeString(17 * 60), "17:00");
  assert.equal(SB.timeString(1440), "00:00");
  assert.equal(SB.timeString(1440 + 75), "01:15");

  try {
    assert.equal(SB.setTimeFormat("24h"), "24h");
    assert.equal(SB.formatTime(0), "00:00");
    assert.equal(SB.formatTime(17 * 60 + 5), "17:05");
    assert.equal(SB.formatTime(1440), "24:00");
    assert.equal(SB.formatHour(18), "18");
    // the end of free time at midnight is "24:00", not "tomorrow 00:00"; a start at midnight stays "00:00"
    assert.equal(SB.formatClock(at(6, 0), at(5, 21), { end: true }), "24:00");
    assert.equal(SB.formatClock(at(6, 0), at(5, 21)), "morgen 00:00");
    assert.equal(SB.formatClock(at(7, 0), at(5, 21), { end: true }), "morgen 24:00");
    assert.equal(SB.formatClock(at(5, 22), at(5, 21), { end: true }), "22:00");

    assert.equal(SB.setTimeFormat("12h"), "12h");
    assert.equal(SB.formatTime(0), "12:00 AM");
    assert.equal(SB.formatTime(9 * 60 + 30), "9:30 AM");
    assert.equal(SB.formatTime(12 * 60), "12:00 PM");
    assert.equal(SB.formatTime(17 * 60), "5:00 PM");
    assert.equal(SB.formatTime(1440), "Mitternacht");
    assert.equal(SB.formatHour(0), "12 AM");
    assert.equal(SB.formatHour(18), "6 PM");
    assert.equal(SB.formatHour(24), "12 AM");
    assert.equal(SB.formatClock(at(6, 0), at(5, 21), { end: true }), "Mitternacht");
    assert.equal(SB.formatClock(at(10, 17), at(5, 21)), "Sa 5:00 PM");
    I18N.setLang("en");
    assert.equal(SB.formatClock(at(6, 0), at(5, 21), { end: true }), "midnight");
    assert.equal(SB.formatClock(at(6, 6, 5), at(5, 21)), "tomorrow 6:05 AM");
  } finally {
    I18N.setLang("de");
    SB.setTimeFormat("24h");
  }
});

test("Week overview: spans per day, overnight periods spill into the next day", () => {
  const spans = (times) => plain(SB.daySpans(times));
  // Mon–Fri 17:00–24:00 (stored as "00:00") + Sat/Sun all day
  const mixed = spans([
    { from: "17:00", to: "00:00", days: [1, 2, 3, 4, 5] },
    { from: "00:00", to: "00:00", days: [0, 6] },
  ]);
  assert.deepEqual(mixed[1], [[1020, 1440]]);
  assert.deepEqual(mixed[5], [[1020, 1440]]);
  assert.deepEqual(mixed[6], [[0, 1440]]);
  assert.deepEqual(mixed[0], [[0, 1440]]);
  // Saturday 22:00–02:00 runs into Sunday; overlapping periods are merged
  const night = spans([
    { from: "22:00", to: "02:00", days: [6] },
    { from: "01:00", to: "03:00", days: [0] },
    { from: "08:00", to: "09:00", days: [0] },
  ]);
  assert.deepEqual(night[6], [[1320, 1440]]);
  assert.deepEqual(night[0], [[0, 180], [480, 540]]);
  assert.deepEqual(night[1], []);
  // the same times on consecutive days: until 24:00 on the day, then the next day from 00:00 to the end
  const twoDays = SB.normalizeSettings({ freeTimes: [{ from: "17:00", to: "00:00", days: [5] }, { from: "00:00", to: "00:00", days: [6] }] });
  const at = (d, h, m = 0) => new Date(2026, 0, d, h, m).getTime();
  assert.equal(SB.freeUntil(twoDays.freeTimes, at(9, 18)), at(11, 0)); // Friday evening → end of Saturday
});

test("Motivation scenes have uniquely replaceable IDs", () => {
  assert.ok(Motivation.SCENES.length >= 6);
  for (const scene of Motivation.SCENES) {
    assert.ok(scene.svg.startsWith("<svg xmlns=\"http://www.w3.org/2000/svg\""), scene.key);
    const ids = [...scene.svg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
    for (const id of ids) assert.ok(id.startsWith("__"), `${scene.key}: ID ohne Platzhalter: ${id}`);
    const refs = [...scene.svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);
    for (const ref of refs) assert.ok(ids.includes(ref), `${scene.key}: Verweis ohne Ziel: ${ref}`);
    assert.ok(!/style=|<style|<script|on\w+=/i.test(scene.svg), `${scene.key}: CSP-kritisches Markup`);
  }
});

test("Texts exist", () => {
  assert.ok(Motivation.QUOTES.length >= 20);
  assert.ok(Motivation.PROMPTS.length >= 5);
  assert.ok(Motivation.ALTERNATIVES.length >= 3);
  for (const site of [...SB.DEFAULT_SITES, ...SB.allSites(SB.normalizeSettings({ customSites: [{ domains: ["a.com"] }] }))])
    for (const lang of ["en", "de"]) assert.ok(site.activity[lang].includes("{name}"), `${site.id} ${lang}`);
});

test("Translations: both languages complete, English is the default", () => {
  const { en, de } = I18N.STRINGS;
  assert.deepEqual(Object.keys(de).sort(), Object.keys(en).sort());
  for (const [key, text] of Object.entries(en)) {
    const vars = (x) => [...x.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    assert.deepEqual(vars(de[key]), vars(text), `placeholders in ${key}`);
  }
  for (const key of ["QUOTES", "PROMPTS", "QUIPS", "ALTERNATIVES"])
    assert.equal(Motivation.TEXTS.en[key].length, Motivation.TEXTS.de[key].length, key);
  for (const scene of Motivation.SCENES) assert.ok(scene.label.en && scene.label.de, scene.key);
  // Every key used in the code exists
  const used = new Set();
  for (const file of fs.readdirSync(path.join(root, "src")).filter((f) => f !== "i18n.js")) {
    const code = fs.readFileSync(path.join(root, "src", file), "utf8");
    for (const m of code.matchAll(/(?:\bt|I18N\.t|I18N\.tn)\(\s*"([\w.]+)"/g)) used.add(m[1]);
    for (const m of code.matchAll(/data-i18n(?:-attr)?="([^"]+)"/g))
      for (const part of m[1].split(";")) used.add(part.split(":").pop());
    for (const m of code.matchAll(/data-info="([\w.]+)"/g)) used.add(m[1]);
  }
  for (const key of used) assert.ok(key in en || `${key}.one` in en, `missing: ${key}`);

  assert.equal(SB.DEFAULT_SETTINGS.language, "auto");
  assert.equal(I18N.resolve("en"), "en");
  assert.equal(I18N.resolve("de"), "de");
  assert.equal(SB.normalizeSettings({ language: "fr" }).language, "auto");
  I18N.setLang("en");
  try {
    assert.equal(I18N.t("question", { activity: SB.activityOf(SB.DEFAULT_SITES[0]) }), "Are you sure you want to watch {name}?");
    assert.equal(SB.formatClock(new Date(2026, 0, 6, 6, 5).getTime(), new Date(2026, 0, 5, 21).getTime()), "tomorrow 06:05");
    assert.equal(SB.formatClock(new Date(2026, 0, 10, 10).getTime(), new Date(2026, 0, 5, 21).getTime()), "Sat 10:00");
    assert.match(SB.parseDomains("x.com", SB.DEFAULT_SITES).error, /overlaps with Twitter/);
    assert.equal(I18N.tn("done.left", 1), " 1 unlock left today.");
    assert.equal(Motivation.quoteText({ text: "Hi" }), "“Hi”");
  } finally {
    I18N.setLang("de");
  }
  assert.equal(I18N.t("question", { activity: SB.activityOf(SB.DEFAULT_SITES[0]) }), "Bist du dir sicher, dass du {name} schauen willst?");
  assert.equal(Motivation.quoteText({ text: "Hi" }), "„Hi“");
});

/* ---------- Background script with a fake browser API ---------- */

/** Does a pattern like "*://*.example.com/*" match the URL? */
function patternMatches(pattern, url) {
  if (pattern === "*://*/*") return /^https?:/.test(url);
  const domain = pattern.slice("*://*.".length, -"/*".length);
  const host = new URL(url).hostname;
  return host === domain || host.endsWith("." + domain);
}

function loadBackground(initialStorage = {}, { granted = [], uiLanguage = "de-DE" } = {}) {
  const BASE = "moz-extension://test-uuid/";
  const clock = { now: Date.UTC(2026, 0, 5, 10, 0, 0) };
  const FakeDate = class extends Date {
    constructor(...args) {
      super(...(args.length ? args : [clock.now]));
    }
    static now() {
      return clock.now;
    }
  };
  const store = structuredClone(initialStorage);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
  const fake = {
    alarms: new Map(),
    updates: [],
    removed: [],
    tabs: [],
    origins: new Set([...manifest.permissions.filter((p) => p.includes("://")), ...granted]),
    registered: [], // currently registered content script patterns
    webRequest: null,
    onMessage: null,
    onAlarm: null,
    onPermission: [],
  };
  const browser = {
    i18n: { getUILanguage: () => uiLanguage },
    runtime: {
      getURL: (p) => BASE + p,
      onMessage: { addListener: (fn) => (fake.onMessage = fn) },
    },
    storage: {
      local: {
        get: async (keys) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, structuredClone(store[k])])),
        set: async (obj) => Object.assign(store, structuredClone(obj)),
      },
    },
    alarms: {
      create: (name, info) => fake.alarms.set(name, info.when),
      clear: async (name) => fake.alarms.delete(name),
      onAlarm: { addListener: (fn) => (fake.onAlarm = fn) },
    },
    webRequest: {
      onBeforeRequest: { addListener: (fn, filter, extra) => (fake.webRequest = { fn, filter, extra }) },
    },
    tabs: {
      query: async ({ url }) => fake.tabs.filter((t) => url.some((p) => fake.origins.has(p) && patternMatches(p, t.url))),
      update: async (id, { url }) => fake.updates.push({ id, url }),
      remove: async (id) => fake.removed.push(id),
    },
    permissions: {
      contains: async ({ origins }) => origins.every((o) => fake.origins.has(o)),
      remove: async ({ origins }) => origins.forEach((o) => fake.origins.delete(o)) ?? true,
      onAdded: { addListener: (fn) => fake.onPermission.push(fn) },
      onRemoved: { addListener: (fn) => fake.onPermission.push(fn) },
    },
    contentScripts: {
      register: async ({ matches, js, css, runAt }) => {
        assert.equal(runAt, "document_start");
        assert.ok(js.length === 4 && css.length === 1);
        const entry = [...matches];
        fake.registered.push(entry);
        return { unregister: async () => fake.registered.splice(fake.registered.indexOf(entry), 1) };
      },
    },
  };
  const ctx = vm.createContext({ browser, console, URL, URLSearchParams, Date: FakeDate, Promise, structuredClone });
  for (const file of ["src/i18n.js", "src/common.js", "src/background.js"]) {
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), ctx, { filename: file });
  }
  const send = (msg, sender = {}) => fake.onMessage(msg, sender);
  const blockedSender = { url: `${BASE}src/blocked.html?site=youtube&url=x`, tab: { id: 1 } };
  const optionsSender = { url: `${BASE}src/options.html` };
  const blocks = async (url) => Boolean((await fake.webRequest.fn({ url })).redirectUrl);
  // Change settings like the settings page does: get the current state, replace a part, send everything
  const saveWith = async (patch) => {
    const { settings } = await send({ type: "getState" });
    return send({ type: "saveSettings", settings: { ...plain(settings), ...patch } }, optionsSender);
  };
  return { ctx, fake, store, clock, send, blockedSender, optionsSender, blocks, saveWith, BASE };
}

test("Background: blocked sites are redirected to the block page", async () => {
  const { fake, BASE } = loadBackground();
  assert.deepEqual(plain(fake.webRequest.filter.types), ["main_frame"]);
  assert.deepEqual(plain(fake.webRequest.filter.urls), ["*://*/*"]);
  assert.deepEqual(plain(fake.webRequest.extra), ["blocking"]);
  const url = "https://www.youtube.com/watch?v=abc&t=1";
  const res = await fake.webRequest.fn({ url });
  assert.ok(res.redirectUrl.startsWith(`${BASE}src/blocked.html?`), res.redirectUrl);
  const params = new URL(res.redirectUrl).searchParams;
  assert.equal(params.get("site"), "youtube");
  assert.equal(params.get("url"), url);
  assert.deepEqual(plain(await fake.webRequest.fn({ url: "https://example.com/" })), {});
});

test("Background: unlocking only from the block page, then open for 15 minutes", async () => {
  const { fake, send, blockedSender, clock, store } = loadBackground();
  await assert.rejects(() => send({ type: "unlock", siteId: "youtube" }, { url: "https://evil.example/", tab: { id: 2 } }));
  await assert.rejects(() => send({ type: "unlock", siteId: "nope" }, blockedSender));
  const until = await send({ type: "unlock", siteId: "youtube" }, blockedSender);
  assert.equal(until, clock.now + SB.DEFAULT_SETTINGS.unlockMinutes * 60 * 1000);
  assert.equal(fake.alarms.get("expire:youtube"), until);
  assert.equal(store.unlocks.youtube, until);
  assert.deepEqual(plain(await fake.webRequest.fn({ url: "https://m.youtube.com/" })), {});
  // other sites stay blocked
  assert.ok((await fake.webRequest.fn({ url: "https://www.reddit.com/" })).redirectUrl);
  const state = await send({ type: "getState" });
  assert.deepEqual(plain(state.open), { youtube: { until, reason: "unlock" } });
  assert.equal(state.today.unlocked, 1);
  // blocked again after expiry
  clock.now = until + 1;
  assert.ok((await fake.webRequest.fn({ url: "https://m.youtube.com/" })).redirectUrl);
});

test("Background: expiry alarm sends open tabs back to the block page", async () => {
  const { fake, send, blockedSender, clock } = loadBackground();
  const until = await send({ type: "unlock", siteId: "youtube" }, blockedSender);
  fake.tabs = [
    { id: 7, url: "https://www.youtube.com/watch?v=1" },
    { id: 8, url: "https://www.reddit.com/" },
  ];
  // fired too early → nothing happens, alarm is set again
  clock.now = until - 500;
  fake.alarms.clear();
  await fake.onAlarm({ name: "expire:youtube" });
  assert.equal(fake.updates.length, 0);
  assert.equal(fake.alarms.get("expire:youtube"), until);
  clock.now = until + 10;
  await fake.onAlarm({ name: "expire:youtube" });
  assert.equal(fake.updates.length, 1);
  assert.equal(fake.updates[0].id, 7);
  assert.ok(fake.updates[0].url.includes("blocked.html?site=youtube"));
  assert.deepEqual(plain((await send({ type: "getState" })).open), {});
});

test("Background: manual lock, enforce and stats", async () => {
  const { fake, send, blockedSender, store } = loadBackground();
  await send({ type: "unlock", siteId: "reddit" }, blockedSender);
  fake.tabs = [{ id: 3, url: "https://old.reddit.com/r/de" }];
  await send({ type: "lock", siteId: "reddit" });
  assert.equal(fake.updates.length, 1);
  assert.ok(!fake.alarms.has("expire:reddit"));
  // content script reports in on a blocked site
  const redirected = await send({ type: "enforce" }, { url: "https://www.instagram.com/", tab: { id: 9 } });
  assert.equal(redirected, true);
  assert.equal(fake.updates.at(-1).id, 9);
  await send({ type: "stat", kind: "resisted" });
  await send({ type: "stat", kind: "unlocked" }); // must not be counted from outside
  await send({ type: "stat", kind: "quatsch" });
  const today = (await send({ type: "getState" })).today;
  assert.equal(today.resisted, 1);
  assert.equal(today.unlocked, 1);
  assert.equal(Object.keys(store.stats).length, 1);
  assert.equal(fake.onMessage({ type: "toString" }, {}), undefined);
});

test("Background: widget hidden per site and open period, shown again by a peek", async () => {
  const { send, blockedSender, clock, store } = loadBackground();
  const until = await send({ type: "unlock", siteId: "youtube" }, blockedSender);
  await send({ type: "unlock", siteId: "reddit" }, blockedSender);
  assert.deepEqual(plain((await send({ type: "getState" })).hidden), {});
  // only open sites can be hidden
  await send({ type: "hideWidget", siteId: "twitter" });
  assert.equal(store.hiddenWidgets, undefined);
  await assert.rejects(() => send({ type: "hideWidget", siteId: "nope" }));

  clock.now += 60000;
  const hiddenAt = clock.now;
  await send({ type: "hideWidget", siteId: "youtube" });
  assert.deepEqual(plain(store.hiddenWidgets), { youtube: { until, at: hiddenAt } });
  assert.deepEqual(plain((await send({ type: "getState" })).hidden), { youtube: hiddenAt });

  // the peek brings it back
  await send({ type: "showWidget", siteId: "youtube" });
  assert.deepEqual(plain(store.hiddenWidgets), {});
  assert.deepEqual(plain((await send({ type: "getState" })).hidden), {});

  // a new unlock period starts visible again
  await send({ type: "hideWidget", siteId: "youtube" });
  await send({ type: "hideWidget", siteId: "reddit" });
  assert.deepEqual(Object.keys(store.hiddenWidgets), ["youtube", "reddit"]);
  await send({ type: "lock", siteId: "youtube" });
  clock.now += 24 * 60 * 60 * 1000;
  const next = await send({ type: "unlock", siteId: "youtube" }, blockedSender);
  assert.notEqual(next, until);
  assert.deepEqual(plain((await send({ type: "getState" })).hidden), {});
  // entries of past periods are dropped on the next write
  await send({ type: "hideWidget", siteId: "youtube" });
  assert.deepEqual(plain(store.hiddenWidgets), { youtube: { until: next, at: clock.now } });
});

test("Background: expired and unknown unlocks are dropped on startup", async () => {
  const now = Date.UTC(2026, 0, 5, 10, 0, 0);
  const { send, fake } = loadBackground({ unlocks: { youtube: now + 60000, reddit: now - 1, foo: now + 99999 } });
  const state = await send({ type: "getState" });
  assert.deepEqual(Object.keys(state.open), ["youtube"]);
  assert.deepEqual([...fake.alarms.keys()], ["expire:youtube"]);
});

test("Background: settings only from the settings page, hold time and duration apply", async () => {
  const { send, optionsSender, blockedSender, clock, store } = loadBackground({ settings: { protectSettings: false } });
  await assert.rejects(() => send({ type: "saveSettings", settings: {} }, blockedSender));
  await assert.rejects(() => send({ type: "saveSettings", settings: {} }, { url: "https://evil.example/" }));
  const saved = await send(
    { type: "saveSettings", settings: { holdSeconds: 30, unlockMinutes: 45, peekMotivation: false, protectSettings: false } },
    optionsSender
  );
  assert.equal(saved.holdSeconds, 30);
  assert.equal(store.settings.unlockMinutes, 45);
  assert.equal((await send({ type: "getState" })).settings.peekMotivation, false);
  const until = await send({ type: "unlock", siteId: "youtube" }, blockedSender);
  assert.equal(until, clock.now + 45 * 60 * 1000);
});

test("Background: block custom sites, turn off default sites", async () => {
  const { fake, send, blocks, saveWith } = loadBackground({ settings: { protectSettings: false } }, { granted: ["*://*.vimeo.com/*"] });
  fake.tabs = [
    { id: 4, url: "https://vimeo.com/123" },
    { id: 5, url: "https://www.youtube.com/" },
    { id: 6, url: "https://mastodon.social/explore" },
  ];
  await saveWith({
    disabledSites: ["youtube"],
    customSites: [
      { name: "Vimeo", domains: ["vimeo.com"] },
      { name: "Mastodon", domains: ["mastodon.social"] }, // access not granted (yet)
    ],
  });
  assert.ok(await blocks("https://player.vimeo.com/abc"));
  assert.ok(!(await blocks("https://www.youtube.com/watch?v=1")));
  assert.ok(await blocks("https://www.reddit.com/"));
  // open Vimeo tab is sent to the block page right away, YouTube and Mastodon (no access) are not
  assert.deepEqual(fake.updates.map((u) => u.id), [4]);
  assert.ok(fake.updates[0].url.includes("site=c-vimeo-com"));
  // content script only for custom sites with access
  assert.deepEqual(plain(fake.registered), [["*://*.vimeo.com/*"]]);
  // access to Mastodon granted later → content script registered again
  fake.origins.add("*://*.mastodon.social/*");
  for (const fn of fake.onPermission) await fn({ origins: ["*://*.mastodon.social/*"] });
  assert.deepEqual(plain(fake.registered), [["*://*.vimeo.com/*", "*://*.mastodon.social/*"]]);
  assert.ok(fake.updates.some((u) => u.id === 6));
  // unlocking and block page for custom sites
  const state = await send({ type: "getState" });
  assert.deepEqual(
    plain(state.sites.map((x) => [x.id, x.enabled])),
    [...SB.DEFAULT_IDS.map((id) => [id, id !== "youtube"]), ["c-vimeo-com", true], ["c-mastodon-social", true]]
  );
  // site removed → content script unregistered, access given up
  await saveWith({ customSites: [] });
  assert.deepEqual(plain(fake.registered), []);
  assert.ok(!fake.origins.has("*://*.vimeo.com/*") && !fake.origins.has("*://*.mastodon.social/*"));
  assert.ok(fake.origins.has("*://*.youtube.com/*"));
  assert.ok(!(await blocks("https://player.vimeo.com/abc")));
});

test("Background: free time opens everything and blocks again afterwards", async () => {
  const at = (d, h, m = 0) => new Date(2026, 0, d, h, m).getTime(); // Monday, 2026-01-05
  const { fake, send, clock, blocks, store, saveWith } = loadBackground({ settings: { protectSettings: false } });
  clock.now = at(5, 19);
  await saveWith({ freeTimes: [{ from: "20:00", to: "22:00", days: [1] }] });
  assert.equal(fake.alarms.get("free"), at(5, 20));
  assert.ok(await blocks("https://www.youtube.com/"));
  assert.equal((await send({ type: "getState" })).nextFree, at(5, 20));

  // alarm fires a bit too early → nothing changes
  clock.now = at(5, 20) - 300;
  await fake.onAlarm({ name: "free" });
  assert.equal(fake.alarms.get("free"), at(5, 20));
  assert.deepEqual(plain(store.freeUntil), {});

  clock.now = at(5, 20, 1);
  await fake.onAlarm({ name: "free" });
  assert.equal(fake.alarms.get("free"), at(5, 22));
  assert.equal(store.freeUntil.youtube, at(5, 22));
  assert.ok(!(await blocks("https://www.youtube.com/")));
  let state = await send({ type: "getState" });
  assert.deepEqual(plain(state.open.youtube), { until: at(5, 22), reason: "free" });

  // "Lock now" during free time only locks this site until the free time ends
  fake.tabs = [
    { id: 1, url: "https://www.youtube.com/" },
    { id: 2, url: "https://www.reddit.com/" },
  ];
  await send({ type: "lock", siteId: "youtube" });
  assert.ok(await blocks("https://www.youtube.com/"));
  assert.ok(!(await blocks("https://www.reddit.com/")));
  assert.deepEqual(fake.updates.map((u) => u.id), [1]);
  // the block page and popup learn why YouTube is blocked during free time
  assert.deepEqual(plain((await send({ type: "getState" })).freeSkipped), { youtube: at(5, 22) });

  // end of free time: open tabs back to the block page, alarm on next Monday
  clock.now = at(5, 22);
  await fake.onAlarm({ name: "free" });
  assert.deepEqual(fake.updates.map((u) => u.id), [1, 1, 2]);
  assert.equal(fake.alarms.get("free"), at(12, 20));
  assert.ok(await blocks("https://www.reddit.com/"));
  assert.deepEqual(plain(store.freeSkips), {});
  assert.deepEqual(plain((await send({ type: "getState" })).freeSkipped), {});

  // an unlock lasting beyond the end of free time stays valid
  clock.now = at(12, 21, 50);
  await fake.onAlarm({ name: "free" });
  await send({ type: "unlock", siteId: "reddit" }, { url: "moz-extension://test-uuid/src/blocked.html" });
  state = await send({ type: "getState" });
  assert.deepEqual(plain(state.open.reddit), { until: at(12, 22, 5), reason: "unlock" });
  assert.deepEqual(plain(state.open.youtube), { until: at(12, 22), reason: "free" });
});

test("Loosening is detected, tightening is not", () => {
  const base = SB.normalizeSettings({
    escalate: true,
    customSites: [{ name: "Vimeo", domains: ["vimeo.com"] }],
    freeTimes: [{ from: "20:00", to: "22:00", days: [1, 2] }],
  });
  const reasons = (patch) => plain(SB.looseningReasons(base, SB.normalizeSettings({ ...plain(base), ...patch })));
  const tighter = [
    {},
    { holdSeconds: 60 },
    { unlockMinutes: 10 },
    { promptSeconds: 4 },
    { minPrompts: 3, maxPrompts: 7 },
    { dailyLimit: 2 },
    { cooldownMinutes: 20 },
    { escalateSeconds: 20 },
    { peekMotivation: false },
    { settingsHoldSeconds: 45 },
    { customSites: [...base.customSites, { name: "Mastodon", domains: ["mastodon.social"] }] },
    { freeTimes: [] },
    { freeTimes: [{ from: "20:30", to: "21:00", days: [1] }] },
    { freeTimes: [{ from: "20:00", to: "22:00", days: [1, 2], sites: ["youtube"] }] },
  ];
  for (const patch of tighter) assert.deepEqual(reasons(patch), [], JSON.stringify(patch));
  const looser = [
    [{ holdSeconds: 40 }, "kürzere Haltezeit"],
    [{ unlockMinutes: 20 }, "längere Freischaltdauer"],
    [{ promptSeconds: 6 }, "mehr Zeit pro Bestätigung"],
    [{ maxPrompts: 5 }, "weniger Bestätigungen"],
    [{ dailyLimit: 4 }, "höheres Tageslimit"],
    [{ dailyLimit: 0 }, "höheres Tageslimit"],
    [{ cooldownMinutes: 5 }, "kürzere Abkühlzeit"],
    [{ escalate: false }, "weniger steigende Haltezeit"],
    [{ escalateSeconds: 5 }, "weniger steigende Haltezeit"],
    [{ protectSettings: false }, "Schutz der Einstellungen aus"],
    [{ settingsHoldSeconds: 20 }, "kürzere Halte-Runde für Einstellungen"],
    [{ disabledSites: ["reddit"] }, "Reddit nicht mehr gesperrt"],
    [{ customSites: [] }, "Vimeo nicht mehr gesperrt"],
    [{ freeTimes: [{ from: "19:59", to: "22:00", days: [1, 2] }] }, "mehr Freizeit"],
    [{ freeTimes: [{ from: "20:00", to: "22:00", days: [1, 2, 3] }] }, "mehr Freizeit"],
    [{ freeTimes: [...base.freeTimes, { from: "08:00", to: "09:00", days: [0] }] }, "mehr Freizeit"],
  ];
  for (const [patch, reason] of looser) assert.deepEqual(reasons(patch), [reason], JSON.stringify(patch));
  assert.equal(reasons({ holdSeconds: 10, dailyLimit: 0 }).length, 2);

  // going from "YouTube only" to "all sites" loosens
  const onlyYt = SB.normalizeSettings({ freeTimes: [{ from: "20:00", to: "22:00", days: [1], sites: ["youtube"] }] });
  const allSites = SB.normalizeSettings({ freeTimes: [{ from: "20:00", to: "22:00", days: [1], sites: null }] });
  assert.deepEqual(plain(SB.looseningReasons(onlyYt, allSites)), ["mehr Freizeit"]);
  assert.deepEqual(plain(SB.looseningReasons(allSites, onlyYt)), []);
  // daily limit from "no limit" to 3 and turning on increasing hold time tighten
  assert.deepEqual(plain(SB.looseningReasons(SB.normalizeSettings({ dailyLimit: 0 }), SB.normalizeSettings({ dailyLimit: 3 }))), []);
  assert.deepEqual(plain(SB.looseningReasons(SB.normalizeSettings({}), SB.normalizeSettings({ escalate: true }))), []);
});

test("Free time per site and increasing hold time", () => {
  const at = (d, h, m = 0) => new Date(2026, 0, d, h, m).getTime();
  const times = SB.normalizeSettings({
    freeTimes: [
      { from: "20:00", to: "22:00", days: [1], sites: ["youtube"] },
      { from: "21:00", to: "23:00", days: [1] },
    ],
  }).freeTimes;
  assert.equal(SB.freeUntil(SB.freeTimesFor(times, "youtube"), at(5, 20, 30)), at(5, 23));
  assert.equal(SB.freeUntil(SB.freeTimesFor(times, "reddit"), at(5, 20, 30)), 0);
  assert.equal(SB.freeUntil(SB.freeTimesFor(times, "reddit"), at(5, 21, 30)), at(5, 23));
  // unknown sites are dropped; an empty list applies to no site
  const cleaned = SB.normalizeSettings({ freeTimes: [{ from: "20:00", to: "22:00", days: [1], sites: ["gibtsnicht", "reddit", "reddit"] }] });
  assert.deepEqual(plain(cleaned.freeTimes[0].sites), ["reddit"]);
  const none = SB.normalizeSettings({ freeTimes: [{ from: "20:00", to: "22:00", days: [1], sites: ["gibtsnicht"] }] });
  assert.deepEqual(plain(none.freeTimes[0].sites), []);
  assert.equal(SB.freeTimesFor(none.freeTimes, "youtube").length, 0);

  assert.equal(SB.DEFAULT_SETTINGS.escalate, false);
  assert.equal(SB.DEFAULT_SETTINGS.dailyLimit, 3);
  assert.equal(SB.effectiveHoldSeconds(SB.DEFAULT_SETTINGS, 5), 50);
  assert.equal(SB.effectiveHoldSeconds({ ...SB.DEFAULT_SETTINGS, escalate: true }, 2), 70);
  assert.equal(SB.effectiveHoldSeconds({ ...SB.DEFAULT_SETTINGS, escalate: true, escalateSeconds: 120 }, 9), 600);
});

test("Background: daily limit per site, a new day resets it", async () => {
  const MIN = 60 * 1000;
  const { send, blockedSender, clock, saveWith } = loadBackground({ settings: { protectSettings: false, cooldownMinutes: 0 } });
  const gate = async (id) => (await send({ type: "getState" })).gates[id];
  for (let i = 0; i < 3; i++) {
    const g = await gate("youtube");
    assert.deepEqual([g.count, g.remaining, g.blocked, g.holdSeconds], [i, 3 - i, null, 50]);
    await send({ type: "unlock", siteId: "youtube" }, blockedSender);
    clock.now += 16 * MIN; // expired
  }
  let g = await gate("youtube");
  assert.deepEqual([g.count, g.remaining, g.blocked], [3, 0, "limit"]);
  await assert.rejects(() => send({ type: "unlock", siteId: "youtube" }, blockedSender), /Tageslimit/);
  // every site has its own limit
  assert.equal((await gate("reddit")).remaining, 3);
  await send({ type: "unlock", siteId: "reddit" }, blockedSender);
  // works again the next day
  clock.now += 24 * 60 * MIN;
  g = await gate("youtube");
  assert.deepEqual([g.count, g.remaining, g.blocked], [0, 3, null]);
  // 0 = no limit
  await saveWith({ dailyLimit: 0 });
  for (let i = 0; i < 5; i++) {
    await send({ type: "unlock", siteId: "youtube" }, blockedSender);
    clock.now += 16 * MIN;
  }
  g = await gate("youtube");
  assert.deepEqual([g.count, g.remaining, g.blocked], [5, null, null]);
});

test("Background: cooldown after expiry and after \"Lock now\"", async () => {
  const MIN = 60 * 1000;
  const { send, blockedSender, clock } = loadBackground(); // default: 10 minutes
  const gate = async (id) => (await send({ type: "getState" })).gates[id];
  assert.equal(SB.DEFAULT_SETTINGS.cooldownMinutes, 10);
  const until = await send({ type: "unlock", siteId: "youtube" }, blockedSender);
  clock.now = until + MIN;
  let g = await gate("youtube");
  assert.equal(g.blocked, "cooldown");
  assert.equal(g.cooldownUntil, until + 10 * MIN);
  await assert.rejects(() => send({ type: "unlock", siteId: "youtube" }, blockedSender), /Abkühlzeit läuft noch 9:00/);
  assert.equal((await gate("reddit")).blocked, null); // other site not affected
  clock.now = until + 10 * MIN;
  assert.equal((await gate("youtube")).blocked, null);
  // "Lock now": cooldown counts from locking
  await send({ type: "unlock", siteId: "youtube" }, blockedSender);
  clock.now += 2 * MIN;
  const lockedAt = clock.now;
  await send({ type: "lock", siteId: "youtube" });
  g = await gate("youtube");
  assert.equal(g.blocked, "cooldown");
  assert.equal(g.cooldownUntil, lockedAt + 10 * MIN);
});

test("Background: increasing hold time per site", async () => {
  const MIN = 60 * 1000;
  const { send, blockedSender, clock } = loadBackground({ settings: { escalate: true, escalateSeconds: 15, cooldownMinutes: 0 } });
  const holds = [];
  for (let i = 0; i < 3; i++) {
    holds.push((await send({ type: "getState" })).gates.youtube.holdSeconds);
    await send({ type: "unlock", siteId: "youtube" }, blockedSender);
    clock.now += 16 * MIN;
  }
  assert.deepEqual(holds, [50, 65, 80]);
  assert.equal((await send({ type: "getState" })).gates.reddit.holdSeconds, 50);
});

test("Background: free time only for selected sites", async () => {
  const at = (d, h, m = 0) => new Date(2026, 0, d, h, m).getTime(); // Monday, 2026-01-05
  const { fake, send, clock, blocks, saveWith } = loadBackground({ settings: { protectSettings: false } });
  clock.now = at(5, 19);
  await saveWith({
    freeTimes: [
      { from: "20:00", to: "22:00", days: [1], sites: ["youtube"] },
      { from: "21:00", to: "21:30", days: [1] }, // all sites
    ],
  });
  assert.equal(fake.alarms.get("free"), at(5, 20));
  clock.now = at(5, 20);
  await fake.onAlarm({ name: "free" });
  assert.ok(!(await blocks("https://www.youtube.com/")));
  assert.ok(await blocks("https://www.reddit.com/"));
  assert.equal(fake.alarms.get("free"), at(5, 21));
  clock.now = at(5, 21);
  await fake.onAlarm({ name: "free" });
  assert.ok(!(await blocks("https://www.reddit.com/")));
  assert.equal(fake.alarms.get("free"), at(5, 21, 30));
  fake.tabs = [
    { id: 3, url: "https://www.reddit.com/" },
    { id: 4, url: "https://www.youtube.com/" },
  ];
  clock.now = at(5, 21, 30);
  await fake.onAlarm({ name: "free" });
  assert.deepEqual(fake.updates.map((u) => u.id), [3]); // only Reddit has to go back
  assert.equal(fake.alarms.get("free"), at(5, 22));
  const state = await send({ type: "getState" });
  assert.deepEqual(plain(state.open), { youtube: { until: at(5, 22), reason: "free" } });
});

test("Background: protected settings – loosening only after a hold round", async () => {
  const MIN = 60 * 1000;
  const { send, clock, saveWith, optionsSender, blockedSender, store } = loadBackground();
  const settingsNow = async () => (await send({ type: "getState" })).settings;
  assert.equal(SB.DEFAULT_SETTINGS.protectSettings, true);
  await saveWith({ holdSeconds: 70 }); // tightening always works
  await assert.rejects(() => saveWith({ holdSeconds: 60 }), /Geschützt \(kürzere Haltezeit\)/);
  await assert.rejects(() => saveWith({ protectSettings: false }), /Schutz der Einstellungen aus/);
  await assert.rejects(() => saveWith({ disabledSites: ["youtube"] }), /YouTube nicht mehr gesperrt/);
  assert.equal((await settingsNow()).holdSeconds, 70);

  // unlocking only from the block page
  await assert.rejects(() => send({ type: "unlockSettings" }, optionsSender), /Nicht erlaubt/);
  const until = await send({ type: "unlockSettings" }, blockedSender);
  assert.equal(until, clock.now + 5 * MIN);
  assert.equal(store.settingsUnlockedUntil, until);
  assert.equal((await send({ type: "getState" })).settingsUnlockedUntil, until);
  await saveWith({ holdSeconds: 30 });
  assert.equal((await settingsNow()).holdSeconds, 30);

  // protected again after 5 minutes
  clock.now = until;
  await assert.rejects(() => saveWith({ holdSeconds: 20 }));
  assert.equal((await send({ type: "getState" })).settingsUnlockedUntil, 0);

  // lock again early, only from the settings page
  await send({ type: "unlockSettings" }, blockedSender);
  await assert.rejects(() => send({ type: "lockSettings" }, blockedSender));
  await send({ type: "lockSettings" }, optionsSender);
  await assert.rejects(() => saveWith({ holdSeconds: 20 }));

  // protection off (only when unlocked) → then everything applies right away; turning it on again needs no unlock
  await send({ type: "unlockSettings" }, blockedSender);
  await saveWith({ protectSettings: false });
  await send({ type: "lockSettings" }, optionsSender);
  await saveWith({ holdSeconds: 10, disabledSites: ["youtube"] });
  await saveWith({ protectSettings: true });
  await assert.rejects(() => saveWith({ disabledSites: ["youtube", "reddit"] }));
  assert.deepEqual(plain((await settingsNow()).disabledSites), ["youtube"]);
});

test("Background: stage loosening changes and apply them after the hold round", async () => {
  const { send, saveWith, optionsSender, blockedSender, store, blocks } = loadBackground();
  const { settings } = await send({ type: "getState" });
  assert.equal(settings.settingsHoldSeconds, 30);
  const draft = { ...plain(settings), holdSeconds: 20, disabledSites: ["youtube"] };
  await assert.rejects(() => send({ type: "stageSettings", settings: draft }, blockedSender), /Nicht erlaubt/);
  const reasons = await send({ type: "stageSettings", settings: draft }, optionsSender);
  assert.deepEqual(plain(reasons), ["kürzere Haltezeit", "YouTube nicht mehr gesperrt"]);
  // staged but not in effect yet
  let state = await send({ type: "getState" });
  assert.equal(state.settings.holdSeconds, 50);
  assert.equal(state.pendingSettings.holdSeconds, 20);
  assert.equal(store.pendingSettings.holdSeconds, 20);
  assert.ok(await blocks("https://www.youtube.com/"));
  // discard
  await assert.rejects(() => send({ type: "discardPending" }, blockedSender));
  await send({ type: "discardPending" }, optionsSender);
  assert.equal((await send({ type: "getState" })).pendingSettings, null);
  // stage again, hold round done → applied, then open for 5 minutes
  await send({ type: "stageSettings", settings: draft }, optionsSender);
  await send({ type: "unlockSettings" }, blockedSender);
  state = await send({ type: "getState" });
  assert.equal(state.settings.holdSeconds, 20);
  assert.deepEqual(plain(state.settings.disabledSites), ["youtube"]);
  assert.equal(state.pendingSettings, null);
  assert.ok(!(await blocks("https://www.youtube.com/")));
  await saveWith({ holdSeconds: 15 }); // within the 5-minute window further loosening works directly
  // shortening the settings hold round loosens
  await send({ type: "lockSettings" }, optionsSender);
  await assert.rejects(() => saveWith({ settingsHoldSeconds: 10 }), /kürzere Halte-Runde/);
  await saveWith({ settingsHoldSeconds: 60 });
});

test("Background: language follows Firefox or the setting", async () => {
  const MIN = 60 * 1000;
  const en = loadBackground({}, { uiLanguage: "en-US" });
  await en.send({ type: "unlock", siteId: "youtube" }, en.blockedSender);
  en.clock.now += 16 * MIN;
  await assert.rejects(() => en.send({ type: "unlock", siteId: "youtube" }, en.blockedSender), /Cooldown still running: 9:00/);
  await assert.rejects(() => en.saveWith({ holdSeconds: 10 }), /^Error: Protected \(shorter hold time\) – unlock first$/);
  // changing the language doesn't loosen and applies right away
  await en.saveWith({ language: "de" });
  await assert.rejects(() => en.saveWith({ holdSeconds: 10 }), /Geschützt \(kürzere Haltezeit\)/);
  const de = loadBackground({ settings: { language: "en" } }, { uiLanguage: "de-DE" });
  await assert.rejects(() => de.saveWith({ holdSeconds: 10 }), /Protected/);
});

(async () => {
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log(`ok   ${name}`);
    } catch (err) {
      failed++;
      console.log(`FAIL ${name}\n     ${err.stack}`);
    }
  }
  if (failed) {
    console.log(`\n${failed} test(s) failed`);
    process.exit(1);
  }
  console.log(`\nAll ${tests.length} tests passed`);
})();
