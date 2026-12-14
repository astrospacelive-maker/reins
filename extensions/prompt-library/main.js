const T = [
  ["Fix a bug", "Code", "Fix this bug: [what happens] when [steps]. Expected: [what should happen]. Find the cause first, change as little as possible, and add a test that fails before the fix."],
  ["Explain this code", "Code", "Explain what the attached code does, step by step, for someone new to the project. Then list anything risky or unclear in it."],
  ["Write tests", "Code", "Write tests for [file or function]. Cover normal cases, edge cases and errors. Use the project's existing test setup. Do not change the code under test."],
  ["Review my change", "Code", "Review the attached change. Only report real problems, each with the case that breaks it and a fix. Say clearly if nothing needs to change."],
  ["Security check of a website", "Security", "Check [site or code] for security problems: input handling, auth and sessions, secrets in code, headers, dependencies. Rank findings by risk and give a fix for each. Do not attack anything you do not own."],
  ["Plan a feature", "Planning", "I want [feature] so that [goal]. Ask me up to 3 questions if something is unclear, then give a short plan: steps, files to touch, risks, and how we will test it."],
  ["Video script", "Video", "Write a [length]-second video script for [platform] about [topic] for [audience]. Hook in the first 3 seconds, one clear message, shot list with timings, and on-screen text."],
  ["Short email", "Writing", "Write a short, polite email to [person] about [topic]. Goal: [what I want them to do]. Keep it under 120 words."],
  ["Summarise a document", "Research", "Summarise the attached document in 5 bullet points, then list the decisions it asks for and any numbers I should double-check."],
  ["Compare options", "Research", "Compare [option A] and [option B] for [use]. Table of cost, effort, risks and limits, then one recommendation with the reason."],
];
const list = document.getElementById("list");
function render(q = "") {
  q = q.toLowerCase();
  list.replaceChildren(
    ...T.filter((t) => !q || t.join(" ").toLowerCase().includes(q)).map(([title, tag, text]) => {
      const d = document.createElement("div");
      d.className = "card tpl";
      d.innerHTML = "<b></b><span></span>";
      d.querySelector("b").textContent = title;
      d.querySelector("span").textContent = tag;
      d.onclick = () => reins.call("ai.compose", { text });
      return d;
    }),
  );
}
document.getElementById("q").addEventListener("input", (e) => render(e.target.value));
render();
