// Roda um script desta pasta com as variáveis carregadas pelo node.
import { spawnSync } from "node:child_process";
const [script, ...args] = process.argv.slice(2);
process.exit(spawnSync("bash", [new URL(script, import.meta.url).pathname, ...args], { stdio: "inherit" }).status ?? 1);
