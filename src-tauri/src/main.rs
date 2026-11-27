// GT Degree Planner - desktop shell (Rust / Tauri).
//
// Shows the planner in its own window and autosaves plans to Documents\GT Degree Planner\plans.json,
// with one backup per day. The interface itself is the same HTML/JS used everywhere else.
//
// Optional:  "GT Degree Planner.exe" --import-plan="C:\path\plan.gtplan.json"
// The save folder can be changed with the GT_PLANNER_DATA environment variable.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{Manager, State};

const KEEP_BACKUPS: usize = 14;

struct Saves {
    dir: PathBuf,
}

/// Today's date (UTC) as YYYY-MM-DD, without pulling in a date library.
fn today() -> String {
    let secs = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) as i64;
    let z = secs.div_euclid(86_400) + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!("{y:04}-{m:02}-{d:02}")
}

fn is_store(v: &Value) -> bool {
    v.get("plans").map(Value::is_object).unwrap_or(false)
}

impl Saves {
    fn file(&self) -> PathBuf {
        self.dir.join("plans.json")
    }

    fn read(&self) -> Option<Value> {
        let file = self.file();
        let text = fs::read_to_string(&file).ok()?;
        match serde_json::from_str::<Value>(&text) {
            Ok(v) if is_store(&v) => Some(v),
            _ => {
                // never overwrite a file we could not read: set it aside so it can be recovered by hand
                let stamp = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
                let _ = fs::rename(&file, self.dir.join(format!("plans.unreadable-{stamp}.json")));
                None
            }
        }
    }

    fn write(&self, store: &Value) -> Result<(), String> {
        if !is_store(store) {
            return Err("not a planner save".into());
        }
        let file = self.file();
        if file.exists() {
            // one backup per day, taken before the first save of that day
            let backups = self.dir.join("backups");
            let today_file = backups.join(format!("plans-{}.json", today()));
            if !today_file.exists() {
                fs::create_dir_all(&backups).map_err(|e| e.to_string())?;
                fs::copy(&file, &today_file).map_err(|e| e.to_string())?;
                let mut old: Vec<PathBuf> = fs::read_dir(&backups)
                    .map_err(|e| e.to_string())?
                    .filter_map(|e| e.ok().map(|e| e.path()))
                    .filter(|p| {
                        p.file_name()
                            .and_then(|n| n.to_str())
                            .map(|n| n.starts_with("plans-") && n.ends_with(".json") && n.len() == "plans-0000-00-00.json".len())
                            .unwrap_or(false)
                    })
                    .collect();
                old.sort();
                old.reverse();
                for p in old.into_iter().skip(KEEP_BACKUPS) {
                    let _ = fs::remove_file(p);
                }
            }
        }
        let tmp = self.dir.join("plans.json.tmp");
        let text = serde_json::to_string_pretty(store).map_err(|e| e.to_string())?;
        fs::write(&tmp, text).map_err(|e| e.to_string())?;
        fs::rename(&tmp, &file).map_err(|e| e.to_string())
    }

    /// Adds an exported plan to the saved plans and makes it the open one.
    fn import_plan(&self, path: &str) -> Result<(), String> {
        let text = fs::read_to_string(path).map_err(|e| e.to_string())?;
        let mut plan: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
        if !plan.get("sems").map(Value::is_object).unwrap_or(false) || !plan.get("transfer").map(Value::is_array).unwrap_or(false) {
            return Err("not an exported plan".into());
        }
        let mut store = self.read().unwrap_or_else(|| json!({ "current": null, "plans": {} }));
        let taken = |id: &str| store["plans"].get(id).is_some();
        let mut id = plan.get("id").and_then(Value::as_str).unwrap_or("").to_string();
        if id.is_empty() || taken(&id) {
            let n = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
            id = format!("p{:x}", n & 0xffff_ffff);
        }
        plan["id"] = json!(id);
        store["plans"][&id] = plan;
        store["current"] = json!(id);
        self.write(&store)
    }
}

#[tauri::command]
fn planner_load(saves: State<'_, Saves>) -> Value {
    json!({ "store": saves.read(), "file": saves.file().to_string_lossy() })
}

#[tauri::command]
fn planner_save(saves: State<'_, Saves>, store: Value) -> Result<bool, String> {
    saves.write(&store).map(|_| true)
}

/// Writes an exported plan into the save folder's "exports" folder and returns where it went.
#[tauri::command]
fn planner_export(saves: State<'_, Saves>, name: String, json: String) -> Result<String, String> {
    let safe: String = name.chars().map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' { c } else { '_' }).collect();
    let safe = safe.trim_matches('.').to_string();
    if safe.is_empty() {
        return Err("no file name".into());
    }
    let dir = saves.dir.join("exports");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = dir.join(safe);
    fs::write(&file, json).map_err(|e| e.to_string())?;
    Ok(file.to_string_lossy().into_owned())
}

#[tauri::command]
fn planner_open_folder(saves: State<'_, Saves>) -> Result<(), String> {
    std::process::Command::new("explorer").arg(&saves.dir).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Opens a web link (catalog sources and the like) in the normal browser.
#[tauri::command]
fn planner_open_url(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) || url.chars().any(|c| c.is_control() || c == '"') {
        return Err("only web links can be opened".into());
    }
    std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", &url]).spawn().map(|_| ()).map_err(|e| e.to_string())
}

fn main() {
    tauri::Builder::default()
        // a second launch just brings the open window forward, so two copies never write the same file
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        // reopen at the size, position and maximized state the window had when it was closed
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .setup(|app| {
            let dir = match std::env::var_os("GT_PLANNER_DATA") {
                Some(d) => PathBuf::from(d),
                None => app.path().document_dir().unwrap_or_else(|_| PathBuf::from(".")).join("GT Degree Planner"),
            };
            let _ = fs::create_dir_all(&dir);
            let saves = Saves { dir };
            if let Some(arg) = std::env::args().find(|a| a.starts_with("--import-plan=")) {
                if let Err(e) = saves.import_plan(&arg["--import-plan=".len()..]) {
                    eprintln!("import failed: {e}");
                }
            }
            app.manage(saves);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![planner_load, planner_save, planner_export, planner_open_folder, planner_open_url])
        .run(tauri::generate_context!())
        .expect("error while running GT Degree Planner");
}
