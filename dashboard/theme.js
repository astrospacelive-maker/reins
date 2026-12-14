// Applies the saved theme before first paint: "system" (default), "light" or "dark".
// A page shown inside the VS Code studio (?theme=dark|light) follows the studio instead.
(function () {
  window.reinsThemePref = function () {
    var forced = new URLSearchParams(location.search).get("theme");
    return forced === "dark" || forced === "light" ? forced : localStorage.getItem("reins.theme") || "system";
  };
  var pref = window.reinsThemePref();
  var dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  if (new URLSearchParams(location.search).get("embed") && window.top !== window) document.documentElement.classList.add("embed");
})();
