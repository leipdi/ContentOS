// Steht in den Tests für Claude Code: prüft, wie es aufgerufen wird, und antwortet im selben Format.
import fs from 'node:fs'; import { spawn } from 'node:child_process';
const a = process.argv.slice(2);
if (a.includes('--version')) { console.log('2.1.0 (Claude Code)'); process.exit() }
if (a[0] === 'auth') { console.log(JSON.stringify({ loggedIn: process.env.FAKE_LOGIN !== '0' })); process.exit() }
if (a[0] === 'mcp') { fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify(a) + '\n'); process.exit() }
let s = ''; process.stdin.on('data', d => s += d).on('end', () => {
  const m = JSON.parse(s).message.content, t = m.at(-1).text; if (process.env.FAKE_LOG) fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ a, t, images: m.length - 1, key: !!process.env.ANTHROPIC_API_KEY }) + '\n');
  const out = (r, e = false) => console.log(JSON.stringify({ type: 'system' }) + '\n' + JSON.stringify({ type: 'result', is_error: e, result: r }));
  // Assistent: startet den angegebenen MCP-Server wirklich und ruft Werkzeuge auf, wie Claude es täte
  if (a.includes('--mcp-config')) return agent(JSON.parse(fs.readFileSync(a[a.indexOf('--mcp-config') + 1], 'utf8')).mcpServers.contentos, t, out);
  if (t.includes('ANMELDEFEHLER')) { out('Not logged in · Please run /login', true); process.exit(1) }
  if (t.includes('LIMIT')) { out("You've hit your usage limit", true); process.exit(1) }
  if (t.includes('LANGSAM')) return setTimeout(() => out('spät'), 20000);
  if (t.includes('richtet ein Werkzeug')) return out(JSON.stringify({ name: 'Von Claude', audience: 'Leute aus der Stadt', tone: 'Locker', pillars: [{ n: 'Werkstatt', d: 'Wie etwas entsteht' }, { n: 'Fragen', d: 'Aus den Kommentaren' }], channels: ['youtube', 'quatsch'], days: [3, 9], main: null, accent: null, font: 'Anton' }));
  if (t.includes('allerersten Post')) return out(JSON.stringify([1, 2, 3].map(i => ({ titel: `Erste Idee ${i}`, hook: 'Schau dir das an', thema: 'Fragen', format: 'drei', warum: 'Kurz' }))));
  if (t.includes('5 Ideen')) return out('Hier:\n```json\n' + JSON.stringify([1, 2].map(i => ({ titel: `Idee ${i} vom Test`, hook: 'Das glaubt dir keiner', thema: 'Alltag', format: 'drei', warum: 'Kurz' }))) + '\n```');
  if (t.includes('Du schneidest')) return out(JSON.stringify({ remove: [[5, 6]], strong: [4], graphics: [{ at: 8, tpl: 'hook', mode: 'ueber', d: 3, v: { text: 'Heute fange ich an', mark: 'Heute' } }, { at: 999, tpl: 'zahl', v: {} }], hook: '', warum: 'Doppelten Satz gekürzt' }));
  if (t.includes('Anfänge gegeneinander')) return out(JSON.stringify({ anfaenge: [{ text: 'Kennst du das?', satz: 1 }, { text: '', satz: 0 }, { text: 'Das Ergebnis zuerst', satz: 99 }] }));
  if (t.includes('Karussell zum Durchwischen')) return out(JSON.stringify({ titel: 'Vom Video zum Wischen', folien: ['Das macht jeder falsch', t.includes('Zweiter Satz.') && !t.includes('rausgeschnitten') ? 'Aus dem Gesprochenen' : 'Falscher Inhalt', '', 'Speicher es dir'], text: 'Kurz erklärt.' }));
  if (t.includes('Kapitel für YouTube')) return out(JSON.stringify({ kapitel: [{ zeile: 0, titel: 'Worum es geht' }, { zeile: 1, titel: 'Der erste Schritt' }, { zeile: 2, titel: 'Das Ergebnis' }, { zeile: 99, titel: 'Gibt es nicht' }] }));
  if (t.includes('Übersetze die Untertitel')) return out(JSON.stringify({ zeilen: JSON.parse(t.match(/Zeilen:\n(\[.*\])/)[1]).map(x => 'EN ' + x) }));
  if (t.includes('Grafikvorlage')) return out(JSON.stringify({ tpl: 'vergleich', v: { left: 'Vorher', right: 'Jetzt', items: '2 Stunden | 10 Minuten' } }));
  out('Antwort mit Umlauten: äöüß');
});
async function agent(c, t, out) {
  const p = spawn(c.command, c.args, { env: { ...process.env, ...c.env }, stdio: ['pipe', 'pipe', 'inherit'] }), W = {}; let b = '', n = 0;
  p.stdout.setEncoding('utf8').on('data', d => { b += d; let i; while ((i = b.indexOf('\n')) >= 0) { const m = JSON.parse(b.slice(0, i)); b = b.slice(i + 1); W[m.id]?.(m) } });
  const rpc = (method, params) => new Promise(r => { W[++n] = r; p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n') });
  const use = async (name, args) => { console.log(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'mcp__contentos__' + name, input: args }] } })); const r = (await rpc('tools/call', { name, arguments: args })).result; return JSON.parse(r.content[0].text) };
  await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } }); const o = await use('overview', {}), id = o.projekte[0]?.id;
  if (/plan/i.test(t.split('Auftrag der Person:')[1])) { const r = await use('create_posts', { project: id, posts: [{ title: 'Vom Assistenten', date: 'next' }, { title: 'Noch einer', date: 'next' }] }), x = r.angelegt[0]; await use('update_post', { id: x.id, hook: 'Das glaubt dir keiner' }); await new Promise(r => setTimeout(r, 300)); out(`Ich habe zwei Posts eingeplant:\n- [${x.titel}](post:${x.id})\n- Noch einer\n\n**Als Nächstes** schreibst du das Skript.`) }
  else out('Es sind ' + o.projekte.length + ' Projekte.'); p.kill(); process.exit();
}
