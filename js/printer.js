import { SERVICE, WRITE_CHAR, NOTIFY_CHAR } from './protocol.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const PAUSE = '51,120,174,1,1,0,16,112,255';
const RESUME = '51,120,174,1,1,0,0,0,255';

export class Printer extends EventTarget {
  device = null; tx = null; paused = false; chunk = 180;

  get connected() { return !!(this.device?.gatt.connected && this.tx); }

  async connect() {
    if (!navigator.bluetooth) throw new Error('Este navegador não acessa Bluetooth. Use o Chrome ou o Edge.');
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: 'MX' }, { services: [SERVICE] }],
      optionalServices: [SERVICE, 0xaf30],
    });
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

  disconnect() { this.device?.gatt.disconnect(); }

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
