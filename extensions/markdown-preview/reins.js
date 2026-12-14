/* Reins extension bridge (copy this file into your extension). */
window.reins = (() => {
  let n = 0;
  const wait = new Map();
  const on = {};
  addEventListener("message", (e) => {
    if (e.source !== parent) return;
    const m = e.data;
    if (!m || m.reins !== 1) return;
    if (m.re) {
      const w = wait.get(m.re);
      if (w) (wait.delete(m.re), m.error ? w[1](new Error(m.error)) : w[0](m.result));
    } else if (m.event) {
      if (m.event === "theme") document.documentElement.dataset.theme = m.data;
      (on[m.event] || []).forEach((f) => f(m.data));
    }
  });
  const call = (method, params) =>
    new Promise((res, rej) => {
      const id = ++n;
      wait.set(id, [res, rej]);
      parent.postMessage({ reins: 1, id, method, params }, "*");
    });
  return { call, on: (ev, f) => (on[ev] ||= []).push(f) };
})();
