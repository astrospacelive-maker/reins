/* Reins Studio. Plain JS, no build step. All untrusted text goes through textContent or esc(). */
"use strict";

// ---------------------------------------------------------------- utilities
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? "Cmd" : "Ctrl";

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v; // only ever used with esc()'d or static markup
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}

async function api(path, body) {
  const r = await fetch(path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (r.status === 401) {
    location.replace("/login.html");
    throw new Error("Signed out");
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}

let toastTimer;
function toast(msg, bad = false) {
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const t = h("div", { class: `toast${bad ? " bad" : ""}`, role: "status" }, msg);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 2600);
}

const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "k" : String(n));

// ---------------------------------------------------------------- icons (drawn SVG line icons)
const ICONS = {
  files: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  wand: '<path d="m4 20 11-11"/><path d="m14 4 1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/><path d="M19 12.5 19.6 14l1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  leaf: '<path d="M5 19c0-8 5-13 15-14-1 10-6 15-14 15"/><path d="M5 19 12 12"/>',
  plug: '<path d="M9 3v5M15 3v5"/><path d="M6 8h12v3a6 6 0 0 1-12 0z"/><path d="M12 17v4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m7 9 3 3-3 3M13 15h4"/>',
  spark: '<path d="M12 3c.5 4.5 2.5 6.5 7 7-4.5.5-6.5 2.5-7 7-.5-4.5-2.5-6.5-7-7 4.5-.5 6.5-2.5 7-7z"/>',
  send: '<path d="M4 12 20 4l-6 16-3-7z"/><path d="m11 13 9-9"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  chevdown: '<path d="m6 9 6 6 6-6"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  newfolder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 10v6M9 13h6"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  save: '<path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};
const icon = (name, cls = "") => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
const iconEl = (name, cls) => h("span", { html: icon(name, cls), style: "display:inline-flex" });
document.querySelectorAll("[data-icon]").forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon)));
$("#kbdHint").textContent = `${MOD} P`;

// ---------------------------------------------------------------- state
const S = {
  state: null,
  view: localStorage.getItem("reins.view") || "explorer",
  tabs: [], // {id, kind:'file'|'page', title, path?, model?, render?}
  active: null,
  expanded: new Set(JSON.parse(localStorage.getItem("reins.expanded") || '[""]')),
  terms: [],
  activeTerm: null,
  files: null,
};

// ---------------------------------------------------------------- theme
function applyTheme() {
  const pref = localStorage.getItem("reins.theme") || "system";
  const dark = pref === "dark" || (pref === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $("#themeBtn").innerHTML = icon(dark ? "sun" : "moon");
  if (window.monaco) monaco.editor.setTheme(dark ? "reins-dark" : "reins-light");
  S.terms.forEach((t) => (t.xterm.options.theme = termTheme()));
}
$("#themeBtn").addEventListener("click", () => {
  const dark = document.documentElement.dataset.theme === "dark";
  localStorage.setItem("reins.theme", dark ? "light" : "dark");
  applyTheme();
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
$("#logoutBtn").addEventListener("click", async () => {
  await api("/api/logout", {}).catch(() => {});
  location.replace("/login.html");
});

// ---------------------------------------------------------------- activity bar + sidebar
const VIEWS = [
  { id: "explorer", title: "Explorer", icon: "files", key: "E" },
  { id: "search", title: "Search", icon: "search", key: "F" },
  { id: "refine", title: "Prompt Studio", icon: "wand" },
  { id: "skills", title: "Skills", icon: "book" },
  { id: "supervisor", title: "Supervisor", icon: "shield" },
  { id: "savings", title: "Savings", icon: "leaf" },
  { id: "connect", title: "Connect AI", icon: "plug" },
];
const act = $("#activity");
VIEWS.forEach((v) =>
  act.append(h("button", { class: "act", "data-view": v.id, title: v.title, "aria-label": v.title, html: icon(v.icon), onclick: () => showView(v.id) })),
);
act.append(h("div", { class: "spacer" }));
act.append(h("button", { class: "act", "data-view": "settings", title: "Settings", html: icon("gear"), onclick: () => showView("settings") }));

function showView(id) {
  const app = $("#app");
  if (S.view === id && !app.classList.contains("no-side")) {
    app.classList.add("no-side");
    document.querySelectorAll(".act").forEach((b) => b.classList.remove("on"));
    return;
  }
  app.classList.remove("no-side");
  S.view = id;
  localStorage.setItem("reins.view", id);
  document.querySelectorAll(".act").forEach((b) => b.classList.toggle("on", b.dataset.view === id));
  const v = VIEWS.find((x) => x.id === id) || { title: "Settings" };
  $("#sideTitle").textContent = v.title;
  $("#sideActions").replaceChildren();
  $("#sideBody").replaceChildren();
  (SIDE[id] || (() => {}))();
  relayout();
}

function sideAction(name, title, fn) {
  $("#sideActions").append(h("button", { class: "icon-btn sm", title, "aria-label": title, html: icon(name), onclick: fn }));
}

const SIDE = {};

// ----- explorer
SIDE.explorer = () => {
  sideAction("plus", "New file", () => newEntry(false));
  sideAction("newfolder", "New folder", () => newEntry(true));
  sideAction("refresh", "Refresh", () => renderTree());
  renderTree();
};

async function renderTree() {
  const body = $("#sideBody");
  body.replaceChildren(h("div", { class: "group-title" }, S.state?.workspace || "Workspace"));
  const root = h("div");
  body.append(root);
  await renderDir("", root, 0);
}

async function renderDir(path, container, depth) {
  let items;
  try {
    items = await api(`/api/fs/list?path=${encodeURIComponent(path)}`);
  } catch (e) {
    container.append(h("div", { class: "empty" }, e.message));
    return;
  }
  for (const it of items) {
    const row = h("div", { class: "tree-row", style: `padding-left:${8 + depth * 14}px`, title: it.path, "data-path": it.path });
    if (it.dir) {
      const open = S.expanded.has(it.path);
      row.classList.toggle("open", open);
      row.innerHTML = icon("chev", "chev") + icon("folder", "folder");
      row.append(h("span", { class: "name" }, it.name));
      const kids = h("div", { class: open ? "" : "hidden" });
      row.addEventListener("click", async () => {
        const nowOpen = !S.expanded.has(it.path);
        nowOpen ? S.expanded.add(it.path) : S.expanded.delete(it.path);
        localStorage.setItem("reins.expanded", JSON.stringify([...S.expanded]));
        row.classList.toggle("open", nowOpen);
        kids.classList.toggle("hidden", !nowOpen);
        if (nowOpen && !kids.childElementCount) await renderDir(it.path, kids, depth + 1);
      });
      row.addEventListener("contextmenu", (e) => entryMenu(e, it));
      container.append(row, kids);
      if (open) await renderDir(it.path, kids, depth + 1);
    } else {
      row.innerHTML = `<span style="width:14px"></span>` + icon("file", "file");
      row.append(h("span", { class: "name" }, it.name));
      row.addEventListener("click", () => openFile(it.path));
      row.addEventListener("contextmenu", (e) => entryMenu(e, it));
      container.append(row);
    }
  }
  if (!items.length && depth === 0) container.append(h("div", { class: "empty" }, "This folder is empty."));
}

function entryMenu(e, it) {
  e.preventDefault();
  openPalette([
    { label: `Rename ${it.name}`, run: async () => {
      const to = prompt("New path", it.path);
      if (!to || to === it.path) return;
      await api("/api/fs/rename", { from: it.path, to }).then(() => (toast("Renamed"), renderTree(), (S.files = null))).catch((x) => toast(x.message, true));
    } },
    { label: `Delete ${it.name}`, run: async () => {
      if (!confirm(`Delete ${it.path}? This cannot be undone.`)) return;
      await api("/api/fs/delete", { path: it.path }).then(() => (toast("Deleted"), renderTree(), (S.files = null))).catch((x) => toast(x.message, true));
    } },
    { label: "Copy path", run: () => navigator.clipboard.writeText(it.path).then(() => toast("Path copied")) },
  ]);
}

async function newEntry(dir) {
  const p = prompt(dir ? "New folder path" : "New file path", "");
  if (!p) return;
  try {
    if (dir) await api("/api/fs/mkdir", { path: p });
    else await api("/api/fs/write", { path: p, content: "" });
    S.files = null;
    await renderTree();
    if (!dir) openFile(p);
  } catch (e) {
    toast(e.message, true);
  }
}

// ----- search
SIDE.search = () => {
  const input = h("input", { class: "input", placeholder: "Search in files", "aria-label": "Search in files" });
  const out = h("div", { style: "margin-top:8px" });
  let timer;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = input.value.trim();
      if (q.length < 2) return out.replaceChildren();
      const res = await api(`/api/fs/search?q=${encodeURIComponent(q)}`).catch((e) => (toast(e.message, true), []));
      out.replaceChildren(h("div", { class: "small muted", style: "margin:4px 4px 8px" }, `${res.length}${res.length >= 200 ? "+" : ""} results`));
      for (const r of res) {
        out.append(
          h("div", { class: "tree-row", style: "height:auto;padding:5px 8px;display:block", onclick: () => openFile(r.path, r.line) },
            h("div", { class: "small", style: "font-weight:600" }, `${r.path}:${r.line}`),
            h("div", { class: "small muted", style: "white-space:nowrap;overflow:hidden;text-overflow:ellipsis" }, r.text)),
        );
      }
    }, 250);
  });
  $("#sideBody").append(h("div", { style: "padding-top:4px" }, input, out));
  input.focus();
};

// ----- prompt studio (sidebar)
SIDE.refine = () => {
  const s = S.state?.savings;
  $("#sideBody").append(
    h("p", { class: "small muted", style: "margin:4px 6px 10px" }, "Write the way you talk. Reins turns it into a brief the AI cannot misread: goal, must, must-not, output, open questions and the right skills."),
    h("button", { class: "btn primary", style: "width:100%", onclick: openPromptStudio }, iconEl("wand"), "Open Prompt Studio"),
    h("div", { class: "group-title" }, "So far"),
    h("div", { class: "group" },
      row("Requests refined", fmt(s?.refines ?? 0)),
      row("Prompt tokens removed", fmt(s?.compressionSaved ?? 0))),
    h("p", { class: "small muted", style: "margin:4px 6px" }, `Tip: the composer under the editor does the same in one step. ${MOD} Enter refines, ${MOD} Shift Enter sends to the terminal.`),
  );
};

function row(title, val, sub) {
  return h("div", { class: "row" }, h("div", { class: "grow" }, h("div", { class: "title" }, title), sub ? h("div", { class: "sub" }, sub) : null), h("div", { class: "val" }, val));
}

// ----- skills
SIDE.skills = async () => {
  sideAction("plus", "New skill", openSkillEditor);
  const list = await api("/api/skills").catch(() => []);
  const g = h("div", { class: "group" });
  for (const s of list) {
    g.append(
      h("div", { class: "row click", onclick: () => openSkill(s) },
        h("div", { class: "grow" }, h("div", { class: "title" }, s.title), h("div", { class: "sub" }, s.summary)),
        h("span", { class: `tag ${s.source === "user" ? "info" : ""}` }, s.id)),
    );
  }
  $("#sideBody").append(h("div", { class: "group-title" }, `${list.length} skill libraries`), g);
};

// ----- supervisor
SIDE.supervisor = () => {
  sideAction("plus", "New supervised task", openTaskForm);
  const tasks = S.state?.tasks || [];
  const body = $("#sideBody");
  body.append(h("p", { class: "small muted", style: "margin:4px 6px 10px" }, "A task tells Reins what the AI is allowed to do. Off-track actions are redirected; three strikes lock the AI until it restates your goal."));
  if (!tasks.length) {
    body.append(h("div", { class: "empty" }, "No tasks yet."), h("button", { class: "btn primary", style: "width:100%", onclick: openTaskForm }, iconEl("plus"), "New task"));
    return;
  }
  const g = h("div", { class: "group" });
  for (const t of tasks) {
    const cls = t.status === "locked" ? "bad" : t.status === "done" ? "" : t.strikes ? "warn" : "ok";
    g.append(
      h("div", { class: "row click", onclick: () => openTask(t) },
        h("div", { class: "grow" }, h("div", { class: "title" }, t.goal), h("div", { class: "sub" }, `${t.steps}/${t.max_steps} steps · ${t.strikes} strikes · trust ${t.trust}`)),
        h("span", { class: `tag ${cls}` }, t.status)),
    );
  }
  body.append(h("div", { class: "group-title" }, "Tasks"), g);
};

// ----- savings
SIDE.savings = () => {
  const s = S.state?.savings;
  if (!s) return;
  $("#sideBody").append(
    h("div", { class: "group-title" }, "Saved"),
    h("div", { class: "group" },
      row("Total tokens saved", fmt(s.totalSaved)),
      row("Money saved", `$${s.usdSaved.toFixed(4)}`, `at $${s.pricePerMillion} per 1M tokens`)),
    h("div", { class: "group-title" }, "Measured"),
    h("div", { class: "group" },
      row("Requests refined", fmt(s.refines)),
      row("Prompt tokens before", fmt(s.promptTokensBefore)),
      row("Prompt tokens after", fmt(s.promptTokensAfter)),
      row("Removed by compression", fmt(s.compressionSaved))),
    h("div", { class: "group-title" }, "Estimated"),
    h("div", { class: "group" },
      row("Off-track actions stopped", fmt(s.blockedActions)),
      row("Strikes given", fmt(s.strikes)),
      row("Waste avoided", fmt(s.avoidedTokens), "stopped actions × tokens per wasted step")),
    h("div", { class: "group-title" }, "Agents"),
    h("div", { class: "group" },
      row("Verified AI clients", fmt(s.agentsVerified)),
      row("Tasks active / locked / done", `${s.tasks.active} / ${s.tasks.locked} / ${s.tasks.done}`)),
    h("p", { class: "small muted", style: "margin:6px" }, "Token counts use the o200k tokenizer; other models count slightly differently. Change the price with REINS_PRICE_PER_MTOK."),
  );
};

// ----- connect
SIDE.connect = async () => {
  const list = await api("/api/connect").catch(() => []);
  const body = $("#sideBody");
  body.append(h("p", { class: "small muted", style: "margin:4px 6px 10px" }, "Connect any AI client to Reins. Copy the setup and paste it where shown."));
  for (const c of list) {
    body.append(
      h("div", { class: "group", style: "padding:12px" },
        h("div", { style: "display:flex;align-items:center;gap:8px" },
          h("div", { class: "grow", style: "flex:1;min-width:0" }, h("div", { class: "title", style: "font-weight:600" }, c.name), h("div", { class: "small muted" }, c.where)),
          h("button", { class: "icon-btn sm", title: "Copy", html: icon("copy"), onclick: () => navigator.clipboard.writeText(c.snippet).then(() => toast("Copied")) })),
        h("pre", { style: "margin:8px 0 0;white-space:pre-wrap;word-break:break-all;font:11.5px/1.5 var(--mono);background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:8px" }, c.snippet),
        c.note ? h("div", { class: "small muted", style: "margin-top:6px" }, c.note) : null),
    );
  }
};

// ----- settings
SIDE.settings = () => {
  const theme = localStorage.getItem("reins.theme") || "system";
  const sel = h("select", { class: "input" }, ...["system", "light", "dark"].map((t) => h("option", { value: t, selected: t === theme }, t[0].toUpperCase() + t.slice(1))));
  sel.addEventListener("change", () => (localStorage.setItem("reins.theme", sel.value), applyTheme()));
  const size = h("input", { class: "input", type: "number", min: 10, max: 24, value: localStorage.getItem("reins.fontSize") || 13 });
  size.addEventListener("change", () => {
    localStorage.setItem("reins.fontSize", size.value);
    if (editor) editor.updateOptions({ fontSize: Number(size.value) });
    S.terms.forEach((t) => ((t.xterm.options.fontSize = Number(size.value)), t.fit.fit()));
  });
  $("#sideBody").append(
    h("div", { class: "field" }, h("label", {}, "Appearance"), sel),
    h("div", { class: "field" }, h("label", {}, "Editor and terminal font size"), size),
    h("div", { class: "group-title" }, "Security"),
    h("div", { class: "group" },
      row("Sign-in", "2FA", "Authenticator code, 12-hour session"),
      row("Server", "127.0.0.1", "Not reachable from other devices")),
    h("div", { class: "btns" },
      h("button", { class: "btn danger", onclick: async () => {
        if (!confirm("Rotate the MCP API token? HTTP clients will need the new token.")) return;
        await api("/api/token/rotate", {}).then(() => toast("New token created. Update your HTTP clients.")).catch((e) => toast(e.message, true));
      } }, iconEl("refresh"), "Rotate MCP token"),
      h("button", { class: "btn", onclick: () => $("#logoutBtn").click() }, iconEl("logout"), "Sign out")),
    h("p", { class: "small muted", style: "margin:12px 6px" }, "To reset 2FA, run reins 2fa in a terminal on this computer."),
  );
};

// ---------------------------------------------------------------- tabs + editor
let editor = null;
const LANG = { js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript", ts: "typescript", tsx: "typescript", json: "json", md: "markdown", css: "css", scss: "scss", html: "html", htm: "html", py: "python", rb: "ruby", go: "go", rs: "rust", java: "java", kt: "kotlin", swift: "swift", c: "c", h: "c", cpp: "cpp", cs: "csharp", php: "php", sh: "shell", bash: "shell", zsh: "shell", ps1: "powershell", yml: "yaml", yaml: "yaml", toml: "ini", ini: "ini", sql: "sql", xml: "xml", svg: "xml", dockerfile: "dockerfile", vue: "html", lua: "lua", r: "r", dart: "dart" };
const langOf = (p) => {
  const base = p.split("/").pop().toLowerCase();
  if (base === "dockerfile") return "dockerfile";
  return LANG[base.split(".").pop()] || "plaintext";
};

function initMonaco() {
  return new Promise((resolve) => {
    window.MonacoEnvironment = { getWorkerUrl: () => "data:text/javascript;charset=utf-8,self.onmessage=()=>{}" };
    require.config({ paths: { vs: "/vendor/monaco/vs" } });
    require(["vs/editor/editor.main"], () => {
      monaco.editor.defineTheme("reins-light", {
        base: "vs", inherit: true, rules: [],
        colors: { "editor.background": "#ffffff", "editorLineNumber.foreground": "#c7c7cc", "editorLineNumber.activeForeground": "#4d2cfc", "editor.selectionBackground": "#4d2cfc26", "editorCursor.foreground": "#4d2cfc", "editor.lineHighlightBackground": "#f2f2f7" },
      });
      monaco.editor.defineTheme("reins-dark", {
        base: "vs-dark", inherit: true, rules: [],
        colors: { "editor.background": "#1c1c1e", "editorLineNumber.foreground": "#48484a", "editorLineNumber.activeForeground": "#9d77f3", "editor.selectionBackground": "#7457ff40", "editorCursor.foreground": "#9d77f3", "editor.lineHighlightBackground": "#232326" },
      });
      // The browser cannot see the project's node_modules types, so semantic checks
      // would flag every import. Keep syntax errors, drop the false alarms.
      const ts = monaco.typescript || monaco.languages.typescript;
      for (const d of [ts?.typescriptDefaults, ts?.javascriptDefaults]) d?.setDiagnosticsOptions?.({ noSemanticValidation: true, noSyntaxValidation: false });
      editor = monaco.editor.create($("#monaco"), {
        automaticLayout: true,
        fontFamily: getComputedStyle(document.body).getPropertyValue("--mono"),
        fontSize: Number(localStorage.getItem("reins.fontSize") || 13),
        fontLigatures: true,
        minimap: { enabled: true, renderCharacters: false },
        smoothScrolling: true,
        cursorBlinking: "smooth",
        cursorSmoothCaretAnimation: "on",
        roundedSelection: true,
        padding: { top: 12 },
        scrollBeyondLastLine: false,
        renderLineHighlight: "all",
        bracketPairColorization: { enabled: true },
        stickyScroll: { enabled: true },
      });
      editor.onDidChangeCursorPosition((e) => ($("#stPos").textContent = `Ln ${e.position.lineNumber}, Col ${e.position.column}`));
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, saveActive);
      applyTheme();
      resolve();
    });
  });
}

async function openFile(path, line) {
  let tab = S.tabs.find((t) => t.kind === "file" && t.path === path);
  if (!tab) {
    let file;
    try {
      file = await api(`/api/fs/read?path=${encodeURIComponent(path)}`);
    } catch (e) {
      return toast(e.message, true);
    }
    if (file.binary) return toast("Binary file: not opened", true);
    const uri = monaco.Uri.parse(`file:///${path.replace(/^\/+/, "")}`);
    const model = monaco.editor.getModel(uri) || monaco.editor.createModel(file.content, langOf(path), uri);
    tab = { id: `f:${path}`, kind: "file", title: path.split("/").pop(), path, model, saved: model.getAlternativeVersionId() };
    model.onDidChangeContent(() => renderTabs());
    S.tabs.push(tab);
  }
  activate(tab.id);
  if (line) {
    editor.revealLineInCenter(line);
    editor.setPosition({ lineNumber: line, column: 1 });
  }
  editor.focus();
}

function openPage(id, title, render) {
  let tab = S.tabs.find((t) => t.id === id);
  if (!tab) {
    tab = { id, kind: "page", title, render };
    S.tabs.push(tab);
  } else tab.render = render;
  activate(id);
}

function activate(id) {
  S.active = id;
  const tab = S.tabs.find((t) => t.id === id);
  const page = $("#page");
  if (!tab) {
    page.classList.add("hidden");
    $("#monaco").style.visibility = "hidden";
  } else if (tab.kind === "file") {
    page.classList.add("hidden");
    $("#monaco").style.visibility = "visible";
    editor.setModel(tab.model);
    $("#stLang").textContent = tab.model.getLanguageId();
  } else {
    $("#monaco").style.visibility = "hidden";
    page.classList.remove("hidden");
    page.replaceChildren();
    tab.render(page);
    $("#stLang").textContent = "";
    $("#stPos").textContent = "";
  }
  renderTabs();
}

const isDirty = (t) => t.kind === "file" && t.model.getAlternativeVersionId() !== t.saved;

function renderTabs() {
  const bar = $("#tabs");
  bar.replaceChildren();
  for (const t of S.tabs) {
    const dirty = isDirty(t);
    const x = h("button", { class: "icon-btn sm x", title: dirty ? "Unsaved changes" : "Close", "aria-label": "Close", html: dirty ? '<span class="dot"></span>' : icon("x") });
    x.addEventListener("click", (e) => (e.stopPropagation(), closeTab(t.id)));
    bar.append(h("div", { class: `tab${t.id === S.active ? " on" : ""}`, role: "tab", title: t.path || t.title, onclick: () => activate(t.id), onauxclick: (e) => e.button === 1 && closeTab(t.id) },
      h("span", { html: icon(t.kind === "file" ? "file" : "spark") }), h("span", { class: "label" }, t.title), x));
  }
}

function closeTab(id) {
  const i = S.tabs.findIndex((t) => t.id === id);
  if (i < 0) return;
  const t = S.tabs[i];
  if (isDirty(t) && !confirm(`${t.title} has unsaved changes. Close anyway?`)) return;
  if (t.kind === "file") t.model.dispose();
  S.tabs.splice(i, 1);
  if (S.active === id) activate(S.tabs[Math.max(0, i - 1)]?.id);
  else renderTabs();
}

async function saveActive() {
  const t = S.tabs.find((x) => x.id === S.active);
  if (!t || t.kind !== "file") return;
  try {
    await api("/api/fs/write", { path: t.path, content: t.model.getValue() });
    t.saved = t.model.getAlternativeVersionId();
    renderTabs();
    toast(`Saved ${t.title}`);
  } catch (e) {
    toast(e.message, true);
  }
}

// ---------------------------------------------------------------- pages
function openWelcome() {
  openPage("p:welcome", "Welcome", (page) => {
    const card = (ic, title, text, fn) => h("div", { class: "card", tabindex: 0, onclick: fn, onkeydown: (e) => e.key === "Enter" && fn() }, h("div", { class: "ic", html: icon(ic) }), h("h3", {}, title), h("p", {}, text));
    page.append(
      h("div", { class: "welcome" },
        h("div", { class: "hero" }, h("img", { src: "/brand/icon-192.png", alt: "" }),
          h("div", {}, h("h1", {}, "Reins Studio"), h("p", { class: "lead", style: "margin:0" }, "An editor and terminal where AI works the way you meant: clear briefs, the right skills, and a supervisor that keeps it on task."))),
        h("div", { class: "cards" },
          card("wand", "Write it your way", "Prompt Studio turns a messy request into a precise brief.", openPromptStudio),
          card("terminal", "Run AI in the terminal", "Start Claude Code, Codex or Gemini CLI right here.", () => newTerminal("claude")),
          card("book", "Skill libraries", "Checklists for code, video, security, design and more.", () => showView("skills")),
          card("shield", "Supervise the AI", "Set the goal and scope. Reins redirects and locks when it strays.", openTaskForm),
          card("plug", "Connect your AI", "Claude, ChatGPT, Cursor, VS Code, Codex, Gemini.", () => showView("connect")),
          card("leaf", "See what you saved", "Measured and estimated token and money savings.", () => showView("savings"))),
        h("h2", {}, "Shortcuts"),
        h("div", { class: "group", style: "max-width:520px" },
          row("Quick open file", `${MOD} P`), row("Command palette", `${MOD} Shift P`), row("Save", `${MOD} S`),
          row("Toggle terminal", `${MOD} \``), row("Toggle sidebar", `${MOD} B`), row("Refine / send composer", `${MOD} Enter / ${MOD} Shift Enter`))),
    );
  });
}

function openPromptStudio() {
  openPage("p:prompt", "Prompt Studio", (page) => {
    const raw = h("textarea", { placeholder: "Example: hozir sayt qilib ber, iOS uslubida bo'lsin, emoji ishlatma, xavfsizligini tekshir va githubga qo'y", "aria-label": "Your request" });
    raw.value = sessionStorage.getItem("reins.raw") || "";
    const brief = h("pre", { class: "brief muted" }, "The brief appears here.");
    const meter = h("i", { style: "width:0%" });
    const stats = h("div", { class: "stats-line" });
    const tips = h("ul", { class: "small muted", style: "margin:8px 0 0;padding-left:18px" });
    let last = null;
    const run = async () => {
      const text = raw.value.trim();
      sessionStorage.setItem("reins.raw", raw.value);
      if (!text) return;
      try {
        last = await api("/api/refine", { text });
      } catch (e) {
        return toast(e.message, true);
      }
      brief.classList.remove("muted");
      brief.textContent = last.brief;
      meter.style.width = `${last.clarity}%`;
      const delta = last.tokensBefore - last.tokensAfter;
      stats.replaceChildren(
        h("span", {}, "Clarity ", h("b", {}, `${last.clarity}/100`)),
        h("span", {}, "Tokens ", h("b", {}, `${last.tokensBefore} → ${last.tokensAfter}`)),
        h("span", {}, delta > 0 ? "Saved " : "Added for structure ", h("b", {}, String(Math.abs(delta)))),
        h("span", {}, "Language ", h("b", {}, last.lang)),
        h("span", {}, "Skills ", h("b", {}, last.domains.join(", ") || "none")),
      );
      tips.replaceChildren(...last.tips.map((t) => h("li", {}, t)));
      refreshState();
    };
    raw.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") (e.preventDefault(), run());
    });
    page.append(
      h("h1", {}, "Prompt Studio"),
      h("p", { class: "lead" }, "Say it the way you would say it to a colleague. Reins removes filler, separates what must and must not happen, names the deliverable, flags what is unclear and picks the skills. It runs on this computer and costs no tokens."),
      h("div", { class: "split" },
        h("div", { class: "box" }, h("h3", { html: icon("eye") + "Your words" }), raw,
          h("div", { class: "btns" }, h("button", { class: "btn primary", onclick: run }, iconEl("wand"), "Refine"), h("span", { class: "small muted", style: "align-self:center" }, `${MOD} Enter`))),
        h("div", { class: "box" }, h("h3", { html: icon("spark") + "Brief for the AI" }), brief,
          h("div", { class: "meter", title: "Clarity" }, meter), stats, tips,
          h("div", { class: "btns" },
            h("button", { class: "btn", onclick: () => last && navigator.clipboard.writeText(last.brief).then(() => toast("Brief copied")) }, iconEl("copy"), "Copy"),
            h("button", { class: "btn", onclick: () => last && sendToTerminal(last.brief) }, iconEl("send"), "Send to terminal")))),
    );
    raw.focus();
  });
}

function mdToHtml(md) {
  // Escape first, then add a small, safe subset of Markdown.
  const lines = esc(md).split("\n");
  let html = "", inList = false, inCode = false;
  for (const l of lines) {
    if (l.startsWith("```")) {
      if (inList) (html += "</ul>"), (inList = false);
      html += inCode ? "</code></pre>" : "<pre><code>";
      inCode = !inCode;
      continue;
    }
    if (inCode) { html += l + "\n"; continue; }
    const inline = (s) => s.replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
    const m = l.match(/^(\s*)(?:[-*]|\d+\.)\s+(.*)$/);
    if (m) {
      if (!inList) (html += "<ul>"), (inList = true);
      html += `<li>${inline(m[2])}</li>`;
      continue;
    }
    if (inList) (html += "</ul>"), (inList = false);
    const hm = l.match(/^(#{1,3})\s+(.*)$/);
    if (hm) html += `<h${hm[1].length + 1}>${inline(hm[2])}</h${hm[1].length + 1}>`;
    else if (l.trim()) html += `<p>${inline(l)}</p>`;
  }
  if (inList) html += "</ul>";
  if (inCode) html += "</code></pre>";
  return html;
}

function openSkill(s) {
  openPage(`p:skill:${s.id}`, s.title, (page) => {
    page.append(
      h("div", { class: "btns", style: "margin:0 0 8px" }, h("span", { class: `tag ${s.source === "user" ? "info" : ""}` }, `${s.source} · ${s.id}`)),
      h("div", { class: "md", html: mdToHtml(s.body) }),
      h("h2", {}, "Triggers"),
      h("p", { class: "small muted" }, s.triggers.join(", ") || "none (always loaded)"),
    );
  });
}

function openSkillEditor() {
  openPage("p:newskill", "New skill", (page) => {
    const f = (label, el) => h("div", { class: "field" }, h("label", {}, label), el);
    const id = h("input", { class: "input", placeholder: "my-skill" });
    const title = h("input", { class: "input", placeholder: "What this skill is for" });
    const summary = h("input", { class: "input", placeholder: "One line summary" });
    const triggers = h("input", { class: "input", placeholder: "comma, separated, words that select this skill" });
    const body = h("textarea", { class: "textarea", rows: 14, placeholder: "# Checklist\n- step one\n- step two" });
    page.append(
      h("h1", {}, "New skill"),
      h("p", { class: "lead" }, "A skill is a checklist the AI loads before it works in a domain. It is saved on this computer in ~/.reins/skills."),
      h("div", { style: "max-width:720px" }, f("Id", id), f("Title", title), f("Summary", summary), f("Trigger words", triggers), f("Body (Markdown)", body),
        h("div", { class: "btns" }, h("button", { class: "btn primary", onclick: async () => {
          try {
            await api("/api/skills", { id: id.value.trim(), title: title.value, summary: summary.value, triggers: triggers.value, body: body.value });
            toast("Skill saved");
            showView("skills");
          } catch (e) {
            toast(e.message, true);
          }
        } }, iconEl("save"), "Save skill"))),
    );
  });
}

function openTaskForm() {
  openPage("p:newtask", "New task", (page) => {
    const f = (label, el, hint) => h("div", { class: "field" }, h("label", {}, label), el, hint ? h("div", { class: "small muted" }, hint) : null);
    const goal = h("textarea", { class: "textarea", rows: 3, placeholder: "What should the AI achieve?" });
    const plan = h("textarea", { class: "textarea", rows: 3, placeholder: "Optional: steps you expect" });
    const scope = h("input", { class: "input", placeholder: "src/, README.md" });
    const forbidden = h("input", { class: "input", placeholder: "rm -rf, package-lock.json, force push" });
    const steps = h("input", { class: "input", type: "number", value: 25, min: 1, max: 500 });
    page.append(
      h("h1", {}, "New supervised task"),
      h("p", { class: "lead" }, "While this task is active, Claude Code edits and commands are checked against it (with the Reins hooks installed), and MCP clients report to it with checkpoints."),
      h("div", { style: "max-width:720px" },
        f("Goal", goal), f("Plan", plan),
        f("Allowed paths", scope, "Comma separated path prefixes. Empty means anywhere."),
        f("Forbidden", forbidden, "Comma separated words or commands the AI must not use."),
        f("Step budget", steps),
        h("div", { class: "btns" }, h("button", { class: "btn primary", onclick: async () => {
          const split = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
          try {
            const t = await api("/api/tasks", { goal: goal.value.trim(), plan: plan.value.trim(), scope: split(scope.value), forbidden: split(forbidden.value), maxSteps: Number(steps.value) });
            toast(`Task ${t.id} started`);
            closeTab("p:newtask");
            await refreshState();
            showView("supervisor");
            openTask(t);
          } catch (e) {
            toast(e.message, true);
          }
        } }, iconEl("shield"), "Start task"))),
    );
    goal.focus();
  });
}

function openTask(t) {
  openPage(`p:task:${t.id}`, `Task ${t.id}`, (page) => {
    const cls = t.status === "locked" ? "bad" : t.status === "done" ? "" : t.strikes ? "warn" : "ok";
    const act = (path, label, ic, danger) => h("button", { class: `btn${danger ? " danger" : ""}`, onclick: async () => {
      try {
        const nt = await api(`/api/tasks/${t.id}/${path}`, {});
        toast(`Task ${nt.status}`);
        await refreshState();
        openTask(nt);
      } catch (e) {
        toast(e.message, true);
      }
    } }, iconEl(ic), label);
    page.append(
      h("div", { class: "btns", style: "margin:0 0 6px" }, h("span", { class: `tag ${cls}` }, t.status)),
      h("h1", {}, t.goal),
      t.lock_reason ? h("p", { class: "lead", style: "color:var(--red)" }, t.lock_reason) : null,
      h("div", { class: "group", style: "max-width:560px" },
        row("Steps", `${t.steps} / ${t.max_steps}`), row("Strikes", `${t.strikes} / 3`), row("Trust", `${t.trust} / 100`),
        row("Allowed paths", t.scope.join(", ") || "anywhere"), row("Forbidden", t.forbidden.join(", ") || "nothing listed")),
      h("h2", {}, "Plan"), h("pre", {}, t.plan),
      h("div", { class: "btns" },
        t.status !== "locked" ? act("lock", "Lock the AI", "lock", true) : act("unlock", "Unlock", "unlock"),
        t.status !== "done" ? act("finish", "Mark done", "check") : null),
    );
  });
}

// ---------------------------------------------------------------- terminals
function termTheme() {
  const dark = document.documentElement.dataset.theme === "dark";
  return dark
    ? { background: "#1c1c1e", foreground: "#f2f2f7", cursor: "#9d77f3", selectionBackground: "#7457ff55", black: "#1c1c1e", blue: "#7457ff", magenta: "#9d77f3", yellow: "#f2994a", green: "#30d158", red: "#ff453a", cyan: "#64d2ff", white: "#f2f2f7", brightBlack: "#636366" }
    : { background: "#ffffff", foreground: "#1c1c1e", cursor: "#4d2cfc", selectionBackground: "#4d2cfc33", black: "#1c1c1e", blue: "#4d2cfc", magenta: "#8e44d8", yellow: "#c46a1c", green: "#248a3d", red: "#d70015", cyan: "#0071a4", white: "#8e8e93", brightBlack: "#8e8e93" };
}

let termSeq = 0;
function newTerminal(cli = "") {
  if (S.state && !S.state.terminals) return toast("Terminals are unavailable: node-pty is not installed", true);
  const panel = $("#panel");
  panel.classList.remove("collapsed");
  const id = ++termSeq;
  const el = h("div", { class: "term" });
  $("#terms").append(el);
  $("#termEmpty").classList.add("hidden");
  const xterm = new Terminal({
    fontFamily: getComputedStyle(document.body).getPropertyValue("--mono"),
    fontSize: Number(localStorage.getItem("reins.fontSize") || 13),
    cursorBlink: true,
    allowProposedApi: false,
    theme: termTheme(),
    scrollback: 10000,
  });
  const fit = new FitAddon.FitAddon();
  xterm.loadAddon(fit);
  xterm.loadAddon(new WebLinksAddon.WebLinksAddon((e, uri) => window.open(uri, "_blank", "noopener")));
  xterm.open(el);
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const sock = new WebSocket(`${proto}://${location.host}/ws/term${cli ? `?cli=${encodeURIComponent(cli)}` : ""}`);
  const t = { id, cli, title: cli ? cli[0].toUpperCase() + cli.slice(1) : "Shell", el, xterm, fit, sock };
  sock.onmessage = (e) => xterm.write(e.data);
  sock.onclose = () => xterm.write("\r\n\x1b[90m[session ended]\x1b[0m\r\n");
  const resize = () => {
    try {
      fit.fit();
      if (sock.readyState === 1) sock.send(JSON.stringify({ t: "resize", c: xterm.cols, r: xterm.rows }));
    } catch { /* hidden */ }
  };
  sock.onopen = resize;
  xterm.onData((d) => sock.readyState === 1 && sock.send(JSON.stringify({ t: "in", d })));
  t.resize = resize;
  S.terms.push(t);
  focusTerm(id);
  return t;
}

function focusTerm(id) {
  S.activeTerm = id;
  S.terms.forEach((t) => t.el.classList.toggle("hidden", t.id !== id));
  const t = S.terms.find((x) => x.id === id);
  renderTermTabs();
  if (t) setTimeout(() => (t.resize(), t.xterm.focus()), 0);
}

function closeTerm(id) {
  const i = S.terms.findIndex((t) => t.id === id);
  if (i < 0) return;
  const t = S.terms[i];
  t.sock.close();
  t.xterm.dispose();
  t.el.remove();
  S.terms.splice(i, 1);
  if (!S.terms.length) {
    $("#termEmpty").classList.remove("hidden");
    S.activeTerm = null;
    renderTermTabs();
  } else focusTerm(S.terms[Math.max(0, i - 1)].id);
}

function renderTermTabs() {
  const bar = $("#termTabs");
  bar.replaceChildren();
  for (const t of S.terms) {
    const x = h("button", { class: "icon-btn sm", title: "Kill terminal", "aria-label": "Kill terminal", html: icon("x") });
    x.addEventListener("click", (e) => (e.stopPropagation(), closeTerm(t.id)));
    bar.append(h("div", { class: `term-tab${t.id === S.activeTerm ? " on" : ""}`, onclick: () => focusTerm(t.id) }, h("span", { html: icon(t.cli ? "spark" : "terminal") }), `${t.title} ${t.id}`, x));
  }
}

function sendToTerminal(text) {
  let t = S.terms.find((x) => x.id === S.activeTerm);
  if (!t) t = newTerminal("");
  const send = () => {
    // Bracketed paste keeps multi-line text together in AI CLIs, then Enter submits.
    t.sock.send(JSON.stringify({ t: "in", d: `\x1b[200~${text}\x1b[201~` }));
    setTimeout(() => t.sock.send(JSON.stringify({ t: "in", d: "\r" })), 120);
    t.xterm.focus();
  };
  t.sock.readyState === 1 ? send() : t.sock.addEventListener("open", () => setTimeout(send, 900), { once: true });
}

document.querySelectorAll("[data-new]").forEach((b) => b.addEventListener("click", () => newTerminal(b.dataset.new)));
$("#panelToggle").addEventListener("click", togglePanel);
function togglePanel() {
  const p = $("#panel");
  p.classList.toggle("collapsed");
  $("#panelToggle").innerHTML = icon(p.classList.contains("collapsed") ? "chev" : "chevdown");
  relayout();
}

// composer
const composer = $("#composer");
const composerMeta = $("#composerMeta");
composer.addEventListener("input", () => {
  composer.style.height = "auto";
  composer.style.height = Math.min(160, composer.scrollHeight) + "px";
  composerMeta.textContent = composer.value ? `${composer.value.trim().split(/\s+/).length} words` : "";
});
async function refineComposer() {
  const text = composer.value.trim();
  if (!text) return;
  try {
    const r = await api("/api/refine", { text });
    composer.value = r.brief;
    composer.dispatchEvent(new Event("input"));
    composerMeta.textContent = `clarity ${r.clarity} · ${r.tokensBefore}→${r.tokensAfter} tok`;
    refreshState();
  } catch (e) {
    toast(e.message, true);
  }
}
function sendComposer() {
  const text = composer.value.trim();
  if (!text) return;
  sendToTerminal(text);
  composer.value = "";
  composer.dispatchEvent(new Event("input"));
}
$("#refineBtn").addEventListener("click", refineComposer);
$("#sendBtn").addEventListener("click", sendComposer);
composer.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    e.shiftKey ? sendComposer() : refineComposer();
  }
});

// ---------------------------------------------------------------- resizers
function relayout() {
  S.terms.forEach((t) => t.el.classList.contains("hidden") || t.resize());
  if (editor) editor.layout();
}
window.addEventListener("resize", relayout);

function drag(handle, onMove) {
  handle.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    const move = (ev) => onMove(ev);
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      relayout();
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
  });
}
const savedSide = localStorage.getItem("reins.side");
if (savedSide) $("#app").style.setProperty("--side", savedSide);
drag($("#sideResizer"), (e) => {
  const w = Math.max(180, Math.min(600, e.clientX - 52));
  $("#app").style.setProperty("--side", `${w}px`);
  localStorage.setItem("reins.side", `${w}px`);
});
const savedPanel = localStorage.getItem("reins.panel");
if (savedPanel) $("#panel").style.setProperty("--panel", savedPanel);
drag($("#panelResizer"), (e) => {
  const hgt = Math.max(120, Math.min(window.innerHeight - 160, window.innerHeight - 24 - e.clientY));
  $("#panel").style.setProperty("--panel", `${hgt}px`);
  localStorage.setItem("reins.panel", `${hgt}px`);
  relayout();
});

// ---------------------------------------------------------------- command palette
function openPalette(items, placeholder = "Type a command") {
  closePalette();
  const overlay = h("div", { class: "overlay", onclick: closePalette });
  const input = h("input", { placeholder, "aria-label": placeholder });
  const list = h("ul", { role: "listbox" });
  const box = h("div", { class: "palette", role: "dialog" }, input, list);
  let sel = 0, shown = [];
  const score = (label, q) => {
    if (!q) return 1;
    const l = label.toLowerCase();
    let i = 0, s = 0;
    for (const ch of q) {
      const j = l.indexOf(ch, i);
      if (j < 0) return 0;
      s += j === i ? 2 : 1;
      i = j + 1;
    }
    return s + (l.includes(q) ? 10 : 0);
  };
  const render = () => {
    const q = input.value.toLowerCase().trim();
    shown = items.map((it) => ({ it, s: score(it.label, q) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 60).map((x) => x.it);
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    list.replaceChildren(...shown.map((it, i) => h("li", { class: i === sel ? "on" : "", role: "option", onclick: () => run(it) }, h("span", {}, it.label), it.hint ? h("span", { class: "hint" }, it.hint) : null)));
    list.children[sel]?.scrollIntoView({ block: "nearest" });
  };
  const run = (it) => {
    closePalette();
    it.run();
  };
  input.addEventListener("input", () => ((sel = 0), render()));
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") (e.preventDefault(), (sel = Math.min(shown.length - 1, sel + 1)), render());
    else if (e.key === "ArrowUp") (e.preventDefault(), (sel = Math.max(0, sel - 1)), render());
    else if (e.key === "Enter" && shown[sel]) run(shown[sel]);
    else if (e.key === "Escape") closePalette();
  });
  document.body.append(overlay, box);
  render();
  input.focus();
}
function closePalette() {
  document.querySelectorAll(".overlay,.palette").forEach((e) => e.remove());
}

const COMMANDS = () => [
  { label: "Prompt Studio: refine a request", run: openPromptStudio },
  { label: "Terminal: new shell", hint: `${MOD} \``, run: () => newTerminal("") },
  { label: "Terminal: start Claude Code", run: () => newTerminal("claude") },
  { label: "Terminal: start Codex CLI", run: () => newTerminal("codex") },
  { label: "Terminal: start Gemini CLI", run: () => newTerminal("gemini") },
  { label: "Supervisor: new task", run: openTaskForm },
  { label: "Skills: new skill", run: openSkillEditor },
  { label: "File: new file", run: () => newEntry(false) },
  { label: "File: new folder", run: () => newEntry(true) },
  { label: "File: save", hint: `${MOD} S`, run: saveActive },
  { label: "View: toggle sidebar", hint: `${MOD} B`, run: () => $("#app").classList.toggle("no-side") },
  { label: "View: toggle terminal panel", run: togglePanel },
  { label: "View: theme light", run: () => (localStorage.setItem("reins.theme", "light"), applyTheme()) },
  { label: "View: theme dark", run: () => (localStorage.setItem("reins.theme", "dark"), applyTheme()) },
  { label: "View: theme system", run: () => (localStorage.setItem("reins.theme", "system"), applyTheme()) },
  { label: "Help: welcome", run: openWelcome },
  ...VIEWS.map((v) => ({ label: `Show: ${v.title}`, run: () => showView(v.id) })),
  { label: "Account: sign out", run: () => $("#logoutBtn").click() },
];

async function quickOpen() {
  if (!S.files) S.files = await api("/api/fs/files").catch(() => []);
  openPalette(S.files.map((p) => ({ label: p, run: () => openFile(p) })), "Go to file");
}
$("#cmdCenter").addEventListener("click", quickOpen);

document.addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) return;
  const k = e.key.toLowerCase();
  if (k === "p" && e.shiftKey) (e.preventDefault(), openPalette(COMMANDS()));
  else if (k === "p") (e.preventDefault(), quickOpen());
  else if (k === "s") (e.preventDefault(), saveActive());
  else if (k === "b") (e.preventDefault(), $("#app").classList.toggle("no-side"), relayout());
  else if (e.key === "`") (e.preventDefault(), S.terms.length ? togglePanel() : newTerminal(""));
});
window.addEventListener("beforeunload", (e) => {
  if (S.tabs.some(isDirty)) e.preventDefault();
});

// ---------------------------------------------------------------- live state
async function refreshState() {
  try {
    S.state = await api("/api/state");
  } catch {
    return;
  }
  const s = S.state.savings;
  $("#wsName").textContent = S.state.workspace;
  $("#stWs").lastChild.textContent = S.state.workspace;
  $("#savedPill").replaceChildren(iconEl("leaf"), `${fmt(s.totalSaved)} saved`);
  $("#stSaved").lastChild.textContent = `${fmt(s.totalSaved)} tokens · $${s.usdSaved.toFixed(2)}`;
  const locked = S.state.tasks.find((t) => t.status === "locked");
  const active = S.state.tasks.find((t) => t.status === "active");
  $("#status").classList.toggle("locked", !!locked);
  $("#stTask").replaceChildren();
  if (locked) $("#stTask").append(iconEl("lock"), `AI locked: task ${locked.id}`);
  else if (active) $("#stTask").append(iconEl("shield"), `Supervising ${active.id} · trust ${active.trust}`);
  const badge = act.querySelector('[data-view="supervisor"] .badge');
  if (locked && !badge) act.querySelector('[data-view="supervisor"]').append(h("span", { class: "badge" }, "!"));
  if (!locked && badge) badge.remove();
  if (["savings", "supervisor"].includes(S.view) && !$("#app").classList.contains("no-side") && !document.activeElement?.closest?.(".sidebar")) {
    $("#sideBody").replaceChildren();
    $("#sideActions").replaceChildren();
    SIDE[S.view]();
  }
}
$("#savedPill").addEventListener("click", () => showView("savings"));

// ---------------------------------------------------------------- boot
(async function boot() {
  await refreshState();
  await initMonaco();
  const first = S.view;
  S.view = null; // showView toggles when called with the current view
  showView(first);
  openWelcome();
  setInterval(refreshState, 5000);
})();
