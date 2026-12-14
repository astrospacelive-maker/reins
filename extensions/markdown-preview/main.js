// Small, safe Markdown renderer: escapes everything first, then adds formatting.
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/\*([^*]+)\*/g, "<i>$1</i>")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
function md(src) {
  const out = [];
  const lines = src.replace(/\r/g, "").split("\n");
  let list = null, code = null, para = [];
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
    if (list) out.push(`</${list}>`), (list = null);
  };
  for (const l of lines) {
    if (code !== null) {
      if (/^```/.test(l)) out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`), (code = null);
      else code.push(l);
      continue;
    }
    let m;
    if (/^```/.test(l)) (flush(), (code = []));
    else if ((m = /^(#{1,6})\s+(.*)/.exec(l))) (flush(), out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`));
    else if ((m = /^\s*[-*]\s+(.*)/.exec(l)) || (m = /^\s*\d+\.\s+(.*)/.exec(l))) {
      const kind = /^\s*\d/.test(l) ? "ol" : "ul";
      if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`), (para = []);
      if (list !== kind) (list && out.push(`</${list}>`), out.push(`<${kind}>`), (list = kind));
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = /^>\s?(.*)/.exec(l))) (flush(), out.push(`<blockquote>${inline(m[1])}</blockquote>`));
    else if (/^\s*(---|\*\*\*)\s*$/.test(l)) (flush(), out.push("<hr>"));
    else if (!l.trim()) flush();
    else para.push(l.trim());
  }
  if (code !== null) out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
  flush();
  return out.join("\n");
}
const box = document.getElementById("out");
function show(f) {
  if (!f || !/\.(md|markdown)$/i.test(f.path || "")) {
    box.innerHTML = '<p class="sub">Open a .md file in the editor to see it here.</p>';
    return;
  }
  box.innerHTML = md(f.text);
}
reins.on("editorChange", show);
reins.call("editor.getText").then(show, () => {});
