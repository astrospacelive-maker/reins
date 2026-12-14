// Settings page (like VS Code's Settings editor), the user's professional profile, and the
// internet speed in the status bar. Loaded after app.js and uses its helpers (h, icon, api, toast...).
"use strict";

Object.assign(ICONS, {
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1 0 1.5-.7 1.5-1.5 0-1.2-1-1.5-1-2.5s.8-1.5 2-1.5H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 15.8a5 5 0 0 1 6.4 0"/><circle cx="12" cy="19" r="1"/>',
  wifiOff: '<path d="M3 3l18 18M8.8 15.8a5 5 0 0 1 6.4 0M5.5 12.5a9.5 9.5 0 0 1 4-2.2M14.5 10.3a9.6 9.6 0 0 1 4 2.2M2.5 9a14 14 0 0 1 5-3M12 5a14 14 0 0 1 9.5 4"/><circle cx="12" cy="19" r="1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  pin: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 12h18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
});

const ROLE_LABEL = { founder: "Founder", developer: "Developer", marketer: "Marketer", investor: "Investor" };
const DEV_LABEL = { frontend: "Frontend", backend: "Backend", "full-stack": "Full-stack", mobile: "Mobile", "ai-ml": "AI / ML", devops: "DevOps", data: "Data", game: "Game", security: "Security", embedded: "Embedded" };
const PROFILE_COLORS = ["#7c83f2", "#5bb98c", "#e0a458", "#e07a7a", "#5aa9e6", "#b38cf0", "#4cc0b5", "#d98cb3"];
const roleText = (p) => (p.role ? (p.role === "developer" && p.devType ? `${DEV_LABEL[p.devType] || p.devType} developer` : ROLE_LABEL[p.role]) : "");
const initials = (name) => (name || "You").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "Y";

S.profile = null;
async function loadProfile() {
  S.profile = await api("/api/profile").catch(() => null);
  renderProfileButton();
  return S.profile;
}
function avatarEl(p, size = 28) {
  const box = h("span", { class: "avatar", style: `width:${size}px;height:${size}px;--av:${p?.color || "#7c83f2"};font-size:${Math.round(size * 0.4)}px` });
  if (p?.avatar) box.append(h("img", { src: p.avatar, alt: "" }));
  else box.textContent = initials(p?.name);
  return box;
}

// ------------------------------------------------------------------ profile button (top right)
function renderProfileButton() {
  let btn = $("#profileBtn");
  if (!btn) {
    btn = h("button", { class: "profile-btn", id: "profileBtn", type: "button", "aria-label": "Your profile", onclick: openProfileMenu });
    $(".title-actions").append(btn);
    $("#logoutBtn").classList.add("hidden"); // sign out lives in the profile menu
  }
  const p = S.profile || {};
  btn.title = p.name ? `${p.name}${p.role ? ` · ${roleText(p)}` : ""}` : "Set up your profile";
  btn.replaceChildren(avatarEl(p, 26));
}
function openProfileMenu() {
  const p = S.profile || {};
  closeDrop();
  document.body.append(h("div", { class: "overlay clear drop", onclick: closeDrop }));
  const item = (ic, label, fn, k) => h("button", { class: "dd-item", type: "button", role: "menuitem", onclick: () => (closeDrop(), fn()) }, h("span", { class: "ck", html: icon(ic) }), h("span", { class: "lb" }, label), k ? h("span", { class: "kb" }, k) : "");
  const card = h("div", { class: "dropdown profile-menu", role: "menu", "data-level": "0" },
    h("div", { class: "pm-head" }, avatarEl(p, 44),
      h("div", { class: "grow" },
        h("div", { class: "pm-name" }, p.name || "Your profile"),
        h("div", { class: "pm-sub" }, p.handle ? `@${p.handle}` : "Not set up yet"),
        p.role ? h("span", { class: "role-badge" }, roleText(p)) : "")),
    p.headline ? h("div", { class: "pm-headline" }, p.headline) : "",
    h("div", { class: "sep" }),
    item("user", "View profile", () => openProfile(false)),
    item("edit", "Edit profile", () => openProfile(true)),
    item("gear", "Settings", () => openSettings(), `${MOD} ,`),
    item("help", "Keyboard shortcuts", shortcutsSheet),
    h("div", { class: "sep" }),
    item("logout", "Sign out", () => $("#logoutBtn").click()));
  document.body.append(card);
  const r = $("#profileBtn").getBoundingClientRect();
  card.style.top = `${r.bottom + 6}px`;
  card.style.left = `${Math.max(8, r.right - card.offsetWidth)}px`;
  card.querySelector(".dd-item")?.focus();
  card.addEventListener("keydown", (e) => e.key === "Escape" && closeDrop());
}

// ------------------------------------------------------------------ profile page
function openProfile(editing = false) {
  openPage("p:profile", "Profile", (page) => renderProfile(page, editing));
  const t = S.tabs.find((x) => x.id === "p:profile");
  if (t) t.icon = "user";
  renderTabs();
}
function localTime(tz) {
  try {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: tz || undefined });
  } catch {
    return "";
  }
}
function renderProfile(page, editing) {
  const p = S.profile || {};
  if (editing || !p.name) return renderProfileForm(page);
  const chip = (ic, text) => (text ? h("span", { class: "pf-chip" }, iconEl(ic), text) : "");
  page.append(h("div", { class: "pf" },
    h("div", { class: "pf-cover", style: `--av:${p.color}` }),
    h("div", { class: "pf-top" },
      avatarEl(p, 104),
      h("div", { class: "grow" },
        h("h1", {}, p.name),
        h("div", { class: "pf-handle" }, p.handle ? `@${p.handle}` : "", p.role ? h("span", { class: "role-badge" }, roleText(p)) : ""),
        p.headline ? h("p", { class: "pf-headline" }, p.headline) : ""),
      h("button", { class: "btn", type: "button", onclick: () => openProfile(true) }, iconEl("edit"), "Edit profile")),
    h("div", { class: "pf-meta" },
      chip("briefcase", p.company), chip("pin", p.location),
      p.timezone ? chip("clock", `${localTime(p.timezone)} local time`) : "",
      ...p.links.map((l) => h("a", { class: "pf-chip link", href: l, target: "_blank", rel: "noopener noreferrer" }, iconEl("link"), l.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "")))),
    p.bio ? h("section", {}, h("h2", {}, "About"), h("p", { class: "pf-bio" }, p.bio)) : "",
    p.skills.length ? h("section", {}, h("h2", {}, "Skills"), h("div", { class: "pf-skills" }, ...p.skills.map((s) => h("span", { class: "skill" }, s)))) : "",
    h("section", {}, h("h2", {}, "On this computer"),
      h("div", { class: "group", style: "max-width:560px" },
        row("Workspace", (S.system?.workspace || "").split(/[\\/]/).pop(), "The folder Reins is working in"),
        row("Studio", p.role === "marketer" || p.role === "investor" ? "Socials first" : "Code and AI", "Changes with your role")))));
}
function renderProfileForm(page) {
  const p = { ...(S.profile || {}) };
  const f = {};
  const field = (key, label, el, hint) => ((f[key] = el), h("label", { class: "pf-field" }, h("span", {}, label), el, hint ? h("small", {}, hint) : ""));
  const input = (key, ph, max) => h("input", { class: "input", value: p[key] || "", placeholder: ph, maxlength: max });
  let avatar = p.avatar || "";
  let color = p.color || PROFILE_COLORS[0];
  const preview = h("div", { class: "pf-av-edit" });
  const paintAv = () => preview.replaceChildren(avatarEl({ ...p, avatar, color, name: f.name?.value || p.name }, 96));
  const file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", class: "hidden" });
  file.addEventListener("change", async () => {
    const fl = file.files[0];
    if (!fl) return;
    if (fl.size > 8e6) return toast("Pick a photo under 8 MB", true);
    avatar = await squareImage(fl, 256).catch((e) => (toast(e.message, true), avatar));
    paintAv();
  });
  const swatches = h("div", { class: "swatches" }, ...PROFILE_COLORS.map((c) => h("button", { type: "button", class: `sw${c === color ? " on" : ""}`, style: `--c:${c}`, title: c, "aria-label": `Colour ${c}`, onclick: (e) => {
    color = c;
    swatches.querySelectorAll(".sw").forEach((s) => s.classList.toggle("on", s === e.currentTarget));
    paintAv();
  } })));
  const role = h("select", { class: "input" }, h("option", { value: "" }, "Choose…"), ...Object.entries(ROLE_LABEL).map(([v, l]) => h("option", { value: v, selected: v === p.role }, l)));
  const dev = h("select", { class: "input" }, h("option", { value: "" }, "What kind?"), ...Object.entries(DEV_LABEL).map(([v, l]) => h("option", { value: v, selected: v === p.devType }, l)));
  const devWrap = field("devType", "Developer type", dev);
  const syncDev = () => devWrap.classList.toggle("hidden", role.value !== "developer");
  role.addEventListener("change", syncDev);
  const zones = (Intl.supportedValuesOf?.("timeZone") || [Intl.DateTimeFormat().resolvedOptions().timeZone]);
  const tz = h("select", { class: "input" }, h("option", { value: "" }, "Not shown"), ...zones.map((z) => h("option", { value: z, selected: z === (p.timezone || "") }, z.replace(/_/g, " "))));
  const bio = h("textarea", { class: "input", rows: 5, maxlength: 2000, placeholder: "What you build, what you are looking for." });
  bio.value = p.bio || "";
  const links = h("textarea", { class: "input", rows: 3, placeholder: "https://github.com/you\nhttps://linkedin.com/in/you" });
  links.value = (p.links || []).join("\n");
  const save = async () => {
    const body = {
      name: f.name.value, handle: f.handle.value, role: role.value, devType: dev.value, headline: f.headline.value, company: f.company.value,
      location: f.location.value, timezone: tz.value, bio: bio.value, skills: f.skills.value, links: links.value.split(/\s+/).filter(Boolean), avatar, color,
    };
    if (!body.name.trim()) return toast("Add your name", true);
    try {
      S.profile = await api("/api/profile", body);
      renderProfileButton();
      applyRole();
      toast("Profile saved");
      openProfile(false);
    } catch (e) {
      toast(e.message, true);
    }
  };
  page.append(h("div", { class: "pf pf-edit" },
    h("h1", {}, "Edit profile"),
    h("p", { class: "muted" }, "Shown on your profile and, when you join, in Reins Socials. Stored on this computer."),
    h("div", { class: "pf-photo" }, preview,
      h("div", {},
        h("div", { class: "btns" },
          h("button", { class: "btn", type: "button", onclick: () => file.click() }, iconEl("camera"), "Upload photo"),
          h("button", { class: "btn ghost", type: "button", onclick: () => ((avatar = ""), paintAv()) }, "Remove")),
        h("small", { class: "muted" }, "Or pick a colour for your initials"), swatches), file),
    h("div", { class: "pf-grid" },
      field("name", "Full name", input("name", "Ada Lovelace", 60)),
      field("handle", "Handle", input("handle", "ada", 24), "3-24 letters, digits or _"),
      field("role", "Role", role), devWrap,
      field("headline", "Headline", input("headline", "Building the fastest invoicing app for freelancers", 120)),
      field("company", "Company or startup", input("company", "Acme", 80)),
      field("location", "Location", input("location", "Tashkent, Uzbekistan", 80)),
      field("timezone", "Time zone", tz),
      h("label", { class: "pf-field wide" }, h("span", {}, "About"), bio),
      field("skills", "Skills", input("skills", "TypeScript, Product, Fundraising", 400), "Comma separated, up to 20"),
      h("label", { class: "pf-field wide" }, h("span", {}, "Links"), links, h("small", {}, "One per line, https:// only"))),
    h("div", { class: "btns" },
      h("button", { class: "btn primary", type: "button", onclick: save }, "Save profile"),
      S.profile?.name ? h("button", { class: "btn ghost", type: "button", onclick: () => openProfile(false) }, "Cancel") : "")));
  f.skills.value = (p.skills || []).join(", ");
  syncDev();
  paintAv();
  f.name.addEventListener("input", paintAv);
}
/** Crops an image to a centred square and returns a small WebP (or JPEG) data URL. */
function squareImage(file, size) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const s = Math.min(img.width, img.height);
      c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(img.src);
      let out = c.toDataURL("image/webp", 0.85);
      if (!out.startsWith("data:image/webp")) out = c.toDataURL("image/jpeg", 0.85);
      resolve(out);
    };
    img.onerror = () => reject(new Error("That image could not be read"));
    img.src = URL.createObjectURL(file);
  });
}

// ------------------------------------------------------------------ role: who sees the coding studio
function applyRole() {
  const r = S.profile?.role;
  document.documentElement.dataset.role = r || "";
}

// ------------------------------------------------------------------ settings
const pref = (k, d) => localStorage.getItem(`reins.${k}`) ?? d;
const setPref = (k, v) => localStorage.setItem(`reins.${k}`, String(v));
function applyEditorPrefs() {
  if (!editor) return;
  editor.updateOptions({
    fontSize: Number(pref("fontSize", 13)),
    tabSize: Number(pref("tabSize", 2)),
    wordWrap: pref("wrap", "0") === "1" ? "on" : "off",
    minimap: { enabled: pref("minimap", "0") === "1", renderCharacters: false },
    lineNumbers: pref("lineNumbers", "on"),
    stickyScroll: { enabled: pref("sticky", "1") === "1" },
    fontLigatures: pref("ligatures", "1") === "1",
    renderWhitespace: pref("whitespace", "selection"),
    cursorBlinking: pref("cursorBlink", "smooth"),
  });
  for (const m of monaco.editor.getModels()) m.updateOptions({ tabSize: Number(pref("tabSize", 2)) });
}
function applyTermPrefs() {
  [...S.terms, ...D.sessions].forEach((t) => {
    if (!t.xterm) return;
    t.xterm.options.fontSize = Number(pref("fontSize", 13));
    t.xterm.options.cursorBlink = pref("termBlink", "1") === "1";
    t.fit?.fit();
  });
}
function applyMotion() {
  document.documentElement.classList.toggle("reduce-motion", pref("reduceMotion", "0") === "1");
}
applyMotion();

// Apply the saved editor options once Monaco is ready.
const waitEditor = setInterval(() => {
  if (!editor) return;
  clearInterval(waitEditor);
  applyEditorPrefs();
}, 300);

const SETTINGS = [
  { id: "account", title: "Account", icon: "user" },
  { id: "appearance", title: "Appearance", icon: "palette" },
  { id: "editor", title: "Editor", icon: "code" },
  { id: "terminal", title: "Terminal", icon: "terminal" },
  { id: "ai", title: "AI and models", icon: "spark" },
  { id: "network", title: "Network", icon: "wifi" },
  { id: "privacy", title: "Privacy and security", icon: "lock" },
  { id: "about", title: "About", icon: "info" },
];

function openSettings(section) {
  openPage("p:settings", "Settings", (page) => renderSettings(page, section));
  const t = S.tabs.find((x) => x.id === "p:settings");
  if (t) t.icon = "gear";
  renderTabs();
}

function renderSettings(page, section) {
  const content = h("div", { class: "set-content" });
  const search = h("input", { class: "input set-search", type: "search", placeholder: "Search settings", "aria-label": "Search settings" });
  // Inside the VS Code studio, editor, terminal and look are VS Code's own settings.
  const secs = EMBED ? SETTINGS.filter((s) => !["appearance", "editor", "terminal"].includes(s.id)) : SETTINGS;
  const nav = h("nav", { class: "set-nav" }, ...secs.map((s) => h("button", { type: "button", "data-sec": s.id, onclick: () => go(s.id) }, iconEl(s.icon), s.title)));
  let picked = 0; // a click on the list wins over the scroll position for a moment
  const go = (id) => {
    picked = Date.now();
    search.value = "";
    filter();
    content.querySelector(`[data-section="${id}"]`)?.scrollIntoView({ block: "start", behavior: pref("reduceMotion", "0") === "1" ? "auto" : "smooth" });
    nav.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.sec === id));
  };
  const filter = () => {
    const q = search.value.trim().toLowerCase();
    content.querySelectorAll(".set-row").forEach((r) => r.classList.toggle("hidden", !!q && !r.dataset.find.includes(q)));
    content.querySelectorAll(".set-sec").forEach((s) => s.classList.toggle("hidden", !!q && !s.querySelector(".set-row:not(.hidden)")));
    empty.classList.toggle("hidden", !q || !!content.querySelector(".set-row:not(.hidden)"));
  };
  const empty = h("p", { class: "muted hidden", style: "padding:24px 4px" }, "No setting matches. Try other words.");
  search.addEventListener("input", filter);
  page.append(h("div", { class: "set-page" },
    h("div", { class: "set-side" }, h("h1", {}, "Settings"), nav),
    h("div", { class: "set-main" }, search, empty, content)));
  for (const s of secs) content.append(h("section", { class: "set-sec", "data-section": s.id }, h("h2", {}, iconEl(s.icon), s.title), ...SECTIONS[s.id]()));
  content.addEventListener("scroll", () => {
    if (Date.now() - picked < 1200) return;
    const secs = [...content.querySelectorAll(".set-sec:not(.hidden)")];
    const cur = secs.find((x) => x.offsetTop + x.offsetHeight - content.scrollTop > 60);
    if (cur) nav.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.sec === cur.dataset.section));
  });
  setTimeout(() => go(section || "account"), 0);
}

/** One setting: title, description, control. `find` holds extra words for search. */
function setRow(title, desc, control, find = "") {
  return h("div", { class: "set-row", "data-find": `${title} ${desc} ${find}`.toLowerCase() },
    h("div", { class: "grow" }, h("div", { class: "set-t" }, title), desc ? h("div", { class: "set-d" }, desc) : ""),
    h("div", { class: "set-c" }, control));
}
function sel(value, options, onChange) {
  const s = h("select", { class: "input" }, ...options.map(([v, l]) => h("option", { value: v, selected: String(v) === String(value) }, l)));
  s.addEventListener("change", () => onChange(s.value));
  return s;
}
function toggle(on, onChange, label) {
  const i = h("input", { type: "checkbox", role: "switch", checked: on, "aria-label": label || "Toggle" });
  i.addEventListener("change", () => onChange(i.checked));
  return h("label", { class: "switch" }, i, h("span", {}));
}
function num(value, min, max, onChange, step = 1) {
  const i = h("input", { class: "input num", type: "number", min, max, step, value });
  i.addEventListener("change", () => {
    const v = Math.max(min, Math.min(max, Number(i.value) || min));
    i.value = v;
    onChange(v);
  });
  return i;
}
const button = (label, fn, cls = "btn") => h("button", { class: cls, type: "button", onclick: fn }, label);

const SECTIONS = {
  account() {
    const p = S.profile || {};
    return [
      h("div", { class: "set-account" }, avatarEl(p, 56),
        h("div", { class: "grow" }, h("div", { class: "set-t" }, p.name || "No profile yet"), h("div", { class: "set-d" }, [p.handle && `@${p.handle}`, roleText(p), p.headline].filter(Boolean).join(" · ") || "Add your name, role and photo.")),
        button(p.name ? "Edit profile" : "Set up profile", () => openProfile(true), "btn primary")),
      setRow("Role", "Founders and developers get the coding studio. Marketers and investors start in Socials; they can still open the studio.", sel(p.role || "", [["", "Not set"], ...Object.entries(ROLE_LABEL)], async (v) => {
        S.profile = await api("/api/profile", { role: v, ...(v === "developer" && !S.profile?.devType ? { devType: "full-stack" } : {}) }).catch((e) => (toast(e.message, true), S.profile));
        renderProfileButton();
        applyRole();
        toast("Role saved");
      }), "founder developer marketer investor"),
      setRow("Welcome tour", "Play the intro again: hello, your name, role and look.", button("Replay intro", () => window.top.location.assign("/welcome.html")), "intro onboarding welcome tour"),
    ];
  },
  appearance() {
    return [
      setRow("Theme", "Light, dark, or follow your system.", sel(pref("theme", "system"), [["system", "Same as system"], ["light", "Light"], ["dark", "Dark"]], (v) => setTheme(v)), "color colour mode"),
      setRow("Layout density", "Compact fits more on the screen.", sel(pref("density", "comfortable"), [["comfortable", "Comfortable"], ["compact", "Compact"]], setDensity)),
      setRow("Text size", "Editor, terminal and AI chat.", num(pref("fontSize", 13), 9, 28, (v) => (setPref("fontSize", v), applyEditorPrefs(), applyTermPrefs(), document.documentElement.style.setProperty("--chat-size", `${v}px`))), "font zoom"),
      setRow("Reduce motion", "Turns off animations and smooth scrolling.", toggle(pref("reduceMotion", "0") === "1", (on) => (setPref("reduceMotion", on ? "1" : "0"), applyMotion())), "animation accessibility"),
      setRow("Open the AI panel at start", "Show the assistant on the right when Reins opens.", toggle(pref("aiOpen", "1") !== "0", (on) => setPref("aiOpen", on ? "1" : "0"))),
    ];
  },
  editor() {
    return [
      setRow("Tab size", "Spaces per indent.", sel(pref("tabSize", 2), [[2, "2"], [4, "4"], [8, "8"]], (v) => (setPref("tabSize", v), applyEditorPrefs())), "indent"),
      setRow("Word wrap", "Wrap long lines to the window.", toggle(pref("wrap", "0") === "1", (on) => (setPref("wrap", on ? "1" : "0"), applyEditorPrefs()))),
      setRow("Minimap", "The small code overview on the right.", toggle(pref("minimap", "0") === "1", (on) => (setPref("minimap", on ? "1" : "0"), applyEditorPrefs()))),
      setRow("Line numbers", "", sel(pref("lineNumbers", "on"), [["on", "On"], ["relative", "Relative"], ["off", "Off"]], (v) => (setPref("lineNumbers", v), applyEditorPrefs()))),
      setRow("Sticky scroll", "Keeps the current function's first line at the top.", toggle(pref("sticky", "1") === "1", (on) => (setPref("sticky", on ? "1" : "0"), applyEditorPrefs()))),
      setRow("Font ligatures", "Joins symbols like => and !==.", toggle(pref("ligatures", "1") === "1", (on) => (setPref("ligatures", on ? "1" : "0"), applyEditorPrefs()))),
      setRow("Show whitespace", "", sel(pref("whitespace", "selection"), [["none", "Never"], ["selection", "In selection"], ["boundary", "Between words"], ["all", "Always"]], (v) => (setPref("whitespace", v), applyEditorPrefs())), "spaces tabs"),
      setRow("Cursor", "", sel(pref("cursorBlink", "smooth"), [["smooth", "Smooth"], ["blink", "Blink"], ["solid", "Solid"], ["phase", "Phase"]], (v) => (setPref("cursorBlink", v), applyEditorPrefs()))),
      setRow("Auto save", "Save files by themselves a second after you stop typing (also in the File menu).", toggle(autoSave, (on) => on !== autoSave && toggleAutoSave()), "save"),
    ];
  },
  terminal() {
    return [
      setRow("Cursor blink", "", toggle(pref("termBlink", "1") === "1", (on) => (setPref("termBlink", on ? "1" : "0"), applyTermPrefs()))),
      setRow("Default shell", "Reins uses your system shell: PowerShell on Windows, zsh on macOS, bash on Linux.", h("span", { class: "set-v" }, { win32: "PowerShell", darwin: "zsh", linux: "bash" }[S.system?.os] || "System shell")),
      setRow("Show the terminal at start", "Otherwise open it from the top bar or Terminal > New Terminal.", toggle(pref("panelOpen", "0") === "1", (on) => setPref("panelOpen", on ? "1" : "0"))),
      setRow("Open a terminal now", "", button("New terminal", () => (typeof newTerminal === "function" ? (newTerminal(""), $("#panel").classList.remove("collapsed"), relayout()) : null))),
    ];
  },
  ai() {
    const claudes = CHAT_MODELS.map((m) => [m[0], m[1]]);
    if (EMBED) return [h("div", { class: "set-embed" }, freeModelsSection())]; // the chat defaults belong to the light studio
    return [
      setRow("Default assistant view", "Claude as a chat (like the Claude Code panel) or in a terminal.", sel(pref("claudeView", "chat"), [["chat", "Chat"], ["terminal", "Terminal"]], (v) => setPref("claudeView", v)), "claude"),
      setRow("Default chat mode", "Ask before every change, allow edits, or plan only.", sel(pref("chatMode", "ask"), CHAT_MODES.map(([k, l]) => [k, l]), (v) => setPref("chatMode", v)), "permission"),
      setRow("Default model", "Used for new Claude chats.", sel(pref("chatModel", "default"), claudes, (v) => setPref("chatModel", v)), "opus sonnet haiku fable"),
      setRow("Default effort", "", sel(pref("chatEffort", ""), EFFORTS.map((e) => [e[0], e[1]]), (v) => setPref("chatEffort", v)), "thinking"),
      setRow("Refine long messages", "Turn what you write into a clear brief before it is sent.", toggle(pref("autoRefine", "1") !== "0", (on) => (setPref("autoRefine", on ? "1" : "0"), ($("#autoRefine").checked = on))), "brief prompt"),
      h("div", { class: "set-embed" }, freeModelsSection()),
    ];
  },
  network() {
    const out = h("div", { class: "speed-card" }, speedView(NET.last));
    return [
      setRow("Show internet speed", `${EMBED ? "In the title bar" : "In the status bar"}: download, upload and delay, checked about once a minute while Reins is open.`, toggle(pref("netspeed", "1") !== "0", (on) => (setPref("netspeed", on ? "1" : "0"), startNet())), "speed wifi"),
      setRow("Speed test", "A fuller test (about 10 MB down, 3 MB up). Uses speed.cloudflare.com.", button("Run test", async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        b.textContent = "Testing…";
        const r = await netCheck(true);
        out.replaceChildren(speedView(r));
        b.disabled = false;
        b.textContent = "Run test";
      }), "internet bandwidth"),
      out,
    ];
  },
  privacy() {
    return [
      setRow("Sign-in", "An authenticator code (2FA) is needed to open Reins. To reset it, run reins 2fa in a terminal on this computer.", h("span", { class: "set-v ok" }, iconEl("lock"), "2FA on"), "two factor authenticator totp"),
      setRow("Session length", "You are signed out after 12 hours.", h("span", { class: "set-v" }, "12 hours")),
      setRow("Who can reach Reins", "Only this computer (127.0.0.1). Other devices on your network cannot open it.", h("span", { class: "set-v" }, "This computer only"), "server network"),
      setRow("MCP token", "AI apps that connect over HTTP use this token. Rotating it signs them out.", button("Rotate token", async () => {
        if (!confirm("Rotate the MCP token? Connected HTTP clients will need the new one (reins token).")) return;
        await api("/api/token/rotate", {}).then(() => toast("New token created. Run reins token to see it.")).catch((e) => toast(e.message, true));
      }, "btn danger"), "api key"),
      setRow("Chat history", "Past AI chats are kept on this computer so you can continue them.", button("Clear history", async () => {
        if (!confirm("Delete every saved AI chat on this computer?")) return;
        const r = await api("/api/chats/clear", {}).catch((e) => (toast(e.message, true), null));
        if (r) toast(`${r.deleted} chats deleted`);
      }, "btn danger"), "delete conversations"),
      setRow("Sign out", "", button("Sign out", () => $("#logoutBtn").click())),
    ];
  },
  about() {
    const s = S.system || {};
    const clis = Object.entries(s.clis || {}).map(([k, v]) => `${k} ${v.installed ? "installed" : "not installed"}`).join(", ");
    const lines = [["Reins", s.version], ["System", `${s.osName || ""} ${s.osRelease || ""} (${s.arch || ""})`], ["Node.js", s.node], ["Workspace", s.workspace], ["Reins data", s.dataFolder], ["VS Code engine", s.engine ? "running" : "not running (light studio)"], ["Terminals", s.terminals ? "available" : "not available"], ["AI apps", clis]];
    return [
      ...lines.map(([k, v]) => setRow(k, "", h("span", { class: "set-v mono" }, v || "–"))),
      setRow("Diagnostics", "Copies the lines above, for a bug report. No keys or personal data.", button("Copy", () => navigator.clipboard.writeText(lines.map(([k, v]) => `${k}: ${v}`).join("\n")).then(() => toast("Copied")))),
    ];
  },
};

// The side bar's Settings view: the same sections, and the page opens next to it.
SIDE.settings = () => {
  $("#sideBody").append(h("div", { class: "set-sidelist" }, ...SETTINGS.map((s) => h("button", { type: "button", class: "set-link", onclick: () => openSettings(s.id) }, iconEl(s.icon), s.title))));
  openSettings();
};

// ------------------------------------------------------------------ internet speed in the status bar
const NET = { last: null, timer: null };
const fmtMbps = (v) => (v == null ? "–" : v >= 100 ? String(Math.round(v)) : v.toFixed(1));
function speedView(r) {
  if (!r || !r.at) return h("p", { class: "muted" }, "No measurement yet.");
  if (!r.online) return h("p", { class: "bad" }, iconEl("wifiOff"), ` ${r.error || "Offline"}`);
  const tile = (label, v, unit) => h("div", { class: "sp-tile" }, h("b", {}, v), h("span", {}, unit), h("small", {}, label));
  return h("div", { class: "sp-tiles" }, tile("Download", fmtMbps(r.down), "Mbps"), tile("Upload", fmtMbps(r.up), "Mbps"), tile("Delay", r.ms ?? "–", "ms"), h("small", { class: "muted sp-when" }, `Measured ${new Date(r.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`));
}
async function netCheck(full = false) {
  const r = await api(`/api/netspeed${full ? "?force=1&full=1" : ""}`).catch(() => null);
  if (r) NET.last = r;
  paintNet();
  return NET.last;
}
function paintNet() {
  document.querySelectorAll(".speed-card").forEach((c) => c.replaceChildren(speedView(NET.last)));
  let el = $("#stNet");
  if (!el) {
    el = h("button", { class: "item st-net", id: "stNet", type: "button", onclick: () => openSettings("network") });
    $("#stSaved").before(el);
  }
  const on = pref("netspeed", "1") !== "0";
  el.classList.toggle("hidden", !on);
  const r = NET.last;
  if (!navigator.onLine || (r && r.at && !r.online)) {
    el.className = "item st-net bad";
    el.replaceChildren(iconEl("wifiOff"), "Offline");
    el.title = r?.error || "No internet connection";
    return;
  }
  if (!r || !r.at) {
    el.className = "item st-net";
    el.replaceChildren(iconEl("wifi"), "Checking…");
    el.title = "Measuring internet speed";
    return;
  }
  const q = r.down >= 25 && r.ms < 80 ? "good" : r.down >= 5 ? "ok" : "slow";
  el.className = `item st-net ${q}`;
  el.replaceChildren(iconEl("wifi"), `↓ ${fmtMbps(r.down)}  ↑ ${fmtMbps(r.up)} Mbps · ${r.ms} ms`);
  el.title = `Internet: ${fmtMbps(r.down)} Mbps down, ${fmtMbps(r.up)} Mbps up, ${r.ms} ms delay. Click for a fuller test.`;
}
function startNet() {
  clearInterval(NET.timer);
  paintNet();
  if (pref("netspeed", "1") === "0") return;
  netCheck();
  NET.timer = setInterval(() => document.visibilityState === "visible" && netCheck(), 60_000);
}
addEventListener("online", () => netCheck());
addEventListener("offline", paintNet);

// ------------------------------------------------------------------ start
(async () => {
  S.system = await api("/api/system").catch(() => ({}));
  await loadProfile();
  applyRole();
  startNet();
  if (pref("aiOpen", "1") === "0") (setDock(false), renderLayoutToggles());
  if (EMBED) {
    const q = new URLSearchParams(location.search);
    if (EMBED === "settings") openSettings(q.get("section") || undefined);
    else openProfile(EMBED === "profile-edit" || !S.profile?.name);
    // Esc closes the sheet the page is shown in.
    addEventListener("keydown", (e) => e.key === "Escape" && !document.querySelector(".overlay, .dropdown") && parent.postMessage({ reins: "close" }, location.origin));
    return;
  }
  // Links from Reins Socials: /lite#profile opens the profile editor.
  if (location.hash === "#profile") {
    history.replaceState(null, "", location.pathname);
    openProfile(true);
  }
})();
