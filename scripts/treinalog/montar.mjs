// Monta o vídeo de um curso: node scripts/treinalog/montar.mjs <curso-aula> <pasta com a narração e logo.svg> [so-telas|instagram]
// A narração (wav) e os tempos de cada frase (json) são gerados antes, com scripts/treinalog/voz.py.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const require = createRequire(import.meta.url), { chromium } = require("playwright");
const [course, dir, mode] = process.argv.slice(2), only = mode === "so-telas", here = new URL(".", import.meta.url).pathname, root = `${here}../../`;
const script = Object.entries(JSON.parse(readFileSync(`${root}src/lib/roteiros.json`, "utf8"))).flatMap(([id, c]) => c.lessons.map((l, i) => ({ ...l, name: `${id}-${l.id}`, course: c.title, kicker: id === "integracao" ? (i ? `Lição ${i}` : "") : `Aula ${i + 1}` }))).find((l) => l.name === course), times = JSON.parse(readFileSync(`${dir}/${course}.json`, "utf8"));
const icon = async (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${(await import(`${root}node_modules/lucide-react/dist/esm/icons/${n}.mjs`)).__iconData.node.map(([t, a]) => `<${t} ${Object.entries(a).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("")}</svg>`;
const jpg = (n) => `data:image/jpeg;base64,${readFileSync(`${root}src/assets/${n}.jpg`).toString("base64")}`;
const common = { logo: readFileSync(`${dir}/logo.svg`, "utf8").replaceAll("#0c2a46", "#fff").replaceAll("#4a5057", "#fff"), course: script.course, kicker: script.kicker, photo: jpg(script.photo) };
const frames = `${dir}/${course}-quadros`; mkdirSync(frames, { recursive: true });
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: 1.5 });
await page.goto(pathToFileURL(`${here}cena.html`).href, { waitUntil: "networkidle" });
const list = []; let n = 0;
for (const [i, s] of script.scenes.entries()) {
  const { start, end, lines } = times[i], scene = { ...s, times: lines, svg: s.icon && (await icon(s.icon)), pic: s.photo && jpg(s.photo) };
  const enter = await page.evaluate(([i, n, s, c]) => window.scene(i, n, s, c), [i, script.scenes.length, scene, common]);
  await page.evaluate(() => document.fonts.ready);
  if (only) { await page.evaluate((t) => window.at(t), end); await page.screenshot({ path: `${dir}/${course}-${i}.png` }); continue; }
  // Só grava quadros novos enquanto algo se move; no resto, segura o último.
  const marks = new Set([start]);
  for (const t of lines) marks.add(t);
  for (const t of enter) for (let k = 0; k <= 12; k++) marks.add(Math.max(start, t + k / 25));
  const all = [...marks].filter((t) => t < end).map((t) => Math.round(t * 25) / 25).filter((t, k, a) => a.indexOf(t) === k).sort((a, b) => a - b);
  for (const [k, t] of all.entries()) {
    await page.evaluate((t) => window.at(t), t);
    const file = `${frames}/${String(n++).padStart(5, "0")}.jpg`; await page.screenshot({ path: file, type: "jpeg", quality: 93 });
    list.push([file, t, all[k + 1] ?? end]);
  }
}
await browser.close();
if (!only) {
  writeFileSync(`${frames}/lista.txt`, list.map(([f, a], k) => `file '${f}'\nduration ${((list[k + 1]?.[1] ?? list[k][2]) - a).toFixed(3)}`).join("\n") + `\nfile '${list.at(-1)[0]}'\n`);
  const make = (size, crf, out) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", `${frames}/lista.txt`, "-i", `${dir}/${course}.wav`, "-vf", `scale=${size}:flags=lanczos,fps=25,format=yuv420p`, "-af", "loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100", "-c:v", "libx264", "-preset", "medium", "-crf", crf, "-c:a", "aac", "-b:a", "96k", "-shortest", "-movflags", "+faststart", out]);
  make("720:1280", "25", `${dir}/${course}.mp4`);
  if (mode === "instagram") make("1080:1920", "21", `${dir}/${course}-instagram.mp4`);
}
