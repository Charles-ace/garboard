import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve("out");
const webDir = path.resolve("../../web");

if (fs.existsSync(webDir)) {
  fs.rmSync(webDir, { recursive: true, force: true });
}
fs.cpSync(outDir, webDir, { recursive: true });
console.log("Synced static export to", webDir);
