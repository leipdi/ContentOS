// Suche (Strg K): bringt Treffer in eine sinnvolle Reihenfolge. Rechnet nur, ohne Browser-Funktionen.
// Ein Eintrag hat t (Titel), x (erster Satz) und y (Skript und Text). Je weiter vorn der Treffer steckt, desto höher
const Suche = (() => {
  const low = s => String(s || '').toLowerCase(), starts = (t, q) => t.split(/[^\p{L}\p{N}]+/u).some((_, i, w) => w.slice(i).join(' ').startsWith(q));
  function score(c, q) {
    const t = low(c.t), x = low(c.x), y = low(c.y), W = q.split(/\s+/), all = s => W.every(w => s.includes(w));
    if (t === q) return 7; if (t.startsWith(q)) return 6; if (starts(t, q)) return 5; if (t.includes(q)) return 4;
    return all(t) ? 3 : all(`${t} ${x}`) ? 2 : all(`${t} ${x} ${y}`) ? 1 : 0;
  }
  // Bei gleichem Rang bleibt die Reihenfolge der Liste
  const find = (list, text) => { const q = low(text).trim().replace(/\s+/g, ' '); return q ? list.map(c => [score(c, q), c]).filter(r => r[0]).sort((a, b) => b[0] - a[0]).map(r => r[1]) : list };
  return { score, find };
})();
