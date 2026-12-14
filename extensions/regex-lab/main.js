const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
function run() {
  const src = $("re").value, flags = $("fl").value.replace(/[^dgimsuyv]/g, "");
  const text = $("tx").value;
  if (!src) return ($("res").innerHTML = '<span class="sub">Type a pattern.</span>');
  let re;
  try {
    re = new RegExp(src, flags.includes("g") ? flags : flags + "g");
  } catch (e) {
    return ($("res").innerHTML = `<span class="bad">${esc(e.message)}</span>`);
  }
  const t0 = performance.now();
  const ms = [...text.matchAll(re)].slice(0, 500);
  const took = (performance.now() - t0).toFixed(1);
  let html = "", last = 0;
  for (const m of ms) {
    if (m[0] === "") continue;
    html += esc(text.slice(last, m.index)) + `<mark>${esc(m[0])}</mark>`;
    last = m.index + m[0].length;
  }
  html += esc(text.slice(last));
  const groups = ms.filter((m) => m.length > 1).slice(0, 20).map((m, i) => `<div><b>#${i + 1}</b> ${m.slice(1).map((g) => `<code>${esc(String(g))}</code>`).join(" ")}</div>`).join("");
  $("res").innerHTML = `<div class="${ms.length ? "ok" : "sub"}">${ms.length} match${ms.length === 1 ? "" : "es"} · ${took} ms</div><pre style="white-space:pre-wrap">${html}</pre>${groups}`;
}
["re", "fl", "tx"].forEach((id) => $(id).addEventListener("input", run));
run();
