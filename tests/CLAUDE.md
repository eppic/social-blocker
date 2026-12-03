# Tests

## `run.js` (Node, no browser)

- The background runs in a `vm` context with a fake `browser` API and a controlled clock (`clock.now`).
  If the code uses a new `browser.*` function, add it to `loadBackground`; otherwise it throws synchronously
  (`.catch` won't help).
- `getUILanguage` returns `de-DE` by default and the main context is set to German, so most tests check German texts.
  For English use the `uiLanguage` option or `I18N.setLang("en")` (and switch back afterwards).
- Protection rejects loosening changes: tests that loosen should start with `{ settings: { protectSettings: false } }`.
  `saveWith(patch)` sends the full current state plus the patch.

## `browser.mjs` (real headless Firefox, Puppeteer over WebDriver BiDi)

- The extension is installed temporarily, so it runs in dev mode (Tab shortcut available).
- `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1` is required to drive `moz-extension://` pages; `setViewport` doesn't work there.
- `page.url()` doesn't update on redirects to extension pages → read `location.href` via `page.evaluate`.
  Element handles get lost when switching between web and extension pages → only use `page.evaluate` and `page.mouse`.
- Websites are loaded via `http://` through a local proxy. The HSTS preload list is turned off, otherwise Firefox forces
  https for youtube.com/reddit.com, which the proxy can't serve.
- `permissions.request` needs a real mouse click (`page.mouse.click`), not `el.click()`. The dialog itself is skipped
  with the pref `extensions.webextOptionalPermissionPrompts: false`.
- The test Firefox is English, so the extension starts in English. The test switches to German early on; all later
  checks expect German texts.
- Screenshots go to `web-ext-artifacts/browser-test/` (ignored by git) – look at them after UI changes.
