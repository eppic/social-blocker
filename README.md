# Eppic's Social Blocker

> [!CAUTION]
> This app is entirely AI-generated.

Firefox extension for desktop and Android that blocks **YouTube, Reddit, Twitter/X, Instagram, Facebook, TikTok, Threads, Bluesky, Pinterest, Tumblr, 9GAG, Twitch
and Kick** (LinkedIn is included but off by default) and any site you add.
To get in, you confirm a warning, then hold a box for 50 seconds while clicking random confirmations. After that the
site is open for 15 minutes.

Also included: free-time periods, daily limits, cooldowns, and protected settings – anything that loosens the block
needs a hold round of its own. Available in English and German.

## Install

<https://eppic.github.io/social-blocker/>

## Develop

```sh
pnpm start           # Firefox with the extension loaded temporarily
node tests/run.js    # unit tests
pnpm test:browser    # end-to-end in headless Firefox (run pnpm install first)
```
