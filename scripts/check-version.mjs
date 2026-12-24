/** Release identity gate: package.json, package-lock.json, lib/version.ts, and the newest CHANGELOG entry must agree. */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

function readJson(relative) {
  return JSON.parse(readFileSync(join(root, relative), "utf8"));
}

const packageVersion = readJson("package.json").version;
const lock = readJson("package-lock.json");
const lockVersion = lock.version;
const lockRootVersion = lock.packages?.[""]?.version;
const versionSource = readFileSync(join(root, "lib/version.ts"), "utf8");
const versionMatch = versionSource.match(/APP_VERSION\s*=\s*"([^"]+)"/);
const uiVersion = versionMatch?.[1];
const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
const changelogMatch = changelog.match(/^## (\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?)/m);
const changelogVersion = changelogMatch?.[1];

const failures = [];
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/.test(packageVersion ?? "")) failures.push(`package.json version is malformed: ${packageVersion}`);
if (lockVersion !== packageVersion) failures.push(`package-lock.json version ${lockVersion} != package.json ${packageVersion}`);
if (lockRootVersion !== packageVersion) failures.push(`package-lock.json root package version ${lockRootVersion} != package.json ${packageVersion}`);
if (uiVersion !== packageVersion) failures.push(`lib/version.ts APP_VERSION ${uiVersion} != package.json ${packageVersion}`);
if (changelogVersion !== packageVersion) failures.push(`CHANGELOG.md newest entry ${changelogVersion} != package.json ${packageVersion}`);

if (failures.length) {
  console.error(`Version identity mismatch:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(`Version identity consistent: ${packageVersion}`);