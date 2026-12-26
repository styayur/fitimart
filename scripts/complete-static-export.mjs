// Next 16.5 writes nested segment files on Windows. Its client requests the
// same dotted names as a Linux build. Keep the originals and never overwrite.
import { constants, copyFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { join, sep } from "node:path";

if (process.platform === "win32") {
  for (const name of readdirSync("out", { recursive: true })) {
    if (!name.endsWith("__PAGE__.txt")) continue;
    const parts = name.split(sep);
    const index = parts.findIndex((part) => part.startsWith("__next."));
    if (index < 0 || index === parts.length - 1) continue;
    const source = join("out", name);
    const alias = join("out", ...parts.slice(0, index), parts.slice(index).join("."));
    if (existsSync(alias)) {
      if (!readFileSync(alias).equals(readFileSync(source))) {
        throw new Error("Conflicting export files for " + alias);
      }
      continue;
    }
    copyFileSync(source, alias, constants.COPYFILE_EXCL);
  }
}
