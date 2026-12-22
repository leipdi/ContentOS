// Trägt ContentOS bei Claude Desktop und Claude Code ein. Vorhandene Einträge bleiben, von der Datei wird vorher eine Kopie angelegt.
import fs from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { locate, asNode } from './claude.js';

const MCP = fileURLToPath(new URL('./mcp.js', import.meta.url));
export const entry = () => { const env = { ...asNode(), ...(process.env.CONTENTOS_DATA ? { CONTENTOS_DATA: path.resolve(process.env.CONTENTOS_DATA) } : {}) }; return { command: process.execPath, args: [MCP], ...(Object.keys(env).length ? { env } : {}) } };
export const config = () => ({ mcpServers: { contentos: entry() } });

// Unter Windows liest die aktuelle Claude-App ihre Datei je nach Installation aus einem eigenen, umgeleiteten Ordner. Deshalb beide bedienen.
export function desktopDirs() {
  if (process.env.CONTENTOS_DESKTOP) return [process.env.CONTENTOS_DESKTOP];
  const h = os.homedir();
  if (process.platform === 'darwin') return [path.join(h, 'Library', 'Application Support', 'Claude')].filter(existsSync);
  if (process.platform !== 'win32') return [path.join(h, '.config', 'Claude')].filter(existsSync);
  const out = [path.join(process.env.APPDATA || path.join(h, 'AppData', 'Roaming'), 'Claude')], pk = path.join(process.env.LOCALAPPDATA || path.join(h, 'AppData', 'Local'), 'Packages');
  try { for (const d of readdirSync(pk)) if (/^Claude_/i.test(d)) out.push(path.join(pk, d, 'LocalCache', 'Roaming', 'Claude')) } catch {}
  return out.filter(existsSync);
}
export async function connect() {
  const lines = []; let desk = 0, broken = 0;
  for (const dir of desktopDirs()) {
    const f = path.join(dir, 'claude_desktop_config.json'); let c = {};
    if (existsSync(f)) { const t = await fs.readFile(f, 'utf8'); try { c = t.trim() ? JSON.parse(t.replace(/^\uFEFF/, '')) : {} } catch { broken++; continue } await fs.copyFile(f, f + '.vor-contentos') }
    if (!c || typeof c !== 'object' || Array.isArray(c)) { broken++; continue }
    c.mcpServers = { ...c.mcpServers, contentos: entry() }; await fs.writeFile(f, JSON.stringify(c, null, 2)); desk++;
  }
  lines.push(desk ? 'Bei Claude Desktop eingetragen. Beende Claude Desktop jetzt ganz (' + (process.platform === 'darwin' ? 'Cmd und Q' : 'Rechtsklick auf das Symbol neben der Uhr, Beenden') + ') und starte es neu.' : broken ? 'Die Einstellungsdatei von Claude Desktop ist beschädigt, ich habe sie nicht verändert.' : 'Claude Desktop wurde auf diesem PC nicht gefunden.');
  const c = await locate();
  if (c) { const e = entry(), q = s => c.shell ? `"${s}"` : s, run = a => new Promise(r => { const p = spawn(c.cmd, [...(c.pre || []), ...a], { shell: c.shell, windowsHide: true, stdio: 'ignore' }); p.on('error', () => r(1)); p.on('close', r) });
    await run(['mcp', 'remove', '--scope', 'user', 'contentos']); const code = await run(['mcp', 'add', 'contentos', '--scope', 'user', ...Object.entries(e.env || {}).flatMap(([k, v]) => ['--env', q(`${k}=${v}`)]), '--', q(e.command), ...e.args.map(q)]);
    lines.push(code === 0 ? 'Claude Code kennt ContentOS jetzt auch.' : 'Bei Claude Code hat das Eintragen nicht geklappt.') }
  return lines;
}
