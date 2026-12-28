// Grava a duração das aulas em src/lib/duracoes.json: node scripts/treinalog/duracoes.mjs <pasta da narração>
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const dir = process.argv[2], out = {};
for (const f of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) out[f.slice(0, -5)] = JSON.parse(readFileSync(`${dir}/${f}`, "utf8")).at(-1).end;
writeFileSync(new URL("../../src/lib/duracoes.json", import.meta.url), `${JSON.stringify(out, null, 1)}\n`);
