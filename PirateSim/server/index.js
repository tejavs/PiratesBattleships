// Standalone game server: the multiplayer rooms on /ws, plus the built game (dist/) when it is there.
//   npm run build && npm start        (PORT env var, default 8080)
// Hosted for the itch.io build it runs rooms-only (no dist/): see Dockerfile / fly.toml.
//
// Env vars:
//   PORT              listen port (default 8080)
//   ALLOWED_ORIGINS   comma list of page origins that may connect, '*' wildcards allowed
//                     (default: localhost, itch.io and Patch's game host). The server's own pages are always allowed.
//   MAX_PER_IP        open connections per IP (default 12)
//   MAX_ROOMS         rooms at once (default 200, server/rooms.js)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoomServer } from './rooms.js';
import { PROTOCOL } from './protocol.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const hasGame = fs.existsSync(path.join(root, 'index.html'));
const port = Number(process.env.PORT) || 8080;
const MAX_PER_IP = Number(process.env.MAX_PER_IP) || 12;
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.json': 'application/json', '.svg': 'image/svg+xml',
};

const ORIGINS = (process.env.ALLOWED_ORIGINS
  || 'http://localhost:*,http://127.0.0.1:*,https://*.itch.zone,https://*.itch.io,https://*.hwcdn.net,https://*.patchusercontent.com')
  .split(',').map((o) => o.trim()).filter(Boolean)
  .map((o) => new RegExp(`^${o.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')}$`, 'i'));
const originOk = (req) => {
  const o = req.headers.origin;
  if (!o) return false; // browsers always send it for WebSockets
  if (hasGame && o.replace(/^https?:\/\//, '') === req.headers.host) return true; // our own pages
  return ORIGINS.some((re) => re.test(o));
};
// behind Fly/Railway/etc. the client address is in a header
const ipOf = (req) => String(req.headers['fly-client-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '')
  .split(',')[0].trim();

const rooms = createRoomServer({ log: (m) => console.log('[rooms]', m) });

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (url === '/healthz') {
    // readable from any game page (the client pokes it to wake a sleeping free-tier server); the
    // CORP header lets cross-origin-isolated hosts such as Patch's game window fetch it at all
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin' });
    return res.end(JSON.stringify({ ok: true, protocol: PROTOCOL, ...rooms.stats() }));
  }
  if (!hasGame) {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end('PirateSim room server\n');
  }
  let file = path.join(root, url === '/' ? 'index.html' : url);
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
  // index.html must never be cached, so a rebuild reaches players on their next reload
  // (built assets have hashed names, so they can be cached for good)
  const cache = file.endsWith('index.html') ? 'no-cache' : url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': cache });
  fs.createReadStream(file).pipe(res);
});

const perIp = new Map();
server.on('upgrade', (req, socket, head) => {
  const refuse = (code, why) => {
    console.log(`[ws] refused ${ipOf(req)} (${why}) origin=${req.headers.origin ?? '-'}`);
    socket.end(`HTTP/1.1 ${code}\r\n\r\n`);
  };
  if (new URL(req.url, 'http://x').pathname !== '/ws') return socket.destroy();
  if (!originOk(req)) return refuse('403 Forbidden', 'origin');
  const ip = ipOf(req);
  if ((perIp.get(ip) ?? 0) >= MAX_PER_IP) return refuse('429 Too Many Requests', 'per-ip');
  perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
  socket.once('close', () => {
    const n = (perIp.get(ip) ?? 1) - 1;
    if (n > 0) perIp.set(ip, n); else perIp.delete(ip);
  });
  rooms.handleUpgrade(req, socket, head);
});
server.listen(port, () => console.log(`PirateSim server on http://localhost:${port}${hasGame ? '' : ' (rooms only)'}`));
