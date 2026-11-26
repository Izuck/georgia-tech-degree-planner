// Builds the Windows setup wizard:  npm run build:installer
// Output: installer/GT-Degree-Planner-Setup-<version>.exe  (a standard per-user installer with an uninstaller;
// no administrator rights needed). Uses the Tauri CLI from node_modules and the Rust toolchain.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = { ...process.env, PATH: path.join(os.homedir(), '.cargo', 'bin') + path.delimiter + process.env.PATH };
const cli = path.join(ROOT, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');

execFileSync(process.execPath, [cli, 'build'], { cwd: ROOT, env, stdio: 'inherit' });

const dir = path.join(ROOT, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const setup = fs.readdirSync(dir).filter((f) => f.endsWith('-setup.exe')).map((f) => path.join(dir, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
if (!setup) throw new Error('no installer was produced in ' + dir);
const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'src-tauri', 'tauri.conf.json'), 'utf8')).version;
const out = path.join(ROOT, 'installer');
fs.mkdirSync(out, { recursive: true });
const dest = path.join(out, `GT-Degree-Planner-Setup-${version}.exe`);
fs.copyFileSync(setup, dest);
console.log(`installer: ${dest}  (${(fs.statSync(dest).size / 1048576).toFixed(1)} MB)`);
