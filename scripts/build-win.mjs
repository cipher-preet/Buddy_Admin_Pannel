import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const staging = path.join(os.tmpdir(), "buddy-admin-release");
const output = path.join(root, "release");

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: {
      ...process.env,
      CSC_IDENTITY_AUTO_DISCOVERY: "false",
    },
  });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

function emptyDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

emptyDir(staging);
run("npx", ["electron-builder", "--win", "--x64", `--config.directories.output=${staging}`]);

emptyDir(output);
for (const entry of fs.readdirSync(staging)) {
  fs.cpSync(path.join(staging, entry), path.join(output, entry), { recursive: true });
}

console.log(`\nWindows build ready in: ${output}`);
for (const entry of fs.readdirSync(output)) {
  const full = path.join(output, entry);
  const stat = fs.statSync(full);
  if (stat.isFile()) {
    console.log(` - ${entry} (${(stat.size / (1024 * 1024)).toFixed(1)} MB)`);
  } else {
    console.log(` - ${entry}/`);
  }
}
