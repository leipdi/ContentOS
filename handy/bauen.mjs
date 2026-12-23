// Stellt die Handyseite zusammen: die Dateien hier plus die gemeinsamen aus app/, samt Schrift. Aufruf: node handy/bauen.mjs <Zielordner>
import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url)), to = path.resolve(process.argv[2] || path.join(here, 'fertig'));
mkdirSync(to, { recursive: true });
for (const f of ['index.html', 'handy.js', 'daten.js', 'handy.css', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'icon.png']) cpSync(path.join(here, f), path.join(to, f));
for (const f of ['shared.js', 'logos.js', 'merge.js', 'schriften/mona-sans.woff2', 'schriften/mona-sans-ext.woff2', 'schriften/LIZENZ.txt']) cpSync(path.join(here, '..', 'app', f), path.join(to, path.basename(f)));
