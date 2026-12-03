/* Motivational pictures (drawn as SVG), quotes and texts. Used on extension pages and in content scripts. */
"use strict";

(function (root) {
  const QUOTES_DE = [
    { text: "Der Feed ist endlos. Deine Zeit nicht." },
    { text: "Es ist nicht wenig Zeit, die wir haben, sondern viel Zeit, die wir nicht nutzen.", by: "Seneca" },
    { text: "Wie wir unsere Tage verbringen, so verbringen wir unser Leben.", by: "Annie Dillard" },
    { text: "Du wirst morgen froh sein, dass du heute angefangen hast." },
    { text: "Kleine Schritte jeden Tag schlagen große Pläne irgendwann." },
    { text: "Disziplin heißt, dich daran zu erinnern, was du wirklich willst." },
    { text: "Niemand hat je gesagt: ‚Hätte ich bloß mehr gescrollt.‘" },
    { text: "Die beste Version von dir wartet nicht im Feed." },
    { text: "Fang an. Perfekt wird's unterwegs." },
    { text: "Langeweile ist der Anfang von guten Ideen." },
    { text: "Dein zukünftiges Ich schaut dir gerade zu." },
    { text: "Ein Kapitel lesen schlägt hundert Posts überfliegen." },
    { text: "Jede Minute, die du hier nicht verbringst, gehört dir." },
    { text: "Fokus ist eine Superkraft. Trainier sie." },
    { text: "Andere leben ihr Leben in deinem Feed. Leb du deins." },
    { text: "Der schwierigste Schritt ist der erste. Du bist schon mittendrin." },
    { text: "Was du heute tust, entscheidet, wer du morgen bist." },
    { text: "Likes vergehen. Können bleibt." },
    { text: "Ein Spaziergang bringt mehr als das nächste Video." },
    { text: "Sei die Person, die ihre Ziele erreicht – nicht die, die anderen dabei zuschaut." },
    { text: "Mut heißt auch: Nein sagen zu dem, was leicht ist." },
    { text: "Zehn Minuten Fokus schlagen zwei Stunden Ablenkung." },
    { text: "Du hast das im Griff. Beweis es dir." },
    { text: "Rom wurde nicht an einem Tag erbaut – aber an jedem Tag ein bisschen." },
    { text: "Der Algorithmus will deine Aufmerksamkeit. Gib sie lieber dir selbst." },
  ];

  const PROMPTS_DE = [
    "Noch da? Bestätigen!",
    "Drück hier, wenn du's ernst meinst",
    "Ja, ich will wirklich prokrastinieren",
    "Ich hab eigentlich Wichtigeres zu tun ✔",
    "Wirklich, wirklich sicher?",
    "Bestätigen: Zeit verschwenden",
    "Letzte Chance umzukehren … oder hier drücken",
    "Ich weiß, was ich tue ✔",
    "Mein zukünftiges Ich ist einverstanden ✔",
  ];

  const QUIPS_DE = [
    "Vielleicht ist das ein Zeichen.",
    "Das Universum sagt: Lass es.",
    "Na, doch nicht so wichtig?",
    "In der Zeit hättest du schon zehn Liegestütze geschafft.",
    "Jeder Abbruch ist ein kleiner Sieg.",
    "Gute Gelegenheit, einfach aufzuhören.",
  ];

  const ALTERNATIVES_DE = [
    "10 Liegestütze oder Kniebeugen",
    "Ein großes Glas Wasser trinken",
    "5 Minuten lesen – ein echtes Buch",
    "Fenster auf, dreimal tief durchatmen",
    "Die Aufgabe anfangen, die du vor dir herschiebst – nur 2 Minuten",
    "Jemandem schreiben, den du magst",
    "5 Minuten aufräumen",
    "Dehnen – dein Nacken wird's dir danken",
    "Kurz rausgehen und Licht tanken",
    "Ein paar Vokabeln lernen",
    "Die drei wichtigsten Dinge für heute aufschreiben",
    "Zwei Minuten einfach gar nichts tun",
  ];

  const QUOTES_EN = [
    { text: "The feed is endless. Your time isn't." },
    { text: "It is not that we have a short time to live, but that we waste a lot of it.", by: "Seneca" },
    { text: "How we spend our days is, of course, how we spend our lives.", by: "Annie Dillard" },
    { text: "Tomorrow you'll be glad you started today." },
    { text: "Small steps every day beat big plans in the end." },
    { text: "Discipline is remembering what you really want." },
    { text: "Nobody ever said: 'I wish I had scrolled more.'" },
    { text: "The best version of you isn't waiting in the feed." },
    { text: "Just start. It gets perfect along the way." },
    { text: "Boredom is where good ideas begin." },
    { text: "Your future self is watching you right now." },
    { text: "Reading one chapter beats skimming a hundred posts." },
    { text: "Every minute you don't spend here is yours." },
    { text: "Focus is a superpower. Train it." },
    { text: "Other people live their lives in your feed. Go live yours." },
    { text: "The hardest step is the first. You're already past it." },
    { text: "What you do today decides who you are tomorrow." },
    { text: "Likes fade. Skills stay." },
    { text: "A walk does more for you than the next video." },
    { text: "Be the person who reaches their goals – not the one watching others do it." },
    { text: "Courage also means saying no to what's easy." },
    { text: "Ten minutes of focus beat two hours of distraction." },
    { text: "You've got this. Prove it to yourself." },
    { text: "Rome wasn't built in a day – but it was built every day." },
    { text: "The algorithm wants your attention. Give it to yourself instead." },
  ];

  const PROMPTS_EN = [
    "Still there? Confirm!",
    "Press here if you mean it",
    "Yes, I really want to procrastinate",
    "I actually have more important things to do ✔",
    "Really, really sure?",
    "Confirm: waste time",
    "Last chance to turn back … or press here",
    "I know what I'm doing ✔",
    "My future self agrees ✔",
  ];

  const QUIPS_EN = [
    "Maybe that's a sign.",
    "The universe says: don't.",
    "Not that important after all?",
    "You could have done ten push-ups by now.",
    "Every abort is a small win.",
    "Good moment to just stop.",
  ];

  const ALTERNATIVES_EN = [
    "10 push-ups or squats",
    "Drink a big glass of water",
    "Read for 5 minutes – a real book",
    "Open the window, take three deep breaths",
    "Start the task you've been putting off – just 2 minutes",
    "Text someone you like",
    "Tidy up for 5 minutes",
    "Stretch – your neck will thank you",
    "Step outside and get some daylight",
    "Learn a few words of a new language",
    "Write down the three most important things for today",
    "Do absolutely nothing for two minutes",
  ];

  const TEXTS = {
    en: { QUOTES: QUOTES_EN, PROMPTS: PROMPTS_EN, QUIPS: QUIPS_EN, ALTERNATIVES: ALTERNATIVES_EN },
    de: { QUOTES: QUOTES_DE, PROMPTS: PROMPTS_DE, QUIPS: QUIPS_DE, ALTERNATIVES: ALTERNATIVES_DE },
  };
  const lang = () => (root.I18N && TEXTS[root.I18N.lang] ? root.I18N.lang : "en");
  const texts = () => TEXTS[lang()];

  /** Quote with the quotation marks of the current language. */
  function quoteText(q) {
    return lang() === "de" ? `„${q.text}“` : `“${q.text}”`;
  }

  /* ---------- SVG building blocks ---------- */
  // Placeholders "__name" for IDs are made unique on insertion.

  function svg(defs, body) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>`;
  }

  function linear(id, stops, horizontal = false) {
    const s = stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("");
    return `<linearGradient id="__${id}" x1="0" y1="0" x2="${horizontal ? 1 : 0}" y2="${horizontal ? 0 : 1}">${s}</linearGradient>`;
  }

  function glow(id, color) {
    return `<radialGradient id="__${id}"><stop offset="0" stop-color="${color}" stop-opacity="0.75"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
  }

  function seeded(seed) {
    return () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
  }

  function stars(seed, count, maxY, color = "#ffffff") {
    const r = seeded(seed);
    let out = "";
    for (let i = 0; i < count; i++) {
      const x = (r() * 400).toFixed(1);
      const y = (r() * maxY).toFixed(1);
      const size = (0.5 + r() * 1.3).toFixed(2);
      const o = (0.35 + r() * 0.65).toFixed(2);
      out += `<circle cx="${x}" cy="${y}" r="${size}" fill="${color}" opacity="${o}"/>`;
    }
    return out;
  }

  function starPath(cx, cy, outer, inner) {
    let d = "";
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 ? inner : outer;
      d += `${i ? "L" : "M"}${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)}`;
    }
    return d + "Z";
  }

  function confetti(seed, count) {
    const r = seeded(seed);
    const colors = ["#f472b6", "#facc15", "#38bdf8", "#4ade80", "#fb923c", "#c084fc"];
    let out = "";
    for (let i = 0; i < count; i++) {
      const x = (r() * 400).toFixed(1);
      const y = (r() * 230).toFixed(1);
      const rot = Math.round(r() * 180);
      const c = colors[Math.floor(r() * colors.length)];
      out += `<rect x="${x}" y="${y}" width="6" height="3" rx="1" fill="${c}" opacity="0.85" transform="rotate(${rot} ${x} ${y})"/>`;
    }
    return out;
  }

  function rays(cx, cy, count, radius, halfAngleDeg) {
    let out = "";
    for (let i = 0; i < count; i++) {
      const a = (i * 360) / count;
      const p = (deg) => {
        const rad = ((a + deg) * Math.PI) / 180;
        return `${(cx + radius * Math.cos(rad)).toFixed(1)} ${(cy + radius * Math.sin(rad)).toFixed(1)}`;
      };
      out += `<path d="M${cx} ${cy} L${p(-halfAngleDeg)} L${p(halfAngleDeg)} Z"/>`;
    }
    return out;
  }

  function checkeredFlag(x, y) {
    let out = `<line x1="${x}" y1="${y + 30}" x2="${x}" y2="${y}" stroke="#1f2937" stroke-width="1.6"/>`;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        const fill = (row + col) % 2 ? "#ffffff" : "#111827";
        out += `<rect x="${x + 0.8 + col * 4}" y="${y + row * 4}" width="4" height="4" fill="${fill}"/>`;
      }
    }
    return out;
  }

  /* ---------- Scenes ---------- */

  const SCENES = [
    {
      key: "summit",
      label: { en: "Mountain peak at dawn with a flag", de: "Gipfel im Morgenrot mit Fahne" },
      svg: svg(
        linear("sky", [[0, "#1e1b4b"], [0.55, "#7c3aed"], [1, "#fb923c"]]) +
          linear("mtn", [[0, "#475569"], [1, "#0f172a"]]) +
          glow("glow", "#fde68a"),
        `<rect width="400" height="240" fill="url(#__sky)"/>
        ${stars(7, 40, 110)}
        <circle cx="300" cy="165" r="80" fill="url(#__glow)"/>
        <circle cx="300" cy="165" r="38" fill="#fde68a"/>
        <path d="M0 240 L0 190 L60 150 L105 175 L150 128 L215 70 L290 160 L330 132 L400 185 L400 240 Z" fill="url(#__mtn)"/>
        <path d="M215 70 L236 95 L226 91 L217 101 L206 92 L197 97 L187 95 Z" fill="#e2e8f0"/>
        <line x1="215" y1="71" x2="215" y2="38" stroke="#f8fafc" stroke-width="2.5" stroke-linecap="round"/>
        <g transform="translate(216 39)"><path d="M0 0 L28 8 L0 16 Z" fill="#f43f5e"><animateTransform attributeName="transform" type="skewY" values="0;-6;0;5;0" dur="3s" repeatCount="indefinite"/></path></g>
        <path d="M0 240 L0 215 Q90 192 190 214 T400 206 L400 240 Z" fill="#0b1022"/>`
      ),
    },
    {
      key: "sunrise",
      label: { en: "Sunrise over the sea", de: "Sonnenaufgang über dem Meer" },
      svg: svg(
        linear("sky", [[0, "#0ea5e9"], [0.6, "#f9a8d4"], [1, "#fdba74"]]) +
          linear("sea", [[0, "#1e3a8a"], [1, "#0b1022"]]) +
          glow("glow", "#fde047"),
        `<rect width="400" height="150" fill="url(#__sky)"/>
        <ellipse cx="90" cy="60" rx="38" ry="10" fill="#ffffff" opacity="0.45"/>
        <ellipse cx="118" cy="52" rx="24" ry="9" fill="#ffffff" opacity="0.45"/>
        <ellipse cx="320" cy="40" rx="44" ry="10" fill="#ffffff" opacity="0.4"/>
        <circle cx="200" cy="150" r="90" fill="url(#__glow)"><animate attributeName="r" values="80;100;80" dur="6s" repeatCount="indefinite"/></circle>
        <circle cx="200" cy="150" r="44" fill="#fcd34d"/>
        <rect y="150" width="400" height="90" fill="url(#__sea)"/>
        <rect x="160" y="158" width="80" height="3" rx="1.5" fill="#fde68a" opacity="0.85"/>
        <rect x="174" y="168" width="52" height="3" rx="1.5" fill="#fde68a" opacity="0.65"/>
        <rect x="184" y="180" width="32" height="3" rx="1.5" fill="#fde68a" opacity="0.45"/>
        <rect x="192" y="194" width="16" height="3" rx="1.5" fill="#fde68a" opacity="0.3"/>
        <path d="M110 80 q7 -7 14 0 q7 -7 14 0 M145 64 q5 -5 10 0 q5 -5 10 0 M285 92 q6 -6 12 0 q6 -6 12 0" fill="none" stroke="#1f2937" stroke-width="2" stroke-linecap="round"/>`
      ),
    },
    {
      key: "seedling",
      label: { en: "A seedling growing towards the sun", de: "Ein Keimling wächst der Sonne entgegen" },
      svg: svg(
        linear("bg", [[0, "#ecfccb"], [1, "#86efac"]]) + linear("pot", [[0, "#ea580c"], [1, "#9a3412"]]),
        `<rect width="400" height="240" fill="url(#__bg)"/>
        <g transform="translate(320 58)">
          <g stroke="#facc15" stroke-width="4" stroke-linecap="round">
            <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="30s" repeatCount="indefinite"/>
            <path d="M0 -34 V-44 M0 34 V44 M-34 0 H-44 M34 0 H44 M24 24 L31 31 M-24 -24 L-31 -31 M24 -24 L31 -31 M-24 24 L-31 31"/>
          </g>
          <circle r="24" fill="#facc15"/>
        </g>
        <path d="M0 214 Q200 194 400 214 L400 240 L0 240 Z" fill="#4d7c0f"/>
        <g>
          <animateTransform attributeName="transform" type="rotate" values="-2 200 160;2 200 160;-2 200 160" dur="5s" repeatCount="indefinite"/>
          <path d="M200 162 C200 132 196 110 202 80" fill="none" stroke="#15803d" stroke-width="5" stroke-linecap="round"/>
          <path d="M199 120 C180 100 158 104 150 114 C165 128 186 128 199 120 Z" fill="#22c55e"/>
          <path d="M201 98 C218 76 244 78 252 88 C238 104 216 106 201 98 Z" fill="#16a34a"/>
          <path d="M202 82 C196 72 200 62 206 58 C210 66 208 76 202 82 Z" fill="#4ade80"/>
        </g>
        <path d="M166 168 L234 168 L224 222 L176 222 Z" fill="url(#__pot)"/>
        <rect x="158" y="158" width="84" height="15" rx="4" fill="#ea580c"/>
        <path d="${starPath(130, 70, 7, 2.5)}" fill="#ffffff"><animate attributeName="opacity" values="0;1;0" dur="2.4s" repeatCount="indefinite"/></path>
        <path d="${starPath(262, 120, 5, 2)}" fill="#ffffff"><animate attributeName="opacity" values="1;0;1" dur="3s" repeatCount="indefinite"/></path>`
      ),
    },
    {
      key: "rocket",
      label: { en: "A rocket launching into the night sky", de: "Eine Rakete startet in den Nachthimmel" },
      svg: svg(
        linear("bg", [[0, "#020617"], [1, "#312e81"]]),
        `<rect width="400" height="240" fill="url(#__bg)"/>
        ${stars(21, 70, 240)}
        <circle cx="70" cy="55" r="22" fill="#e2e8f0"/>
        <circle cx="63" cy="50" r="5" fill="#cbd5e1"/>
        <circle cx="78" cy="63" r="3.5" fill="#cbd5e1"/>
        <g transform="rotate(15 200 120)">
          <g>
            <animateTransform attributeName="transform" type="translate" values="0 0;0 -6;0 0" dur="1.6s" repeatCount="indefinite"/>
            <path d="M184 170 Q200 236 216 170 Z" fill="#f97316"><animate attributeName="d" values="M184 170 Q200 236 216 170 Z;M184 170 Q200 212 216 170 Z;M184 170 Q200 236 216 170 Z" dur="0.4s" repeatCount="indefinite"/></path>
            <path d="M191 170 Q200 206 209 170 Z" fill="#fde047"><animate attributeName="d" values="M191 170 Q200 206 209 170 Z;M191 170 Q200 192 209 170 Z;M191 170 Q200 206 209 170 Z" dur="0.3s" repeatCount="indefinite"/></path>
            <path d="M178 132 L152 178 L179 168 Z" fill="#ef4444"/>
            <path d="M222 132 L248 178 L221 168 Z" fill="#ef4444"/>
            <path d="M200 38 C226 68 230 118 223 170 L177 170 C170 118 174 68 200 38 Z" fill="#f1f5f9"/>
            <path d="M200 38 C210 50 216 60 219 70 L181 70 C184 60 190 50 200 38 Z" fill="#ef4444"/>
            <circle cx="200" cy="104" r="13" fill="#38bdf8" stroke="#334155" stroke-width="4"/>
            <rect x="196" y="142" width="8" height="34" rx="3" fill="#dc2626"/>
          </g>
        </g>
        <g fill="#94a3b8" opacity="0.55">
          <circle cx="120" cy="236" r="28"/><circle cx="160" cy="244" r="34"/><circle cx="205" cy="250" r="30"/><circle cx="245" cy="242" r="32"/><circle cx="288" cy="238" r="26"/>
        </g>`
      ),
    },
    {
      key: "book",
      label: { en: "An open book and an idea", de: "Ein aufgeschlagenes Buch und eine Idee" },
      svg: svg(
        linear("bg", [[0, "#fef3c7"], [1, "#fdba74"]]) + glow("glow", "#fde047"),
        `<rect width="400" height="240" fill="url(#__bg)"/>
        <circle cx="200" cy="52" r="56" fill="url(#__glow)"><animate attributeName="opacity" values="0.6;1;0.6" dur="3s" repeatCount="indefinite"/></circle>
        <g stroke="#f59e0b" stroke-width="3" stroke-linecap="round"><path d="M200 14 V4 M228 24 L235 17 M172 24 L165 17 M240 52 H250 M160 52 H150"/></g>
        <circle cx="200" cy="50" r="20" fill="#fde047"/>
        <rect x="191" y="67" width="18" height="12" rx="3" fill="#78716c"/>
        <rect y="200" width="400" height="40" fill="#92400e"/>
        <path d="M96 118 L96 202 Q150 192 200 210 Q250 192 304 202 L304 118 Z" fill="#7c2d12"/>
        <path d="M200 124 Q156 104 108 112 L108 194 Q156 186 200 204 Z" fill="#fffbeb"/>
        <path d="M200 124 Q244 104 292 112 L292 194 Q244 186 200 204 Z" fill="#fff7ed"/>
        <path d="M200 124 L200 204" stroke="#d6d3d1" stroke-width="2"/>
        <path d="M122 128 L186 134 M122 140 L186 146 M122 152 L186 158 M122 164 L172 169 M214 134 L278 128 M214 146 L278 140 M214 158 L278 152 M214 170 L262 165" stroke="#d6d3d1" stroke-width="3" stroke-linecap="round"/>
        <rect x="322" y="166" width="34" height="34" rx="5" fill="#0ea5e9"/>
        <path d="M356 174 q14 0 14 10 q0 10 -14 10" fill="none" stroke="#0ea5e9" stroke-width="5"/>
        <path d="M332 158 q-6 -10 0 -20 q6 -10 0 -20 M346 158 q-6 -10 0 -20 q6 -10 0 -20" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"><animate attributeName="opacity" values="0.2;0.8;0.2" dur="2.5s" repeatCount="indefinite"/></path>`
      ),
    },
    {
      key: "road",
      label: { en: "A road leading to the finish line on the horizon", de: "Eine Straße führt zur Ziellinie am Horizont" },
      svg: svg(
        linear("sky", [[0, "#7dd3fc"], [1, "#fbcfe8"]]),
        `<rect width="400" height="240" fill="url(#__sky)"/>
        <circle cx="90" cy="70" r="26" fill="#fef08a"/>
        <g fill="#ffffff" opacity="0.85"><ellipse cx="280" cy="50" rx="34" ry="11"/><ellipse cx="304" cy="42" rx="22" ry="10"/><ellipse cx="170" cy="36" rx="26" ry="8"/></g>
        <path d="M0 140 Q80 105 160 128 T320 118 T400 125 L400 240 L0 240 Z" fill="#4ade80"/>
        <path d="M0 172 Q100 142 200 162 T400 152 L400 240 L0 240 Z" fill="#16a34a"/>
        <path d="M130 240 L195 128 L205 128 L270 240 Z" fill="#475569"/>
        <path d="M200 240 L200 130" stroke="#f8fafc" stroke-width="3" stroke-dasharray="12 10"><animate attributeName="stroke-dashoffset" from="0" to="22" dur="1.2s" repeatCount="indefinite"/></path>
        ${checkeredFlag(207, 98)}`
      ),
    },
    {
      key: "stairs",
      label: { en: "A figure climbing step by step towards a star", de: "Eine Figur steigt Stufe für Stufe zu einem Stern" },
      svg: svg(
        linear("bg", [[0, "#312e81"], [1, "#db2777"]]) + glow("glow", "#fde047"),
        `<rect width="400" height="240" fill="url(#__bg)"/>
        ${stars(33, 30, 140)}
        <circle cx="320" cy="50" r="48" fill="url(#__glow)"/>
        <path d="${starPath(320, 50, 22, 9)}" fill="#fde047"><animate attributeName="opacity" values="0.75;1;0.75" dur="2s" repeatCount="indefinite"/></path>
        <path d="M30 240 L30 212 L80 212 L80 186 L130 186 L130 160 L180 160 L180 134 L230 134 L230 108 L280 108 L280 82 L330 82 L330 240 Z" fill="#0f172a" opacity="0.85"/>
        <path d="M30 212 L80 212 M80 186 L130 186 M130 160 L180 160 M180 134 L230 134 M230 108 L280 108 M280 82 L330 82" stroke="#f472b6" stroke-width="3" stroke-linecap="round"/>
        <circle cx="152" cy="126" r="6" fill="#f8fafc"/>
        <path d="M152 133 L149 147 M149 147 L143 160 M149 147 L157 160 M151 137 L144 146 M151 137 L160 129" fill="none" stroke="#f8fafc" stroke-width="3" stroke-linecap="round"/>`
      ),
    },
    {
      key: "trophy",
      label: { en: "A golden trophy with confetti", de: "Ein goldener Pokal mit Konfetti" },
      svg: svg(
        linear("bg", [[0, "#0f766e"], [1, "#0f172a"]]) + linear("gold", [[0, "#fde047"], [1, "#f59e0b"]]),
        `<rect width="400" height="240" fill="url(#__bg)"/>
        <g fill="#ffffff" opacity="0.07">
          <animateTransform attributeName="transform" type="rotate" from="0 200 110" to="360 200 110" dur="40s" repeatCount="indefinite"/>
          ${rays(200, 110, 12, 300, 6)}
        </g>
        ${confetti(5, 45)}
        <path d="M162 72 C128 72 128 116 168 118" fill="none" stroke="#f59e0b" stroke-width="7" stroke-linecap="round"/>
        <path d="M238 72 C272 72 272 116 232 118" fill="none" stroke="#f59e0b" stroke-width="7" stroke-linecap="round"/>
        <path d="M158 58 L242 58 L236 106 C232 132 218 144 200 146 C182 144 168 132 164 106 Z" fill="url(#__gold)"/>
        <path d="M174 66 L186 66 L183 106 C182 120 186 130 192 136 C178 130 172 118 172 104 Z" fill="#ffffff" opacity="0.35"/>
        <path d="${starPath(200, 92, 13, 5.5)}" fill="#fff7ed" opacity="0.9"/>
        <rect x="192" y="146" width="16" height="22" fill="#d97706"/>
        <rect x="172" y="168" width="56" height="12" rx="3" fill="#b45309"/>
        <rect x="160" y="180" width="80" height="20" rx="4" fill="#78350f"/>
        <rect x="182" y="185" width="36" height="10" rx="2" fill="#fbbf24"/>`
      ),
    },
  ];

  /* ---------- API ---------- */

  let uid = 0;

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function pickSome(list, count) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, count);
  }

  function findScene(which) {
    if (typeof which === "number") return SCENES[which % SCENES.length];
    if (typeof which === "string") return SCENES.find((s) => s.key === which) || pick(SCENES);
    return pick(SCENES);
  }

  /** Creates the SVG element of a scene (random, by index or by key). */
  function sceneElement(which) {
    const scene = findScene(which);
    const prefix = `esbm${++uid}_`;
    const source = scene.svg.replace(/__([a-z0-9]+)/gi, `${prefix}$1`);
    const parsed = new DOMParser().parseFromString(source, "image/svg+xml");
    const el = document.importNode(parsed.documentElement, true);
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", scene.label[lang()]);
    return el;
  }

  /** Fills a <figure> with a motivational picture and quote. */
  function fill(figure, { scene, quote } = {}) {
    const q = quote || pick(texts().QUOTES);
    const art = document.createElement("div");
    art.className = "m-art";
    art.append(sceneElement(scene));
    const caption = document.createElement("figcaption");
    const text = document.createElement("span");
    text.className = "m-quote";
    text.textContent = quoteText(q);
    caption.append(text);
    if (q.by) {
      const by = document.createElement("cite");
      by.textContent = q.by;
      caption.append(by);
    }
    figure.replaceChildren(art, caption);
  }

  // Texts are always in the currently selected language (I18N.lang).
  root.Motivation = Object.freeze({
    TEXTS,
    get QUOTES() {
      return texts().QUOTES;
    },
    get PROMPTS() {
      return texts().PROMPTS;
    },
    get QUIPS() {
      return texts().QUIPS;
    },
    get ALTERNATIVES() {
      return texts().ALTERNATIVES;
    },
    quoteText,
    SCENES,
    pick,
    pickSome,
    sceneElement,
    fill,
  });
})(globalThis);
