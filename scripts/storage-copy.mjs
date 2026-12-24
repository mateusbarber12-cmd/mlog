// Copia os documentos do Storage para uma pasta, ou de volta. Usado por backup.sh e restore.sh.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { createClient } from "@supabase/supabase-js";

const [mode, folder] = process.argv.slice(2);
const store = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }).storage.from("documents");
const must = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data; };
const types = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };
let count = 0;

async function download(prefix) {
  for (let offset = 0; ; offset += 100) {
    const list = must(await store.list(prefix, { limit: 100, offset, sortBy: { column: "name", order: "asc" } }), prefix);
    for (const item of list) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) { await download(path); continue; }
      const target = resolve(folder, path);
      if (!target.startsWith(resolve(folder) + sep)) throw new Error(`Caminho inválido: ${path}`);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, Buffer.from(await must(await store.download(path), path).arrayBuffer()));
      count++;
    }
    if (list.length < 100) return;
  }
}
async function upload(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, item.name);
    if (item.isDirectory()) { await upload(full); continue; }
    const body = await readFile(full), path = relative(folder, full).split(sep).join("/");
    const contentType = types[path.split(".").pop().toLowerCase()] ?? (body.subarray(0, 4).toString() === "%PDF" ? types.pdf : body[0] === 0x89 ? types.png : types.jpg);
    must(await store.upload(path, body, { contentType, upsert: true }), path);
    count++;
  }
}
await mkdir(folder, { recursive: true });
if (mode === "download") await download(""); else if (mode === "upload") await upload(folder); else throw new Error("Use download ou upload.");
console.log(`Documentos: ${count}.`);
