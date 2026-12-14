(function () {
  const otp = document.getElementById("otp");
  const err = document.getElementById("err");
  const form = document.getElementById("form");
  const boxes = [];

  for (let i = 0; i < 6; i++) {
    const b = document.createElement("input");
    b.inputMode = "numeric";
    b.maxLength = 1;
    b.setAttribute("aria-label", `Digit ${i + 1}`);
    b.addEventListener("input", () => {
      b.value = b.value.replace(/\D/g, "").slice(0, 1);
      if (b.value && i < 5) boxes[i + 1].focus();
      if (boxes.every((x) => x.value)) form.requestSubmit();
    });
    b.addEventListener("keydown", (e) => {
      if (e.key === "Backspace" && !b.value && i > 0) boxes[i - 1].focus();
    });
    b.addEventListener("paste", (e) => {
      const digits = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
      if (!digits) return;
      e.preventDefault();
      digits.split("").forEach((d, k) => (boxes[k].value = d));
      if (digits.length === 6) form.requestSubmit();
    });
    boxes.push(b);
    otp.appendChild(b);
  }
  boxes[0].focus();

  fetch("/api/status")
    .then((r) => r.json())
    .then((s) => {
      if (s.signedIn) location.replace("/");
      if (!s.twoFactor) {
        document.getElementById("hint").textContent = "2FA is not set up yet. In a terminal run: reins 2fa";
      }
    });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = boxes.map((b) => b.value).join("");
    if (code.length !== 6) return;
    err.textContent = "";
    const r = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    if (r.ok) return location.replace("/");
    const j = await r.json().catch(() => ({}));
    err.textContent = j.error || "Sign-in failed";
    boxes.forEach((b) => (b.value = ""));
    boxes[0].focus();
  });
})();
