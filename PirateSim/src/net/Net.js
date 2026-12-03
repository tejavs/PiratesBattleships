/**
 * Client connection to the room server: VITE_WS_URL when set at build time (e.g. the hosted server
 * for the itch.io build), otherwise /ws on the same host that served the page (dev server, npm start).
 * - on(type, fn) / send(type, data)
 * - now(): server clock in ms (kept in sync with ping/pong), used for shared game time
 */
import { PROTOCOL } from '../../server/protocol.js';

const SERVER_URL = import.meta.env.VITE_WS_URL
  || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

export class Net {
  constructor() {
    this.ws = null;
    this.id = null;
    this.handlers = new Map();
    this.offset = 0;      // serverTime - localTime (ms)
    this.rtt = 0;
    this.bestRtt = Infinity;
  }

  get connected() {
    return this.ws?.readyState === 1;
  }

  /**
   * connect(), but patient: a free host (Render) puts an idle server to sleep and takes up to a
   * minute to wake it. Pokes /healthz over HTTP (that wakes it) and retries the socket every few
   * seconds. onWait(seconds) is called while waiting. Gives up after `timeout` ms.
   */
  async connectPatiently({ onWait = () => {}, timeout = 75000 } = {}) {
    const t0 = Date.now();
    const health = SERVER_URL.replace(/^ws/, 'http').replace(/\/ws(\?.*)?$/, '/healthz');
    let poked = false;
    for (;;) {
      try {
        return await this.connect();
      } catch (e) {
        if (e.fatal || Date.now() - t0 > timeout) throw e;
        if (!poked) { poked = true; fetch(health, { mode: 'no-cors', cache: 'no-store' }).catch(() => {}); }
        onWait(Math.round((Date.now() - t0) / 1000));
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }

  connect() {
    if (this.connected) return Promise.resolve();
    this.id = null;
    const url = `${SERVER_URL}${SERVER_URL.includes('?') ? '&' : '?'}v=${PROTOCOL}`;
    return new Promise((resolve, reject) => {
      const ws = (this.ws = new WebSocket(url));
      const fail = () => reject(new Error('Could not reach the game server.'));
      ws.onerror = fail;
      ws.onclose = () => {
        if (this.id == null) fail(); // closed before the hello: server down, full or refused us
        this.emit('disconnected', {});
        clearInterval(this.pinger);
      };
      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.t === 'outdated') {
          ws.onerror = null;
          reject(Object.assign(new Error('A newer version of the game is out - reload the page to play online.'), { fatal: true }));
          return;
        }
        if (msg.t === 'hello') {
          this.id = msg.id;
          this.offset = msg.serverTime - Date.now();
          ws.onerror = null;
          this.pinger = setInterval(() => this.send('ping', { c: Date.now() }), 2000);
          this.send('ping', { c: Date.now() });
          resolve();
        } else if (msg.t === 'pong') {
          const now = Date.now();
          const rtt = now - msg.c;
          this.rtt = rtt;
          if (rtt <= this.bestRtt * 1.2) { // trust the quickest round trips most
            this.bestRtt = Math.min(this.bestRtt, rtt);
            this.offset = msg.s + rtt / 2 - now;
          }
        }
        this.emit(msg.t, msg);
      };
    });
  }

  send(t, data = {}) {
    if (this.connected) this.ws.send(JSON.stringify({ t, ...data }));
  }

  on(t, fn) {
    if (!this.handlers.has(t)) this.handlers.set(t, new Set());
    this.handlers.get(t).add(fn);
    return () => this.handlers.get(t).delete(fn);
  }

  emit(t, msg) {
    for (const fn of this.handlers.get(t) ?? []) fn(msg);
  }

  /** Server clock (ms). */
  now() {
    return Date.now() + this.offset;
  }
}
