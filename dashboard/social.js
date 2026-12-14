// Reins Socials: feed and replies (Reddit-like), spaces with live chat, direct messages and private team
// rooms with shared code (Discord-like), calendar, startups, people and pitch decks.
// Everything goes through /api/social/*; access rules are enforced on the server.
(() => {
  "use strict";

  // ---------------------------------------------------------------- helpers
  const $ = (s, r = document) => r.querySelector(s);
  const SVGNS = "http://www.w3.org/2000/svg";
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "class") el.className = v;
      else if (k === "value") el.value = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
    return el;
  }
  const ICON = {
    home: '<path d="M4 11 12 4l8 7v8.5a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.5A1.5 1.5 0 0 1 4 19.5z"/>',
    news: '<rect x="3.5" y="5" width="13" height="14" rx="2"/><path d="M16.5 9H19a1.5 1.5 0 0 1 1.5 1.5V17a2 2 0 0 1-4 0M7 9h6M7 12.5h6M7 16h4"/>',
    hash: '<path d="M9 4 7 20M17 4l-2 16M4.5 9h16M3.5 15h16"/>',
    dm: '<path d="M20 12a7.5 7.5 0 0 1-10.9 6.7L4 20l1.3-4.4A7.5 7.5 0 1 1 20 12z"/>',
    rooms: '<rect x="4" y="10" width="16" height="10.5" rx="2.5"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/><path d="M12 14.5v2"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    startups: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4.5L17 13H5"/>',
    people: '<circle cx="9" cy="9" r="3"/><path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/><circle cx="17" cy="8" r="2.4"/><path d="M15.8 13.6c2.2-.3 4.2.9 4.7 3.9"/>',
    decks: '<rect x="3.5" y="4" width="17" height="11.5" rx="2"/><path d="M12 15.5V20M8.5 20h7"/><path d="m8 11.5 2.5-2.5 2 2 3-3.5"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    up: '<path d="M12 5 5 13h4.5v6h5v-6H19z"/>',
    down: '<path d="M12 19 5 11h4.5V5h5v6H19z"/>',
    reply: '<path d="M10 8 5 12.5l5 4.5"/><path d="M5 12.5h9a5 5 0 0 1 5 5V19"/>',
    code: '<path d="m8 8-4 4 4 4"/><path d="m16 8 4 4-4 4"/><path d="m13.5 5-3 14"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    merge: '<circle cx="6" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="12" r="2"/><path d="M6 8v8M8 6.5c5 0 8 2 8 5.5"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    send: '<path d="M4 12 20 4l-6 16-2.5-6.5z"/><path d="M11.5 13.5 20 4"/>',
    studio: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="m8 10-2 2 2 2"/><path d="M12 14h4"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V16"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    left: '<path d="m15 5-7 7 7 7"/>',
    right: '<path d="m9 5 7 7-7 7"/>',
    pin: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
    users: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1-3.5 3.7-5.5 7-5.5s6 2 7 5.5"/>',
    star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
    door: '<path d="M14 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H14"/><path d="M10 12h10M17 9l3 3-3 3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    import: '<path d="M12 4v11M7 10l5 5 5-5"/><path d="M4 16v3.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V16"/>',
    bolt: '<path d="M13.5 3 5.5 13.5h6l-1 7.5 8-10.5h-6z"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8.5 20.5h7l-.8-3.5H9.3z"/>',
    copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  };
  function icon(n, size = 18) {
    const s = document.createElementNS(SVGNS, "svg");
    for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": "1.7", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", class: "i" })) s.setAttribute(k, v);
    s.innerHTML = ICON[n] || "";
    return s;
  }
  let toastT = 0;
  function toast(msg, bad = false) {
    const t = $("#toast");
    t.textContent = msg;
    t.className = `sc-toast show${bad ? " bad" : ""}`;
    clearTimeout(toastT);
    toastT = setTimeout(() => (t.className = "sc-toast"), 3200);
  }
  async function api(path, body, method) {
    const m = method || (body === undefined ? "GET" : "POST");
    const r = await fetch(`/api/social${path}`, m === "GET" || m === "DELETE" ? { method: m } : { method: m, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    if (r.status === 401) {
      location.replace("/login.html");
      throw new Error("Signed out");
    }
    const j = await r.json().catch(() => ({}));
    if (r.status === 409 && j.join) {
      S.status = { connected: false };
      joinView(j.error);
      throw new Error(j.error);
    }
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status });
    return j;
  }
  const local = async (path, body) => {
    const r = await fetch(path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (r.status === 401) location.replace("/login.html");
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  };
  const fail = (e) => e && e.message !== "Signed out" && !/Join Reins Socials|Join again/.test(e.message) && toast(e.message, true);

  const ROLE_LABEL = { founder: "Founder", developer: "Developer", marketer: "Marketer", investor: "Investor" };
  const DEV_LABEL = { frontend: "Frontend", backend: "Backend", "full-stack": "Full-stack", mobile: "Mobile", "ai-ml": "AI / ML", devops: "DevOps", data: "Data", game: "Game", security: "Security", embedded: "Embedded" };
  const STAGE_LABEL = { idea: "Idea", "pre-seed": "Pre-seed", seed: "Seed", "series-a": "Series A", "series-b+": "Series B+", profitable: "Profitable" };
  const roleText = (u) => (u.role === "developer" && (u.dev_type || u.devType) ? `${DEV_LABEL[u.dev_type || u.devType] || ""} developer` : ROLE_LABEL[u.role] || "");
  const initials = (s) => (String(s || "").trim().split(/\s+/).map((w) => [...w][0] || "").join("").slice(0, 2) || "?").toUpperCase();
  function av(u, size = 36) {
    const box = h("span", { class: "sc-av", style: `width:${size}px;height:${size}px;--av:${u?.color || "#7c83f2"};font-size:${Math.round(size * 0.4)}px`, "aria-hidden": "true" });
    if (u?.has_avatar) box.append(h("img", { src: `/api/social/avatar/${u.handle}`, alt: "", loading: "lazy", onerror: (e) => e.target.replaceWith(initials(u.name)) }));
    else box.textContent = initials(u?.name);
    return box;
  }
  const roleChip = (u) => (u?.role ? h("span", { class: `sc-chip role-${u.role}` }, roleText(u)) : null);
  const personLink = (u) => h("a", { class: "sc-name", href: `#/people/${u.handle}` }, u.name);
  function ago(ts) {
    const s = Math.max(1, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return "now";
    if (s < 3600) return `${Math.floor(s / 60)}m`;
    if (s < 86400) return `${Math.floor(s / 3600)}h`;
    if (s < 604800) return `${Math.floor(s / 86400)}d`;
    return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  const timeOf = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const dayOf = (ts) => new Date(ts).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const fullTime = (ts) => new Date(ts).toLocaleString();

  /** Small, safe rich text: paragraphs, ``` code ```, `code`, **bold**, https links and @mentions. Builds nodes, never HTML. */
  function rich(text) {
    const out = h("div", { class: "sc-rich" });
    const parts = String(text || "").split(/```(?:[\w+-]*)\n?/);
    parts.forEach((part, i) => {
      if (i % 2) return out.append(h("pre", {}, h("code", {}, part.replace(/\n$/, ""))));
      for (const para of part.split(/\n{2,}/)) {
        if (!para.trim()) continue;
        const p = h("p");
        const re = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(https:\/\/[^\s<>"')\]]+)|(@[a-z0-9_]{3,24})/g;
        let last = 0, m;
        while ((m = re.exec(para))) {
          if (m.index > last) p.append(para.slice(last, m.index));
          if (m[1]) p.append(h("code", {}, m[1].slice(1, -1)));
          else if (m[2]) p.append(h("strong", {}, m[2].slice(2, -2)));
          else if (m[3]) p.append(h("a", { href: m[3], target: "_blank", rel: "noopener noreferrer" }, m[3]));
          else p.append(h("a", { href: `#/people/${m[4].slice(1)}`, class: "sc-mention" }, m[4]));
          last = re.lastIndex;
        }
        if (last < para.length) p.append(para.slice(last));
        out.append(p);
      }
    });
    return out;
  }

  // ---------------------------------------------------------------- state and layout
  const S = { me: null, status: null, profile: null, overview: null, rooms: [], dms: [], polls: [], unread: 0 };
  const can = {
    feed: () => S.me?.role !== "marketer",
    rooms: () => S.me && S.me.role !== "investor",
    decks: () => S.me && (S.me.role === "founder" || S.me.role === "investor"),
    code: () => S.me && (S.me.role === "founder" || S.me.role === "developer"),
    startups: () => S.me?.role !== "marketer",
  };
  // Inside the VS Code studio's sheet: links that leave Socials go to the studio around it.
  const EMBED = document.documentElement.classList.contains("embed");
  const leave = (href) => (EMBED ? parent.postMessage({ reins: "go", href }, location.origin) : location.assign(href));
  if (EMBED) {
    document.addEventListener("click", (e) => {
      const a = e.target.closest?.("a[href]");
      const href = a?.getAttribute("href") || "";
      if (!a || a.target === "_blank" || a.hasAttribute("download") || !href.startsWith("/") || href.startsWith("/api/")) return;
      e.preventDefault();
      leave(href);
    }, true);
    addEventListener("keydown", (e) => e.key === "Escape" && !document.querySelector(".sc-modal") && parent.postMessage({ reins: "close" }, location.origin));
  }
  // The studio this Reins runs (VS Code or light), the same for every role.
  const studioHref = () => "/studio";
  /** Edits the profile without leaving Socials: the profile page in a sheet (inside VS Code, the studio's own sheet). */
  function editProfile() {
    if (EMBED) return leave("/lite#profile");
    const theme = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    const frame = h("iframe", { class: "sc-sheet-frame", src: `/lite?embed=profile-edit&theme=${theme}`, title: "Edit profile" });
    const close = modal("Edit profile", frame, [], true);
    const back = frame.closest(".sc-modal-back");
    back.querySelector(".sc-modal").classList.add("sheet");
    const onMsg = (e) => {
      if (e.origin !== location.origin || e.source !== frame.contentWindow || !e.data || typeof e.data !== "object") return;
      if (e.data.reins === "close" || (e.data.reins === "go" && /^\/(lite|studio)?(#.*)?$/.test(String(e.data.href)))) close();
    };
    addEventListener("message", onMsg);
    new MutationObserver((_, o) => !back.isConnected && (o.disconnect(), removeEventListener("message", onMsg), start())).observe(document.body, { childList: true });
  }
  const stopPolls = () => {
    S.polls.forEach(clearInterval);
    S.polls = [];
  };
  function poll(fn, ms) {
    const t = setInterval(() => !document.hidden && fn(), ms);
    S.polls.push(t);
    return t;
  }

  function shell() {
    const app = $("#app");
    app.className = "sc-app";
    app.removeAttribute("aria-busy");
    const rail = [
      can.feed() && ["#/", "home", "Home"],
      can.feed() && ["#/news", "news", "News"],
      ["#/dm", "dm", "Messages"],
      can.rooms() && ["#/rooms", "rooms", "Team rooms"],
      can.startups() && ["#/startups", "startups", "Startups"],
      ["#/people", "people", "People"],
      ["#/calendar", "calendar", "Calendar"],
      can.decks() && ["#/decks", "decks", "Pitch decks"],
    ].filter(Boolean);
    app.replaceChildren(
      h("nav", { class: "sc-rail", "aria-label": "Sections" },
        h("a", { class: "sc-logo", href: can.feed() ? "#/" : "#/space/general", title: "Reins Socials" }, h("img", { src: "/brand/icon-192.png", alt: "Reins Socials" })),
        h("div", { class: "sc-rail-sep" }),
        rail.map(([href, ic, label]) => h("a", { class: "sc-rail-btn", href, title: label, "aria-label": label, "data-href": href }, icon(ic, 21), h("span", { class: "sc-tip" }, label))),
        h("div", { class: "grow" }),
        h("a", { class: "sc-rail-btn", href: "#/notifications", title: "Notifications", "aria-label": "Notifications", "data-href": "#/notifications" }, icon("bell", 21), h("span", { class: "sc-badge", id: "bellBadge", hidden: true }), h("span", { class: "sc-tip" }, "Notifications")),
        h("a", { class: "sc-rail-btn", href: studioHref(), title: "Back to Reins Studio", "aria-label": "Reins Studio" }, icon("studio", 21), h("span", { class: "sc-tip" }, "Reins Studio")),
        h("a", { class: "sc-rail-me", href: `#/people/${S.me.handle}`, title: `${S.me.name} (@${S.me.handle})` }, av(S.me, 34))),
      h("aside", { class: "sc-side", "aria-label": "Channels" },
        h("div", { class: "sc-side-head" }, h("b", {}, "Reins Socials"), h("span", { class: "sc-hub", title: S.status.hub || "This computer" }, S.status.local ? "This computer" : new URL(S.status.hub).host)),
        h("div", { class: "sc-side-scroll", id: "side" })),
      h("main", { class: "sc-main" },
        h("header", { class: "sc-head" },
          h("div", { class: "sc-head-t", id: "headT" }),
          h("form", { class: "sc-search", role: "search", onsubmit: (e) => { e.preventDefault(); const v = e.target.q.value.trim(); if (v) location.hash = `#/search/${encodeURIComponent(v)}`; } },
            icon("search", 16), h("input", { name: "q", placeholder: "Search people, startups, posts", "aria-label": "Search" }), h("kbd", {}, "/"))),
        h("div", { class: "sc-body", id: "body" })),
      h("aside", { class: "sc-info", id: "info", "aria-label": "Overview" }));
    renderSide();
  }

  function renderSide() {
    const side = $("#side");
    if (!side) return;
    const spaces = S.meta?.spaces || [];
    const group = (title, action, items) => h("section", { class: "sc-group" }, h("div", { class: "sc-group-h" }, h("span", {}, title), action), items);
    side.replaceChildren(
      group("Spaces", null, spaces.filter((s) => can.feed() || s.id !== "news").map((s) =>
        h("a", { class: "sc-ch", href: `#/space/${s.id}`, "data-href": `#/space/${s.id}`, title: s.about }, icon("hash", 16), h("span", {}, s.name)))),
      group("Direct messages", h("button", { class: "sc-mini", type: "button", title: "New message", "aria-label": "New message", onclick: newMessage }, icon("plus", 15)),
        S.dms.length ? S.dms.map((d) => d.with && h("a", { class: "sc-ch dm", href: `#/dm/${d.with.handle}`, "data-href": `#/dm/${d.with.handle}` }, av(d.with, 22), h("span", {}, d.with.name)))
          : h("p", { class: "sc-empty-s" }, "No conversations yet")),
      can.rooms() && group("Team rooms", S.me.role === "founder" ? h("button", { class: "sc-mini", type: "button", title: "New room", "aria-label": "New room", onclick: newRoom }, icon("plus", 15)) : null,
        S.rooms.length ? S.rooms.map((r) => h("a", { class: "sc-ch", href: `#/room/${r.id}`, "data-href": `#/room/${r.id}`, title: r.topic || r.name }, icon("lock", 15), h("span", {}, r.name)))
          : h("p", { class: "sc-empty-s" }, S.me.role === "founder" ? "Create a closed room for your team" : "A founder can add you to their room")),
    );
    markActive();
  }
  function markActive() {
    const hsh = location.hash || "#/";
    document.querySelectorAll("[data-href]").forEach((a) => {
      const href = a.dataset.href;
      a.classList.toggle("on", href === "#/" ? hsh === "#/" || hsh === "#" : hsh === href || hsh.startsWith(href + "/"));
    });
  }
  function head(title, sub, ...actions) {
    $("#headT").replaceChildren(h("div", {}, h("h1", {}, title), sub ? h("p", {}, sub) : null), h("div", { class: "sc-head-a" }, actions));
    document.title = `${typeof title === "string" ? title : "Reins Socials"} · Reins Socials`;
  }
  const body = (...kids) => $("#body").replaceChildren(...kids);
  const empty = (ic, title, text, action) => h("div", { class: "sc-empty" }, h("span", { class: "sc-empty-ic" }, icon(ic, 28)), h("b", {}, title), text ? h("p", {}, text) : null, action);
  const btn = (label, onclick, cls = "", ic) => h("button", { class: `sc-btn ${cls}`, type: "button", onclick }, ic ? icon(ic, 16) : null, label);
  const tabs = (items, active, onpick) => h("div", { class: "sc-tabs", role: "tablist" }, items.map(([k, l]) => h("button", { type: "button", role: "tab", class: k === active ? "on" : "", "aria-selected": String(k === active), onclick: () => onpick(k) }, l)));

  async function refreshSide() {
    const [rooms, dms] = await Promise.all([can.rooms() ? api("/rooms").catch(() => []) : [], api("/dms").catch(() => [])]);
    S.rooms = rooms;
    S.dms = dms;
    renderSide();
  }
  async function renderInfo() {
    const info = $("#info");
    if (!info) return;
    const o = (S.overview = await api("/overview").catch(() => null));
    if (!o) return;
    setUnread(o.unread);
    const card = (title, ...kids) => h("section", { class: "sc-card sc-widget" }, h("h3", {}, title), kids);
    info.replaceChildren(...[
      h("section", { class: "sc-card sc-mecard" }, av(S.me, 48), h("div", {}, h("b", {}, S.me.name), h("span", {}, `@${S.me.handle}`), roleChip(S.me)),
        h("div", { class: "sc-counts" }, h("span", {}, h("b", {}, S.me.followers ?? 0), " followers"), h("span", {}, h("b", {}, S.me.following ?? 0), " following"))),
      card("Upcoming", o.events.length ? o.events.map((e) => h("a", { class: "sc-ev", href: "#/calendar" }, h("span", { class: "sc-ev-d" }, h("b", {}, new Date(e.start).getDate()), new Date(e.start).toLocaleDateString(undefined, { month: "short" })),
        h("div", {}, h("b", {}, e.title), h("span", {}, `${dayOf(e.start)} · ${timeOf(e.start)}`)))) : h("p", { class: "sc-muted" }, "Nothing planned."),
        h("a", { class: "sc-more", href: "#/calendar" }, "Open calendar")),
      S.me.role !== "founder" ? null : card("Your startups", o.startups.length ? o.startups.map((s) => h("a", { class: "sc-mini-st", href: `#/startup/${s.id}` }, h("b", {}, s.name), h("span", {}, STAGE_LABEL[s.stage] || s.stage)))
        : h("p", { class: "sc-muted" }, "Show what you are building."), h("a", { class: "sc-more", href: "#/startups/new" }, o.startups.length ? "Add another" : "Add your startup")),
      o.suggest.length ? card("People to follow", o.suggest.map((u) => personRow(u, true))) : null,
      h("p", { class: "sc-foot" }, `${o.people} ${o.people === 1 ? "person" : "people"} on this hub`)].filter(Boolean));
  }
  function setUnread(n) {
    S.unread = n;
    const b = $("#bellBadge");
    if (b) {
      b.hidden = !n;
      b.textContent = n > 9 ? "9+" : String(n);
    }
  }
  function personRow(u, compact = false) {
    const f = h("button", { class: `sc-btn sm ${u.followed ? "" : "primary"}`, type: "button" }, u.followed ? "Following" : "Follow");
    f.onclick = async () => {
      try {
        const r = await api(`/people/${u.handle}/${u.followed ? "unfollow" : "follow"}`, {});
        u.followed = r.followed;
        f.textContent = u.followed ? "Following" : "Follow";
        f.classList.toggle("primary", !u.followed);
      } catch (e) {
        fail(e);
      }
    };
    return h("div", { class: `sc-person${compact ? " compact" : ""}` }, av(u, compact ? 32 : 44),
      h("div", { class: "grow" }, personLink(u), h("span", { class: "sc-muted" }, compact ? roleText(u) : u.headline || roleText(u))), f);
  }

  // ---------------------------------------------------------------- modal
  function modal(title, content, actions = [], wide = false) {
    const close = () => {
      back.classList.add("out");
      setTimeout(() => back.remove(), 180);
      removeEventListener("keydown", esc);
    };
    const esc = (e) => e.key === "Escape" && close();
    const back = h("div", { class: "sc-modal-back", onmousedown: (e) => e.target === back && close() },
      h("div", { class: `sc-modal${wide ? " wide" : ""}`, role: "dialog", "aria-modal": "true", "aria-label": title },
        h("header", {}, h("h2", {}, title), h("button", { class: "sc-icon", type: "button", "aria-label": "Close", onclick: close }, icon("x", 18))),
        h("div", { class: "sc-modal-body" }, content),
        actions.length ? h("footer", {}, actions) : null));
    addEventListener("keydown", esc);
    document.body.append(back);
    setTimeout(() => back.querySelector("input, textarea, select")?.focus(), 50);
    return close;
  }
  const field = (label, input, hint) => h("label", { class: "sc-field" }, h("span", {}, label), input, hint ? h("small", {}, hint) : null);
  const input = (attrs) => h("input", { class: "sc-input", ...attrs });
  const area = (attrs) => h("textarea", { class: "sc-input", rows: 5, ...attrs });
  const select = (opts, value, attrs = {}) => h("select", { class: "sc-input", ...attrs }, opts.map(([v, l]) => h("option", { value: v, selected: v === value }, l)));

  // ---------------------------------------------------------------- feed and posts
  const FEED = { sort: "hot", following: false };
  async function feedView(space) {
    const sp = space ? S.meta.spaces.find((s) => s.id === space) : null;
    const isNews = space === "news";
    head(sp ? sp.name : "Home", sp ? sp.about : "What founders, developers and investors are sharing",
      btn(isNews ? "Post news" : "New post", () => composer(space || "general"), "primary", "plus"));
    const list = h("div", { class: "sc-posts" }, skeleton(3));
    const bar = h("div", { class: "sc-bar" },
      tabs([["hot", "Hot"], ["new", "New"], ["top", "Top"]], FEED.sort, (k) => ((FEED.sort = k), feedView(space))),
      !space && h("label", { class: "sc-switch" }, h("input", { type: "checkbox", checked: FEED.following, onchange: (e) => ((FEED.following = e.target.checked), feedView(space)) }), h("i"), "Following only"));
    const start = h("button", { class: "sc-card sc-start", type: "button", onclick: () => composer(space || "general") }, av(S.me, 36), h("span", {}, isNews ? "Share news with everyone" : "Share an update, a launch or a question"), icon("edit", 18));
    const lb = space ? null : h("section", { class: "sc-lb", "aria-label": "Top startups" });
    body(h("div", { class: "sc-feed" }, lb, start, bar, list));
    if (lb) leaderboard(lb);
    try {
      const q = new URLSearchParams({ sort: FEED.sort, ...(space ? { space } : {}), ...(FEED.following && !space ? { following: "1" } : {}) });
      const posts = await api(`/feed?${q}`);
      list.replaceChildren(...(posts.length ? posts.map(postCard) : [empty(isNews ? "news" : "home", "Nothing here yet", FEED.following ? "Follow people to see their posts here." : "Be the first to post.", btn("Write a post", () => composer(space || "general"), "primary"))]));
    } catch (e) {
      list.replaceChildren(empty("home", "Could not load the feed", e.message));
    }
  }
  // ---------------------------------------------------------------- leaderboard
  // Places 1-3 stand on the podium, ranked by boosts only.
  const mineSt = (s) => s.mine || s.owner === S.me?.id;
  function boostBtn(s, onchange, big = false) {
    const b = h("button", { type: "button", class: `sc-boost${big ? " big" : ""}` });
    const paint = () => {
      b.classList.toggle("on", !!s.boosted);
      b.setAttribute("aria-pressed", String(!!s.boosted));
      b.disabled = mineSt(s);
      b.title = mineSt(s) ? "Boosts from others count here" : s.boosted ? "Remove your boost" : "Boost this startup";
      b.setAttribute("aria-label", `${s.boosted ? "Boosted" : "Boost"} ${s.name}: ${s.boosts} boosts`);
      b.replaceChildren(...[icon("bolt", big ? 17 : 15), h("b", {}, String(s.boosts)), big ? h("span", {}, s.boosted ? "Boosted" : "Boost") : null].filter(Boolean));
    };
    b.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (mineSt(s)) return;
      const before = { boosted: s.boosted, boosts: s.boosts };
      s.boosted = !s.boosted;
      s.boosts += s.boosted ? 1 : -1;
      paint();
      try {
        Object.assign(s, await api(`/startups/${s.id}/boost`, {}));
        paint();
        onchange?.(s);
      } catch (err) {
        Object.assign(s, before);
        paint();
        fail(err);
      }
    });
    paint();
    return b;
  }
  const rankBadge = (n) => h("span", { class: `sc-rank r${n}`, "aria-label": `Place ${n}` }, h("b", {}, String(n)));

  async function leaderboard(box) {
    box.replaceChildren(h("div", { class: "sc-lb-hero loading" }));
    let data;
    try {
      data = await api("/leaderboard");
    } catch (e) {
      return box.replaceChildren();
    }
    const top = data.startups;
    const again = () => leaderboard(box);
    const founder = S.me.role === "founder";
    const mine = top.find(mineSt) || (S.overview?.startups || [])[0];
    const podiumCard = (s, n) => s
      ? h("a", { class: `sc-pod p${n}`, href: `#/startup/${s.id}` },
        rankBadge(n),
        stLogo(s),
        h("b", { class: "ell" }, s.name),
        h("span", { class: "sc-pod-tag ell" }, s.tagline || s.industry || STAGE_LABEL[s.stage] || "Startup"),
        h("div", { class: "sc-pod-foot" }, boostBtn(s, again)))
      : h("div", { class: `sc-pod p${n} open` }, rankBadge(n), h("b", {}, "Open spot"), h("span", { class: "sc-pod-tag" }, "Boost the startups you like"));
    const rest = top.slice(3);
    box.replaceChildren(
      h("div", { class: "sc-lb-hero" },
        h("div", { class: "sc-lb-head" },
          h("div", {}, h("span", { class: "sc-lb-eyebrow" }, icon("trophy", 14), "Leaderboard"), h("h2", {}, "Top startups"),
            h("p", {}, "The startups people boosted most. Open one to see its page.")),
          founder && mine ? btn("Invite people", () => inviteModal(mine), "glass", "users") : null,
          founder && !mine ? h("a", { class: "sc-btn glass", href: "#/startups/new" }, icon("plus", 16), "Add your startup") : null),
        h("div", { class: "sc-podium" }, podiumCard(top[1], 2), podiumCard(top[0], 1), podiumCard(top[2], 3))),
      rest.length ? h("ol", { class: "sc-lb-rest", start: "4" }, rest.map((s) =>
        h("li", {}, h("a", { href: `#/startup/${s.id}` }, h("span", { class: "sc-rank-n" }, String(s.rank)),
          stLogo(s, "sm"),
          h("span", { class: "grow" }, h("b", { class: "ell" }, s.name), h("span", { class: "sc-muted ell small" }, s.tagline || s.industry || "")),
          boostBtn(s, again))))) : null);
  }
  async function inviteModal(s) {
    let r;
    try {
      r = await api(`/startups/${s.id}/invite`);
    } catch (e) {
      return fail(e);
    }
    const hub = S.status?.hub || "";
    const codeBox = h("code", { class: "sc-invite-code" }, r.code);
    const text = () => `Join ${s.name} on Reins Socials.\nHub address: ${hub}\nInvite code: ${codeBox.textContent}\nIn Reins open Socials, choose "Join a team hub" and paste both.`;
    const copy = async (what, label) => {
      try {
        await navigator.clipboard.writeText(what);
        toast(`${label} copied`);
      } catch {
        toast("Could not copy; select the text and copy it", true);
      }
    };
    const joined = r.joined.length
      ? h("div", { class: "sc-list" }, r.joined.map((u) => h("a", { class: "sc-person sm", href: `#/people/${u.handle}` }, av(u, 26), h("b", {}, u.name), roleChip(u))))
      : h("p", { class: "sc-muted small" }, "Nobody has joined with this code yet.");
    const close = modal(`Invite people to ${s.name}`, h("div", { class: "sc-form" },
      hub
        ? h("p", { class: "sc-muted" }, "People you send this code to can join the hub without its join code. You see here who came through it.")
        : h("p", { class: "sc-warn" }, "You are on the hub on this computer, so nobody else can join it. Run reins hub to open Reins Socials to other people, then invite them."),
      h("div", { class: "sc-invite" }, h("span", { class: "sc-muted small" }, "Invite code"), codeBox,
        h("button", { type: "button", class: "sc-icon", "aria-label": "Copy invite code", onclick: () => copy(codeBox.textContent, "Code") }, icon("copy", 17))),
      hub ? h("div", { class: "sc-invite" }, h("span", { class: "sc-muted small" }, "Hub address"), h("code", {}, hub)) : null,
      h("h3", { class: "sc-sub" }, `Joined through your invite · ${r.joined.length}`), joined), [
      btn("New code", async () => {
        try {
          codeBox.textContent = (await api(`/startups/${s.id}/invite`, {})).code;
          toast("New code made; the old one stops working");
        } catch (e) {
          fail(e);
        }
      }, "ghost"),
      hub ? btn("Copy invitation", () => copy(text(), "Invitation"), "primary", "copy") : btn("Done", () => close(), "primary"),
    ]);
  }

  const skeleton = (n) => Array.from({ length: n }, () => h("div", { class: "sc-card sc-skel" }, h("i"), h("i"), h("i")));
  function voteBox(p, onchange) {
    const box = h("div", { class: "sc-vote", "aria-label": "Votes" });
    const paint = () => {
      box.replaceChildren(
        h("button", { type: "button", class: p.my_vote === 1 ? "on up" : "", "aria-label": "Upvote", "aria-pressed": String(p.my_vote === 1), onclick: (e) => (e.stopPropagation(), vote(p.my_vote === 1 ? 0 : 1)) }, icon("up", 17)),
        h("b", {}, p.score),
        h("button", { type: "button", class: p.my_vote === -1 ? "on down" : "", "aria-label": "Downvote", "aria-pressed": String(p.my_vote === -1), onclick: (e) => (e.stopPropagation(), vote(p.my_vote === -1 ? 0 : -1)) }, icon("down", 17)));
    };
    const vote = async (v) => {
      const before = { ...p };
      p.score += v - p.my_vote;
      p.my_vote = v;
      paint();
      try {
        Object.assign(p, await api(`/posts/${p.id}/vote`, { value: v }));
        paint();
        onchange?.(p);
      } catch (e) {
        Object.assign(p, before);
        paint();
        fail(e);
      }
    };
    paint();
    return box;
  }
  function postMeta(p) {
    const sp = S.meta.spaces.find((s) => s.id === p.space);
    return h("div", { class: "sc-meta" }, av(p, 22), personLink(p), roleChip(p), h("span", { class: "sc-dot" }), h("a", { href: `#/space/${p.space}`, class: "sc-space" }, sp ? sp.name : p.space),
      h("span", { class: "sc-dot" }), h("time", { datetime: new Date(p.created).toISOString(), title: fullTime(p.created) }, ago(p.created)));
  }
  function postCard(p) {
    const card = h("article", { class: "sc-card sc-post", tabindex: "0", onclick: (e) => !e.target.closest("a, button") && (location.hash = `#/post/${p.id}`), onkeydown: (e) => e.key === "Enter" && e.target === card && (location.hash = `#/post/${p.id}`) },
      voteBox(p),
      h("div", { class: "sc-post-b" }, postMeta(p),
        h("h2", {}, p.kind === "news" && h("span", { class: "sc-tag" }, "News"), p.title),
        p.startup_name && h("a", { class: "sc-stchip", href: `#/startup/${p.startup_id}` }, icon("startups", 14), h("b", {}, p.startup_name), p.startup_stage && h("span", {}, STAGE_LABEL[p.startup_stage])),
        p.body && h("div", { class: "sc-clamp" }, rich(p.body)),
        h("div", { class: "sc-post-f" }, h("a", { href: `#/post/${p.id}`, class: "sc-act" }, icon("reply", 16), `${p.replies} ${p.replies === 1 ? "reply" : "replies"}`),
          h("button", { type: "button", class: "sc-act", onclick: () => copyLink(`#/post/${p.id}`) }, icon("link", 16), "Copy link"))));
    return card;
  }
  function copyLink(hash) {
    navigator.clipboard?.writeText(`${location.origin}/social.html${hash}`).then(() => toast("Link copied"), () => toast("Could not copy", true));
  }
  function composer(space = "general", startupId = "") {
    const spaces = S.meta.spaces.filter((s) => can.feed() || s.id !== "news");
    const sp = select(spaces.map((s) => [s.id, s.name]), space);
    const title = input({ maxlength: "200", placeholder: "A clear title" });
    const text = area({ rows: 8, maxlength: "20000", placeholder: "Write in plain words. `code`, ```blocks```, **bold**, links and @mentions work." });
    const st = S.me.role === "founder" && S.overview?.startups?.length ? select([["", "No startup"], ...S.overview.startups.map((s) => [s.id, s.name])], startupId) : null;
    const err = h("div", { class: "sc-err", role: "alert" });
    const send = btn("Post", async () => {
      err.textContent = "";
      send.disabled = true;
      try {
        const p = await api("/posts", { space: sp.value, title: title.value, body: text.value, ...(st?.value ? { startupId: st.value } : {}) });
        close();
        toast("Posted");
        location.hash = `#/post/${p.id}`;
      } catch (e) {
        err.textContent = e.message;
        send.disabled = false;
      }
    }, "primary", "send");
    const close = modal("New post", h("div", { class: "sc-form" }, h("div", { class: "sc-row2" }, field("Space", sp), st && field("About your startup", st, "Shows it on the post")), field("Title", title), field("Text", text), err), [btn("Cancel", () => close(), "ghost"), send], true);
  }
  async function postView(id) {
    head("Post", null, btn("Back", () => history.back(), "ghost", "left"));
    body(skeleton(1)[0]);
    let data;
    try {
      data = await api(`/posts/${id}`);
    } catch (e) {
      return body(empty("home", "Post not found", e.message));
    }
    const p = data.post;
    const byParent = new Map();
    for (const c of data.comments) byParent.set(c.parent || "", [...(byParent.get(c.parent || "") || []), c]);
    const replyBox = (parent, onDone) => {
      const t = area({ rows: 3, maxlength: "5000", placeholder: parent ? "Write a reply" : "Add to the discussion" });
      const go = btn("Reply", async () => {
        if (!t.value.trim()) return;
        go.disabled = true;
        try {
          await api(`/posts/${id}/comments`, { body: t.value, ...(parent ? { parent } : {}) });
          postView(id);
        } catch (e) {
          fail(e);
          go.disabled = false;
        }
      }, "primary sm");
      t.addEventListener("keydown", (e) => (e.ctrlKey || e.metaKey) && e.key === "Enter" && go.click());
      return h("div", { class: "sc-replybox" }, t, h("div", { class: "sc-row-end" }, onDone && btn("Cancel", onDone, "ghost sm"), go));
    };
    const thread = (parent, depth) => (byParent.get(parent) || []).map((c) => {
      const slot = h("div");
      const node = h("div", { class: "sc-comment", style: `--d:${Math.min(depth, 6)}` },
        h("div", { class: "sc-meta" }, av(c, 24), personLink(c), roleChip(c), h("span", { class: "sc-dot" }), h("time", { title: fullTime(c.created) }, ago(c.created))),
        rich(c.body),
        h("div", { class: "sc-post-f" }, h("button", { type: "button", class: "sc-act", onclick: () => slot.replaceChildren(replyBox(c.id, () => slot.replaceChildren())) }, icon("reply", 15), "Reply")),
        slot,
        h("div", { class: "sc-children" }, thread(c.id, depth + 1)));
      return node;
    });
    const mine = p.handle === S.me.handle;
    body(h("div", { class: "sc-feed" },
      h("article", { class: "sc-card sc-post full" }, voteBox(p),
        h("div", { class: "sc-post-b" }, postMeta(p),
          h("h1", {}, p.kind === "news" && h("span", { class: "sc-tag" }, "News"), p.title),
          p.startup_name && h("a", { class: "sc-stchip", href: `#/startup/${p.startup_id}` }, icon("startups", 14), h("b", {}, p.startup_name), p.startup_tagline && h("span", {}, p.startup_tagline)),
          rich(p.body),
          h("div", { class: "sc-post-f" }, h("span", { class: "sc-act" }, icon("reply", 16), `${p.replies} ${p.replies === 1 ? "reply" : "replies"}`),
            h("button", { type: "button", class: "sc-act", onclick: () => copyLink(`#/post/${p.id}`) }, icon("link", 16), "Copy link"),
            !mine && h("a", { class: "sc-act", href: `#/dm/${p.handle}` }, icon("dm", 16), "Message"),
            (mine || S.me.admin) && h("button", { type: "button", class: "sc-act danger", onclick: async () => {
              if (!confirm("Delete this post and its replies?")) return;
              try {
                await api(`/posts/${p.id}`, undefined, "DELETE");
                toast("Deleted");
                location.hash = "#/";
              } catch (e) {
                fail(e);
              }
            } }, icon("trash", 16), "Delete")))),
      h("section", { class: "sc-card sc-thread" }, replyBox("", null), h("div", { class: "sc-comments" }, data.comments.length ? thread("", 0) : h("p", { class: "sc-muted center" }, "No replies yet. Start the discussion.")))));
  }

  // ---------------------------------------------------------------- chat (spaces, DMs, rooms)
  function chat(kind, key, placeholder) {
    const scope = `/chat/${kind}/${key}`;
    const list = h("div", { class: "sc-msgs", role: "log", "aria-live": "polite" });
    let lastId = 0, lastAuthor = "", lastTs = 0, sending = false;
    const nearBottom = () => list.scrollHeight - list.scrollTop - list.clientHeight < 120;
    const add = (msgs) => {
      const stick = nearBottom() || !lastId;
      for (const m of msgs) {
        if (m.id <= lastId) continue;
        const group = m.handle === lastAuthor && m.created - lastTs < 5 * 60_000;
        list.append(group
          ? h("div", { class: "sc-msg cont" }, h("time", { title: fullTime(m.created) }, timeOf(m.created)), h("div", { class: "sc-msg-t" }, rich(m.body)))
          : h("div", { class: `sc-msg${m.handle === S.me.handle ? " me" : ""}` }, av(m, 36),
            h("div", { class: "grow" }, h("div", { class: "sc-msg-h" }, personLink(m), roleChip(m), h("time", { title: fullTime(m.created) }, `${dayOf(m.created)} ${timeOf(m.created)}`)), h("div", { class: "sc-msg-t" }, rich(m.body)))));
        lastId = m.id;
        lastAuthor = m.handle;
        lastTs = m.created;
      }
      if (!list.childElementCount) list.append(h("div", { class: "sc-chat-empty" }, icon(kind === "dm" ? "dm" : kind === "room" ? "lock" : "hash", 26), h("b", {}, "Start the conversation"), h("span", {}, kind === "room" ? "Only members of this room can read it." : kind === "dm" ? "Only the two of you can read this." : "Everyone on this hub can read this space.")));
      else list.querySelector(".sc-chat-empty")?.remove();
      if (stick) list.scrollTop = list.scrollHeight;
    };
    const load = async () => {
      try {
        add(await api(`${scope}?after=${lastId}`));
      } catch (e) {
        if (e.status === 403 || e.status === 404) stopPolls();
      }
    };
    const t = h("textarea", { class: "sc-chat-in", rows: 1, maxlength: "4000", placeholder, "aria-label": placeholder });
    const send = async () => {
      const v = t.value.trim();
      if (!v || sending) return;
      sending = true;
      try {
        await api(scope, { body: v });
        t.value = "";
        t.style.height = "";
        await load();
        list.scrollTop = list.scrollHeight;
        if (kind === "dm" && !S.dms.some((d) => d.with?.handle === key)) refreshSide();
      } catch (e) {
        fail(e);
      } finally {
        sending = false;
      }
    };
    t.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        send();
      }
    });
    t.addEventListener("input", () => {
      t.style.height = "";
      t.style.height = `${Math.min(160, t.scrollHeight)}px`;
    });
    const view = h("div", { class: "sc-chat" }, list, h("div", { class: "sc-chat-bar" }, t, h("button", { class: "sc-send", type: "button", "aria-label": "Send", onclick: send }, icon("send", 18))));
    load().then(() => setTimeout(() => t.focus(), 30));
    poll(load, 2500);
    return view;
  }
  async function spaceView(id, tab) {
    const sp = S.meta.spaces.find((s) => s.id === id);
    if (!sp) return body(empty("hash", "No such space", ""));
    if (!can.feed()) tab = "chat";
    tab = tab || "posts";
    if (tab === "posts") {
      await feedView(id);
      $("#body").firstElementChild.prepend(tabs([["posts", "Posts"], ["chat", "Live chat"]], "posts", (k) => (location.hash = k === "chat" ? `#/space/${id}/chat` : `#/space/${id}`)));
      return;
    }
    head(h("span", { class: "sc-hash" }, icon("hash", 20), sp.name), sp.about);
    body(h("div", { class: "sc-chatwrap" },
      can.feed() && tabs([["posts", "Posts"], ["chat", "Live chat"]], "chat", (k) => (location.hash = k === "chat" ? `#/space/${id}/chat` : `#/space/${id}`)),
      chat("space", id, `Message #${sp.name}`)));
  }
  async function dmView(handle) {
    if (!handle) return dmList();
    let who;
    try {
      who = await api(`/people/${handle}`);
    } catch (e) {
      return body(empty("dm", "No such person", e.message));
    }
    head(h("span", { class: "sc-headp" }, av(who, 30), h("span", {}, who.name, h("small", {}, `@${who.handle} · ${roleText(who)}`))), null,
      btn("Profile", () => (location.hash = `#/people/${who.handle}`), "ghost", "users"),
      btn("Schedule a call", () => eventEditor({ kind: "meeting", invite: who.handle, title: `Call with ${who.name}` }), "ghost", "calendar"));
    body(h("div", { class: "sc-chatwrap" }, chat("dm", handle, `Message ${who.name}`)));
  }
  function dmList() {
    head("Messages", "Private conversations", btn("New message", newMessage, "primary", "plus"));
    body(h("div", { class: "sc-list" }, S.dms.length ? S.dms.filter((d) => d.with).map((d) => h("a", { class: "sc-card sc-dmrow", href: `#/dm/${d.with.handle}` }, av(d.with, 40),
      h("div", { class: "grow" }, h("b", {}, d.with.name), h("span", { class: "sc-muted ell" }, d.last?.body || "")), h("time", {}, d.last ? ago(d.last.created) : "")))
      : empty("dm", "No messages yet", "Start a private conversation with anyone on the hub.", btn("New message", newMessage, "primary"))));
  }
  async function pickPerson(title, filter, onpick) {
    const q = input({ placeholder: "Search by name, handle or skill", "aria-label": "Search people" });
    const list = h("div", { class: "sc-pick" });
    const load = async () => {
      const people = (await api(`/people?q=${encodeURIComponent(q.value)}`).catch(() => [])).filter(filter || (() => true));
      list.replaceChildren(...(people.length ? people.slice(0, 30).map((u) => h("button", { type: "button", class: "sc-pick-row", onclick: () => (close(), onpick(u)) }, av(u, 32), h("div", {}, h("b", {}, u.name), h("span", {}, `@${u.handle} · ${roleText(u)}`))))
        : [h("p", { class: "sc-muted center" }, "Nobody found. People appear here after they join this hub.")]));
    };
    let t = 0;
    q.addEventListener("input", () => (clearTimeout(t), (t = setTimeout(load, 200))));
    const close = modal(title, h("div", { class: "sc-form" }, q, list));
    load();
  }
  const newMessage = () => pickPerson("New message", null, (u) => (location.hash = `#/dm/${u.handle}`));

  // ---------------------------------------------------------------- rooms
  function newRoom() {
    const name = input({ maxlength: "60", placeholder: "Core team" });
    const topic = input({ maxlength: "200", placeholder: "What this room is for" });
    const st = S.overview?.startups?.length ? select([["", "No startup"], ...S.overview.startups.map((s) => [s.id, s.name])], S.overview.startups[0].id) : null;
    const err = h("div", { class: "sc-err", role: "alert" });
    const go = btn("Create room", async () => {
      try {
        const r = await api("/rooms", { name: name.value, topic: topic.value, ...(st?.value ? { startupId: st.value } : {}) });
        close();
        await refreshSide();
        location.hash = `#/room/${r.id}/members`;
        toast("Room created. Add your team.");
      } catch (e) {
        err.textContent = e.message;
      }
    }, "primary");
    const close = modal("New team room", h("div", { class: "sc-form" },
      h("p", { class: "sc-note" }, icon("lock", 16), "A closed room: only people you add can see it. Developers share and review code here; marketers see the chat only; investors are not added."),
      field("Name", name), field("Topic", topic), st && field("Startup", st), err), [btn("Cancel", () => close(), "ghost"), go]);
  }
  function roomsView() {
    head("Team rooms", "Closed rooms for your team", S.me.role === "founder" ? btn("New room", newRoom, "primary", "plus") : null);
    body(h("div", { class: "sc-grid" }, S.rooms.length ? S.rooms.map((r) => h("a", { class: "sc-card sc-roomcard", href: `#/room/${r.id}` }, h("span", { class: "sc-roomic" }, icon("lock", 20)), h("b", {}, r.name), h("span", { class: "sc-muted" }, r.topic || "No topic"), h("span", { class: "sc-chip" }, `${r.members} ${r.members === 1 ? "member" : "members"}`)))
      : empty("rooms", "No rooms yet", S.me.role === "founder" ? "Create a closed room and add your developers." : "When a founder adds you to their room, it appears here.", S.me.role === "founder" ? btn("New room", newRoom, "primary") : null)));
  }
  async function roomView(id, tab) {
    let r;
    try {
      r = await api(`/rooms/${id}`);
    } catch (e) {
      head("Team room", null);
      return body(empty("lock", e.status === 403 ? "This room is private" : "Room not found", e.message));
    }
    const allowed = [["chat", "Chat"], r.canCode && ["code", "Code"], ["meetings", "Meetings"], ["members", `Members · ${r.members.length}`]].filter(Boolean);
    tab = allowed.some(([k]) => k === tab) ? tab : "chat";
    head(h("span", { class: "sc-hash" }, icon("lock", 19), r.name), r.topic || null,
      h("div", { class: "sc-faces" }, r.members.slice(0, 5).map((m) => av(m, 26))));
    const wrap = h("div", { class: "sc-chatwrap" }, tabs(allowed, tab, (k) => (location.hash = `#/room/${id}/${k}`)));
    body(wrap);
    if (tab === "chat") wrap.append(chat("room", id, `Message ${r.name}`));
    else if (tab === "code") wrap.append(await roomCode(r));
    else if (tab === "meetings") wrap.append(await roomMeetings(r));
    else wrap.append(roomMembers(r));
  }
  function roomMembers(r) {
    const invite = btn("Add people", () => pickPerson("Add to the room", (u) => u.role !== "investor" && !r.members.some((m) => m.handle === u.handle), async (u) => {
      try {
        await api(`/rooms/${r.id}/invite`, { handle: u.handle });
        toast(`${u.name} added`);
        roomView(r.id, "members");
      } catch (e) {
        fail(e);
      }
    }), "primary", "plus");
    return h("div", { class: "sc-pane" },
      h("div", { class: "sc-bar" }, h("p", { class: "sc-note" }, icon("lock", 16), "Founders and developers see the code. Marketers see the chat only."), r.isOwner ? invite : null),
      h("div", { class: "sc-list" }, r.members.map((m) => h("div", { class: "sc-card sc-person" }, av(m, 40),
        h("div", { class: "grow" }, personLink(m), h("span", { class: "sc-muted" }, `@${m.handle}`)), roleChip(m),
        r.owner === m.id ? h("span", { class: "sc-chip" }, "Owner") : null,
        r.isOwner && m.handle !== S.me.handle ? btn("Remove", async () => {
          if (!confirm(`Remove ${m.name} from ${r.name}?`)) return;
          try {
            await api(`/rooms/${r.id}/remove`, { handle: m.handle });
            roomView(r.id, "members");
          } catch (e) {
            fail(e);
          }
        }, "ghost sm danger") : null))),
      h("div", { class: "sc-row-end" }, r.isOwner
        ? btn("Delete room", async () => {
          if (!confirm(`Delete ${r.name}, its chat and its code for everyone?`)) return;
          try {
            await api(`/rooms/${r.id}`, undefined, "DELETE");
            await refreshSide();
            location.hash = "#/rooms";
          } catch (e) {
            fail(e);
          }
        }, "ghost danger", "trash")
        : btn("Leave room", async () => {
          if (!confirm(`Leave ${r.name}?`)) return;
          try {
            await api(`/rooms/${r.id}/leave`, {});
            await refreshSide();
            location.hash = "#/rooms";
          } catch (e) {
            fail(e);
          }
        }, "ghost danger", "door")));
  }
  async function roomMeetings(r) {
    const evs = (await api("/events").catch(() => [])).filter((e) => e.room_id === r.id);
    return h("div", { class: "sc-pane" },
      h("div", { class: "sc-bar" }, h("p", { class: "sc-note" }, icon("calendar", 16), "Meetings here are visible to room members only."), btn("Schedule meeting", () => eventEditor({ kind: "meeting", roomId: r.id, title: `${r.name} sync` }, () => roomView(r.id, "meetings")), "primary", "plus")),
      h("div", { class: "sc-list" }, evs.length ? evs.map(eventRow) : empty("calendar", "No meetings planned", "Plan a stand-up, a review or a demo.")));
  }

  // code in a room: files, proposals (like pull requests), reviews and merges
  async function roomCode(r, openFile, openProposal) {
    const pane = h("div", { class: "sc-code" });
    const files = await api(`/rooms/${r.id}/files`).catch((e) => (fail(e), []));
    const listEl = h("div", { class: "sc-files" },
      h("div", { class: "sc-files-h" }, h("b", {}, "Files"), h("div", {},
        h("button", { class: "sc-mini", type: "button", title: "Add from my project", "aria-label": "Add from my project", onclick: () => importFile(r) }, icon("import", 15)),
        h("button", { class: "sc-mini", type: "button", title: "New file", "aria-label": "New file", onclick: () => newFile(r) }, icon("plus", 15)))),
      files.length ? files.map((f) => h("button", { type: "button", class: `sc-file${openFile === f.id ? " on" : ""}`, onclick: () => showFile(f.id) }, icon("file", 15), h("span", { class: "ell" }, f.path), f.open ? h("span", { class: "sc-count" }, f.open) : null))
        : h("p", { class: "sc-muted small" }, "No shared files yet. Add one from your project so the team can review it."));
    const view = h("div", { class: "sc-fileview" }, files.length ? empty("code", "Pick a file", "Open a file to read it, propose a change or review one.") : empty("code", "Share code with your team", "Add a file from your project. Others propose changes; someone else reviews and merges.", btn("Add from my project", () => importFile(r), "primary", "import")));
    pane.append(listEl, view);
    const showFile = async (fid, pid) => {
      listEl.querySelectorAll(".sc-file").forEach((b, i) => b.classList.toggle("on", files[i]?.id === fid));
      let f;
      try {
        f = await api(`/rooms/${r.id}/files/${fid}`);
      } catch (e) {
        return fail(e);
      }
      const props = f.proposals;
      view.replaceChildren(
        h("div", { class: "sc-fv-h" }, h("div", {}, h("b", {}, f.path), h("span", { class: "sc-muted" }, `version ${f.version} · updated ${ago(f.updated) === "now" ? "just now" : `${ago(f.updated)} ago`}`)),
          h("div", { class: "sc-row-end" },
            btn("Apply to my project", () => applyLocal(f.path, f.content), "ghost sm", "import"),
            btn("Propose a change", () => proposeEditor(r, f, () => showFile(fid)), "primary sm", "edit"))),
        props.length ? h("div", { class: "sc-props" }, h("b", {}, "Changes"), props.map((p) => h("button", { type: "button", class: `sc-prop st-${p.status}`, onclick: () => showProposal(f, p.id) },
          icon(p.status === "merged" ? "merge" : p.status === "closed" ? "x" : "code", 15), h("span", { class: "ell" }, p.note || "Change"), h("span", { class: "sc-muted" }, `@${p.handle} · ${ago(p.created)}`), h("span", { class: `sc-chip st-${p.status}` }, p.status)))) : null,
        codeBlock(f.content));
      if (pid) showProposal(f, pid);
    };
    const showProposal = async (f, pid) => {
      let pr;
      try {
        pr = await api(`/rooms/${r.id}/proposals/${pid}`);
      } catch (e) {
        return fail(e);
      }
      const rev = area({ rows: 3, maxlength: "4000", placeholder: "Review: what is good, what to change" });
      const line = input({ type: "number", min: "1", placeholder: "Line (optional)", class: "sc-input sm" });
      const author = r.members.find((m) => m.id === pr.author);
      const stale = pr.base_version !== pr.file.version;
      const mergeBtn = btn("Merge", async () => {
        try {
          await api(`/rooms/${r.id}/proposals/${pid}/merge`, {});
        } catch (e) {
          if (e.status !== 409 || !confirm(`${e.message}\n\nMerge anyway?`)) return fail(e);
          try {
            await api(`/rooms/${r.id}/proposals/${pid}/merge`, { force: true });
          } catch (e2) {
            return fail(e2);
          }
        }
        toast("Merged");
        closeM();
        showFile(f.id);
      }, "primary", "merge");
      const closeM = modal(pr.note || "Proposed change", h("div", { class: "sc-form" },
        h("div", { class: "sc-meta" }, author ? av(author, 22) : null, h("b", {}, author ? author.name : "Someone"), h("span", { class: "sc-dot" }), h("span", {}, f.path), h("span", { class: `sc-chip st-${pr.status}` }, pr.status),
          stale && pr.status === "open" ? h("span", { class: "sc-chip warn" }, "File changed since") : null),
        diffView(pr.file.content, pr.content),
        h("div", { class: "sc-reviews" }, h("b", {}, `Reviews · ${pr.reviews.length}`), pr.reviews.map((v) => h("div", { class: "sc-review" }, h("div", { class: "sc-meta" }, h("b", {}, v.name), v.line ? h("span", { class: "sc-chip" }, `line ${v.line}`) : null, h("span", { class: "sc-dot" }), h("span", {}, ago(v.created))), rich(v.body)))),
        pr.status === "open" ? h("div", { class: "sc-replybox" }, rev, h("div", { class: "sc-row-end" }, line, btn("Add review", async () => {
          if (!rev.value.trim()) return;
          try {
            await api(`/rooms/${r.id}/proposals/${pid}/review`, { body: rev.value, ...(line.value ? { line: Number(line.value) } : {}) });
            closeM();
            showProposal(f, pid);
          } catch (e) {
            fail(e);
          }
        }, "sm"))) : null),
      pr.status === "open" ? [
        btn("Close", async () => {
          try {
            await api(`/rooms/${r.id}/proposals/${pid}/close`, {});
            closeM();
            showFile(f.id);
          } catch (e) {
            fail(e);
          }
        }, "ghost"),
        pr.author !== S.me.id || r.isOwner ? mergeBtn : h("span", { class: "sc-muted small" }, "Someone else merges your change"),
      ] : [btn("Done", () => closeM(), "ghost")], true);
    };
    if (openFile) showFile(openFile, openProposal);
    // New changes from teammates show up without reopening the file.
    let seen = JSON.stringify(files.map((f) => [f.id, f.open, f.version]));
    const timer = poll(async () => {
      if (!pane.isConnected) return clearInterval(timer);
      if (document.querySelector(".sc-modal")) return;
      const now = await api(`/rooms/${r.id}/files`).catch(() => null);
      const sig = now && JSON.stringify(now.map((f) => [f.id, f.open, f.version]));
      if (!now || sig === seen) return;
      seen = sig;
      const open = pane.querySelector(".sc-file.on");
      const idx = open ? [...listEl.querySelectorAll(".sc-file")].indexOf(open) : -1;
      const fid = idx >= 0 ? files[idx]?.id : openFile;
      clearInterval(timer);
      pane.replaceWith(await roomCode(r, fid));
    }, 8000);
    return pane;
  }
  function codeBlock(text) {
    const lines = String(text).split("\n");
    return h("div", { class: "sc-codeblock" }, h("pre", {}, lines.map((l, i) => h("div", { class: "ln" }, h("span", { class: "n" }, i + 1), h("code", {}, l || " ")))));
  }
  /** Line diff (longest common subsequence); big files fall back to "replaced". */
  function diffView(a, b) {
    const A = String(a).split("\n"), B = String(b).split("\n");
    const rows = [];
    if (A.length * B.length > 4_000_000) {
      A.forEach((l) => rows.push(["-", l]));
      B.forEach((l) => rows.push(["+", l]));
    } else {
      const n = A.length, m = B.length;
      const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
      let i = 0, j = 0;
      while (i < n || j < m) {
        if (i < n && j < m && A[i] === B[j]) rows.push([" ", A[i++]]), j++;
        else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) rows.push(["+", B[j++]]);
        else rows.push(["-", A[i++]]);
      }
    }
    const add = rows.filter((r) => r[0] === "+").length, del = rows.filter((r) => r[0] === "-").length;
    return h("div", { class: "sc-diff" }, h("div", { class: "sc-diff-h" }, h("span", { class: "add" }, `+${add}`), h("span", { class: "del" }, `-${del}`)),
      h("pre", {}, rows.map(([k, l]) => h("div", { class: k === "+" ? "add" : k === "-" ? "del" : "" }, h("span", { class: "s" }, k), h("code", {}, l || " ")))));
  }
  function proposeEditor(r, f, done) {
    const t = area({ rows: 18, class: "sc-input mono", spellcheck: "false" });
    t.value = f.content;
    t.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        t.setRangeText("  ", t.selectionStart, t.selectionEnd, "end");
      }
    });
    const note = input({ maxlength: "1000", placeholder: "What this change does" });
    const err = h("div", { class: "sc-err", role: "alert" });
    const close = modal(`Propose a change to ${f.path}`, h("div", { class: "sc-form" }, field("Summary", note), field("New content", t), err), [
      btn("Cancel", () => close(), "ghost"),
      btn("Send for review", async () => {
        if (t.value === f.content) return (err.textContent = "Nothing changed yet");
        try {
          await api(`/rooms/${r.id}/files/${f.id}/propose`, { content: t.value, note: note.value });
          close();
          toast("Sent for review");
          done();
        } catch (e) {
          err.textContent = e.message;
        }
      }, "primary", "send"),
    ], true);
  }
  function newFile(r) {
    const path = input({ placeholder: "src/app.ts", maxlength: "200" });
    const t = area({ rows: 14, class: "sc-input mono", spellcheck: "false" });
    const err = h("div", { class: "sc-err", role: "alert" });
    const close = modal("New shared file", h("div", { class: "sc-form" }, field("Path", path), field("Content", t), err), [
      btn("Cancel", () => close(), "ghost"),
      btn("Share", async () => {
        try {
          const f = await api(`/rooms/${r.id}/files`, { path: path.value, content: t.value });
          close();
          location.hash = `#/room/${r.id}/code/${f.id}`;
        } catch (e) {
          err.textContent = e.message;
        }
      }, "primary"),
    ], true);
  }
  async function importFile(r) {
    let all = [];
    try {
      all = await local("/api/fs/files");
    } catch (e) {
      return fail(e);
    }
    const paths = (Array.isArray(all) ? all : all.files || []).map((x) => (typeof x === "string" ? x : x.path)).filter(Boolean);
    const q = input({ placeholder: "Filter files", "aria-label": "Filter files" });
    const list = h("div", { class: "sc-pick" });
    const paint = () => list.replaceChildren(...paths.filter((p) => p.toLowerCase().includes(q.value.toLowerCase())).slice(0, 80).map((p) => h("button", { type: "button", class: "sc-pick-row", onclick: async () => {
      try {
        const f = await local(`/api/fs/read?path=${encodeURIComponent(p)}`);
        if (f.binary) throw new Error("That file is not text, so it cannot be shared for review");
        const content = f.content ?? "";
        const made = await api(`/rooms/${r.id}/files`, { path: p, content });
        close();
        toast(`${p} shared with the room`);
        location.hash = `#/room/${r.id}/code/${made.id}`;
      } catch (e) {
        fail(e);
      }
    } }, icon("file", 16), h("span", { class: "ell" }, p))));
    q.addEventListener("input", paint);
    const close = modal("Add a file from my project", h("div", { class: "sc-form" }, h("p", { class: "sc-note" }, icon("lock", 16), "Only this file is shared, with this room's founders and developers."), q, list));
    paint();
  }
  async function applyLocal(path, content) {
    if (!confirm(`Write the room's version of ${path} into your project? Your current file is replaced.`)) return;
    try {
      await local("/api/fs/write", { path, content });
      toast(`${path} updated in your project`);
    } catch (e) {
      fail(e);
    }
  }

  // ---------------------------------------------------------------- calendar
  const CAL = { month: new Date(new Date().getFullYear(), new Date().getMonth(), 1) };
  async function calendarView() {
    head("Calendar", "Meetings and events", btn("New event", () => eventEditor({}, calendarView), "primary", "plus"));
    const m = CAL.month;
    const first = new Date(m.getFullYear(), m.getMonth(), 1);
    const startDay = new Date(first);
    startDay.setDate(1 - ((first.getDay() + 6) % 7)); // weeks start on Monday
    const from = startDay.getTime(), to = from + 42 * 864e5;
    const evs = await api(`/events?from=${from}&to=${to}`).catch((e) => (fail(e), []));
    const today = new Date().toDateString();
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(startDay);
      d.setDate(startDay.getDate() + i);
      const d0 = d.getTime(), d1 = d0 + 864e5;
      const dayEvs = evs.filter((e) => e.start < d1 && e.end > d0);
      cells.push(h("div", { class: `sc-day${d.getMonth() !== m.getMonth() ? " other" : ""}${d.toDateString() === today ? " today" : ""}`, tabindex: "0", "aria-label": d.toDateString(),
        ondblclick: () => eventEditor({ date: d }, calendarView), onkeydown: (e) => e.key === "Enter" && e.target.classList.contains("sc-day") && eventEditor({ date: d }, calendarView) },
        h("span", { class: "sc-day-n" }, d.getDate()),
        dayEvs.slice(0, 3).map((e) => h("button", { type: "button", class: `sc-evchip ${e.kind}`, onclick: () => eventDetail(e, calendarView) }, h("b", {}, timeOf(e.start)), e.title)),
        dayEvs.length > 3 ? h("span", { class: "sc-muted small" }, `+${dayEvs.length - 3} more`) : null));
    }
    const upcoming = evs.filter((e) => e.end > Date.now()).slice(0, 8);
    body(h("div", { class: "sc-cal" },
      h("div", { class: "sc-bar" },
        h("div", { class: "sc-cal-nav" },
          h("button", { class: "sc-icon", type: "button", "aria-label": "Previous month", onclick: () => ((CAL.month = new Date(m.getFullYear(), m.getMonth() - 1, 1)), calendarView()) }, icon("left", 18)),
          h("h2", {}, m.toLocaleDateString(undefined, { month: "long", year: "numeric" })),
          h("button", { class: "sc-icon", type: "button", "aria-label": "Next month", onclick: () => ((CAL.month = new Date(m.getFullYear(), m.getMonth() + 1, 1)), calendarView()) }, icon("right", 18))),
        btn("Today", () => ((CAL.month = new Date(new Date().getFullYear(), new Date().getMonth(), 1)), calendarView()), "ghost sm")),
      h("div", { class: "sc-card sc-month" },
        Array.from({ length: 7 }, (_, i) => h("div", { class: "sc-wd" }, new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: "short" }))), cells),
      h("p", { class: "sc-muted small" }, "Double-click a day to plan something on it."),
      h("h3", { class: "sc-sub" }, "Coming up"),
      h("div", { class: "sc-list" }, upcoming.length ? upcoming.map(eventRow) : h("p", { class: "sc-muted" }, "Nothing planned this month."))));
  }
  function eventRow(e) {
    return h("button", { type: "button", class: "sc-card sc-evrow", onclick: () => eventDetail(e, () => route()) },
      h("span", { class: "sc-ev-d" }, h("b", {}, new Date(e.start).getDate()), new Date(e.start).toLocaleDateString(undefined, { month: "short" })),
      h("div", { class: "grow" }, h("b", {}, e.title), h("span", { class: "sc-muted" }, `${dayOf(e.start)} · ${timeOf(e.start)}–${timeOf(e.end)}${e.owner_name ? ` · by ${e.owner_name}` : ""}`)),
      h("span", { class: `sc-chip ${e.kind}` }, e.kind === "meeting" ? "Meeting" : "Event"),
      e.my_rsvp && e.my_rsvp !== "invited" ? h("span", { class: `sc-chip rsvp-${e.my_rsvp}` }, { yes: "Going", no: "Not going", maybe: "Maybe" }[e.my_rsvp]) : e.my_rsvp === "invited" ? h("span", { class: "sc-chip warn" }, "Invited") : null);
  }
  function eventDetail(e, after) {
    const mine = e.handle === S.me.handle;
    const rs = (v) => async () => {
      try {
        await api(`/events/${e.id}/rsvp`, { rsvp: v });
        close();
        toast({ yes: "See you there", no: "Marked as not going", maybe: "Marked as maybe" }[v]);
        after?.();
      } catch (err) {
        fail(err);
      }
    };
    const close = modal(e.title, h("div", { class: "sc-form" },
      h("div", { class: "sc-evinfo" }, icon("clock", 16), h("span", {}, `${dayOf(e.start)}, ${timeOf(e.start)} – ${timeOf(e.end)}`)),
      e.handle ? h("div", { class: "sc-evinfo" }, icon("users", 16), h("span", {}, `Organised by ${e.owner_name || e.handle} · ${e.going || 0} going`)) : null,
      e.link ? h("div", { class: "sc-evinfo" }, icon("link", 16), h("a", { href: e.link, target: "_blank", rel: "noopener noreferrer" }, e.link)) : null,
      e.description ? rich(e.description) : null,
      h("p", { class: "sc-muted small" }, e.public ? "Public event: anyone on this hub can join." : e.room_id ? "Room meeting: members of the room only." : "Private: invited people only.")),
      [mine && btn("Cancel event", async () => {
        if (!confirm("Cancel this event for everyone?")) return;
        try {
          await api(`/events/${e.id}`, undefined, "DELETE");
          close();
          after?.();
        } catch (err) {
          fail(err);
        }
      }, "ghost danger", "trash"), h("span", { class: "grow" }), btn("Not going", rs("no"), "ghost"), btn("Maybe", rs("maybe"), "ghost"), btn("Going", rs("yes"), "primary", "check")].filter(Boolean));
  }
  function eventEditor(pre = {}, after) {
    const d = pre.date || new Date(Date.now() + 864e5);
    const pad = (n) => String(n).padStart(2, "0");
    const date = input({ type: "date", value: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` });
    const time = input({ type: "time", value: "10:00" });
    const dur = select([["30", "30 minutes"], ["60", "1 hour"], ["90", "1.5 hours"], ["120", "2 hours"], ["180", "3 hours"], ["480", "All day (8 hours)"]], "60");
    const title = input({ maxlength: "120", placeholder: "Weekly sync", value: pre.title || "" });
    const kind = select([["meeting", "Meeting (private)"], ["event", "Event"]], pre.kind || "meeting");
    const invite = input({ placeholder: "@ada, @linus", value: pre.invite ? `@${pre.invite}` : "" });
    const roomSel = S.rooms.length ? select([["", "No room"], ...S.rooms.map((r) => [r.id, r.name])], pre.roomId || "") : null;
    const link = input({ placeholder: "https://meet.example.com/abc", maxlength: "300" });
    const pub = h("input", { type: "checkbox", checked: true });
    const pubRow = h("label", { class: "sc-switch" }, pub, h("i"), "Anyone on this hub can see and join");
    const desc = area({ rows: 3, maxlength: "3000", placeholder: "Agenda, notes" });
    const sync = () => (pubRow.hidden = kind.value !== "event" || !!roomSel?.value);
    kind.onchange = sync;
    if (roomSel) roomSel.onchange = sync;
    sync();
    const err = h("div", { class: "sc-err", role: "alert" });
    const close = modal(pre.kind === "meeting" ? "Schedule a meeting" : "New event", h("div", { class: "sc-form" },
      field("Title", title), h("div", { class: "sc-row3" }, field("Date", date), field("Start", time), field("Length", dur)),
      h("div", { class: "sc-row2" }, field("Type", kind), roomSel && field("Room", roomSel)),
      field("Invite", invite, "Handles, separated by commas. They get a notification."), field("Video link", link), pubRow, field("Details", desc), err), [
      btn("Cancel", () => close(), "ghost"),
      btn("Save", async () => {
        const start = new Date(`${date.value}T${time.value || "10:00"}`).getTime();
        try {
          await api("/events", { title: title.value, start, end: start + Number(dur.value) * 60_000, kind: kind.value, invite: invite.value.split(/[,\s]+/).map((s) => s.replace(/^@/, "")).filter(Boolean), roomId: roomSel?.value || undefined, link: link.value, public: kind.value === "event" && pub.checked, description: desc.value });
          close();
          toast("Saved to the calendar");
          after?.();
          renderInfo();
        } catch (e) {
          err.textContent = e.message;
        }
      }, "primary", "check"),
    ], true);
  }

  // ---------------------------------------------------------------- startups
  async function startupsView() {
    head("Startups", "What people on this hub are building", S.me.role === "founder" ? btn("Add your startup", () => startupEditor(), "primary", "plus") : null);
    const q = input({ placeholder: "Search by name, industry or tagline", "aria-label": "Search startups" });
    const grid = h("div", { class: "sc-grid" });
    const load = async () => {
      const list = await api(`/startups?q=${encodeURIComponent(q.value)}`).catch((e) => (fail(e), []));
      grid.replaceChildren(...(list.length ? list.map(startupCard) : [empty("startups", "No startups yet", S.me.role === "founder" ? "Show yours: stage, what you need and who you are looking for." : "Founders' startups appear here.", S.me.role === "founder" ? btn("Add your startup", () => startupEditor(), "primary") : null)]));
    };
    let t = 0;
    q.addEventListener("input", () => (clearTimeout(t), (t = setTimeout(load, 220))));
    body(h("div", { class: "sc-pane" }, q, grid));
    load();
  }
  // A startup's logo: the founder's own picture, or its initials.
  function stLogo(s, cls = "") {
    const box = h("span", { class: `sc-st-logo${cls ? ` ${cls}` : ""}${s.has_logo ? " pic" : ""}`, style: `--av:${s.color || "#7c83f2"}`, "aria-hidden": "true" });
    if (s.has_logo) box.append(h("img", { src: `/api/social/startups/${s.id}/logo?v=${s.updated || 0}`, alt: "", loading: "lazy", onerror: (e) => (box.classList.remove("pic"), e.target.replaceWith(initials(s.name))) }));
    else box.textContent = initials(s.name);
    return box;
  }
  const hostOf = (u) => {
    try {
      return new URL(u).host.replace(/^www\./, "");
    } catch {
      return u;
    }
  };
  function startupCard(s) {
    return h("a", { class: "sc-card sc-stcard", href: `#/startup/${s.id}` },
      h("div", { class: "sc-st-top" }, stLogo(s), h("div", {}, h("b", {}, s.name), h("span", { class: "sc-muted" }, [s.industry || "Startup", s.location].filter(Boolean).join(" · ")))),
      h("p", {}, s.tagline || "No tagline yet"),
      h("div", { class: "sc-chips" }, h("span", { class: "sc-chip stage" }, STAGE_LABEL[s.stage] || s.stage), s.raising ? h("span", { class: "sc-chip" }, `Raising ${s.raising}`) : null,
        s.looking ? h("span", { class: "sc-chip hiring" }, `Looking for ${s.looking}`) : null),
      h("div", { class: "sc-meta" }, av(s, 20), h("span", { class: "grow" }, s.founder), boostBtn(s)));
  }

  /** Crops an image to a centred square logo (WebP keeps transparency; JPEG gets a white background). */
  function logoImage(file, size = 256) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type)) return reject(new Error("Pick a PNG, JPEG, WebP or SVG image"));
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = c.height = size;
        const g = c.getContext("2d");
        const side = Math.min(img.width, img.height) || size;
        g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        URL.revokeObjectURL(img.src);
        let out = c.toDataURL("image/webp", 0.9);
        if (!out.startsWith("data:image/webp")) {
          g.globalCompositeOperation = "destination-over";
          g.fillStyle = "#fff";
          g.fillRect(0, 0, size, size);
          out = c.toDataURL("image/jpeg", 0.9);
        }
        resolve(out);
      };
      img.onerror = () => reject(new Error("That image could not be read"));
      img.src = URL.createObjectURL(file);
    });
  }

  /** Rows of two inputs (name + value) that the founder can add and remove. */
  function pairRows(items, max, labelPh, valuePh, addText, listId) {
    const wrap = h("div", { class: "sc-pairs" });
    const rows = h("div", { class: "sc-pairs-rows" });
    const add = h("button", { type: "button", class: "sc-btn ghost sm" }, icon("plus", 14), addText);
    const row = (it = {}) => {
      const r = h("div", { class: "sc-pair" },
        input({ maxlength: "40", value: it.label || "", placeholder: labelPh, "aria-label": "Name", list: listId || null }),
        input({ maxlength: "300", value: it.value || "", placeholder: valuePh, "aria-label": "Value" }),
        h("button", { type: "button", class: "sc-icon", "aria-label": "Remove", onclick: () => (r.remove(), sync()) }, icon("x", 15)));
      rows.append(r);
      sync();
    };
    const sync = () => (add.hidden = rows.children.length >= max);
    add.addEventListener("click", () => row());
    (items.length ? items : [{}]).forEach(row);
    wrap.append(rows, add);
    wrap.value = () => [...rows.children].map((r) => {
      const [a, b] = r.querySelectorAll("input");
      return { label: a.value.trim(), value: b.value.trim() };
    }).filter((x) => x.label || x.value);
    return wrap;
  }

  function startupEditor(s = {}) {
    const f = {
      name: input({ maxlength: "80", value: s.name || "", placeholder: "Acme" }),
      tagline: input({ maxlength: "160", value: s.tagline || "", placeholder: "One line: what it does and for whom" }),
      stage: select(Object.entries(STAGE_LABEL), s.stage || "idea"),
      industry: input({ maxlength: "60", value: s.industry || "", placeholder: "Fintech" }),
      teamSize: input({ type: "number", min: "1", max: "10000", value: s.team_size || 1 }),
      location: input({ maxlength: "80", value: s.location || "", placeholder: "Tashkent, Uzbekistan" }),
      founded: input({ maxlength: "4", inputmode: "numeric", value: s.founded || "", placeholder: String(new Date().getFullYear()) }),
      raising: input({ maxlength: "80", value: s.raising || "", placeholder: "$500k pre-seed" }),
      website: input({ maxlength: "300", value: s.website || "", placeholder: "https://acme.com" }),
      looking: input({ maxlength: "300", value: s.looking || "", placeholder: "backend developer, designer" }),
      description: area({ rows: 4, maxlength: "5000", value: s.description || "", placeholder: "What you build, for whom, and why now" }),
      problem: area({ rows: 3, maxlength: "3000", value: s.problem || "", placeholder: "The pain your customers have today" }),
      solution: area({ rows: 3, maxlength: "3000", value: s.solution || "", placeholder: "How your product solves it" }),
      market: area({ rows: 3, maxlength: "3000", value: s.market || "", placeholder: "Who buys, how many of them, how big the market is" }),
      model: area({ rows: 3, maxlength: "3000", value: s.model || "", placeholder: "How you make money: pricing, plans, margins" }),
      traction: area({ rows: 3, maxlength: "3000", value: s.traction || "", placeholder: "Users, revenue, growth, pilots, partners" }),
    };
    const links = pairRows(s.links || [], 8, "Demo", "https://", "Add a link", "sc-link-names");
    const metrics = pairRows(s.metrics || [], 6, "Monthly users", "12,000", "Add a number");
    let logo = null; // null: unchanged, "": removed, data URL: new
    const preview = h("div", { class: "sc-logo-edit" });
    const paintLogo = () => {
      const pic = logo ?? (s.has_logo ? "keep" : "");
      preview.replaceChildren(pic && pic !== "keep" ? h("span", { class: "sc-st-logo big pic" }, h("img", { src: pic, alt: "" })) : pic === "keep" ? stLogo(s, "big") : h("span", { class: "sc-st-logo big", style: `--av:${s.color || S.me.color || "#7c83f2"}` }, initials(f.name.value || s.name)),
        h("div", { class: "sc-logo-btns" },
          h("label", { class: "sc-btn ghost sm" }, icon("upload", 14), pic ? "Change logo" : "Upload logo",
            h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/svg+xml", hidden: true, onchange: async (e) => {
              const file = e.target.files[0];
              if (!file) return;
              try {
                logo = await logoImage(file);
                paintLogo();
              } catch (er) {
                err.textContent = er.message;
              }
            } })),
          pic ? h("button", { type: "button", class: "sc-btn ghost sm", onclick: () => ((logo = ""), paintLogo()) }, "Remove") : null,
          h("small", { class: "sc-muted" }, "Square works best. PNG, JPEG, WebP or SVG.")));
    };
    paintLogo();
    f.name.addEventListener("input", () => logo === null && !s.has_logo && paintLogo());
    const err = h("div", { class: "sc-err", role: "alert" });
    const sec = (title, hint, ...kids) => h("section", { class: "sc-edit-sec" }, h("h3", {}, title), hint ? h("p", { class: "sc-muted small" }, hint) : null, kids);
    const close = modal(s.id ? `Edit ${s.name}` : "Add your startup", h("div", { class: "sc-form" },
      h("datalist", { id: "sc-link-names" }, ["Demo", "App Store", "Google Play", "Docs", "Pitch video", "GitHub", "LinkedIn", "X", "Telegram", "Instagram", "Product Hunt"].map((v) => h("option", { value: v }))),
      sec("Basics", null, preview, field("Name", f.name), field("Tagline", f.tagline),
        h("div", { class: "sc-row3" }, field("Stage", f.stage), field("Industry", f.industry), field("Team size", f.teamSize)),
        h("div", { class: "sc-row3" }, field("Location", f.location), field("Founded", f.founded), field("Raising", f.raising)),
        field("Looking for", f.looking, "Developers and marketers can ask to join.")),
      sec("Website and links", "Your main site, a demo, app stores, docs, socials. Visitors open them from your page.",
        field("Website", f.website), links),
      sec("Key numbers", "Up to six numbers you want people to see first, like users, revenue or growth.", metrics),
      sec("The story", "Short and concrete reads best. Leave out what you do not want to share yet.",
        field("About", f.description), field("Problem", f.problem), field("Solution", f.solution), field("Market", f.market), field("Business model", f.model), field("Traction", f.traction)),
      err), [
      btn("Cancel", () => close(), "ghost"),
      btn(s.id ? "Save page" : "Add startup", async () => {
        err.textContent = "";
        try {
          const out = await api("/startups", {
            ...(s.id ? { id: s.id } : {}),
            ...Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])),
            links: links.value(),
            metrics: metrics.value(),
            ...(logo !== null ? { logo } : {}),
          });
          close();
          toast("Saved");
          renderInfo();
          location.hash = `#/startup/${out.id}`;
          if (s.id) route();
        } catch (e) {
          err.textContent = e.message;
        }
      }, "primary", "check"),
    ], true);
  }

  // The startup's page: a dashboard the founder fills in, for anyone on the hub to read.
  async function startupView(id) {
    if (id === "new") {
      location.replace("#/startups");
      return S.me.role === "founder" ? startupEditor() : null;
    }
    let s;
    try {
      s = await api(`/startups/${id}`);
    } catch (e) {
      return body(empty("startups", "Startup not found", e.message));
    }
    head(s.name, null,
      s.mine ? btn("Invite people", () => inviteModal(s), "ghost", "users") : null,
      s.mine ? btn("Share an update", () => composer("showcase", s.id), "ghost", "plus") : null,
      s.mine ? btn("Edit page", () => startupEditor(s), "primary", "edit") : null,
      !s.mine ? btn("Message founder", () => (location.hash = `#/dm/${s.handle}`), "ghost", "dm") : null,
      !s.mine && S.me.role !== "investor" ? btn("Ask to join", () => askToJoin(s), "primary", "users") : null);
    const ext = (href, label, cls) => h("a", { class: cls, href, target: "_blank", rel: "noopener noreferrer" }, icon("link", 15), h("span", {}, label));
    const chip = (ic, text) => (text ? h("span", { class: "sc-dash-chip" }, icon(ic, 14), text) : null);
    const kpi = (label, value, note) => h("div", { class: "sc-kpi" }, h("span", {}, label), h("b", {}, value), note ? h("small", {}, note) : null);
    const story = [["About", s.description, "wide"], ["Problem", s.problem], ["Solution", s.solution], ["Market", s.market], ["Business model", s.model], ["Traction", s.traction]].filter(([, t]) => t && t.trim());
    const checks = [["Logo", s.has_logo], ["Tagline", s.tagline], ["Website", s.website], ["Links", s.links.length], ["Key numbers", s.metrics.length], ["About", s.description], ["Problem", s.problem], ["Solution", s.solution], ["Traction", s.traction]];
    const done = checks.filter(([, v]) => v).length;
    const pct = Math.round((done / checks.length) * 100);
    body(h("div", { class: "sc-pane sc-dash" },
      h("section", { class: "sc-card sc-dash-hero" },
        stLogo(s, "xl"),
        h("div", { class: "sc-dash-id" },
          h("h2", {}, s.name),
          s.tagline ? h("p", {}, s.tagline) : null,
          h("div", { class: "sc-dash-chips" }, h("span", { class: "sc-chip stage" }, STAGE_LABEL[s.stage] || s.stage), chip("startups", s.industry), chip("pin", s.location), chip("calendar", s.founded ? `Since ${s.founded}` : ""), chip("users", `${s.team_size} ${s.team_size === 1 ? "person" : "people"}`)),
          s.website || s.links.length ? h("div", { class: "sc-dash-links" },
            s.website ? ext(s.website, `Visit ${hostOf(s.website)}`, "sc-btn primary") : null,
            s.links.map((l) => ext(l.value, l.label || hostOf(l.value), "sc-dash-link"))) : null),
        h("div", { class: "sc-dash-rank" },
          h("span", { class: "sc-muted small" }, "Leaderboard"),
          h("b", {}, s.rank <= 3 && s.boosts > 0 ? rankBadge(s.rank) : `#${s.rank}`),
          h("span", { class: "sc-muted small" }, `of ${s.total} by boosts`),
          boostBtn(s, () => route(), true))),
      h("div", { class: "sc-kpis" },
        kpi("Boosts", String(s.boosts)),
        s.raising ? kpi("Raising", s.raising) : null,
        s.metrics.map((m) => kpi(m.label, m.value))),
      s.mine && pct < 100 ? h("section", { class: "sc-card sc-dash-todo" },
        h("div", { class: "sc-dash-todo-top" }, h("b", {}, `Your page is ${pct}% complete`), btn("Edit page", () => startupEditor(s), "ghost sm", "edit")),
        h("div", { class: "sc-meter" }, h("i", { style: `width:${pct}%` })),
        h("div", { class: "sc-chips" }, checks.filter(([, v]) => !v).map(([k]) => h("span", { class: "sc-chip" }, `Add ${k.toLowerCase()}`)))) : null,
      story.length ? h("div", { class: "sc-dash-grid" }, story.map(([title, text, wide]) => h("section", { class: `sc-card sc-dash-sec${wide ? " wide" : ""}` }, h("h3", {}, title), rich(text))))
        : h("section", { class: "sc-card sc-dash-sec wide" }, h("h3", {}, "About"), h("p", { class: "sc-muted" }, s.mine ? "Tell people what you build: open Edit page and add the story, the problem and your traction." : "The founder has not written about the startup yet.")),
      h("div", { class: "sc-dash-grid" },
        s.looking ? h("section", { class: "sc-card sc-dash-sec" }, h("h3", {}, "Looking for"), h("div", { class: "sc-chips" }, s.looking.split(",").map((x) => h("span", { class: "sc-chip hiring" }, x.trim()))),
          !s.mine && S.me.role !== "investor" ? btn("Ask to join", () => askToJoin(s), "ghost sm", "users") : null) : null,
        h("section", { class: "sc-card sc-dash-sec" }, h("h3", {}, "Founder"),
          h("a", { class: "sc-founder", href: `#/people/${s.handle}` }, av(s, 40), h("div", {}, h("b", {}, s.founder), h("span", { class: "sc-muted" }, `@${s.handle}`))))),
      h("h3", { class: "sc-sub" }, "Updates"),
      h("div", { class: "sc-posts" }, s.posts.length ? s.posts.map(postCard) : h("p", { class: "sc-muted" }, s.mine ? "Share your first update: a launch, a metric, a hire." : "No updates yet."))));
  }
  function askToJoin(s) {
    const note = area({ rows: 4, maxlength: "600", placeholder: "What you would work on, your experience, links" });
    const close = modal(`Join ${s.name}`, h("div", { class: "sc-form" }, h("p", { class: "sc-muted" }, `${s.founder} gets a message from you and can add you to the team room.`), field("Note", note)), [
      btn("Cancel", () => close(), "ghost"),
      btn("Send request", async () => {
        try {
          await api(`/startups/${s.id}/join`, { note: note.value });
          close();
          toast("Request sent");
        } catch (e) {
          fail(e);
        }
      }, "primary", "send"),
    ]);
  }

  // ---------------------------------------------------------------- people
  const PEOPLE = { role: "" };
  async function peopleView() {
    head("People", "Founders, developers, marketers and investors on this hub");
    const q = input({ placeholder: "Search by name, handle, headline or skill", "aria-label": "Search people" });
    const list = h("div", { class: "sc-grid people" });
    const load = async () => {
      const people = await api(`/people?q=${encodeURIComponent(q.value)}&role=${PEOPLE.role}`).catch((e) => (fail(e), []));
      list.replaceChildren(...(people.length ? people.map((u) => h("div", { class: "sc-card sc-pcard" }, h("a", { href: `#/people/${u.handle}`, class: "sc-pcard-top" }, av(u, 56), h("b", {}, u.name), h("span", { class: "sc-muted" }, `@${u.handle}`)),
        roleChip(u), h("p", { class: "sc-muted small ell2" }, u.headline || ""), h("div", { class: "sc-row-c" }, personRow(u, true).lastChild, btn("Message", () => (location.hash = `#/dm/${u.handle}`), "ghost sm"))))
        : [empty("people", "Nobody found", S.overview?.people > 1 ? "Try another search." : "When your team joins this hub, they appear here.")]));
    };
    let t = 0;
    q.addEventListener("input", () => (clearTimeout(t), (t = setTimeout(load, 220))));
    body(h("div", { class: "sc-pane" }, q,
      tabs([["", "Everyone"], ["founder", "Founders"], ["developer", "Developers"], ["marketer", "Marketers"], ["investor", "Investors"]], PEOPLE.role, (k) => ((PEOPLE.role = k), peopleView())),
      list));
    load();
  }
  async function personView(handle) {
    let u;
    try {
      u = await api(`/people/${handle}`);
    } catch (e) {
      return body(empty("people", "No such person", e.message));
    }
    const me = u.handle === S.me.handle;
    head(u.name, `@${u.handle}`,
      me ? btn("Edit profile", () => editProfile(), "ghost", "edit") : null,
      !me ? btn("Message", () => (location.hash = `#/dm/${u.handle}`), "ghost", "dm") : null,
      !me ? personRow(u).lastChild : null);
    body(h("div", { class: "sc-pane" },
      h("section", { class: "sc-card sc-prof" }, h("div", { class: "sc-prof-cover", style: `--av:${u.color}` }),
        h("div", { class: "sc-prof-main" }, av(u, 88), h("div", {}, h("h2", {}, u.name), h("div", { class: "sc-chips" }, roleChip(u), u.location ? h("span", { class: "sc-chip" }, icon("pin", 13), u.location) : null),
          u.headline ? h("p", {}, u.headline) : null,
          h("div", { class: "sc-counts" }, h("span", {}, h("b", {}, u.followers), " followers"), h("span", {}, h("b", {}, u.following), " following")))),
        u.bio ? rich(u.bio) : null,
        u.skills?.length ? h("div", { class: "sc-chips" }, u.skills.map((s) => h("span", { class: "sc-chip" }, s))) : null,
        u.links?.length ? h("div", { class: "sc-chips" }, u.links.map((l) => h("a", { class: "sc-chip link", href: l, target: "_blank", rel: "noopener noreferrer" }, icon("link", 13), l.replace(/^https?:\/\//, "")))) : null),
      u.startups?.length ? [h("h3", { class: "sc-sub" }, "Startups"), h("div", { class: "sc-grid" }, u.startups.map((s) => startupCard({ ...s, founder: u.name, handle: u.handle, color: u.color, has_avatar: u.has_avatar })))] : null,
      h("h3", { class: "sc-sub" }, "Posts"),
      h("div", { class: "sc-posts" }, u.posts.length ? u.posts.map(postCard) : h("p", { class: "sc-muted" }, "No posts yet."))));
  }

  // ---------------------------------------------------------------- pitch decks
  async function decksView() {
    const founder = S.me.role === "founder";
    head("Pitch decks", founder ? "Share your deck with every investor here or only with the ones you pick" : "Decks founders shared with you", founder ? btn("Share a deck", deckUpload, "primary", "upload") : null);
    const list = h("div", { class: "sc-list" }, skeleton(2));
    body(h("div", { class: "sc-pane" }, h("p", { class: "sc-note" }, icon("lock", 16), founder ? "Only investors can open decks, and only the ones shared with them. You see who opened yours." : "Decks are visible to investors only. Founders see that you opened their deck."), list));
    const decks = await api("/decks").catch((e) => (fail(e), []));
    list.replaceChildren(...(decks.length ? decks.map((d) => h("div", { class: "sc-card sc-deck" },
      h("span", { class: "sc-deck-ic" }, icon("decks", 22)),
      h("div", { class: "grow" }, h("b", {}, d.title), h("span", { class: "sc-muted" }, [d.startup, d.stage && STAGE_LABEL[d.stage], d.industry, d.ask && `Ask: ${d.ask}`].filter(Boolean).join(" · ") || "Pitch deck"),
        d.summary ? h("p", { class: "small" }, d.summary) : null,
        h("span", { class: "sc-muted small" }, founder ? `${d.audience === "all" ? "All investors" : "Selected investors"} · ${d.viewers} ${d.viewers === 1 ? "investor" : "investors"} opened it · ${ago(d.created)}` : `From ${d.founder} · ${ago(d.created)}${d.seen ? " · opened" : ""}`)),
      h("div", { class: "sc-row-end" },
        h("a", { class: "sc-btn ghost sm", href: `/api/social/decks/${d.id}/file`, target: "_blank", rel: "noopener" }, icon("eye", 15), "Open"),
        founder ? btn("Delete", async () => {
          if (!confirm(`Delete ${d.title}?`)) return;
          try {
            await api(`/decks/${d.id}`, undefined, "DELETE");
            decksView();
          } catch (e) {
            fail(e);
          }
        }, "ghost sm danger") : btn("I'm interested", () => interested(d), "primary sm", "star"))))
      : [empty("decks", founder ? "No decks shared yet" : "No decks for you yet", founder ? "Upload a PDF. Pick all investors here or only some of them." : "When a founder shares a deck with you, it appears here.", founder ? btn("Share a deck", deckUpload, "primary") : null)]));
  }
  function interested(d) {
    const note = area({ rows: 3, maxlength: "600", placeholder: "Optional: what caught your eye, next step" });
    const close = modal(`Interested in ${d.title}`, h("div", { class: "sc-form" }, h("p", { class: "sc-muted" }, `${d.founder} gets a direct message from you.`), field("Note", note)), [
      btn("Cancel", () => close(), "ghost"),
      btn("Send", async () => {
        try {
          await api(`/decks/${d.id}/interest`, { note: note.value });
          close();
          toast("Sent. Continue in Messages.");
        } catch (e) {
          fail(e);
        }
      }, "primary", "send"),
    ]);
  }
  function deckUpload() {
    const file = h("input", { type: "file", accept: "application/pdf,image/png,image/jpeg", class: "sc-input" });
    const title = input({ maxlength: "120", placeholder: "Acme seed deck" });
    const summary = area({ rows: 3, maxlength: "2000", placeholder: "Two or three lines investors see before opening it" });
    const ask = input({ maxlength: "120", placeholder: "$1.5M seed" });
    const st = S.overview?.startups?.length ? select([["", "No startup"], ...S.overview.startups.map((s) => [s.id, s.name])], S.overview.startups[0].id) : null;
    const aud = select([["all", "All investors on this hub"], ["selected", "Only the investors I pick"]], "all");
    const picked = new Set();
    const pickWrap = h("div", { class: "sc-chips" });
    const paintPicked = () => pickWrap.replaceChildren(...[...picked].map((hd) => h("button", { type: "button", class: "sc-chip", onclick: () => (picked.delete(hd), paintPicked()) }, `@${hd}`, icon("x", 12))),
      h("button", { type: "button", class: "sc-chip add", onclick: () => pickPerson("Pick an investor", (u) => u.role === "investor" && !picked.has(u.handle), (u) => (picked.add(u.handle), paintPicked())) }, icon("plus", 12), "Add investor"));
    const pickRow = field("Investors", pickWrap);
    aud.onchange = () => (pickRow.hidden = aud.value !== "selected");
    pickRow.hidden = true;
    paintPicked();
    const err = h("div", { class: "sc-err", role: "alert" });
    const go = btn("Share deck", async () => {
      err.textContent = "";
      const f = file.files[0];
      if (!f) return (err.textContent = "Pick a PDF first");
      if (f.size > 15 * 1024 * 1024) return (err.textContent = "The deck must be under 15 MB");
      go.disabled = true;
      try {
        const data = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result).split(",")[1] || "");
          r.onerror = () => rej(new Error("Could not read the file"));
          r.readAsDataURL(f);
        });
        await api("/decks", { title: title.value || f.name.replace(/\.\w+$/, ""), summary: summary.value, ask: ask.value, mime: f.type, data, audience: aud.value, investors: [...picked], ...(st?.value ? { startupId: st.value } : {}) });
        close();
        toast("Deck shared");
        decksView();
      } catch (e) {
        err.textContent = e.message;
        go.disabled = false;
      }
    }, "primary", "upload");
    const close = modal("Share a pitch deck", h("div", { class: "sc-form" }, field("File (PDF, PNG or JPEG, up to 15 MB)", file), field("Title", title), field("Summary", summary),
      h("div", { class: "sc-row2" }, field("Ask", ask), st && field("Startup", st)), field("Who can open it", aud), pickRow, err), [btn("Cancel", () => close(), "ghost"), go], true);
  }

  // ---------------------------------------------------------------- notifications and search
  async function notificationsView() {
    head("Notifications", null);
    const list = await api("/notifications").catch((e) => (fail(e), []));
    const ICONS = { follow: "users", reply: "reply", message: "dm", room: "lock", proposal: "code", review: "code", merge: "merge", close: "x", invite: "calendar", deck: "decks", join: "users", interest: "star" };
    body(h("div", { class: "sc-list" }, list.length ? list.map((n) => h("a", { class: `sc-card sc-notif${n.seen ? "" : " new"}`, href: n.link || "#/" }, h("span", { class: "sc-notif-ic" }, icon(ICONS[n.kind] || "bell", 17)), h("span", { class: "grow" }, n.text), h("time", {}, ago(n.created))))
      : empty("bell", "All caught up", "Follows, replies, messages, invites and reviews appear here.")));
    if (list.some((n) => !n.seen)) api("/notifications/seen", {}).then(() => setUnread(0)).catch(() => {});
  }
  async function searchView(q) {
    head(`Search: ${q}`, null);
    let r;
    try {
      r = await api(`/search?q=${encodeURIComponent(q)}`);
    } catch (e) {
      return body(empty("search", "Search failed", e.message));
    }
    const sec = (t, list, cls, make) => (list.length ? [h("h3", { class: "sc-sub" }, t), h("div", { class: cls }, list.map(make))] : null);
    const people = r.people.filter((u) => u.handle !== S.me.handle);
    const startups = can.startups() ? r.startups : [];
    const posts = can.feed() ? r.posts : [];
    body(h("div", { class: "sc-pane" }, !people.length && !startups.length && !posts.length ? empty("search", "Nothing found", "Try other words.") : null,
      sec("People", people, "sc-list", (u) => h("div", { class: "sc-card" }, personRow(u))),
      sec("Startups", startups, "sc-grid", startupCard),
      sec("Posts", posts, "sc-posts", postCard)));
  }

  // ---------------------------------------------------------------- join
  async function joinView(reason) {
    stopPolls();
    const app = $("#app");
    app.className = "sc-join";
    app.removeAttribute("aria-busy");
    const p = S.profile || (S.profile = await local("/api/profile").catch(() => ({})));
    const ready = p.name && p.handle && p.role && (p.role !== "developer" || p.devType);
    const err = h("div", { class: "sc-err", role: "alert" }, reason && !/Join Reins Socials first/.test(reason) ? reason : "");
    const hub = input({ placeholder: "https://hub.example.com or http://192.168.1.20:7900", "aria-label": "Hub address" });
    const code = input({ placeholder: "Join code", "aria-label": "Join code", maxlength: "20", style: "text-transform:uppercase" });
    const given = new URLSearchParams(location.search);
    let mode = given.get("hub") ? "team" : "local";
    hub.value = given.get("hub") || "";
    code.value = given.get("invite") || given.get("code") || "";
    const teamFields = h("div", { class: "sc-form", hidden: mode !== "team" }, field("Hub address", hub), field("Join code or invite code", code, "The hub's host sees the join code when they run reins hub. A founder's invite code works too."));
    const opt = (k, ic, title, text) => h("button", { type: "button", class: `sc-opt${k === mode ? " on" : ""}`, "data-k": k, onclick: () => {
      mode = k;
      document.querySelectorAll(".sc-opt").forEach((b) => b.classList.toggle("on", b.dataset.k === k));
      teamFields.hidden = k !== "team";
    } }, h("span", { class: "sc-opt-ic" }, icon(ic, 20)), h("div", {}, h("b", {}, title), h("span", {}, text)));
    const go = h("button", { class: "sc-btn primary lg", type: "button", disabled: !ready, onclick: async () => {
      err.textContent = "";
      go.disabled = true;
      try {
        S.status = await local("/api/social/connect", mode === "team" ? { hub: hub.value, code: code.value } : {});
        await start();
      } catch (e) {
        err.textContent = e.message;
        go.disabled = false;
      }
    } }, "Join Reins Socials", icon("right", 16));
    app.replaceChildren(h("div", { class: "sc-join-card" },
      h("img", { src: "/brand/icon-192.png", alt: "", class: "sc-join-logo" }),
      h("h1", {}, "Reins Socials"),
      h("p", { class: "sc-muted" }, "Show your startup, find your team, talk, plan meetings, review code together in closed rooms, and share pitch decks with investors."),
      h("div", { class: "sc-join-me" }, av({ ...p, has_avatar: false }, 44), h("div", {}, h("b", {}, p.name || "No profile yet"), h("span", { class: "sc-muted" }, p.handle ? `@${p.handle} · ${roleText({ ...p, dev_type: p.devType })}` : "Add your name, handle and role first")),
        ready ? btn("Edit", () => editProfile(), "ghost sm") : h("a", { class: "sc-btn ghost sm", href: "/welcome.html" }, "Set up")),
      h("div", { class: "sc-opts" },
        opt("local", "home", "On this computer", "Start now. Later, run reins hub to let your team join the same space."),
        opt("team", "users", "Join a team hub", "Your team runs reins hub. Paste its address and join code.")),
      teamFields, err, go,
      h("p", { class: "sc-muted small" }, "Your profile is shared with the hub you join. The key that signs you in stays in Reins, never in the browser."),
      h("a", { class: "sc-back", href: "/studio" }, icon("left", 14), "Back to Reins Studio")));
  }

  // ---------------------------------------------------------------- router
  async function route() {
    stopPolls();
    if (!S.me) return;
    const parts = (location.hash.replace(/^#\/?/, "") || "").split("/").map(decodeURIComponent);
    const [a, b, c, d] = parts;
    markActive();
    $("#body")?.scrollTo?.(0, 0);
    $("#app").dataset.view = a || "home";
    try {
      if (!a) return can.feed() ? feedView("") : (location.hash = "#/space/general/chat");
      if (a === "news") return feedView("news");
      if (a === "space") return spaceView(b, c);
      if (a === "post") return postView(b);
      if (a === "dm") return dmView(b);
      if (a === "rooms") return roomsView();
      if (a === "room") {
        if (b && c === "code" && d) {
          const r = await api(`/rooms/${b}`);
          head(h("span", { class: "sc-hash" }, icon("lock", 19), r.name), r.topic || null);
          const wrap = h("div", { class: "sc-chatwrap" }, tabs([["chat", "Chat"], ["code", "Code"], ["meetings", "Meetings"], ["members", `Members · ${r.members.length}`]], "code", (k) => (location.hash = `#/room/${b}/${k}`)));
          body(wrap);
          return wrap.append(await roomCode(r, d));
        }
        return roomView(b, c);
      }
      if (a === "calendar") return calendarView();
      if (a === "startups") return b === "new" ? startupView("new") : startupsView();
      if (a === "startup") return startupView(b);
      if (a === "people") return b ? personView(b) : peopleView();
      if (a === "decks") return can.decks() ? decksView() : body(empty("decks", "Pitch decks are for founders and investors", ""));
      if (a === "notifications") return notificationsView();
      if (a === "search") return searchView(b || "");
      body(empty("home", "Page not found", ""));
    } catch (e) {
      fail(e);
    }
  }

  async function start() {
    const [status, profile] = await Promise.all([local("/api/social/status"), local("/api/profile").catch(() => ({}))]);
    S.status = status;
    S.profile = profile;
    if (!status.connected) return joinView();
    try {
      S.meta = await api("/meta");
    } catch (e) {
      if (!$(".sc-join-card")) joinView(e.message);
      return;
    }
    try {
      S.me = await api("/me");
    } catch {
      return;
    }
    document.documentElement.dataset.role = S.me.role;
    shell();
    await refreshSide();
    renderInfo();
    route();
    setInterval(async () => {
      if (document.hidden || !S.me) return;
      const o = await api("/overview").catch(() => null);
      if (o) setUnread(o.unread);
      refreshSide();
    }, 20_000);
  }
  addEventListener("hashchange", route);
  addEventListener("keydown", (e) => {
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.querySelector(".sc-modal")) {
      e.preventDefault();
      $(".sc-search input")?.focus();
    }
  });
  start().catch((e) => {
    $("#app").replaceChildren(h("div", { class: "sc-empty" }, h("b", {}, "Reins Socials could not start"), h("p", {}, e.message)));
  });
})();
