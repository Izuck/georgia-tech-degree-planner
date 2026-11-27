// Bridge between the planner page and the Rust (Tauri) desktop shell.
// Loaded first by index.html; app.js expects window.gtDesktop to exist.
(function () {
  'use strict';
  const T = window.__TAURI__;
  if (!T || !T.core) return;
  const invoke = T.core.invoke;

  window.gtDesktop = {
    kind: 'tauri',
    load: () => invoke('planner_load'),
    save: (store) => invoke('planner_save', { store }),
    // there is no blocking save here; the close handler below waits for the real final save
    saveSync: (store) => { invoke('planner_save', { store }).catch(() => {}); },
    exportPlan: (name, json) => invoke('planner_export', { name, json }),
    openFolder: () => invoke('planner_open_folder'),
    // zooms the whole window (text, layout and hit-testing together), like a browser's zoom
    setZoom: (z) => (T.webview && T.webview.getCurrentWebview ? T.webview.getCurrentWebview().setZoom(z) : Promise.reject(new Error('no webview api'))),
  };

  // web links (catalog sources) open in the normal browser, never inside the app window
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest && ev.target.closest('a[href^="http"]');
    if (!a) return;
    ev.preventDefault();
    invoke('planner_open_url', { url: a.href }).catch(() => {});
  });

  // the planner draws its own right-click menu; keep the browser's out of the way except in text fields
  document.addEventListener('contextmenu', (ev) => {
    if (!(ev.target.closest && ev.target.closest('input, textarea'))) ev.preventDefault();
  });

  // save once more before the window goes away, then let it close
  try {
    const win = T.window.getCurrentWindow();
    win.onCloseRequested(async (event) => {
      event.preventDefault();
      try {
        const store = window.gtPlannerStore && window.gtPlannerStore();
        if (store) await invoke('planner_save', { store });
      } catch { /* closing anyway */ }
      win.destroy();
    });
  } catch { /* window API unavailable: the regular autosave still runs */ }
})();
