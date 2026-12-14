// Applies the saved theme before first paint: "system" (default), "light" or "dark".
(function () {
  var pref = localStorage.getItem("reins.theme") || "system";
  var dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
})();
