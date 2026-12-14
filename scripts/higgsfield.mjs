// Design-time helper: generates brand art with the Higgsfield API.
// Reads HIGGSFIELD_API_KEY / HIGGSFIELD_API_SECRET from ./.env (gitignored).
// Usage: node scripts/higgsfield.mjs <endpoint> <out-file> <json-args-file>
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";

const env = Object.fromEntries(
  readFileSync(".env", "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const auth = env.HIGGSFIELD_API_SECRET
  ? `Key ${env.HIGGSFIELD_API_KEY}:${env.HIGGSFIELD_API_SECRET}`
  : `Key ${env.HIGGSFIELD_API_KEY}`; // key may already be "ID:SECRET"
const [endpoint, out, argsFile] = process.argv.slice(2);
const body = readFileSync(argsFile, "utf8");

const res = await fetch(`https://api.higgsfield.ai/${endpoint}`, {
  method: "POST",
  headers: { Authorization: auth, "Content-Type": "application/json", "Idempotency-Key": randomUUID() },
  body,
});
let job = await res.json();
if (!res.ok) {
  console.error("submit failed", res.status, JSON.stringify(job));
  process.exit(1);
}
const started = Date.now();
while (!["completed", "failed", "nsfw", "canceled"].includes(job.status)) {
  if (Date.now() - started > 300_000) throw new Error("timed out");
  await new Promise((r) => setTimeout(r, 3000));
  job = await (await fetch(job.status_url, { headers: { Authorization: auth } })).json();
}
if (job.status !== "completed") {
  console.error("job ended:", job.status);
  process.exit(1);
}
const url = job.images?.[0]?.url;
const img = Buffer.from(await (await fetch(url)).arrayBuffer());
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, img);
console.log("saved", out, img.length, "bytes");
