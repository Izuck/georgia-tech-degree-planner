// Reads and writes the saved plans file (plans.json) with one backup per day.
// Used by the browser launcher (launcher/server.mjs). The desktop app has the same logic in Rust (src-tauri/src/main.rs).
const fs = require('node:fs');
const path = require('node:path');

const KEEP_BACKUPS = 14;

function makeStore(dir, log = () => {}) {
  const file = path.join(dir, 'plans.json');
  const backups = path.join(dir, 'backups');
  fs.mkdirSync(dir, { recursive: true });

  function read() {
    if (!fs.existsSync(file)) return null;
    try {
      const s = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (s && typeof s.plans === 'object') return s;
      throw new Error('unexpected shape');
    } catch (e) {
      // never overwrite a file we could not read: set it aside so it can be recovered by hand
      const aside = path.join(dir, `plans.unreadable-${Date.now()}.json`);
      try { fs.renameSync(file, aside); } catch { /* leave it */ }
      log(`plans.json could not be read (${e.message}); moved to ${path.basename(aside)}`);
      return null;
    }
  }

  function write(store) {
    if (!store || typeof store.plans !== 'object') throw new Error('not a planner save');
    if (fs.existsSync(file)) {
      // one backup per day, taken before the first save of that day
      const day = new Date().toISOString().slice(0, 10);
      const b = path.join(backups, `plans-${day}.json`);
      if (!fs.existsSync(b)) {
        fs.mkdirSync(backups, { recursive: true });
        fs.copyFileSync(file, b);
        const old = fs.readdirSync(backups).filter((f) => /^plans-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse().slice(KEEP_BACKUPS);
        for (const f of old) fs.unlinkSync(path.join(backups, f));
      }
    }
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(store, null, 1));
    fs.renameSync(tmp, file);
  }

  return { dir, file, read, write };
}

module.exports = { makeStore };
