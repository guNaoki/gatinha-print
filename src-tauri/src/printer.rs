//! Bluetooth da MX10 para o app do computador. Os bytes da impressão vêm prontos da interface.
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use std::time::Duration;

use btleplug::api::{Central, Characteristic, Manager as _, Peripheral as _, ScanFilter, WriteType};
use btleplug::platform::{Adapter, Manager, Peripheral};
use futures::StreamExt;
use tauri::{ipc::InvokeBody, AppHandle, Emitter, State};
use tokio::{sync::Mutex, time::sleep};
use uuid::Uuid;

const WRITE: Uuid = Uuid::from_u128(0x0000ae01_0000_1000_8000_00805f9b34fb);
const NOTIFY: Uuid = Uuid::from_u128(0x0000ae02_0000_1000_8000_00805f9b34fb);
const PAUSE: [u8; 9] = [0x51, 0x78, 0xae, 0x01, 0x01, 0x00, 0x10, 0x70, 0xff];
const RESUME: [u8; 9] = [0x51, 0x78, 0xae, 0x01, 0x01, 0x00, 0x00, 0x00, 0xff];

#[derive(Clone)]
struct Link {
    device: Peripheral,
    tx: Characteristic,
    paused: Arc<AtomicBool>,
}

#[derive(Default)]
pub struct Printer(Mutex<Option<Link>>);

fn explain(err: btleplug::Error) -> String {
    format!("Erro de Bluetooth: {err}")
}

async fn find(adapter: &Adapter) -> Result<(Peripheral, String), String> {
    adapter.start_scan(ScanFilter::default()).await.map_err(explain)?;
    let mut found = None;
    'search: for _ in 0..32 {
        sleep(Duration::from_millis(250)).await;
        for device in adapter.peripherals().await.map_err(explain)? {
            let Ok(Some(props)) = device.properties().await else { continue };
            if let Some(name) = props.local_name.filter(|n| n.starts_with("MX")) {
                found = Some((device, name));
                break 'search;
            }
        }
    }
    let _ = adapter.stop_scan().await;
    found.ok_or_else(|| "Não achei a gatinha. Ligue-a e feche o app Fun Print no celular.".into())
}

#[tauri::command]
pub async fn printer_connect(app: AppHandle, state: State<'_, Printer>) -> Result<String, String> {
    let mut slot = state.0.lock().await;
    let manager = Manager::new().await.map_err(explain)?;
    let adapter = manager
        .adapters()
        .await
        .map_err(explain)?
        .into_iter()
        .next()
        .ok_or("Este computador não tem Bluetooth ligado.")?;
    let (device, name) = find(&adapter).await?;
    device.connect().await.map_err(explain)?;
    device.discover_services().await.map_err(explain)?;
    let characteristics = device.characteristics();
    let pick = |id: Uuid| {
        characteristics
            .iter()
            .find(|c| c.uuid == id)
            .cloned()
            .ok_or_else(|| format!("{name} não parece ser uma impressora compatível."))
    };
    let (tx, rx) = (pick(WRITE)?, pick(NOTIFY)?);
    device.subscribe(&rx).await.map_err(explain)?;

    let paused = Arc::new(AtomicBool::new(false));
    let mut notes = device.notifications().await.map_err(explain)?;
    let flag = paused.clone();
    tauri::async_runtime::spawn(async move {
        while let Some(note) = notes.next().await {
            if note.value == PAUSE {
                flag.store(true, Ordering::Relaxed);
            } else if note.value == RESUME {
                flag.store(false, Ordering::Relaxed);
            }
        }
    });

    // avisa a interface quando a impressora desliga ou sai de perto
    let watched = device.clone();
    tauri::async_runtime::spawn(async move {
        while watched.is_connected().await.unwrap_or(false) {
            sleep(Duration::from_secs(2)).await;
        }
        let _ = app.emit("printer-gone", ());
    });

    *slot = Some(Link { device, tx, paused });
    Ok(name)
}

#[tauri::command]
pub async fn printer_disconnect(state: State<'_, Printer>) -> Result<(), String> {
    if let Some(link) = state.0.lock().await.take() {
        link.device.disconnect().await.map_err(explain)?;
    }
    Ok(())
}

#[tauri::command]
pub async fn printer_send(
    app: AppHandle,
    state: State<'_, Printer>,
    request: tauri::ipc::Request<'_>,
) -> Result<(), String> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("Trabalho de impressão inválido.".into());
    };
    let link = state.0.lock().await.clone().ok_or("Conecte a gatinha primeiro.")?;
    let (mut at, mut chunk, mut shown) = (0, 180, 0);
    while at < data.len() {
        let mut waited = 0;
        while link.paused.load(Ordering::Relaxed) {
            if waited > 200 {
                return Err("A impressora pausou e não voltou. Confira o papel e a bateria.".into());
            }
            waited += 1;
            sleep(Duration::from_millis(100)).await;
        }
        let end = data.len().min(at + chunk);
        if let Err(err) = link.device.write(&link.tx, &data[at..end], WriteType::WithoutResponse).await {
            if chunk <= 20 {
                return Err(explain(err));
            }
            chunk = 20;
            continue;
        }
        at = end;
        let percent = at * 100 / data.len();
        if percent != shown {
            shown = percent;
            let _ = app.emit("printer-progress", at as f64 / data.len() as f64);
        }
        sleep(Duration::from_millis(if chunk <= 20 { 6 } else { 20 })).await;
    }
    Ok(())
}
