// Stops API keys from being saved in this repo. Run: npm run check-secrets
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const KEYS = /AIza[\w-]{30,}|AQ\.[\w-]{30,}|sk-[\w-]{24,}|gh[pousr]_\w{30,}|vck_\w{20,}|AKIA[0-9A-Z]{16}/;
const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const found = files.filter((file) => {
  if (/(^|\/)\.env(\.|$)/.test(file) && !file.endsWith(".env.example")) return true;
  try { return !file.endsWith("package-lock.json") && KEYS.test(readFileSync(file, "utf8")); } catch { return false; }
});

if (found.length) {
  console.error(`Possible API key in: ${found.join(", ")}\nRemove it, then delete that key and make a new one.`);
  process.exit(1);
}
console.log("No API keys found.");
