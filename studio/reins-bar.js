// Reins bar for the VS Code studio: internet speed, Reins Socials and your profile in the
// title bar, with Socials, profile and Reins settings opening in a glass sheet over the editor.
// Same origin as Reins, so it uses the signed-in session; it never sees the engine token.
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var ICONS = {
    wifi: ["M2.5 9a14 14 0 0 1 19 0", "M5.5 12.5a9.5 9.5 0 0 1 13 0", "M8.8 15.8a5 5 0 0 1 6.4 0", "M12 19h.01"],
    wifiOff: ["M3 3l18 18", "M8.8 15.8a5 5 0 0 1 6.4 0", "M5.5 12.5a9.5 9.5 0 0 1 4-2.2", "M14.5 10.3a9.6 9.6 0 0 1 4 2.2", "M12 19h.01"],
    chat: ["M20 12a7.5 7.5 0 0 1-10.9 6.7L4 20l1.3-4.4A7.5 7.5 0 1 1 20 12z", "M9 11h.01", "M12.5 11h.01", "M16 11h.01"],
    user: ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"],
    edit: ["M4 20h4L19 9l-4-4L4 16z", "m13.5 6.5 4 4"],
    gear: ["M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"],
    gauge: ["M4.5 17a8.5 8.5 0 1 1 15 0", "M12 13l4-4"],
    layout: ["M4 5h16v14H4z", "M10 5v14"],
    play: ["M7 5v14l11-7z"],
    logout: ["M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3", "M10 16l-4-4 4-4", "M6 12h10"],
    close: ["M6 6l12 12", "M18 6 6 18"],
    external: ["M14 4h6v6", "M20 4l-9 9", "M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"],
  };
  var ROLE = { founder: "Founder", developer: "Developer", marketer: "Marketer", investor: "Investor" };

  function icon(name, size) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("width", String(size || 16));
    s.setAttribute("height", String(size || 16));
    s.setAttribute("aria-hidden", "true");
    s.setAttribute("class", "rb-ic");
    (ICONS[name] || []).forEach(function (d) {
      var p = document.createElementNS(NS, "path");
      p.setAttribute("d", d);
      s.appendChild(p);
    });
    return s;
  }
  function el(tag, attrs) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "on") Object.keys(attrs.on).forEach(function (ev) { e.addEventListener(ev, attrs.on[ev]); });
      else if (k === "text") e.textContent = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) e.appendChild(typeof arguments[i] === "string" ? document.createTextNode(arguments[i]) : arguments[i]);
    return e;
  }
  function api(path, body) {
    return fetch(path, body === undefined ? { credentials: "same-origin" } : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); });
  }
  function dark() {
    var wb = document.querySelector(".monaco-workbench");
    return !!wb && (wb.classList.contains("vs-dark") || wb.classList.contains("hc-black"));
  }
  function initials(name) {
    return (name || "You").split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join("") || "Y";
  }
  function avatar(p, size) {
    var a = el("span", { class: "rb-av", style: "--av:" + ((p && p.color) || "#7c83f2") + ";width:" + size + "px;height:" + size + "px;font-size:" + Math.round(size * 0.4) + "px" });
    if (p && p.avatar) a.appendChild(el("img", { src: p.avatar, alt: "" }));
    else a.textContent = initials(p && p.name);
    return a;
  }
  // Theme colours (--vscode-*) live on the workbench element, so menus and sheets go in there.
  function host() { return document.querySelector(".monaco-workbench") || document.body; }
  function roleText(p) {
    if (!p || !p.role) return "";
    return p.role === "developer" && p.devType ? p.devType.replace(/-/g, " ") + " developer" : ROLE[p.role] || p.role;
  }

  // ---------------------------------------------------------------- state
  var state = { profile: null, net: null, unread: 0, joined: false };
  var bar, netBtn, socialBtn, badge, avBtn;

  function build() {
    netBtn = el("button", { class: "rb-net", type: "button", title: "Internet speed", on: { click: function () { openSheet("settings", "network"); } } });
    badge = el("span", { class: "rb-badge", hidden: "" });
    socialBtn = el("button", { class: "rb-pill", type: "button", title: "Reins Socials: feed, chat, team rooms, calendar", on: { click: function () { openSheet("social"); } } }, icon("chat", 15), el("span", { text: "Socials" }), badge);
    avBtn = el("button", { class: "rb-avbtn", type: "button", "aria-label": "Your profile", "aria-haspopup": "menu", on: { click: toggleMenu } });
    bar = el("div", { id: "reins-bar", class: "rb" }, netBtn, socialBtn, avBtn);
    paint();
  }
  function mount() {
    var right = document.querySelector(".part.titlebar .titlebar-right");
    if (!right) return false;
    if (!bar) build();
    if (bar.parentElement !== right) right.insertBefore(bar, right.firstChild);
    return true;
  }

  function fmt(v) { return v == null ? "–" : v >= 100 ? String(Math.round(v)) : v.toFixed(1); }
  function paint() {
    if (!bar) return;
    var p = state.profile || {};
    avBtn.replaceChildren(avatar(p, 24));
    avBtn.title = p.name ? p.name + (p.role ? " · " + roleText(p) : "") : "Set up your profile";
    var on = localStorage.getItem("reins.netspeed") !== "0";
    netBtn.hidden = !on;
    var r = state.net;
    if (!navigator.onLine || (r && r.at && !r.online)) {
      netBtn.className = "rb-net bad";
      netBtn.replaceChildren(icon("wifiOff", 14), el("span", { text: "Offline" }));
      netBtn.title = (r && r.error) || "No internet connection";
    } else if (!r || !r.at) {
      netBtn.className = "rb-net";
      netBtn.replaceChildren(icon("wifi", 14), el("span", { text: "Checking…" }));
      netBtn.title = "Measuring internet speed";
    } else {
      var q = r.down >= 25 && r.ms < 80 ? "good" : r.down >= 5 ? "ok" : "slow";
      netBtn.className = "rb-net " + q;
      netBtn.replaceChildren(icon("wifi", 14), el("span", { text: "↓ " + fmt(r.down) + "  ↑ " + fmt(r.up) + " Mbps" }), el("span", { class: "rb-ms", text: r.ms + " ms" }));
      netBtn.title = "Internet: " + fmt(r.down) + " Mbps down, " + fmt(r.up) + " Mbps up, " + r.ms + " ms delay. Click for a fuller test.";
    }
    badge.hidden = !state.unread;
    badge.textContent = state.unread > 99 ? "99+" : String(state.unread || "");
    socialBtn.title = state.unread ? state.unread + " new in Reins Socials" : "Reins Socials: feed, chat, team rooms, calendar";
  }

  function loadProfile() { return api("/api/profile").then(function (p) { state.profile = p; paint(); }, function () {}); }
  function loadNet() {
    if (localStorage.getItem("reins.netspeed") === "0" || document.visibilityState !== "visible") return paint();
    api("/api/netspeed").then(function (r) { state.net = r; paint(); }, function () { paint(); });
  }
  function loadUnread() {
    if (document.visibilityState !== "visible") return;
    api("/api/social/overview").then(function (o) { state.joined = true; state.unread = o.unread || 0; paint(); }, function () { state.joined = false; state.unread = 0; paint(); });
  }

  // ---------------------------------------------------------------- profile menu
  var menu = null;
  function closeMenu() {
    if (menu) menu.remove(), (menu = null), avBtn.setAttribute("aria-expanded", "false");
  }
  function toggleMenu(e) {
    e.stopPropagation();
    if (menu) return closeMenu();
    var p = state.profile || {};
    var item = function (ic, label, fn, hint) {
      return el("button", { class: "rb-item", type: "button", role: "menuitem", on: { click: function () { closeMenu(); fn(); } } }, icon(ic, 16), el("span", { class: "rb-lb", text: label }), hint ? el("span", { class: "rb-hint", text: hint }) : null);
    };
    var net = state.net && state.net.at && state.net.online ? "↓ " + fmt(state.net.down) + " Mbps" : "";
    menu = el("div", { class: "rb-menu", role: "menu" },
      el("div", { class: "rb-head" }, avatar(p, 44),
        el("div", { class: "rb-who" },
          el("div", { class: "rb-name", text: p.name || "Your profile" }),
          el("div", { class: "rb-sub", text: p.handle ? "@" + p.handle : "Not set up yet" }),
          p.role ? el("span", { class: "rb-role", text: roleText(p) }) : null)),
      p.headline ? el("div", { class: "rb-headline", text: p.headline }) : null,
      el("div", { class: "rb-sep" }),
      item("user", "View profile", function () { openSheet("profile"); }),
      item("edit", "Edit profile", function () { openSheet("profile-edit"); }),
      item("chat", "Reins Socials", function () { openSheet("social"); }, state.unread ? state.unread + " new" : ""),
      el("div", { class: "rb-sep" }),
      item("gear", "Reins settings", function () { openSheet("settings"); }),
      item("gauge", "Internet speed", function () { openSheet("settings", "network"); }, net),
      item("layout", "Light studio", function () { window.open("/lite", "_blank", "noopener"); }),
      item("play", "Replay intro", function () { location.assign("/welcome.html"); }),
      el("div", { class: "rb-sep" }),
      item("logout", "Sign out", function () { api("/api/logout", {}).finally(function () { location.replace("/login.html"); }); }));
    host().appendChild(menu);
    var r = avBtn.getBoundingClientRect();
    menu.style.top = r.bottom + 8 + "px";
    menu.style.left = Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, r.right - menu.offsetWidth)) + "px";
    avBtn.setAttribute("aria-expanded", "true");
    var first = menu.querySelector(".rb-item");
    if (first) first.focus();
    menu.addEventListener("keydown", function (ev) {
      var items = Array.prototype.slice.call(menu.querySelectorAll(".rb-item"));
      var i = items.indexOf(document.activeElement);
      if (ev.key === "Escape") closeMenu(), avBtn.focus();
      else if (ev.key === "ArrowDown") ev.preventDefault(), items[(i + 1) % items.length].focus();
      else if (ev.key === "ArrowUp") ev.preventDefault(), items[(i - 1 + items.length) % items.length].focus();
    });
  }
  document.addEventListener("mousedown", function (e) {
    if (menu && !menu.contains(e.target) && !avBtn.contains(e.target)) closeMenu();
  }, true);

  // ---------------------------------------------------------------- the sheet
  var sheet = null;
  var TITLES = { social: "Reins Socials", profile: "Profile", "profile-edit": "Edit profile", settings: "Reins settings" };
  function srcFor(what, section) {
    var theme = "&theme=" + (dark() ? "dark" : "light");
    if (what === "social") return "/social.html?embed=1" + theme + (section ? "#" + section : "#/");
    return "/lite?embed=" + what + theme + (section ? "&section=" + encodeURIComponent(section) : "");
  }
  function openSheet(what, section) {
    closeMenu();
    var url = srcFor(what, section);
    if (sheet) {
      sheet.querySelector(".rb-sheet-title").textContent = TITLES[what];
      sheet.querySelector("iframe").src = url;
      sheet.dataset.what = what;
      return;
    }
    var frame = el("iframe", { src: url, title: TITLES[what] });
    var pop = el("button", { class: "rb-icbtn", type: "button", title: "Open in a new tab", "aria-label": "Open in a new tab", on: { click: function () {
      var u = new URL(frame.contentWindow ? frame.contentWindow.location.href : url, location.href);
      u.searchParams.delete("embed");
      u.searchParams.delete("theme");
      if (u.pathname === "/lite" && sheet.dataset.what.indexOf("profile") === 0) u.hash = "profile";
      window.open(u.pathname + u.search + u.hash, "_blank", "noopener");
    } } }, icon("external", 16));
    var close = el("button", { class: "rb-icbtn", type: "button", title: "Close (Esc)", "aria-label": "Close", on: { click: closeSheet } }, icon("close", 16));
    sheet = el("div", { class: "rb-scrim", role: "dialog", "aria-modal": "true", "aria-label": TITLES[what], on: { mousedown: function (e) { if (e.target === sheet) closeSheet(); } } },
      el("div", { class: "rb-sheet" },
        el("div", { class: "rb-sheet-bar" }, el("span", { class: "rb-sheet-title", text: TITLES[what] }), el("span", { class: "rb-grow" }), pop, close),
        frame));
    sheet.dataset.what = what;
    host().appendChild(sheet);
    requestAnimationFrame(function () { sheet.classList.add("open"); });
    frame.focus();
  }
  function closeSheet() {
    if (!sheet) return;
    var s = sheet;
    sheet = null;
    s.classList.remove("open");
    setTimeout(function () { s.remove(); }, 180);
    loadProfile();
    loadUnread();
    loadNet();
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && sheet) closeSheet();
  }, true);
  // Pages in the sheet ask to close it, or to go somewhere in Reins.
  window.addEventListener("message", function (e) {
    if (e.origin !== location.origin || !e.data || typeof e.data !== "object") return;
    if (e.data.reins === "close") return closeSheet();
    if (e.data.reins !== "go" || typeof e.data.href !== "string" || e.data.href.charAt(0) !== "/" || e.data.href.charAt(1) === "/") return;
    var href = e.data.href;
    if (href === "/lite#profile") return openSheet("profile-edit");
    if (href === "/" || href === "/lite" || href === "/studio" || href.indexOf("/code") === 0) return closeSheet();
    location.assign(href);
  });

  // ---------------------------------------------------------------- start
  function start() {
    if (!mount()) return setTimeout(start, 400);
    loadProfile();
    loadNet();
    loadUnread();
    setInterval(loadNet, 60000);
    setInterval(loadUnread, 20000);
    // The workbench rebuilds its title bar now and then (layout, full screen): stay in it.
    new MutationObserver(function () { if (!bar.isConnected) mount(); }).observe(document.body, { childList: true, subtree: true });
    addEventListener("online", loadNet);
    addEventListener("offline", paint);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") loadUnread(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
