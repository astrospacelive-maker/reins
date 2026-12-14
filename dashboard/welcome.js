// First-run intro: hello in many languages, then name, role, developer type, a few details and the look.
// Saves to /api/profile with onboarded: true and opens the right place for the role.
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches || localStorage.getItem("reins.reduceMotion") === "1";
  const SVGNS = "http://www.w3.org/2000/svg";

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "class") el.className = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
    return el;
  }
  const ICON = {
    founder: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4.5L17 13H5"/>',
    developer: '<path d="m8 8-4 4 4 4"/><path d="m16 8 4 4-4 4"/><path d="m13.5 5-3 14"/>',
    marketer: '<path d="M4 10v4h3l8 4.5v-13L7 10z"/><path d="M18.5 9a4 4 0 0 1 0 6"/><path d="m7 14 1.2 5h2.3"/>',
    investor: '<path d="M4 20h16"/><path d="m5 16 4.5-5 3.5 3 6-7.5"/><path d="M15 6.5h4v4"/>',
    frontend: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9h17"/><path d="M9 9v10.5"/>',
    backend: '<rect x="4" y="4" width="16" height="6.5" rx="2"/><rect x="4" y="13.5" width="16" height="6.5" rx="2"/><path d="M8 7.25h.01M8 16.75h.01"/>',
    "full-stack": '<path d="m12 3.5 8.5 4.5L12 12.5 3.5 8z"/><path d="m3.5 12 8.5 4.5 8.5-4.5"/><path d="m3.5 16 8.5 4.5 8.5-4.5"/>',
    mobile: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
    "ai-ml": '<path d="m12 3 1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="m18.5 15 .8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
    devops: '<path d="M7.5 8.5a3.5 3.5 0 1 0 0 7c2.5 0 6.5-7 9-7a3.5 3.5 0 1 1 0 7c-2.5 0-6.5-7-9-7z"/>',
    data: '<ellipse cx="12" cy="5.5" rx="7" ry="2.5"/><path d="M5 5.5v13c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-13"/><path d="M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/>',
    game: '<path d="M7.5 8h9a4 4 0 0 1 3.9 4.9l-.8 3.6a2.2 2.2 0 0 1-3.8 1L14 15.5h-4l-1.8 2a2.2 2.2 0 0 1-3.8-1l-.8-3.6A4 4 0 0 1 7.5 8z"/><path d="M8 11v3M6.5 12.5h3M15.5 12h.01M17.5 13.5h.01"/>',
    security: '<path d="M12 3 5 6v5.5c0 4.4 3 7.9 7 9.5 4-1.6 7-5.1 7-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
    embedded: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    studio: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="m8 10-2 2 2 2"/><path d="m12 14h4"/>',
    rooms: '<circle cx="9" cy="9" r="3"/><path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><circle cx="17" cy="8" r="2.4"/><path d="M15.8 13.6c2.2-.3 4.2.9 4.7 3.9"/>',
    decks: '<rect x="3.5" y="4" width="17" height="11.5" rx="2"/><path d="M12 15.5V20M8.5 20h7"/><path d="m8 11.5 2.5-2.5 2 2 3-3.5"/>',
    socials: '<path d="M20 12a7.5 7.5 0 0 1-10.9 6.7L4 20l1.3-4.4A7.5 7.5 0 1 1 20 12z"/><path d="M9 11h.01M12.5 11h.01M16 11h.01"/>',
    shield: '<path d="M12 3 5 6v5.5c0 4.4 3 7.9 7 9.5 4-1.6 7-5.1 7-9.5V6z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    auto: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16a8 8 0 0 0 0-16z" fill="currentColor"/>',
    arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  };
  const icon = (n, size = 22) => {
    const s = document.createElementNS(SVGNS, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("width", size);
    s.setAttribute("height", size);
    s.setAttribute("fill", "none");
    s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "1.7");
    s.setAttribute("stroke-linecap", "round");
    s.setAttribute("stroke-linejoin", "round");
    s.setAttribute("aria-hidden", "true");
    s.innerHTML = ICON[n] || "";
    return s;
  };

  const HELLOS = [
    ["hello", "English"], ["salom", "O'zbekcha"], ["hola", "Español"], ["bonjour", "Français"],
    ["こんにちは", "日本語"], ["привет", "Русский"], ["merhaba", "Türkçe"], ["hallo", "Deutsch"],
    ["안녕하세요", "한국어"], ["ciao", "Italiano"], ["olá", "Português"], ["नमस्ते", "हिन्दी"],
    ["مرحبا", "العربية"], ["你好", "中文"], ["sälem", "Qazaqsha"], ["hej", "Svenska"],
  ];
  const ROLES = {
    founder: { label: "Founder", line: "You are building a company.", opens: ["studio", "rooms", "decks", "socials"] },
    developer: { label: "Developer", line: "You write the code.", opens: ["studio", "rooms", "socials"] },
    marketer: { label: "Marketer", line: "You grow the product.", opens: ["socials", "rooms"] },
    investor: { label: "Investor", line: "You back founders.", opens: ["socials", "decks"] },
  };
  const DEVS = [
    ["frontend", "Frontend"], ["backend", "Backend"], ["full-stack", "Full-stack"], ["mobile", "Mobile"], ["ai-ml", "AI / ML"],
    ["devops", "DevOps"], ["data", "Data"], ["game", "Game"], ["security", "Security"], ["embedded", "Embedded"],
  ];
  const OPENS = {
    studio: ["Reins Studio", "Code with Claude, Codex or Gemini, supervised and saving tokens."],
    rooms: ["Team rooms", "A closed room with your team: chat, shared code, reviews and merges."],
    decks: ["Pitch decks", "Founders share decks privately; investors see only what is shared with them."],
    socials: ["Reins Socials", "Feed, spaces, direct messages, events and news."],
  };
  const ABOUT = {
    founder: ["What are you building?", "Startup name", "Acme", "One line about it", "AI bookkeeping for small shops"],
    developer: ["Where do you work?", "Company or team", "Freelance", "Headline", "Backend engineer, Go and Postgres"],
    marketer: ["Where do you work?", "Company", "Acme", "Headline", "Growth and content for B2B SaaS"],
    investor: ["Tell founders about you", "Fund or firm", "Angel", "What you invest in", "Pre-seed, AI and fintech, Central Asia"],
  };
  const COLORS = ["#7c83f2", "#5bb98c", "#e0a458", "#e07a7a", "#5aa9e6", "#b38cf0", "#4cc0b5", "#d98cb3"];

  const st = { name: "", handle: "", handleTouched: false, role: "", devType: "", company: "", headline: "", color: COLORS[0], theme: localStorage.getItem("reins.theme") || "system" };
  const stage = $("#stage");
  const dots = $("#dots");
  const back = $("#back");
  let at = 0;
  let helloTimer = 0;
  let busy = false;

  const steps = () => ["hello", "welcome", "name", "role", ...(st.role === "developer" ? ["dev"] : []), "about", "look", "done"];
  const slug = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 24);
  const initials = (s) => (s.trim().split(/\s+/).map((w) => [...w][0] || "").join("").slice(0, 2) || "R").toUpperCase();
  const handleOk = (x) => !x || /^[a-z0-9_]{3,24}$/.test(x);

  // ---------------------------------------------------------------- navigation
  function go(i) {
    const list = steps();
    i = Math.max(0, Math.min(list.length - 1, i));
    clearTimeout(helloTimer);
    const old = stage.firstElementChild;
    const fwd = i >= at;
    at = i;
    const scene = SCENES[list[i]]();
    scene.classList.add("wl-scene", fwd ? "in-fwd" : "in-back");
    if (old) {
      old.classList.add(fwd ? "out-fwd" : "out-back");
      old.setAttribute("aria-hidden", "true");
      setTimeout(() => old.remove(), still ? 0 : 520);
    }
    stage.append(scene);
    requestAnimationFrame(() => requestAnimationFrame(() => scene.classList.add("on")));
    back.hidden = i === 0 || list[i] === "done";
    $("#skip").hidden = list[i] === "done";
    dots.replaceChildren(...list.map((_, k) => h("i", { class: k === i ? "on" : k < i ? "past" : "" })));
    const f = scene.querySelector("[autofocus]") || scene.querySelector(".wl-primary");
    if (f) setTimeout(() => f.focus({ preventScroll: true }), still ? 0 : 380);
  }
  const next = () => go(at + 1);
  back.addEventListener("click", () => go(at - 1));
  $("#skip").addEventListener("click", () => finish(true));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !back.hidden) return go(at - 1);
    if (e.key !== "Enter" || e.isComposing) return;
    const btn = stage.lastElementChild?.querySelector(".wl-primary");
    if (btn && !btn.disabled && e.target.tagName !== "BUTTON") {
      e.preventDefault();
      btn.click();
    }
  });

  const primary = (label, onclick, attrs = {}) => h("button", { class: "wl-primary", type: "button", onclick, ...attrs }, label, icon("arrow", 18));
  const head = (title, sub) => [h("h1", { class: "wl-h" }, title), sub ? h("p", { class: "wl-sub" }, sub) : null];

  // ---------------------------------------------------------------- scenes
  const SCENES = {
    hello() {
      const svg = document.createElementNS(SVGNS, "svg");
      svg.setAttribute("viewBox", "0 0 900 300");
      svg.setAttribute("class", "wl-hello");
      svg.setAttribute("role", "img");
      const text = document.createElementNS(SVGNS, "text");
      text.setAttribute("x", "450");
      text.setAttribute("y", "190");
      text.setAttribute("text-anchor", "middle");
      svg.append(text);
      const lang = h("div", { class: "wl-lang" });
      const begin = h("button", { class: "wl-primary wl-begin", type: "button", onclick: next }, "Get started", icon("arrow", 18));
      const scene = h("section", { class: "wl-hello-scene", onclick: (e) => e.target === scene && next() }, svg, lang, begin,
        h("p", { class: "wl-hint" }, "Press Enter to begin"));
      let k = 0;
      const show = () => {
        const [word, name] = HELLOS[k % HELLOS.length];
        text.textContent = word;
        svg.setAttribute("aria-label", `${word} (${name})`);
        text.style.fontSize = "190px";
        // Fit long words into the frame.
        const w = text.getComputedTextLength?.() || 0;
        if (w > 820) text.style.fontSize = `${Math.floor(190 * (820 / w))}px`;
        text.classList.remove("draw");
        void text.getBBox?.();
        text.classList.add("draw");
        lang.textContent = name;
        lang.classList.remove("show");
        void lang.offsetWidth;
        lang.classList.add("show");
        k++;
        helloTimer = setTimeout(show, still ? 2600 : 3200);
      };
      requestAnimationFrame(show);
      setTimeout(() => scene.classList.add("ready"), still ? 0 : 1600);
      return scene;
    },

    welcome() {
      return h("section", { class: "wl-center" },
        h("div", { class: "wl-logo" }, h("img", { src: "/brand/icon-192.png", alt: "" }), h("i"), h("i")),
        ...head("Welcome to Reins", "An AI studio that keeps your AI honest, and a place to build with your team. Let's set it up for you; it takes a minute."),
        h("div", { class: "wl-points" },
          point("shield", "Private by default", "Everything stays on this computer until you choose to share."),
          point("studio", "Your AI, supervised", "Every action is checked before it runs."),
          point("rooms", "Your team, close", "Rooms, reviews and decks in one place.")),
        primary("Continue", next));
    },

    name() {
      const av = h("div", { class: "wl-avatar" });
      const paint = () => {
        av.textContent = initials(st.name);
        av.style.setProperty("--av", st.color);
      };
      const err = h("div", { class: "wl-err", role: "alert" });
      const go_ = primary("Continue", () => {
        if (!handleOk(st.handle)) return (err.textContent = "Handle: 3 to 24 letters, digits or _");
        next();
      }, { disabled: !st.name.trim() });
      const handle = h("input", { class: "wl-input wl-handle", value: st.handle, maxlength: "24", spellcheck: "false", "aria-label": "Handle",
        oninput: (e) => {
          st.handleTouched = true;
          st.handle = e.target.value.replace(/^@/, "").toLowerCase().replace(/[^a-z0-9_]/g, "");
          e.target.value = st.handle;
          err.textContent = "";
        } });
      const name = h("input", { class: "wl-input wl-name", value: st.name, maxlength: "60", placeholder: "Your name", autocomplete: "name", autofocus: true, "aria-label": "Your name",
        oninput: (e) => {
          st.name = e.target.value;
          if (!st.handleTouched) handle.value = st.handle = slug(st.name);
          go_.disabled = !st.name.trim();
          paint();
        } });
      const sw = h("div", { class: "wl-swatches", role: "radiogroup", "aria-label": "Colour" },
        COLORS.map((c) => h("button", { type: "button", class: c === st.color ? "on" : "", style: `--c:${c}`, "aria-label": c, role: "radio", "aria-checked": String(c === st.color),
          onclick: (e) => {
            st.color = c;
            sw.querySelectorAll("button").forEach((b) => { b.classList.toggle("on", b === e.currentTarget); b.setAttribute("aria-checked", String(b === e.currentTarget)); });
            paint();
          } })));
      paint();
      return h("section", { class: "wl-center" },
        av, ...head("What should we call you?", "Your name appears on your profile and, when you join, in Reins Socials."),
        h("div", { class: "wl-form" }, name, h("label", { class: "wl-at" }, h("span", {}, "@"), handle), sw, err),
        go_);
    },

    role() {
      const go_ = primary("Continue", next, { disabled: !st.role });
      const cards = Object.entries(ROLES).map(([k, r]) =>
        h("button", { type: "button", class: `wl-role${st.role === k ? " on" : ""}`, role: "radio", "aria-checked": String(st.role === k), "data-role": k,
          onclick: (e) => {
            st.role = k;
            if (k !== "developer") st.devType = "";
            grid.querySelectorAll(".wl-role").forEach((b) => { b.classList.toggle("on", b === e.currentTarget); b.setAttribute("aria-checked", String(b === e.currentTarget)); });
            go_.disabled = false;
          },
          ondblclick: () => next() },
          h("span", { class: "wl-role-ic" }, icon(k, 26)),
          h("b", {}, r.label), h("span", { class: "wl-role-line" }, r.line),
          h("span", { class: "wl-opens" }, r.opens.map((o) => h("span", {}, OPENS[o][0]))),
          h("span", { class: "wl-tick" }, icon("check", 14))));
      const grid = h("div", { class: "wl-roles", role: "radiogroup", "aria-label": "Role" }, cards);
      return h("section", { class: "wl-center wide" },
        ...head(`Nice to meet you${st.name.trim() ? ", " + st.name.trim().split(/\s+/)[0] : ""}.`, "What brings you to Reins? This shapes what opens first. You can change it later in Settings."),
        grid, go_);
    },

    dev() {
      const go_ = primary("Continue", next, { disabled: !st.devType });
      const grid = h("div", { class: "wl-chips", role: "radiogroup", "aria-label": "Developer type" },
        DEVS.map(([k, l]) => h("button", { type: "button", class: st.devType === k ? "on" : "", role: "radio", "aria-checked": String(st.devType === k),
          onclick: (e) => {
            st.devType = k;
            grid.querySelectorAll("button").forEach((b) => { b.classList.toggle("on", b === e.currentTarget); b.setAttribute("aria-checked", String(b === e.currentTarget)); });
            go_.disabled = false;
          },
          ondblclick: () => next() }, icon(k, 20), h("span", {}, l))));
      return h("section", { class: "wl-center wide" },
        ...head("What kind of developer are you?", "Pick the closest one. Founders can find you by it when they build a team."),
        grid, go_);
    },

    about() {
      const [title, l1, p1, l2, p2] = ABOUT[st.role] || ABOUT.developer;
      const a = h("input", { class: "wl-input", value: st.company, maxlength: "80", placeholder: p1, autofocus: true, "aria-label": l1, oninput: (e) => (st.company = e.target.value) });
      const b = h("input", { class: "wl-input", value: st.headline, maxlength: "120", placeholder: p2, "aria-label": l2, oninput: (e) => (st.headline = e.target.value) });
      return h("section", { class: "wl-center" },
        h("span", { class: "wl-badge" }, icon(st.role || "developer", 28)),
        ...head(title, "Optional. It helps the right people find you."),
        h("div", { class: "wl-form" }, h("label", { class: "wl-field" }, h("span", {}, l1), a), h("label", { class: "wl-field" }, h("span", {}, l2), b)),
        h("div", { class: "wl-row" }, primary(st.company || st.headline ? "Continue" : "Skip for now", next)));
    },

    look() {
      const set = (t) => {
        st.theme = t;
        localStorage.setItem("reins.theme", t);
        const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
        document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
        grid.querySelectorAll(".wl-look").forEach((x) => { x.classList.toggle("on", x.dataset.t === t); x.setAttribute("aria-checked", String(x.dataset.t === t)); });
      };
      const card = (t, label, ic) => h("button", { type: "button", class: `wl-look${st.theme === t ? " on" : ""}`, "data-t": t, role: "radio", "aria-checked": String(st.theme === t), onclick: () => set(t) },
        h("span", { class: `wl-mini ${t}` }, h("i"), h("i"), h("i")),
        h("span", { class: "wl-look-l" }, icon(ic, 16), label));
      const grid = h("div", { class: "wl-looks", role: "radiogroup", "aria-label": "Appearance" },
        card("light", "Light", "sun"), card("dark", "Dark", "moon"), card("system", "Auto", "auto"));
      return h("section", { class: "wl-center wide" },
        ...head("Choose your look", "Calm colours that are easy on the eyes. Auto follows your system."),
        grid, primary("Continue", next));
    },

    done() {
      const r = ROLES[st.role];
      const first = st.name.trim().split(/\s+/)[0] || "there";
      const list = (r ? r.opens : ["studio", "socials"]).map((o, i) =>
        h("div", { class: "wl-open", style: `--i:${i}` }, h("span", { class: "wl-open-ic" }, icon(o, 20)), h("div", {}, h("b", {}, OPENS[o][0]), h("span", {}, OPENS[o][1]))));
      const err = h("div", { class: "wl-err", role: "alert" });
      const btn = primary(dest().label, () => finish(false, btn, err));
      return h("section", { class: "wl-center" },
        h("div", { class: "wl-done-mark" }, icon("check", 34)),
        ...head(`You're all set, ${first}.`, r ? `As a ${st.role === "developer" && st.devType ? (st.devType === "ai-ml" ? "AI / ML" : (DEVS.find((d) => d[0] === st.devType)?.[1] || "").toLowerCase()) + " developer" : r.label.toLowerCase()}, this is open for you:` : "This is open for you:"),
        h("div", { class: "wl-opens-list" }, list),
        btn, err);
    },
  };
  function point(ic, title, text) {
    return h("div", { class: "wl-point" }, h("span", { class: "wl-point-ic" }, icon(ic, 18)), h("div", {}, h("b", {}, title), h("span", {}, text)));
  }
  /** Founders and developers start in the studio; marketers and investors in Socials. */
  function dest() {
    const social = st.role === "marketer" || st.role === "investor";
    return social && window.REINS_SOCIAL ? { href: "/social.html", label: "Open Reins Socials" } : { href: "/", label: "Open Reins" };
  }

  async function finish(skipped, btn, err) {
    if (busy) return;
    busy = true;
    if (btn) btn.disabled = true;
    const body = skipped ? { onboarded: true } : {
      name: st.name.trim(), handle: st.handle, role: st.role, devType: st.devType, company: st.company.trim(), headline: st.headline.trim(), color: st.color, onboarded: true,
    };
    if (!skipped && !body.name) delete body.name;
    try {
      const r = await fetch("/api/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (r.status === 401) return location.replace("/login.html");
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      document.body.classList.add("leaving");
      setTimeout(() => location.replace(skipped ? "/" : dest().href), still ? 0 : 450);
    } catch (e) {
      busy = false;
      if (btn) btn.disabled = false;
      if (err) err.textContent = e.message;
      else alert(e.message);
    }
  }

  // ---------------------------------------------------------------- drifting light dust
  function dust() {
    const c = $("#dust");
    if (still || !c.getContext) return;
    const x = c.getContext("2d");
    let W = 0, H = 0, mx = 0, my = 0;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const fit = () => {
      W = c.width = innerWidth * dpr;
      H = c.height = innerHeight * dpr;
    };
    fit();
    addEventListener("resize", fit);
    addEventListener("pointermove", (e) => {
      mx = (e.clientX / innerWidth - 0.5) * 2;
      my = (e.clientY / innerHeight - 0.5) * 2;
      document.documentElement.style.setProperty("--mx", mx.toFixed(3));
      document.documentElement.style.setProperty("--my", my.toFixed(3));
    });
    const P = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7, s: 0.6 + Math.random() * 1.6, t: Math.random() * 6.28 }));
    const tick = (now) => {
      if (!document.hidden) {
        x.clearRect(0, 0, W, H);
        const dark = document.documentElement.dataset.theme === "dark";
        for (const p of P) {
          p.y -= 0.00012 * p.z;
          p.t += 0.01;
          if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
          const px = (p.x + Math.sin(p.t) * 0.004 + mx * 0.012 * p.z) * W;
          const py = (p.y + my * 0.012 * p.z) * H;
          const a = (0.25 + 0.35 * Math.sin(now / 1400 + p.t)) * p.z;
          x.beginPath();
          x.fillStyle = dark ? `rgba(170,178,255,${a * 0.55})` : `rgba(90,80,200,${a * 0.35})`;
          x.arc(px, py, p.s * dpr * p.z, 0, 6.283);
          x.fill();
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- start
  fetch("/api/profile").then((r) => {
    if (r.status === 401) return location.replace("/login.html");
    return r.json();
  }).then((p) => {
    if (p && typeof p === "object") {
      Object.assign(st, { name: p.name || "", handle: p.handle || "", role: p.role || "", devType: p.devType || "", company: p.company || "", headline: p.headline || "", color: p.color || COLORS[0] });
      st.handleTouched = !!p.handle;
    }
  }).catch(() => {}).finally(() => {
    dust();
    go(0);
  });
})();
