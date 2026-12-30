/** Looks for secrets and personal paths in every file that Git tracks, and in the whole history. */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { userInfo } from "node:os";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 });
/** Name, pattern, and a sample that it has to find. The samples are in pieces, so this file passes its own scan. */
const PATTERNS = [
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/, ["-----BEGIN ", "PRIVATE KEY-----"]],
  ["API key", /\bsk-[A-Za-z0-9_-]{16,}/, ["sk", "-abcdefghijklmnop1234"]],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{20,}/, ["gho", "_abcdefghijklmnopqrstuv"]],
  ["AWS key", /\bAKIA[0-9A-Z]{16}\b/, ["AKIA", "ABCDEFGHIJKLMNOP"]],
  ["Windows user path", /[A-Za-z]:[\\/]+Users[\\/]+\w/, ["C:", "\\Users\\", "someone"]],
  ["Git Bash user path", /\/c\/Users\/\w/i, ["/c", "/Users/", "someone"]],
  ["Unix home path", /\/(?:home|Users)\/[a-z]\w+\//, ["/home", "/someone/"]],
  ["email address", /\b[\w.+-]+@(?!users\.noreply\.github\.com|anthropic\.com)[\w-]+\.(?:com|net|org|io|dev)\b/, ["someone", "@example", ".com"]],
];
for (const [name, pattern, pieces] of PATTERNS) if (!pattern.test(pieces.join(""))) throw new Error(`The pattern for "${name}" finds nothing`);

// Compared, never printed. On GitHub's computers the user is called "runner", which is an ordinary word.
const user = process.env.CI ? "" : userInfo().username;
let findings = 0;
const look = (where, text) => {
  for (const [name, pattern] of PATTERNS) if (pattern.test(text)) { findings += 1; console.log(`${where}: ${name}`); }
  if (user.length > 3 && text.includes(user)) { findings += 1; console.log(`${where}: user name of this computer`); }
};
const files = git("ls-files", "--cached", "--others", "--exclude-standard").trim().split("\n").filter((f) => existsSync(f));
for (const file of files) if (!/\.(png|woff2)$/.test(file) && file !== "package-lock.json") look(file, readFileSync(file, "utf8"));
look("history", git("log", "-p", "--all", "--", ".", ":!package-lock.json"));
console.log(`${files.length} files and ${git("rev-list", "--all", "--count").trim()} commits scanned, ${findings} findings`);
process.exitCode = findings ? 1 : 0;
