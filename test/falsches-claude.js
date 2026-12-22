// Steht in den Tests für Claude Code: prüft, wie es aufgerufen wird, und antwortet im selben Format.
import fs from 'node:fs';
const a = process.argv.slice(2);
if (a.includes('--version')) { console.log('2.1.0 (Claude Code)'); process.exit() }
if (a[0] === 'mcp') { fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify(a) + '\n'); process.exit() }
let s = ''; process.stdin.on('data', d => s += d).on('end', () => {
  const m = JSON.parse(s).message.content, t = m.at(-1).text; if (process.env.FAKE_LOG) fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ a, t, images: m.length - 1, key: !!process.env.ANTHROPIC_API_KEY }) + '\n');
  const out = (r, e = false) => console.log(JSON.stringify({ type: 'system' }) + '\n' + JSON.stringify({ type: 'result', is_error: e, result: r }));
  if (t.includes('ANMELDEFEHLER')) { out('Not logged in · Please run /login', true); process.exit(1) }
  if (t.includes('LIMIT')) { out("You've hit your usage limit", true); process.exit(1) }
  if (t.includes('LANGSAM')) return setTimeout(() => out('spät'), 20000);
  if (t.includes('5 Ideen')) return out('Hier:\n```json\n' + JSON.stringify([1, 2].map(i => ({ titel: `Idee ${i} vom Test`, hook: 'Das glaubt dir keiner', thema: 'Alltag', format: 'drei', warum: 'Kurz' }))) + '\n```');
  if (t.includes('Du schneidest')) return out(JSON.stringify({ remove: [[5, 6]], strong: [4], graphics: [{ at: 8, tpl: 'hook', mode: 'ueber', d: 3, v: { text: 'Heute fange ich an', mark: 'Heute' } }, { at: 999, tpl: 'zahl', v: {} }], hook: '', warum: 'Doppelten Satz gekürzt' }));
  if (t.includes('Grafikvorlage')) return out(JSON.stringify({ tpl: 'vergleich', v: { left: 'Vorher', right: 'Jetzt', items: '2 Stunden | 10 Minuten' } }));
  out('Antwort mit Umlauten: äöüß');
});
