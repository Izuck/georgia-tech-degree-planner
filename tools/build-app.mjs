// Builds the desktop app (Rust / Tauri):  npm run build
// Output: app/GT Degree Planner.exe and app/WebView2Loader.dll (keep the two together).
// Needs the Rust toolchain (rustup) with the x86_64-pc-windows-gnu host and a MinGW windres on PATH.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargoBin = path.join(os.homedir(), '.cargo', 'bin');
const env = { ...process.env, PATH: cargoBin + path.delimiter + process.env.PATH };

execFileSync(process.execPath, [path.join(ROOT, 'tools', 'stage-ui.mjs')], { stdio: 'inherit' });
execFileSync('cargo', ['build', '--release'], { cwd: path.join(ROOT, 'src-tauri'), env, stdio: 'inherit' });

const out = path.join(ROOT, 'app');
fs.mkdirSync(out, { recursive: true });
const rel = path.join(ROOT, 'src-tauri', 'target', 'release');
fs.copyFileSync(path.join(rel, 'gt-degree-planner.exe'), path.join(out, 'GT Degree Planner.exe'));
fs.copyFileSync(path.join(rel, 'WebView2Loader.dll'), path.join(out, 'WebView2Loader.dll'));
console.log('built: ' + path.join(out, 'GT Degree Planner.exe') + '  (close the app first if this copy fails)');
