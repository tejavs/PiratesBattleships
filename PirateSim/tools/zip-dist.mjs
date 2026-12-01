// Zip the contents of dist/ (index.html at the zip root) into release/pirate-sim-itch.zip for itch.io.
// Uses the system bsdtar (Windows 10+, macOS) or `zip` (Linux).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.dirname(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')));
const dist = path.join(root, 'dist');
const out = path.join(root, 'release', 'pirate-sim-itch.zip');
if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('dist/index.html missing: run vite build first');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.rmSync(out, { force: true });
if (process.platform === 'linux') {
  execFileSync('zip', ['-qr', out, '.'], { cwd: dist, stdio: 'inherit' }); // GNU tar can't write zip
} else {
  // Windows: use its own bsdtar (Git for Windows puts GNU tar first on PATH)
  const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\Windows', 'System32', 'tar.exe') : 'tar';
  execFileSync(tar, ['-a', '-cf', out, '-C', dist, ...fs.readdirSync(dist)], { stdio: 'inherit' });
}
const files = fs.readdirSync(dist, { recursive: true }).length;
console.log(`wrote ${path.relative(root, out)}  (${(fs.statSync(out).size / 1e6).toFixed(1)} MB, ${files} entries)`);
