// Skript-Check: findet beim Schreiben, was sich schlecht sprechen lässt, und rechnet die Länge mit deinem eigenen Tempo.
// Der obere Teil sind reine Regeln ohne KI und ohne Browser-Funktionen, damit test/test.js sie prüfen kann.
const Check = (() => {
  const DEFAULT = 2.5, LONG = 18;
  const FILL = ['eigentlich', 'quasi', 'sozusagen', 'gewissermaßen', 'irgendwie', 'im grunde', 'im prinzip', 'an und für sich', 'letztendlich', 'grundsätzlich', 'im endeffekt', 'praktisch gesehen', 'an dieser stelle'];
  const STIFF = { aufgrund: 'wegen', bezüglich: 'zu', hinsichtlich: 'bei', mittels: 'mit', sowie: 'und', jedoch: 'aber', zudem: 'außerdem', ferner: 'außerdem', beziehungsweise: 'oder', diesbezüglich: 'dazu', oftmals: 'oft', 'des weiteren': 'außerdem', 'nichtsdestotrotz': 'trotzdem' };
  const AD = ['einzigartig\\p{L}*', 'revolutionär\\p{L}*', 'innovativ\\p{L}*', 'game ?changer', 'nächste\\p{L}* level', 'maßgeschneidert\\p{L}*', 'unschlagbar\\p{L}*', 'ganzheitlich\\p{L}*', 'weltklasse'];
  // \b kennt keine Umlaute, deshalb eigene Wortgrenzen
  const word = s => RegExp(`(?<![\\p{L}\\p{N}])(?:${s})(?![\\p{L}\\p{N}])`, 'giu');
  const count = t => String(t || '').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;

  // Gesprochene Wörter pro Sekunde aus fertigen Schnitten: [{ words: [{ s, a, b }], speed }]. Lange Pausen zählen nicht mit
  function pace(cuts) {
    let n = 0, sec = 0, videos = 0;
    for (const c of cuts) {
      if ((c.words?.length || 0) < 30) continue; videos++;
      c.words.forEach((w, i) => { const p = c.words[i - 1], gap = p && p.s === w.s ? w.a - p.b : 9; n++; sec += (w.b - w.a + (gap > 0 && gap < .5 ? gap : 0)) / (c.speed || 1) });
    }
    const v = sec ? n / sec : 0;
    return v >= 1.4 && v <= 5 ? { v, videos } : { v: DEFAULT, videos: 0 };
  }

  // Ergebnis: [{ b: Abschnitt, from, to, t: Hinweis }], Reihenfolge wie im Skript. from und to markieren die Stelle im Text
  function script(beats, { perSec = DEFAULT, spoken = true } = {}) {
    const out = [];
    beats.forEach((beat, b) => {
      const x = String(beat.x || ''), add = (m, t) => out.push({ b, from: m.index, to: m.index + m[0].length, t }); if (!x.trim()) return;
      for (const m of x.matchAll(/\[[^\]]+\]/g)) add(m, `Hier fehlt noch etwas: ${m[0]}`);
      // Punkt in „1.500“ oder „z. B.“ beendet keinen Satz
      for (const m of x.matchAll(/(?:[^.!?\n]|\.(?=\d)|(?<=(?<!\p{L})(?:\p{L}{1,2}|usw|bzw|evtl))\.(?=\s*\p{L}))+/gu)) { const n = count(m[0]); if (n > LONG) add({ index: m.index + m[0].search(/\S/), 0: m[0].trim() }, `${n} Wörter in einem Satz. Mach zwei daraus.`) }
      for (const f of FILL) for (const m of x.matchAll(word(f))) add(m, `„${m[0]}“ kannst du meistens streichen.`);
      for (const [f, better] of Object.entries(STIFF)) for (const m of x.matchAll(word(f))) add(m, `„${m[0]}“ sagt kaum jemand. Besser: „${better}“.`);
      for (const f of AD) for (const m of x.matchAll(word(f))) add(m, `„${m[0]}“ klingt nach Werbung. Sag, was genau besser ist.`);
      for (const m of x.matchAll(/\p{L}{24,}/gu)) add(m, `„${m[0]}“ ist schwer auszusprechen.`);
      const sec = count(x) / perSec, plan = Number(beat.s) || 0; if (spoken && plan && sec > plan * 1.3 && sec - plan >= 2) add({ index: 0, 0: x }, `Dauert etwa ${Math.round(sec)} statt ${plan} Sekunden.`);
    });
    const man = beats.flatMap((beat, b) => [...String(beat.x || '').matchAll(word('man'))].map(m => ({ b, from: m.index, to: m.index + 3 }))); if (man.length > 1) out.push({ ...man[0], t: `${man.length}-mal „man“. Mit „du“ fühlt sich jemand angesprochen.` });
    return out.sort((p, q) => p.b - q.b || p.from - q.from);
  }
  return { pace, script, count, DEFAULT };
})();

/* ---------- Oberfläche ---------- */
const myPace = () => Check.pace(posts().filter(p => p.edit?.heard && !p.edit.from).map(p => ({ words: p.edit.words, speed: p.edit.E?.speed })));
const checkMore = new Set;
function checkList(p) {
  const pace = myPace(), L = Check.script(p.beats || [], { perSec: pace.v, spoken: !isKar(p) }), all = checkMore.has(p.id), n = Check.count((p.beats || []).map(b => b.x).join(' ')); if (n < 8) return '';
  return `<div class="head"><h2>Skript-Check</h2>${pace.videos && !isKar(p) ? `<span class="small sub">Dein Tempo: ${nf(pace.v, 1)} Wörter pro Sekunde, gemessen an ${pace.videos} ${pace.videos === 1 ? 'Video' : 'Videos'}</span>` : ''}</div>
  ${L.length ? `<ul class="skl">${(all ? L : L.slice(0, 5)).map(x => `<li><button data-a="skgo" data-id="${x.b}|${x.from}|${x.to}"><small>${esc(p.beats[x.b].k)}</small>${esc(x.t)}</button></li>`).join('')}</ul>${L.length > 5 && !all ? `<div><button data-a="skall">${L.length - 5} weitere anzeigen</button></div>` : ''}` : '<p class="sub">Nichts aufgefallen. Lies es einmal laut, das findet den Rest.</p>'}`;
}
function drawCheck() { const el = $('#skc'), p = S.view === 'post' && cur(); if (el && p) { const h = checkList(p); el.innerHTML = h; el.hidden = !h } }
Object.assign(MORE.click, {
  // Stelle im Text markieren, damit man sie sofort überschreiben kann
  skgo: id => { const [b, from, to] = id.split('|').map(Number), t = $('#b-' + b); if (!t) return; t.focus(); t.setSelectionRange(from, to); t.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }) },
  skall: () => { checkMore.add(S.id); drawCheck() }
});
let checkT = 0;
document.addEventListener('input', e => { if (e.target.matches('[data-b],#p-hook')) { clearTimeout(checkT); checkT = setTimeout(drawCheck, 400) } });
