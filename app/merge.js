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
        // Du schreibst am Ende des Skripts, Claude am Anfang: beides passt zusammen und ist kein Streit
        const r = out[k] && c.set[k] && typeof c.set[k] === 'object' ? join(c.from[k], c.set[k], out[k], k) : null;
        if (r) { out[k] = r.x; continue }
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
      if (equal(local, fresh, k)) continue;
      if (!bases.some(b => equal(local, b, k))) {
        // Hier wurde inzwischen weitergeschrieben. Lässt sich das Neue trotzdem einfügen, dann beides, sonst bleibt die Fassung von hier
        const r = local[k] && fresh[k] && bases[0] && typeof local[k] === 'object' ? join(bases[0][k], local[k], fresh[k], k) : null;
        if (r && !same(r.x, local[k])) { local[k] = JSON.parse(JSON.stringify(r.x)); changed.push(k) }
        continue;
      }
      if (has(fresh, k)) local[k] = JSON.parse(JSON.stringify(fresh[k])); else delete local[k];
      changed.push(k);
    }
    if (fresh.v !== undefined) local.v = fresh.v;
    return changed;
  }

  /* ---- Drei Fassungen zusammenführen, für den Abgleich zwischen Geräten ---- */
  // Gleicher Inhalt, auch wenn die Felder in anderer Reihenfolge stehen
  const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const sorted = x => Array.isArray(x) ? x.map(sorted) : isObj(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sorted(x[k])])) : x;
  const like = (a, b) => same(a, b) || (a && b && typeof a === 'object' && typeof b === 'object' ? same(sorted(a), sorted(b)) : false);
  const blank = x => x === undefined || x === null || x === '' || (typeof x === 'object' && !Object.keys(x).length);
  // Ein Schnitt passt nur als Ganzes zusammen (Wörter, Stellen, Grafiken), deshalb nie halb mischen
  const WHOLE = ['edit'];
  // Listen, bei denen beide Seiten etwas ergänzen oder entfernen dürfen
  const GROW = ['learn', 'shots', 'series', 'events', 'looks', 'channels', 'pillars', 'off', 'fmtOff', 'cutv', 'anf'];
  // Nebensachen, für die niemand gefragt werden will. Hier gilt die Fassung aus dem Konto
  const MINOR = ['order', 'created', 'review', 'ext', 'blitz', 'saved', 'coverT', 'hoch', 'schirm', 'outh', 'kap'];
  // Gemessene Zahlen holen zwei Geräte oft kurz nacheinander. Dafür wird niemand gefragt, es gilt die höhere, meist die neuere
  const COUNT = ['metrics', 'followers', 'entwurf'];
  // Woran man ein Element einer Liste wiedererkennt
  const mark = x => isObj(x) ? String(x.id ?? x.t ?? x.n ?? JSON.stringify(sorted(x))) : JSON.stringify(x);
  const tag = x => isObj(x) ? x.id ?? x.k ?? x.n ?? null : null;

  // was: letzter gemeinsamer Stand, here: dieses Gerät, there: das andere. Liefert {x} oder null, wenn ein Mensch entscheiden muss
  function join(was, here, there, field) {
    if (like(here, there) || like(there, was)) return { x: here };
    if (like(here, was)) return { x: there };
    if (was === undefined && blank(here)) return { x: there };
    if (was === undefined && blank(there)) return { x: here };
    if (WHOLE.includes(field)) return null;
    if (isObj(here) && isObj(there)) {
      const x = {}, old = isObj(was) ? was : {};
      for (const k of new Set([...Object.keys(there), ...Object.keys(here)])) { const r = join(old[k], here[k], there[k]); if (!r) return null; if (r.x !== undefined) x[k] = r.x }
      return { x };
    }
    if (!Array.isArray(here) || !Array.isArray(there)) return null;
    // Gleich viele Teile mit gleichem Namen, zum Beispiel ein Skript: Teil für Teil
    if (Array.isArray(was) && was.length === here.length && was.length === there.length && was.every((w, i) => tag(w) !== null && tag(w) === tag(here[i]) && tag(w) === tag(there[i]))) {
      const x = []; for (let i = 0; i < was.length; i++) { const r = join(was[i], here[i], there[i]); if (!r) return null; x.push(r.x) } return { x };
    }
    // Listen wie Erkenntnisse: was eine Seite ergänzt oder entfernt, gilt. Nur dasselbe Element auf zwei Arten geändert ist ein Streit
    if (!GROW.includes(field) || (was !== undefined && !Array.isArray(was))) return null;
    const maps = [was || [], here, there].map(l => new Map(l.map(x => [mark(x), x]))), [w, h, t] = maps;
    if ([was || [], here, there].some((l, i) => l.length !== maps[i].size)) return null;
    // Haben beide Seiten verschieden sortiert, lässt sich das nicht erraten
    const both = l => l.map(mark).filter(k => h.has(k) && t.has(k)); if (!same(both(here), both(there))) return null;
    const x = []; for (const k of new Set([...t.keys(), ...h.keys()])) { const r = join(w.get(k), h.get(k), t.get(k)); if (!r) return null; if (r.x !== undefined) x.push(r.x) }
    return { x };
  }
  function most(was, here, there) {
    if (typeof here === 'number' && typeof there === 'number') return { x: Math.max(here, there) };
    if (!isObj(here) || !isObj(there)) return null;
    const x = {}, old = isObj(was) ? was : {};
    for (const k of new Set([...Object.keys(there), ...Object.keys(here)])) { const r = join(old[k], here[k], there[k]) || most(old[k], here[k], there[k]); if (!r) return null; if (r.x !== undefined) x[k] = r.x }
    return { x };
  }
  // Ganzer Eintrag. Bei Streit behält doc die Fassung von hier, gemeldet werden Feld und beide Fassungen
  function three(was, here, there) {
    const doc = {}, conflicts = [];
    for (const k of fields(there, here)) {
      const r = join(was?.[k], here[k], there[k], k) || (COUNT.includes(k) ? most(was?.[k], here[k], there[k]) : null) || (MINOR.includes(k) ? { x: there[k] } : null), x = r ? r.x : here[k];
      if (!r) conflicts.push({ field: k, here: here[k], there: there[k] });
      if (x !== undefined) doc[k] = x;
    }
    return { doc, conflicts };
  }
  return { diff, empty, apply, adopt, equal, fields, like, three };
})();
