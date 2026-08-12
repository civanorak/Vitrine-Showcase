// Cross-platform entry point for `npm run setup`.
// Delegates to the real platform script (setup.ps1 on Windows, setup.sh
// elsewhere) so there is a single documented setup regardless of shell.
import { execSync } from "node:child_process";

const isWindows = process.platform === "win32";
const cmd = isWindows
  ? "powershell -ExecutionPolicy Bypass -File scripts/setup.ps1"
  : "bash scripts/setup.sh";

try {
  execSync(cmd, { stdio: "inherit" });
} catch {
  // The platform script prints its own diagnostics; surface a non-zero exit.
  process.exit(1);
}
