// Duas formas de falar com a impressora: Web Bluetooth (navegador/celular) e Rust (app do computador).
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { SERVICE, WRITE_CHAR, NOTIFY_CHAR } from './protocol.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const PAUSE = '51,120,174,1,1,0,16,112,255';
const RESUME = '51,120,174,1,1,0,0,0,255';

class WebPrinter extends EventTarget {
  device = null; tx = null; paused = false; chunk = 180;

  get connected() { return !!(this.device?.gatt.connected && this.tx); }
  get name() { return this.device?.name ?? ''; }

  async connect() {
    if (!navigator.bluetooth) throw new Error('Este navegador não acessa Bluetooth. Use o Chrome ou o Edge.');
    let device;
    try {
      device = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: 'MX' }, { services: [SERVICE] }],
        optionalServices: [SERVICE, 0xaf30],
      });
    } catch (err) {
      if (err.name === 'NotFoundError') throw new Error('Nenhuma impressora escolhida. Ligue a gatinha e feche o app Fun Print.');
      throw err;
    }
    device.addEventListener('gattserverdisconnected', () => {
      this.tx = null;
      this.dispatchEvent(new Event('change'));
    }, { once: true });
    const server = await device.gatt.connect();
    let service;
    try { service = await server.getPrimaryService(SERVICE); }
    catch { service = await server.getPrimaryService(0xaf30); }
    const notify = await service.getCharacteristic(NOTIFY_CHAR);
    notify.addEventListener('characteristicvaluechanged', e => {
      const msg = new Uint8Array(e.target.value.buffer).join(',');
      if (msg === PAUSE) this.paused = true;
      if (msg === RESUME) this.paused = false;
    });
    await notify.startNotifications();
    this.tx = await service.getCharacteristic(WRITE_CHAR);
    this.device = device;
    this.paused = false;
    this.dispatchEvent(new Event('change'));
  }

  async disconnect() { this.device?.gatt.disconnect(); }

  async send(data, onProgress = () => {}) {
    for (let at = 0; at < data.length;) {
      for (let waited = 0; this.paused; waited += 100) {
        if (waited > 20000) throw new Error('A impressora pausou e não voltou. Confira o papel e a bateria.');
        await sleep(100);
      }
      if (!this.connected) throw new Error('A impressora desconectou. Conecte de novo.');
      const part = data.subarray(at, at + this.chunk);
      try {
        await this.tx.writeValueWithoutResponse(part);
      } catch (err) {
        if (this.chunk <= 20) throw err;
        this.chunk = 20;                 // aparelho com pacote pequeno: manda em pedaços menores
        continue;
      }
      at += part.length;
      onProgress(at / data.length);
      await sleep(this.chunk <= 20 ? 6 : 20);
    }
  }
}

class NativePrinter extends EventTarget {
  name = ''; connected = false; progress = () => {};

  constructor() {
    super();
    listen('printer-progress', e => this.progress(e.payload));
    listen('printer-gone', () => this.#set(''));
  }

  #set(name) {
    this.name = name; this.connected = !!name;
    this.dispatchEvent(new Event('change'));
  }

  async connect() { this.#set(await invoke('printer_connect')); }
  async disconnect() { await invoke('printer_disconnect'); this.#set(''); }

  async send(data, onProgress = () => {}) {
    this.progress = onProgress;
    try { await invoke('printer_send', data); }
    finally { this.progress = () => {}; }
  }
}

export const native = isTauri();
export const createPrinter = () => (native ? new NativePrinter() : new WebPrinter());
