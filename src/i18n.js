/*
 * Translations (English = default, German) for all pages, the background and content scripts.
 * Language: setting "language" (auto | en | de); "auto" follows the Firefox language.
 * Always add new texts in both languages – a test checks that the keys match.
 * In texts: {name} = placeholder, **bold**, `code` (only via I18N.render or data-i18n).
 */
"use strict";

(function (root) {
  const STRINGS = {
    en: {
      // Block page
      question: "Are you sure you want to {activity}?",
      "blocked.title": "{site} is blocked",
      "blocked.target": "Destination:",
      "blocked.tabTitle": "🔒 {title}",
      "blocked.no": "No, I'll do something useful",
      "blocked.yes": "Yes, I'm sure",
      "hold.attempt": "Attempt",
      "hold.title": "Okay. Prove it.",
      "hold.zone": "Hold area",
      "hold.giveup": "Never mind",
      "hold.instructions.mouse": "Keep the mouse pointer inside the box for {n} seconds. If you leave it, you start over.",
      "hold.instructions.touch": "Keep your finger on the box for {n} seconds. If you let go, you start over.",
      "hold.prompts.mouse": " Confirmations pop up along the way – click them within {n} seconds.",
      "hold.prompts.touch": " Confirmations pop up along the way – tap them within {n} seconds with a second finger.",
      "hold.idle.mouse": "Move the mouse into the box",
      "hold.idle.touch": "Put your finger on the box",
      "hold.restart.mouse": "Leave the box once and come back to restart.",
      "hold.restart.touch": "Lift your finger and put it back to restart.",
      "hold.restartShort.mouse": "Restart: leave & come back",
      "hold.restartShort.touch": "Restart: put your finger back",
      "hold.running.mouse": "Running … keep the mouse inside.",
      "hold.running.touch": "Running … don't let go.",
      "hold.fail.left.mouse": "Aborted – you left the box.",
      "hold.fail.left.touch": "Aborted – you let go.",
      "hold.fail.missed": "Too slow! The confirmation didn't come in time.",
      "hold.fail.away": "Aborted – you left the page.",
      "hold.seconds": "seconds",
      "hold.confirm": "Confirm! You have {n} seconds.",
      "hold.confirmed": "Confirmed. Keep holding!",
      "hold.unlockFailed": "Unlocking didn't work.",
      "hold.dev": " (DEV: Tab = countdown to 5 seconds)",
      "hold.devDone": "DEV: countdown set to 5 seconds.",
      "resisted.eyebrow": "Good call",
      "resisted.title": "Strong. 💪",
      "resisted.lead": "You just won back some time. How about this instead:",
      "resisted.close": "Close tab",
      "resisted.back": "Back to the previous page",
      "done.title": "{site} is open for {n} minutes.",
      "done.lead": "Use the time wisely – it locks again afterwards.",
      "done.left.one": " 1 unlock left today.",
      "done.left.other": " {n} unlocks left today.",
      "done.last": " That was your last unlock for today.",
      "done.continue": "Continue",
      "done.tabTitle": "🔓 {title}",
      "gate.used": "{count} of {limit} unlocks used today.",
      "gate.hold": "Hold time this time: {n} seconds.",
      "gate.limit": "**Daily limit reached.** You've already unlocked {site} {n} times today. Try again tomorrow.",
      "gate.pause": "**Break.** After an unlock, {site} is only available again once the cooldown is over.",
      "gate.pauseButton": "Break – {time} left",
      "gate.pending": "Will be applied: {list}.",
      "gate.freeSkipped": "🌙 Free time runs until {time}, but you locked {site} early – until then it only opens by holding, as usual.",
      "settings.site": "settings",
      "settings.activity": "loosen your {name}",
      "settings.title": "Settings are protected",
      "settings.applied": "Changes applied.",
      "settings.unlocked": "Settings unlocked for {n} minutes.",
      "settings.doneLead": "For the next {n} minutes you can keep loosening settings, then everything is protected again.",

      // Widget on unlocked sites
      "widget.lock": "Lock now",
      "widget.locking": "Locking …",
      "widget.minimize": "Minimize",
      "widget.show": "Show motivation",
      "widget.hide": "Hide timer",
      "widget.free": "Free time until {time}. After that, {site} is blocked again.",
      "widget.left": "{time} left on {site}. Then it's blocked again.",

      // Links (bottom of settings and popup)
      "links.site": "Install page",
      "links.siteTitle": "Open the install page",
      "links.github": "GitHub",

      // Popup
      "popup.settings": "Settings",
      "popup.today": "Today",
      "popup.resisted": "resisted",
      "popup.blocked": "intercepted",
      "popup.unlocked": "unlocked",
      "popup.empty": "No site is turned on.",
      "popup.lock": "Lock",
      "popup.locked": "blocked 🔒",
      "popup.lockedLeft": "blocked 🔒 · {n}× left today",
      "popup.free": "Free time 🌙 until {time}",
      "popup.open": "open · {time} left",
      "popup.limit": "Daily limit reached",
      "popup.pause": "Break · {time} left",
      "popup.nextFree": "🌙 Next free time: {time}",
      "popup.skipped": "locked early 🔒 · free time until {time}",
      "popup.foot": "Unlock: hold {hold} s · lasts {n} minutes",
      "popup.footLimit": " · {n}× per day",

      // Shared
      "clock.tomorrow": "tomorrow {time}",
      "clock.midnight": "midnight",
      "clock.midnightAt": "{time} (midnight)",
      "clock.noonAt": "{time} (noon)",
      "clock.am": "AM",
      "clock.pm": "PM",
      day0: "Sun",
      day1: "Mon",
      day2: "Tue",
      day3: "Wed",
      day4: "Thu",
      day5: "Fri",
      day6: "Sat",
      "err.domainEmpty": "Please enter a domain, for example vimeo.com.",
      "err.domainInvalid": "“{item}” is not a valid domain.",
      "err.domainDup": "{domain} is already covered by {other}. One of them is enough.",
      "err.domainOverlap": "{domain} overlaps with {site}.",
      "err.notAllowed": "Not allowed",
      "err.limit": "Daily limit reached",
      "err.cooldown": "Cooldown still running: {time}",
      "err.protected": "Protected ({reasons}) – unlock first",
      "reason.hold": "shorter hold time",
      "reason.unlock": "longer unlock duration",
      "reason.promptTime": "more time per confirmation",
      "reason.prompts": "fewer confirmations",
      "reason.limit": "higher daily limit",
      "reason.cooldown": "shorter cooldown",
      "reason.escalate": "less increasing hold time",
      "reason.protect": "settings protection off",
      "reason.settingsHold": "shorter hold round for settings",
      "reason.dropped": "{sites} no longer blocked",
      "reason.free": "more free time",

      // Settings
      "opt.docTitle": "Settings – Eppic's Social Blocker",
      "opt.title": "Settings",
      "opt.saved": "Saved ✓",
      "opt.notSaved": "Not saved",
      "opt.language": "Language",
      "opt.languageAuto": "Automatic (Firefox language)",
      "unit.seconds": "seconds",
      "unit.minutes": "minutes",
      "protect.h": "Protection",
      "protect.lockAgain": "Lock again",
      "protect.label": "Protect settings",
      "protect.desc":
        "Tightening applies right away. Anything that loosens the block (shorter hold time, turning off or removing a site, more free time, higher limit …) is marked yellow and only saved with “Apply” at the bottom and a hold round.",
      "protect.hold": "Hold round for settings",
      "protect.off": "**🔓 Unprotected.** All changes apply right away.",
      "protect.unlocked": "**🔓 Unlocked – {time} left.** You can loosen settings now.",
      "protect.locked": "**🔒 Protected.** Tightening works right away, loosening only after a hold round ({n} s).",
      "sites.h": "Blocked sites",
      "sites.hint":
        "The default sites can be turned on and off; your own sites can be added and removed again. Subdomains like `m.` or `www.` are included automatically.",
      "sites.add": "Add a site",
      "sites.domain": "Domain",
      "sites.name": "Name",
      "sites.optional": "(optional)",
      "sites.addButton": "Add",
      "sites.addHint":
        "Separate several domains with commas, for example `vimeo.com, vimeocdn.com`. Firefox then asks whether the extension may access the site – without that permission it can't block it.",
      "sites.default": "· default",
      "sites.custom": "· custom",
      "sites.remove": "Remove",
      "sites.toggle": "Block {site}",
      "sites.on": "Blocked",
      "sites.off": "Turned off",
      "sites.noAccess": "⚠ No access to this site – it is currently not blocked.",
      "sites.grant": "Allow access",
      "sites.denied": "Without access the site can't be blocked. Please choose “Allow” in the Firefox dialog.",
      "sites.requestFailed": "Couldn't request access: {msg}",
      "free.h": "Free time",
      "free.hint": "During these periods the sites are open without holding – all of them, or only the ones you pick.",
      "free.format": "Time format",
      "free.format24": "24 h",
      "free.format12": "AM/PM",
      "free.add": "+ Add period",
      "free.edit": "Edit",
      "free.editLabel": "Edit period: {summary}",
      "free.days": "Days",
      "free.everyDay": "Every day",
      "free.workdays": "Mon–Fri",
      "free.weekend": "Weekend",
      "free.noDays": "no days",
      "free.time": "Time",
      "free.from": "From",
      "free.to": "to",
      "free.start": "Start",
      "free.end": "End",
      "free.allDay": "All day",
      "free.range": "{from} – {to}",
      "free.nextDay": "{time} (next day)",
      "free.overnight": "Runs past midnight – ends the next day at {time}.",
      "free.appliesTo": "Applies to",
      "free.all": "All sites",
      "free.some": "Only selected sites",
      "free.needDays": "Pick at least one day.",
      "free.needSites": "Pick at least one site.",
      "free.delete": "Delete period",
      "free.cancel": "Cancel",
      "free.done": "Done",
      "free.addDone": "Add",
      "free.warnDays": "⚠ No days selected – this period never applies.",
      "free.none": "⚠ No site selected – this period applies to nothing.",
      "free.now": "🌙 Free time is running – until {time}.",
      "free.nowSites": "🌙 Free time is running for {list}.",
      "free.siteUntil": "{sites} until {time}",
      "free.next": "Next free time: {time}.",
      "free.inactive": "None of the periods ever applies to a blocked site – check the days and sites.",
      "free.empty": "No free time set yet.",
      "free.pendingNote": "Changed free time only counts once you apply it in the bar at the bottom.",
      "free.legendAll": "all sites",
      "free.legendSome": "selected sites only",
      "free.legendEdit": "being edited",
      "unlock.h": "Unlocking",
      "unlock.hold": "Hold time",
      "unlock.open": "Then open for",
      "unlock.promptTime": "Time per confirmation",
      "unlock.prompts": "Confirmations per attempt",
      "unlock.to": "to",
      "unlock.max": "At most",
      "unlock.fits.one": "With a {hold}-second hold, at most 1 confirmation fits.",
      "unlock.fits.other": "With a {hold}-second hold, at most {n} confirmations fit.",
      "unlock.peek": "Open motivation automatically",
      "unlock.peekDesc": "On unlocked sites the card in the bottom left opens regularly and brings back a hidden timer. Never during free time.",
      "unlock.peekEvery": "Opens every",
      "unlock.reset": "Restore defaults",
      "limits.h": "Limits",
      "limits.hint": "Per site. Free time doesn't count.",
      "limits.daily": "Daily limit",
      "limits.dailyUnit": "unlocks per day",
      "limits.dailyHint": "0 = no limit",
      "limits.cooldown": "Cooldown",
      "limits.cooldownUnit": "minutes break",
      "limits.cooldownHint": "No new unlock for this long after one. 0 = off",
      "limits.escalate": "Increasing hold time",
      "limits.escalateDesc": "Every further unlock on the same day has to be held longer.",
      "limits.escalateBy": "Per further unlock",
      "advanced.h": "Advanced",
      "advanced.titleFromUrl": "Page title from the URL",
      "advanced.titleFromUrlDesc":
        "If a site only gives its own name as the title (like “Reddit”), the block page adds what the URL says.",
      "advanced.titleCookies": "Load page titles with your cookies (login data) (Experimental)",
      "advanced.titleCookiesDesc": "Some sites only show the real title to logged-in visitors.",
      "pending.region": "Changes not applied yet",
      "pending.text": "**Not applied yet** – loosens the block: {reasons}",
      "pending.discard": "Discard",
      "pending.apply": "Apply – hold {n} s",
      "pending.badge": "changed",
      "info.label": "More info",
      "info.protect": "Protects you from yourself: anything that makes the block weaker first needs a hold round.",
      "info.settingsHold":
        "How long you have to hold to apply loosening changes. Afterwards the settings stay open for 5 minutes.",
      "info.domain": "The site's address, e.g. vimeo.com. Subdomains such as player.vimeo.com are blocked as well.",
      "info.free":
        "Periods in which you may use the sites without holding, e.g. in the evening after work. The timer only shows up in the last 5 minutes. If you lock a site during free time, it stays locked until that free time ends.",
      "info.appliesTo":
        "“All sites” also covers sites you add later. With “Only selected sites” only the highlighted ones are free.",
      "info.holdSeconds":
        "How long you have to hold the box (mouse inside or finger on it) to unlock a site.",
      "info.unlockMinutes": "How long a site stays open after unlocking. Then it is blocked again automatically.",
      "info.promptSeconds":
        "While you hold, yellow buttons pop up in the box. This is how much time you have to click each one – too slow and you start over.",
      "info.prompts":
        "How many of these yellow confirmations appear per attempt – a random number in this range. 0 to 0 = none.",
      "info.peek":
        "The card shows the time left, a quote and a “Lock now” button. Hide the timer with × or a middle click: it comes back with the next card and in the last 5 minutes (without this option only in the last 5 minutes).",
      "info.peekSeconds":
        "How long after the card closed it opens again. After hiding the timer, it comes back this long afterwards.",
      "info.dailyLimit": "How often you may unlock the same site per day. Resets at midnight.",
      "info.cooldown":
        "After an unlock ends (or after “Lock now”) you have to wait this long before the same site can be unlocked again.",
      "info.escalate": "Each further unlock of the same site on the same day adds this many seconds to the hold time.",
      "info.titleCookies":
        "For the title, the block page loads the start of the blocked page – normally without cookies. With this option the site sees the request as yours, logged in. Firefox containers are not taken into account.",
    },

    de: {
      question: "Bist du dir sicher, dass du {activity} willst?",
      "blocked.title": "{site} ist gesperrt",
      "blocked.target": "Ziel:",
      "blocked.tabTitle": "🔒 {title}",
      "blocked.no": "Nein, ich mach was Sinnvolles",
      "blocked.yes": "Ja, ich bin mir sicher",
      "hold.attempt": "Versuch",
      "hold.title": "Okay. Dann beweis es.",
      "hold.zone": "Haltefeld",
      "hold.giveup": "Ach, lass gut sein",
      "hold.instructions.mouse": "Halte den Mauszeiger {n} Sekunden lang im Feld. Verlässt du es, geht alles von vorne los.",
      "hold.instructions.touch": "Halte den Finger {n} Sekunden lang auf dem Feld. Lässt du los, geht alles von vorne los.",
      "hold.prompts.mouse": " Zwischendurch tauchen Bestätigungen auf – klick sie innerhalb von {n} Sekunden an.",
      "hold.prompts.touch":
        " Zwischendurch tauchen Bestätigungen auf – tipp sie innerhalb von {n} Sekunden mit einem zweiten Finger an.",
      "hold.idle.mouse": "Maus ins Feld bewegen",
      "hold.idle.touch": "Finger aufs Feld legen",
      "hold.restart.mouse": "Einmal raus und wieder rein, um neu zu starten.",
      "hold.restart.touch": "Finger heben und neu auflegen, um neu zu starten.",
      "hold.restartShort.mouse": "Neu starten: raus & wieder rein",
      "hold.restartShort.touch": "Neu starten: Finger neu auflegen",
      "hold.running.mouse": "Läuft … Maus im Feld lassen.",
      "hold.running.touch": "Läuft … nicht loslassen.",
      "hold.fail.left.mouse": "Abgebrochen – du hast das Feld verlassen.",
      "hold.fail.left.touch": "Abgebrochen – du hast losgelassen.",
      "hold.fail.missed": "Zu langsam! Die Bestätigung kam nicht rechtzeitig.",
      "hold.fail.away": "Abgebrochen – du hast die Seite verlassen.",
      "hold.seconds": "Sekunden",
      "hold.confirm": "Bestätigen! Du hast {n} Sekunden.",
      "hold.confirmed": "Bestätigt. Weiter halten!",
      "hold.unlockFailed": "Freischalten hat nicht geklappt.",
      "hold.dev": " (DEV: Tab = Countdown auf 5 Sekunden)",
      "hold.devDone": "DEV: Countdown auf 5 Sekunden gestellt.",
      "resisted.eyebrow": "Gute Entscheidung",
      "resisted.title": "Stark. 💪",
      "resisted.lead": "Du hast dir gerade Zeit zurückgeholt. Wie wär's stattdessen mit:",
      "resisted.close": "Tab schließen",
      "resisted.back": "Zurück zur vorherigen Seite",
      "done.title": "{site} ist für {n} Minuten offen.",
      "done.lead": "Nutze die Zeit bewusst – danach wird wieder gesperrt.",
      "done.left.one": " Heute noch 1 Freischaltung übrig.",
      "done.left.other": " Heute noch {n} Freischaltungen übrig.",
      "done.last": " Das war die letzte Freischaltung für heute.",
      "done.continue": "Weiter",
      "done.tabTitle": "🔓 {title}",
      "gate.used": "Heute {count} von {limit} Freischaltungen genutzt.",
      "gate.hold": "Haltezeit diesmal: {n} Sekunden.",
      "gate.limit": "**Tageslimit erreicht.** Du hast {site} heute schon {n}-mal freigeschaltet. Morgen geht's wieder.",
      "gate.pause": "**Pause.** Nach einer Freischaltung ist {site} erst nach der Abkühlzeit wieder zu haben.",
      "gate.pauseButton": "Pause – noch {time}",
      "gate.pending": "Wird übernommen: {list}.",
      "gate.freeSkipped": "🌙 Freizeit läuft noch bis {time}, aber du hast {site} vorzeitig gesperrt – bis dahin geht es nur wie sonst übers Halten.",
      "settings.site": "Einstellungen",
      "settings.activity": "die {name} lockern",
      "settings.title": "Einstellungen sind geschützt",
      "settings.applied": "Änderungen übernommen.",
      "settings.unlocked": "Einstellungen für {n} Minuten entsperrt.",
      "settings.doneLead": "Die nächsten {n} Minuten darfst du weiter lockern, danach ist wieder alles geschützt.",

      "widget.lock": "Jetzt sperren",
      "widget.locking": "Wird gesperrt …",
      "widget.minimize": "Minimieren",
      "widget.show": "Motivation anzeigen",
      "widget.hide": "Timer ausblenden",
      "widget.free": "Freizeit bis {time}. Danach wird {site} wieder gesperrt.",
      "widget.left": "Noch {time} auf {site}. Danach wird wieder gesperrt.",

      "links.site": "Installationsseite",
      "links.siteTitle": "Installationsseite öffnen",
      "links.github": "GitHub",

      "popup.settings": "Einstellungen",
      "popup.today": "Heute",
      "popup.resisted": "widerstanden",
      "popup.blocked": "abgefangen",
      "popup.unlocked": "freigeschaltet",
      "popup.empty": "Keine Seite eingeschaltet.",
      "popup.lock": "Sperren",
      "popup.locked": "gesperrt 🔒",
      "popup.lockedLeft": "gesperrt 🔒 · noch {n}× heute",
      "popup.free": "Freizeit 🌙 bis {time}",
      "popup.open": "offen · noch {time}",
      "popup.limit": "Tageslimit erreicht",
      "popup.pause": "Pause · noch {time}",
      "popup.nextFree": "🌙 Nächste Freizeit: {time}",
      "popup.skipped": "vorzeitig gesperrt 🔒 · Freizeit bis {time}",
      "popup.foot": "Freischalten: {hold} s halten · gilt {n} Minuten",
      "popup.footLimit": " · {n}× pro Tag",

      "clock.tomorrow": "morgen {time}",
      "clock.midnight": "Mitternacht",
      "clock.midnightAt": "{time} (Mitternacht)",
      "clock.noonAt": "{time} (Mittag)",
      "clock.am": "AM",
      "clock.pm": "PM",
      day0: "So",
      day1: "Mo",
      day2: "Di",
      day3: "Mi",
      day4: "Do",
      day5: "Fr",
      day6: "Sa",
      "err.domainEmpty": "Bitte eine Domain eingeben, zum Beispiel vimeo.com.",
      "err.domainInvalid": "„{item}“ ist keine gültige Domain.",
      "err.domainDup": "{domain} gehört schon zu {other}. Eine der beiden reicht.",
      "err.domainOverlap": "{domain} überschneidet sich mit {site}.",
      "err.notAllowed": "Nicht erlaubt",
      "err.limit": "Tageslimit erreicht",
      "err.cooldown": "Abkühlzeit läuft noch {time}",
      "err.protected": "Geschützt ({reasons}) – erst entsperren",
      "reason.hold": "kürzere Haltezeit",
      "reason.unlock": "längere Freischaltdauer",
      "reason.promptTime": "mehr Zeit pro Bestätigung",
      "reason.prompts": "weniger Bestätigungen",
      "reason.limit": "höheres Tageslimit",
      "reason.cooldown": "kürzere Abkühlzeit",
      "reason.escalate": "weniger steigende Haltezeit",
      "reason.protect": "Schutz der Einstellungen aus",
      "reason.settingsHold": "kürzere Halte-Runde für Einstellungen",
      "reason.dropped": "{sites} nicht mehr gesperrt",
      "reason.free": "mehr Freizeit",

      "opt.docTitle": "Einstellungen – Eppic's Social Blocker",
      "opt.title": "Einstellungen",
      "opt.saved": "Gespeichert ✓",
      "opt.notSaved": "Nicht gespeichert",
      "opt.language": "Sprache",
      "opt.languageAuto": "Automatisch (Firefox-Sprache)",
      "unit.seconds": "Sekunden",
      "unit.minutes": "Minuten",
      "protect.h": "Schutz",
      "protect.lockAgain": "Wieder sperren",
      "protect.label": "Einstellungen schützen",
      "protect.desc":
        "Verschärfen gilt sofort. Was die Sperre lockert (kürzere Haltezeit, Seite ausschalten oder entfernen, mehr Freizeit, höheres Limit …), wird gelb markiert und erst mit „Übernehmen“ unten und einer Halte-Runde gespeichert.",
      "protect.hold": "Halte-Runde für Einstellungen",
      "protect.off": "**🔓 Ungeschützt.** Alle Änderungen gelten sofort.",
      "protect.unlocked": "**🔓 Entsperrt – noch {time}.** Jetzt darfst du auch lockern.",
      "protect.locked": "**🔒 Geschützt.** Verschärfen geht sofort, lockern erst nach einer Halte-Runde ({n} s).",
      "sites.h": "Gesperrte Seiten",
      "sites.hint":
        "Die Standardseiten lassen sich ein- und ausschalten, eigene Seiten hinzufügen und wieder entfernen. Subdomains wie `m.` oder `www.` zählen automatisch mit.",
      "sites.add": "Seite hinzufügen",
      "sites.domain": "Domain",
      "sites.name": "Name",
      "sites.optional": "(optional)",
      "sites.addButton": "Hinzufügen",
      "sites.addHint":
        "Mehrere Domains mit Komma trennen, zum Beispiel `vimeo.com, vimeocdn.com`. Firefox fragt danach, ob die Erweiterung auf die Seite zugreifen darf – ohne diese Erlaubnis kann sie nicht sperren.",
      "sites.default": "· Standard",
      "sites.custom": "· eigene",
      "sites.remove": "Entfernen",
      "sites.toggle": "{site} sperren",
      "sites.on": "Wird gesperrt",
      "sites.off": "Ausgeschaltet",
      "sites.noAccess": "⚠ Kein Zugriff auf diese Seite – sie wird gerade nicht gesperrt.",
      "sites.grant": "Zugriff erlauben",
      "sites.denied": "Ohne Zugriff kann die Seite nicht gesperrt werden. Bitte im Firefox-Dialog „Erlauben“ wählen.",
      "sites.requestFailed": "Zugriff konnte nicht angefragt werden: {msg}",
      "free.h": "Freizeit",
      "free.hint": "In diesen Zeiträumen sind die Seiten ohne Halten offen – alle oder nur die, die du auswählst.",
      "free.format": "Zeitformat",
      "free.format24": "24 h",
      "free.format12": "AM/PM",
      "free.add": "+ Zeitraum hinzufügen",
      "free.edit": "Bearbeiten",
      "free.editLabel": "Zeitraum bearbeiten: {summary}",
      "free.days": "Tage",
      "free.everyDay": "Täglich",
      "free.workdays": "Mo–Fr",
      "free.weekend": "Wochenende",
      "free.noDays": "keine Tage",
      "free.time": "Uhrzeit",
      "free.from": "Von",
      "free.to": "bis",
      "free.start": "Beginn",
      "free.end": "Ende",
      "free.allDay": "Ganzer Tag",
      "free.range": "{from} – {to}",
      "free.nextDay": "{time} (Folgetag)",
      "free.overnight": "Läuft über Mitternacht – endet am Folgetag um {time}.",
      "free.appliesTo": "Gilt für",
      "free.all": "Alle Seiten",
      "free.some": "Nur bestimmte Seiten",
      "free.needDays": "Wähl mindestens einen Tag.",
      "free.needSites": "Wähl mindestens eine Seite.",
      "free.delete": "Zeitraum löschen",
      "free.cancel": "Abbrechen",
      "free.done": "Fertig",
      "free.addDone": "Hinzufügen",
      "free.warnDays": "⚠ Keine Tage ausgewählt – dieser Zeitraum gilt nie.",
      "free.none": "⚠ Keine Seite ausgewählt – dieser Zeitraum gilt für nichts.",
      "free.now": "🌙 Gerade läuft Freizeit – bis {time}.",
      "free.nowSites": "🌙 Gerade läuft Freizeit für {list}.",
      "free.siteUntil": "{sites} bis {time}",
      "free.next": "Nächste Freizeit: {time}.",
      "free.inactive": "Keiner der Zeiträume gilt je für eine gesperrte Seite – prüf Tage und Seiten.",
      "free.empty": "Noch keine Freizeit eingestellt.",
      "free.pendingNote": "Geänderte Freizeit gilt erst, wenn du sie unten in der Leiste übernimmst.",
      "free.legendAll": "alle Seiten",
      "free.legendSome": "nur bestimmte Seiten",
      "free.legendEdit": "wird bearbeitet",
      "unlock.h": "Freischalten",
      "unlock.hold": "Haltezeit",
      "unlock.open": "Danach offen für",
      "unlock.promptTime": "Zeit pro Bestätigung",
      "unlock.prompts": "Bestätigungen pro Versuch",
      "unlock.to": "bis",
      "unlock.max": "Höchstens",
      "unlock.fits.one": "Bei {hold} Sekunden Haltezeit passt höchstens 1 Bestätigung hinein.",
      "unlock.fits.other": "Bei {hold} Sekunden Haltezeit passen höchstens {n} Bestätigungen hinein.",
      "unlock.peek": "Motivation von selbst aufklappen",
      "unlock.peekDesc": "Auf freigeschalteten Seiten klappt die Karte unten links regelmäßig auf und holt einen ausgeblendeten Timer zurück. In der Freizeit nie.",
      "unlock.peekEvery": "Klappt auf alle",
      "unlock.reset": "Standardwerte wiederherstellen",
      "limits.h": "Limits",
      "limits.hint": "Gilt pro Seite. Freizeit zählt nicht mit.",
      "limits.daily": "Tageslimit",
      "limits.dailyUnit": "Freischaltungen pro Tag",
      "limits.dailyHint": "0 = kein Limit",
      "limits.cooldown": "Abkühlzeit",
      "limits.cooldownUnit": "Minuten Pause",
      "limits.cooldownHint": "Nach einer Freischaltung so lange keine neue. 0 = aus",
      "limits.escalate": "Steigende Haltezeit",
      "limits.escalateDesc": "Jede weitere Freischaltung am selben Tag muss länger gehalten werden.",
      "limits.escalateBy": "Pro weiterer Freischaltung",
      "advanced.h": "Erweitert",
      "advanced.titleFromUrl": "Seitentitel aus der URL",
      "advanced.titleFromUrlDesc":
        "Nennt eine Seite als Titel nur ihren eigenen Namen (z. B. „Reddit“), ergänzt die Sperrseite, was in der URL steht.",
      "advanced.titleCookies": "Seitentitel mit deinen Cookies laden (Login-Daten) (Experimentell)",
      "advanced.titleCookiesDesc": "Manche Seiten zeigen den echten Titel nur eingeloggten Besuchern.",
      "pending.region": "Noch nicht übernommene Änderungen",
      "pending.text": "**Noch nicht übernommen** – lockert die Sperre: {reasons}",
      "pending.discard": "Verwerfen",
      "pending.apply": "Übernehmen – {n} s halten",
      "pending.badge": "geändert",
      "info.label": "Mehr Infos",
      "info.protect": "Schützt dich vor dir selbst: Alles, was die Sperre schwächer macht, braucht erst eine Halte-Runde.",
      "info.settingsHold":
        "So lange musst du halten, um lockernde Änderungen zu übernehmen. Danach bleiben die Einstellungen 5 Minuten offen.",
      "info.domain": "Die Adresse der Seite, z. B. vimeo.com. Subdomains wie player.vimeo.com werden mitgesperrt.",
      "info.free":
        "Zeiträume, in denen du ohne Halten auf die Seiten darfst, z. B. abends nach der Arbeit. Der Timer erscheint erst in den letzten 5 Minuten. Sperrst du eine Seite während der Freizeit, bleibt sie bis zum Ende dieser Freizeit gesperrt.",
      "info.appliesTo":
        "„Alle Seiten“ gilt auch für Seiten, die du später hinzufügst. Bei „Nur bestimmte Seiten“ sind nur die markierten frei.",
      "info.holdSeconds":
        "So lange musst du das Feld halten (Maus drin lassen bzw. Finger drauf), um eine Seite freizuschalten.",
      "info.unlockMinutes": "So lange bleibt eine Seite nach dem Freischalten offen. Danach wird sie automatisch wieder gesperrt.",
      "info.promptSeconds":
        "Während du hältst, tauchen im Feld gelbe Buttons auf. So viel Zeit hast du, um jeden davon anzuklicken – bist du zu langsam, geht es von vorne los.",
      "info.prompts":
        "Wie viele dieser gelben Bestätigungen pro Versuch auftauchen – eine zufällige Zahl in diesem Bereich. 0 bis 0 = keine.",
      "info.peek":
        "Die Karte zeigt die Restzeit, einen Spruch und „Jetzt sperren“. Mit × oder Mittelklick blendest du den Timer aus: Er kommt mit der nächsten Karte und in den letzten 5 Minuten wieder (ohne diese Option nur in den letzten 5 Minuten).",
      "info.peekSeconds":
        "So lange nach dem Zuklappen öffnet sich die Karte wieder. Hast du den Timer ausgeblendet, kommt er so lange danach zurück.",
      "info.dailyLimit": "Wie oft du dieselbe Seite pro Tag freischalten darfst. Um Mitternacht geht es wieder von vorne los.",
      "info.cooldown":
        "Nach dem Ende einer Freischaltung (oder „Jetzt sperren“) musst du so lange warten, bevor dieselbe Seite wieder freigeschaltet werden kann.",
      "info.escalate": "Jede weitere Freischaltung derselben Seite am selben Tag verlängert die Haltezeit um so viele Sekunden.",
      "info.titleCookies":
        "Für den Titel lädt die Sperrseite den Anfang der gesperrten Seite – normalerweise ohne Cookies. Mit dieser Option sieht die Seite die Anfrage als deine, eingeloggt. Firefox-Container werden dabei nicht berücksichtigt.",
    },
  };

  const LANGUAGES = Object.freeze(["auto", "en", "de"]);
  let lang = "en";

  /** Firefox UI language, otherwise the browser's. German only if it is German. */
  function detect() {
    let ui = "";
    try {
      ui = root.browser?.i18n?.getUILanguage?.() || "";
    } catch {
      ui = "";
    }
    ui = ui || root.navigator?.language || "en";
    return String(ui).toLowerCase().startsWith("de") ? "de" : "en";
  }

  function resolve(setting) {
    return setting === "de" || setting === "en" ? setting : detect();
  }

  function setLang(setting) {
    lang = resolve(setting);
    if (root.document?.documentElement) root.document.documentElement.lang = lang;
    return lang;
  }

  /** Gets a text; {placeholders} are replaced, unknown ones stay (e.g. {name} in activities). */
  function t(key, vars = {}) {
    const text = STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
  }

  /** Singular/plural via the keys "key.one" and "key.other". */
  function tn(key, n, vars = {}) {
    return t(`${key}.${n === 1 ? "one" : "other"}`, { n, ...vars });
  }

  /** Writes text with **bold** and `code` into an element as DOM nodes (no innerHTML). */
  function render(el, text) {
    const doc = el.ownerDocument;
    const nodes = [];
    const pattern = /\*\*(.+?)\*\*|`(.+?)`/g;
    let last = 0;
    for (const m of text.matchAll(pattern)) {
      if (m.index > last) nodes.push(text.slice(last, m.index));
      const node = doc.createElement(m[1] != null ? "b" : "code");
      node.textContent = m[1] ?? m[2];
      nodes.push(node);
      last = m.index + m[0].length;
    }
    if (last < text.length) nodes.push(text.slice(last));
    el.replaceChildren(...nodes);
    return el;
  }

  /**
   * Translates static HTML:
   *   data-i18n="key"                     → content
   *   data-i18n-attr="placeholder:key;aria-label:key2" → attributes
   */
  function apply(scope = root.document) {
    for (const el of scope.querySelectorAll("[data-i18n]")) render(el, t(el.dataset.i18n));
    for (const el of scope.querySelectorAll("[data-i18n-attr]")) {
      for (const pair of el.dataset.i18nAttr.split(";")) {
        const [attr, key] = pair.split(":");
        el.setAttribute(attr.trim(), t(key.trim()));
      }
    }
  }

  root.I18N = Object.freeze({
    STRINGS,
    LANGUAGES,
    detect,
    resolve,
    setLang,
    t,
    tn,
    render,
    apply,
    get lang() {
      return lang;
    },
  });
})(globalThis);
