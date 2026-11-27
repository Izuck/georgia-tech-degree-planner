// Copies just the files the interface needs into ui-dist/, which the Rust build embeds in the exe.
//   node tools/stage-ui.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'ui-dist');
const FILES = ['index.html', 'app.js', 'app.css', 'audit.js', 'desktop-tauri.js', 'discover.js', 'discover.css', 'data/courses.js', 'data/degrees.js', 'data/minors.js', 'data/exams.js','assets/icon.png'];

fs.rmSync(OUT, { recursive: true, force: true });
let bytes = 0;
for (const f of FILES) {
  const to = path.join(OUT, f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(ROOT, f), to);
  bytes += fs.statSync(to).size;
}
console.log(`staged ${FILES.length} files (${(bytes / 1048576).toFixed(1)} MB) into ui-dist/`);
