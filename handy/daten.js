// Daten für die Handyseite: holt Projekte und Posts aus dem eigenen Supabase und merkt sie sich zum Ansehen ohne Internet.
// Änderungen kommen erst in eine Warteschlange (offen) und werden dann einzeln auf den aktuellen Stand im Konto angewendet.
// So überschreibt das Handy nie, was am Computer inzwischen passiert ist. Braucht Merge aus app/merge.js.
var Handy = class {
  constructor({ fetch: f = (...a) => fetch(...a), storage = localStorage, on = () => {} } = {}) {
    Object.assign(this, { f, storage, on, problem: '' });
    this.konto = this.read('konto', null); this.stand = this.read('stand', { cursor: 0, epoch: null, items: {} }); this.offen = this.read('offen', []);
  }
  read(k, other) { try { return JSON.parse(this.storage.getItem('handy.' + k)) ?? other } catch { return other } }
  keep(k) { try { this.storage.setItem('handy.' + k, JSON.stringify(this[k])); return true } catch { return false } }

  /* ---- Anmelden ---- */
  static code(t) { const m = String(t || '').match(/contentos-([\w-]+)/); if (!m) return null; try { const [url, key, email] = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))); return /^https?:\/\//.test(url) ? { url, key, email } : null } catch { return null } }
  code() { const k = this.konto; return 'contentos-' + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify([k.url, k.key, k.email])))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '') }
  fail(code, message = '') { return Object.assign(Error(message || code), { code }) }
  async send(k, p, { method = 'GET', body, token, headers = {} } = {}) {
    let r; try { r = await this.f(k.url + p, { method, redirect: 'error', headers: { apikey: k.key, ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body && JSON.stringify(body) }) } catch { throw this.fail('offline') }
    const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null } catch {}
    if (r.ok) return d; const c = String(d?.error_code || d?.code || ''), m = String(d?.message || d?.msg || '');
    throw this.fail(c === 'invalid_credentials' ? 'login' : /api key/i.test(m) ? 'key' : r.status === 540 ? 'pause' : r.status >= 500 || r.status === 429 ? 'offline' : r.status === 401 || /jwt/i.test(m) ? 'expired' : 'refused', m);
  }
  session(k, d) { if (!d?.access_token || !d.user?.id) throw this.fail('offline'); return { url: k.url, key: k.key, uid: d.user.id, email: d.user.email || k.email, access: d.access_token, refresh: d.refresh_token, until: Date.now() + (d.expires_in || 3600) * 1000 } }
  async login({ url, key, email, password }) {
    const k = this.session({ url, key, email }, await this.send({ url, key }, '/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }));
    if (this.stand.uid !== k.uid) { this.stand = { uid: k.uid, cursor: 0, epoch: null, items: {} }; this.offen = this.offen.filter(o => o.uid === k.uid) } this.konto = k; for (const x of ['konto', 'stand', 'offen']) this.keep(x);
  }
  // Der Verlängerungsschlüssel gilt nur einmal. Zwei offene Tabs dürfen ihn nicht gleichzeitig benutzen
  renew() {
    const go = async () => {
      const now = this.read('konto', null); if (!now) throw this.fail('signed_out'); if (now.access !== this.konto?.access && now.until > Date.now() + 60000) { this.konto = now; return }
      try { this.konto = this.session(now, await this.send(now, '/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: now.refresh } })); this.keep('konto') } catch (e) { throw ['offline', 'pause', 'key'].includes(e.code) ? e : this.fail('signed_out') }
    };
    return this.renewing ??= (globalThis.navigator?.locks ? navigator.locks.request('handy.konto', go) : go()).finally(() => { this.renewing = null });
  }
  async call(p, o) {
    if (!this.konto) throw this.fail('signed_out'); if (this.konto.until < Date.now() + 60000) await this.renew();
    try { return await this.send(this.konto, p, { ...o, token: this.konto.access }) } catch (e) { if (e.code !== 'expired') throw e; await this.renew(); return this.send(this.konto, p, { ...o, token: this.konto.access }) }
  }
  // Noch nicht hochgeladene Ideen gingen beim Abmelden verloren, deshalb vorher nachfragen (siehe handy.js)
  async logout() { const k = this.konto; this.konto = null; this.stand = { cursor: 0, epoch: null, items: {} }; this.offen = []; for (const x of ['konto', 'stand', 'offen']) this.storage.removeItem('handy.' + x); if (k) await this.send(k, '/auth/v1/logout?scope=local', { method: 'POST', token: k.access }).catch(() => {}) }

  /* ---- Holen ---- */
  // Schnitte sind groß und am Handy nicht zu sehen. Sie werden beim Merken weggelassen, im Konto bleiben sie
  lite(d) { const { id, v, edit, ...r } = d; return r }
  async pull() {
    const st = (await this.call('/rest/v1/sync_state?select=seq,epoch'))[0], s = this.stand; if (!st) return;
    if ((s.epoch && s.epoch !== st.epoch) || s.cursor > st.seq) Object.assign(s, { cursor: 0, items: {} }); s.epoch = st.epoch;
    while (s.cursor < st.seq) {
      const rows = await this.call(`/rest/v1/entries?select=col,id,rev,seq&col=in.(projects,posts,config)&seq=gt.${s.cursor}&order=seq.asc&limit=200`);
      for (const col of ['projects', 'posts', 'config']) { const ids = rows.filter(r => r.col === col).map(r => r.id); for (let i = 0; i < ids.length; i += 25) for (const r of await this.call(`/rest/v1/entries?select=col,id,rev,doc&col=eq.${col}&id=in.(${ids.slice(i, i + 25).map(x => encodeURIComponent(`"${x}"`)).join(',')})`)) this.take(r) }
      s.cursor = rows.length ? rows.at(-1).seq : st.seq; this.keep('stand');
    }
  }
  take(r) { const k = `${r.col}/${r.id}`; let d = null; try { d = r.doc && JSON.parse(r.doc) } catch { return } if (d) this.stand.items[k] = this.lite(d); else delete this.stand.items[k] }

  /* ---- Ansehen: gemerkter Stand plus das, was noch wartet ---- */
  all(col) { const out = {}; for (const [k, d] of Object.entries(this.stand.items)) if (k.startsWith(col + '/')) out[k.slice(col.length + 1)] = d; for (const o of this.offen) if (o.col === col && (o.neu || out[o.id])) out[o.id] = Merge.apply(out[o.id] || {}, o.c).doc; return Object.entries(out).map(([id, d]) => ({ ...d, id })) }
  get(col, id) { return this.all(col).find(d => d.id === id) || null }

  /* ---- Ändern ---- */
  change(col, id, now) { const old = this.get(col, id), c = JSON.parse(JSON.stringify(Merge.diff(old || {}, now))); if (Merge.empty(c)) return true;
    this.fresh(); this.offen.push({ k: Math.random().toString(36).slice(2), col, id, c, uid: this.konto?.uid, ...(old ? {} : { neu: true }) }); const ok = this.keep('offen'); if (!ok) this.offen.at(-1).nurHier = true; this.on(); this.sync(); return ok }
  // Ein zweiter Tab kann auch etwas angehängt haben. Was nicht mehr in den Speicher passte, gibt es nur hier
  fresh() { this.offen = [...this.read('offen', []), ...this.offen.filter(o => o.nurHier)] }
  async flush() {
    this.fresh();
    while (this.offen.length) {
      const o = this.offen[0], where = `/rest/v1/entries?col=eq.${o.col}&id=eq.${encodeURIComponent(o.id)}`; let done = false;
      for (let i = 0; i < 6 && !done; i++) {
        const [row] = await this.call(where + '&select=col,id,rev,doc'), was = row?.doc ? JSON.parse(row.doc) : null;
        // Am Computer inzwischen gelöscht: eine neue Idee kommt trotzdem an, ein Haken an einem gelöschten Post nicht mehr
        if (!was && !o.neu) { if (row) this.take(row); done = true; break }
        const doc = was ? Merge.apply(was, o.c).doc : o.c.set, text = JSON.stringify(doc);
        if (!row) { await this.call('/rest/v1/entries', { method: 'POST', body: [{ col: o.col, id: o.id, doc: text, device: 'Handy' }], headers: { Prefer: 'resolution=ignore-duplicates' } }); this.take({ ...o, doc: text }); done = true }
        else if ((await this.call(`${where}&rev=eq.${row.rev}&select=rev`, { method: 'PATCH', body: { doc: text, device: 'Handy' }, headers: { Prefer: 'return=representation' } })).length) { this.take({ ...row, doc: text }); done = true }
      }
      if (!done) throw this.fail('offline'); this.fresh(); this.offen = this.offen.filter(x => x.k !== o.k); this.keep('stand'); this.keep('offen'); this.on();
    }
  }
  // Nie zweimal gleichzeitig. Kommt währenddessen etwas dazu, folgt eine zweite Runde, auch nach einem Fehler: Das Internet kann gerade zurück sein
  sync() {
    if (this.running) { this.again = true; return this.running }
    return this.running = (async () => { do { this.again = false; try { let bad; try { await this.flush() } catch (e) { bad = e } await this.pull(); if (bad) throw bad; this.problem = ''; this.last = Date.now() } catch (e) { this.problem = e.code || 'refused' } } while (this.again) })().finally(() => { this.running = null; this.on() });
  }
};
