// Assistant panel inside Reins Studio. Talks only to the extension (postMessage); the extension
// talks to the Reins server and the AI terminals. No network access from here.
(function () {
  "use strict";
  const vscode = acquireVsCodeApi();
  const AGENTS = window.AGENTS || [];
  const MOD = window.MOD || "Ctrl";
  const saved = vscode.getState() || { text: "", ctx: [] };
  let st = { sessions: [], autoRefine: true, task: null, saved: null, online: false };
  let ctx = saved.ctx || [];

  const h = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k === "html") e.innerHTML = v; // only for our own SVG icons
      else e.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
    return e;
  };
  const I = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    sel: '<path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><path d="M8 10h8M8 14h5"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    send: '<path d="M5 12h13M13 6l6 6-6 6"/>',
    stop: '<rect x="7" y="7" width="10" height="10" rx="2"/>',
    wand: '<path d="M4 20 15 9M14 4v2M19 9h2M17.5 6.5 19 5M9 4l1 2"/>',
    shield: '<path d="M12 3 5 6v6c0 4 3 7.5 7 9 4-1.5 7-5 7-9V6z"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
  };
  const icon = (n) => h("span", { class: "ic", html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${I[n]}</svg>` });
  const persist = () => vscode.setState({ text: input?.value || "", ctx });

  const app = document.getElementById("app");
  let input;

  function render() {
    const has = st.sessions.length > 0;
    const head = h("div", { class: "head" },
      h("div", { class: "status" },
        h("span", { class: `dot ${st.online ? "on" : "off"}` }),
        st.online ? (st.saved ? `${fmt(st.saved.totalSaved)} tokens saved` : "Connected") : "Reins server offline"),
      st.task ? h("button", { class: `task ${st.task.status}`, title: st.task.goal, onclick: () => vscode.postMessage({ type: "command", id: "reins.supervisor.focus" }) },
        icon(st.task.status === "locked" ? "lock" : "shield"), st.task.status === "locked" ? "AI locked" : `trust ${st.task.trust}`) : null);

    const sessions = has
      ? h("div", { class: "sessions" }, ...st.sessions.map((s) => h("button", { class: `chip ${s.active ? "active" : ""}`, onclick: () => vscode.postMessage({ type: "focusSession", name: s.name }) }, s.name)),
          h("button", { class: "chip ghost", title: "New session", onclick: () => vscode.postMessage({ type: "command", id: "reins.newSession" }) }, icon("plus")))
      : h("div", { class: "empty" },
          h("div", { class: "title" }, "Work with an AI"),
          h("p", {}, "Pick an assistant. It runs in a terminal beside your code. Reins turns what you write into a clear brief and checks every action."),
          h("div", { class: "agents" }, ...AGENTS.map((a) => h("button", { class: "agent", onclick: () => vscode.postMessage({ type: "session", cli: a.cli }) },
            h("span", { class: "mono" }, a.name[0]), h("span", {}, h("b", {}, a.name), h("small", {}, a.sub))))));

    const chips = h("div", { class: "ctx" }, ...ctx.map((c, i) => h("span", { class: `pill ${c.kind}`, title: c.path || c.url || c.id || "" }, icon(c.kind === "file" ? "file" : c.kind === "sel" ? "sel" : c.kind === "skill" ? "book" : "globe"), c.label,
      h("button", { class: "x", title: "Remove", onclick: () => { ctx.splice(i, 1); persist(); render(); } }, icon("x")))));

    input = h("textarea", { rows: 4, placeholder: has ? "Write in your own words…" : "Write a message: a session starts on send", "aria-label": "Message" });
    input.value = saved.text || "";
    input.addEventListener("input", () => { saved.text = input.value; persist(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); refine(); }
    });

    const attach = (what, n, title) => h("button", { class: "tool", title, onclick: () => vscode.postMessage({ type: "attach", what }) }, icon(n));
    const auto = h("label", { class: "toggle", title: "Turn longer messages into a brief before sending" },
      h("input", { type: "checkbox", checked: st.autoRefine, onchange: (e) => vscode.postMessage({ type: "autoRefine", value: e.target.checked }) }), "Brief");
    const composer = h("div", { class: "composer" }, chips, input,
      h("div", { class: "bar" },
        attach("file", "file", "Attach the open file"), attach("sel", "sel", "Attach the selection"), attach("skill", "book", "Use a skill"), attach("url", "globe", "Add a web page"),
        h("span", { class: "grow" }),
        auto,
        h("button", { class: "tool", title: `Refine into a brief (${MOD}+Enter)`, onclick: refine }, icon("wand")),
        has ? h("button", { class: "tool", title: "Stop the AI (Ctrl+C)", onclick: () => vscode.postMessage({ type: "interrupt" }) }, icon("stop")) : null,
        h("button", { class: "send", title: "Send (Enter)", onclick: send }, icon("send"))),
    );
    const note = h("div", { id: "note", class: "note" });
    app.replaceChildren(head, sessions, h("div", { class: "spacer" }), note, composer);
  }

  function send() {
    const text = input.value.trim();
    if (!text && !ctx.length) return;
    vscode.postMessage({ type: "send", text, refine: st.autoRefine, ctx });
  }
  function refine() {
    const text = input.value.trim();
    if (text) vscode.postMessage({ type: "refine", text });
  }
  function fmt(n) {
    return n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "k" : String(n);
  }
  function showNote(text, cls = "") {
    const n = document.getElementById("note");
    if (!n) return;
    n.className = `note show ${cls}`;
    n.textContent = text;
  }

  window.addEventListener("message", (e) => {
    const m = e.data || {};
    if (m.type === "state") {
      const focused = document.activeElement === input;
      st = m;
      render();
      if (focused) input.focus();
    } else if (m.type === "ctx") {
      if (!ctx.some((c) => c.key === m.item.key)) ctx.push(m.item);
      persist();
      render();
      input.focus();
    } else if (m.type === "refined") {
      input.value = m.brief;
      saved.text = m.brief;
      persist();
      showNote(`Refined: ${m.meta}`);
    } else if (m.type === "sent") {
      input.value = "";
      saved.text = "";
      ctx = [];
      persist();
      render();
    } else if (m.type === "error") showNote(m.text, "err");
  });

  render();
  vscode.postMessage({ type: "ready" });
})();
