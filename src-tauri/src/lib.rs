mod printer;

use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        // abrir de novo só traz a janela que já existe: a impressora aceita uma conexão por vez
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .manage(printer::Printer::default())
        .invoke_handler(tauri::generate_handler![
            printer::printer_connect,
            printer::printer_disconnect,
            printer::printer_send
        ])
        .run(tauri::generate_context!())
        .expect("erro ao abrir a Gatinha");
}
