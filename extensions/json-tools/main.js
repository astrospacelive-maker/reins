const msg = document.getElementById("msg");
const say = (html) => (msg.innerHTML = html);
async function run(kind) {
  const f = await reins.call("editor.getText");
  if (!f) return say('<span class="bad">No file is open.</span>');
  let data;
  try {
    data = JSON.parse(f.text);
  } catch (e) {
    const m = /position (\d+)/.exec(e.message);
    let where = "";
    if (m) {
      const before = f.text.slice(0, Number(m[1]));
      where = ` at line ${before.split("\n").length}, column ${before.length - before.lastIndexOf("\n")}`;
    }
    return say(`<span class="bad">Not valid JSON${where}.</span><br>${e.message.replace(/[<>&]/g, "")}`);
  }
  if (kind === "check") return say(`<span class="ok">Valid JSON.</span> ${Array.isArray(data) ? `Array of ${data.length}` : typeof data === "object" && data ? `Object with ${Object.keys(data).length} keys` : typeof data}.`);
  const out = kind === "format" ? JSON.stringify(data, null, 2) + "\n" : JSON.stringify(data);
  await reins.call("editor.setText", { text: out });
  say(`<span class="ok">${kind === "format" ? "Formatted" : "Minified"}.</span> ${f.text.length} → ${out.length} characters. Press ${navigator.platform.includes("Mac") ? "Cmd" : "Ctrl"} S to save.`);
}
document.getElementById("fmt").onclick = () => run("format");
document.getElementById("min").onclick = () => run("minify");
document.getElementById("chk").onclick = () => run("check");
reins.on("command", (id) => run(id));
