# Eppic's Social Blocker

Firefox extension (Manifest V2, desktop and Android) that blocks social media until you hold a box long enough.

## Language

- **Everything in this repo is English**: code, comments, test names, script output, docs, commit messages – always,
  even when the chat is in another language.
- Only exception: the German user-facing texts in `src/i18n.js` (`de`), `src/motivation.js` and the `lang="de"` parts
  of `site/index.html`.

## User and conventions

- Handle **eppic** (never "eppics", even though the folder is named that). Display name everywhere: **Eppic's Social Blocker**.
- Only commit when the user says so; never push unasked.

## Distribution – don't change without asking

- Self-hosted only on `eppic.github.io/social-blocker/`, no listing in the add-on store (AMO).
  Signing goes through AMO "unlisted" with `pnpm release`. Ask first: it uploads to Mozilla and writes into the Pages repo
  `../eppic.github.io` (never write there without an OK).
- Fixed: add-on ID `social-blocker@eppic.github.io`, `update_url`, XPI file names – otherwise installed copies stop
  getting updates. Bump `version` in `manifest.json` and `package.json` before every release.
- No new required permissions (the update would prompt). Custom sites use `optional_permissions`;
  call `permissions.request` directly in the click handler, with no `await` before it.
- Android must work: touch controls, popup and settings as full pages.

## Code rules

- **New setting** = `DEFAULT_SETTINGS` + `LIMITS` (numbers) or `BOOLEAN_KEYS` + `normalizeSettings` in `src/common.js`.
  If it can weaken the block, add a rule to `looseningReasons`. The background rejects loosening without a hold round;
  the settings page only stages it: `stageSettings` → hold round on `blocked.html?mode=settings` → `unlockSettings` applies it.
- **No texts in code.** Everything lives in `src/i18n.js`: English is the default, plus German, both with the same keys
  and placeholders (a test checks this). HTML via `data-i18n` / `data-i18n-attr`, info tooltips via `data-info`.
  Bold and code only via `I18N.render`, never `innerHTML` (web-ext lint). Motivational texts are per language in
  `src/motivation.js`.
- Load order everywhere: `i18n.js` → `common.js` → `motivation.js` → page. The content script files are listed twice:
  in the manifest (default sites) and in `CONTENT_FILES` in `background.js` (custom sites, registered dynamically).
  A test checks that both match.
- Dev mode (loaded temporarily via `pnpm start` or `about:debugging`, `installType === "development"`): **Tab** sets the
  hold countdown to 5 s. It must stay off in the signed release.

## Checks

- `node tests/run.js` after every change (seconds).
- `pnpm dlx web-ext lint --self-hosted --warnings-as-errors` must report 0 errors, 0 warnings, 0 notices
  (`pnpm release` aborts otherwise).
- `pnpm test:browser` (about 4 minutes, real Firefox) for changes to the UI or flows. Quirks are in `tests/CLAUDE.md`.
