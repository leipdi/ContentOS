// Zusammenführen: Wer etwas speichert, schickt nur die Felder, die er wirklich geändert hat, und dazu, wie sie vorher aussahen.
// So überschreibt eine Änderung am Titel nicht den Text, den Claude im selben Moment geschrieben hat.
// Oberfläche und Server benutzen dieselben Funktionen. Keine Browser-Funktionen verwenden.
var Merge = (() => {
  // Kennung und Versionsnummer vergibt der Server, sie zählen nicht als Änderung
  const OWN = ['id', 'v'];
  const has = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const equal = (a, b, k) => has(a, k) ? has(b, k) && same(a[k], b[k]) : !has(b, k);
  const fields = (...docs) => [...new Set(docs.flatMap(d => Object.keys(d || {})))].filter(k => !OWN.includes(k));

  // Was wurde geändert? set: neue Werte, drop: entfernte Felder, from: Werte davor
  function diff(before, now) {
    const c = { set: {}, drop: [], from: {} };
    for (const k of fields(before, now)) {
      if (equal(before, now, k)) continue;
      if (has(now, k)) c.set[k] = now[k]; else c.drop.push(k);
      if (has(before, k)) c.from[k] = before[k];
    }
    return c;
  }
  const empty = c => !Object.keys(c.set).length && !c.drop.length;

  // Änderungen auf den heutigen Stand anwenden. Hat inzwischen jemand anders dasselbe Feld geändert, ist das ein Konflikt:
  // Normalerweise gilt die neue Eingabe, mit gentle bleibt der gespeicherte Stand. Gemeldet wird er in jedem Fall.
  function apply(doc, c, gentle) {
    const out = { ...doc }, conflicts = [];
    for (const k of [...Object.keys(c.set), ...c.drop]) {
      if (OWN.includes(k) || equal(out, c.set, k)) continue;
      if (!equal(out, c.from, k)) {
        conflicts.push({ field: k, other: has(out, k) ? out[k] : null });
        if (gentle) continue;
      }
      if (has(c.set, k)) out[k] = c.set[k]; else delete out[k];
    }
    return { doc: out, conflicts };
  }

  // Neues vom Server in den offenen Eintrag übernehmen, aber nur dort, wo hier niemand etwas geändert hat (bases: bekannte ältere Stände).
  // Liefert die Felder, die sich geändert haben.
  function adopt(local, bases, fresh) {
    const changed = [];
    for (const k of fields(local, fresh)) {
      if (equal(local, fresh, k) || !bases.some(b => equal(local, b, k))) continue;
      if (has(fresh, k)) local[k] = JSON.parse(JSON.stringify(fresh[k])); else delete local[k];
      changed.push(k);
    }
    if (fresh.v !== undefined) local.v = fresh.v;
    return changed;
  }
  return { diff, empty, apply, adopt, equal, fields };
})();
