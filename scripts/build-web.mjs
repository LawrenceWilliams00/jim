// Copies the web app into www/ for the Android app, adding Capacitor's runtime before app.js.
// The website itself is served straight from the repo root and doesn't use any of this.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const out = 'www';
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of ['app.js', 'app.css', 'manifest.webmanifest']) cpSync(f, `${out}/${f}`);
for (const d of ['fonts', 'icons']) cpSync(d, `${out}/${d}`, { recursive: true });
cpSync('node_modules/@capacitor/core/dist/capacitor.js', `${out}/capacitor.js`);
const html = readFileSync('index.html', 'utf8');
if (!html.includes('<script src="app.js"')) throw new Error('index.html: expected <script src="app.js"');
writeFileSync(`${out}/index.html`, html.replace('<script src="app.js"', '<script src="capacitor.js"></script>\n<script src="app.js"'));
console.log('www/ ready');
