import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRoomServer } from './server/rooms.js';

const isLocal = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);

/** Dev-only endpoint so the in-game "Export GLB" button can write into Art/models (this PC only). */
function saveModelPlugin() {
  return {
    name: 'save-model',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__save-model', (req, res) => {
        const name = new URL(req.url, 'http://x').searchParams.get('name') || '';
        if (req.method !== 'POST' || !isLocal(req) || !/^[\w-]+\.glb$/.test(name)) {
          res.statusCode = 400;
          return res.end('bad request');
        }
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          const dir = path.resolve(__dirname, 'Art/models');
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, name), Buffer.concat(chunks));
          res.end('ok');
        });
      });
    },
  };
}

/** Dev-only: save a PNG screenshot (POST body) into release/screenshots (this PC only). */
function saveShotPlugin() {
  return {
    name: 'save-shot',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__save-shot', (req, res) => {
        const name = new URL(req.url, 'http://x').searchParams.get('name') || '';
        if (req.method !== 'POST' || !isLocal(req) || !/^[\w-]+\.png$/.test(name)) {
          res.statusCode = 400;
          return res.end('bad request');
        }
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          const dir = path.resolve(__dirname, 'release/screenshots');
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, name), Buffer.concat(chunks));
          res.end('ok');
        });
      });
    },
  };
}

/** Multiplayer rooms on ws://<dev server>/ws, sharing the dev server's port. */
function multiplayerPlugin() {
  return {
    name: 'multiplayer-rooms',
    configureServer(server) {
      const rooms = createRoomServer({ log: (m) => server.config.logger.info(`[rooms] ${m}`) });
      // the lobby shows this PC's network address so friends know what to open
      server.middlewares.use('/__lan', (req, res) => {
        const ips = Object.values(os.networkInterfaces()).flat()
          .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ips, port: server.config.server.port ?? 5173 }));
      });
      server.httpServer?.on('upgrade', (req, socket, head) => {
        if (req.url.split('?')[0] === '/ws') rooms.handleUpgrade(req, socket, head);
      });
    },
  };
}

// Everything in Art/ is served from the site root, e.g. Art/textures/foam.png -> /textures/foam.png
export default defineConfig({
  publicDir: 'Art',
  base: './', // relative asset paths: the build also runs from a subfolder (itch.io)
  // keep the bundled libraries' licence notices (three.js, lil-gui...): dist/THIRD-PARTY-NOTICES.md
  build: { license: { fileName: 'THIRD-PARTY-NOTICES.md' } },
  // host: true -> other computers on your network can open http://<your-ip>:5173 and join games
  server: { open: true, host: true },
  plugins: [saveModelPlugin(), saveShotPlugin(), multiplayerPlugin()],
});
