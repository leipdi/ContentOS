// Oberfläche der Handyseite: Plan ansehen, Ideen festhalten, Texte kopieren, Gepostetes abhaken. Schneiden und Schreiben bleiben am Computer.
const $ = q => document.querySelector(q), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const p2 = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const WHY = { offline: 'Keine Verbindung. Du siehst den letzten Stand, Neues wird später übertragen.', pause: 'Dein Supabase-Projekt ist pausiert. Öffne es bei Supabase und klick auf „Resume project“.', login: 'E-Mail oder Passwort stimmt nicht.', key: 'Der Schlüssel passt nicht zu diesem Projekt.', signed_out: 'Bitte melde dich neu an.', refused: 'Supabase hat die Anfrage abgelehnt.' };
// Am Handy öffnen diese Adressen die App, wenn sie installiert ist
const OPEN = { instagram: 'https://www.instagram.com/', tiktok: 'https://www.tiktok.com/', youtube: 'https://m.youtube.com/', facebook: 'https://www.facebook.com/', threads: 'https://www.threads.net/', linkedin: 'https://www.linkedin.com/feed/', x: 'https://x.com/compose/post', pinterest: 'https://www.pinterest.com/' };
let view = 'heute', open = null, from = Handy.code(location.hash), draft = '';
const H = new Handy({ on: () => { if (!busy()) draw(); else head() } });
// Der Code aus dem QR-Bild soll nicht im Verlauf stehen bleiben
if (location.hash) history.replaceState(null, '', location.pathname);
const busy = () => /TEXTAREA|INPUT|SELECT/.test(document.activeElement?.tagName || '') && document.activeElement.type !== 'checkbox';

const posts = () => { const P = new Set(H.all('projects').map(p => p.id)); return H.all('posts').filter(p => P.has(p.project)) };
const project = id => H.get('projects', id), step = p => (project(p.project)?.flow || ST).find(s => s[0] === p.status)?.[1] || ST.find(s => s[0] === p.status)?.[1] || 'Idee';
const channel = c => CATALOG[c]?.[0] || (H.get('config', 'main')?.channels || []).find(x => x.id === c)?.n || c;
const caption = (p, c) => { const o = p.caps?.[c], t = o?.text || p.caption || ''; return [t, o?.text && /#\w/.test(o.text) ? '' : p.tags].filter(Boolean).join('\n\n') };
// YouTube hat ein eigenes Feld für den Titel
const title = (p, c) => c === 'youtube' ? p.caps?.[c]?.title || p.title || '' : '';
const when = s => { const a = Math.round((day(s) - day(iso(new Date))) / 864e5); return a === 0 ? 'Heute' : a === 1 ? 'Morgen' : a === -1 ? 'Gestern' : day(s).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) };
const icon = (d, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`, WARN = 'M12 4l9 16H3zM12 10v4M12 17v.1', BACK = 'M15 5l-7 7 7 7';
const late = p => !!p.date && p.status !== 'live' && p.date < iso(new Date), lateTag = p => late(p) ? `<span class="late">${icon(WARN, 15)}Überfällig</span>` : '';

/* ---- Farben des Projekts, gleiche Regeln wie am Computer (look in core.js, stageCol in views.js) ---- */
const light = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((x, y) => y - x); return (x + .05) / (y + .05) }, on = c => contrast(c, '#ffffff') >= contrast(c, '#15171c') ? '#ffffff' : '#15171c';
function colors(p) {
  const good = c => /^#[0-9a-f]{6}$/i.test(c || ''); if (!p || p.colors === 'none' || !good(p.main)) return { '--sb': '#1a1d23', '--sa': '#ffffff', '--so': '#15171c' };
  const dark = on(p.main) === '#ffffff', a = dark && good(p.accent) && contrast(p.accent, p.main) >= 3 ? p.accent : '#ffffff'; return { '--sb': dark ? p.main : `color-mix(in srgb,${p.main} 38%,#0b0c10)`, '--sa': a, '--so': on(a) };
}
// Farben setzt das Skript nach dem Zeichnen. Stile im HTML verbietet die Schutzregel der Seite
const paint = () => document.querySelectorAll('[data-farbe]').forEach(e => { for (const [k, v] of Object.entries(colors(project(e.dataset.farbe)))) e.style.setProperty(k, v) });
const mini = p => { const w = String(p.cover || p.hook || p.title || '').trim().split(/\s+/); return `<span class="mini" data-farbe="${esc(p.project)}" aria-hidden="true"><span>${esc(w.slice(0, -1).join(' '))} <i>${esc(w.at(-1))}</i></span></span>` };
const logos = p => { const c = p.channels || [], n = c.length > 3 ? 2 : 3; return c.length ? `<span class="kan">${c.slice(0, n).map(x => logo(x, 17)).join('')}${c.length > n ? `<small>+${c.length - n}</small>` : ''}<span class="sr">${esc(c.map(channel).join(', '))}</span></span>` : '' };
const row = p => `<button class="row" data-a="open" data-id="${esc(p.id)}">${mini(p)}<span class="was"><b>${esc(p.title || 'Ohne Titel')}</b><small>${esc([project(p.project)?.name, p.date ? p.time : '', step(p)].filter(Boolean).join(' · '))}</small>${late(p) ? `<small>${lateTag(p)} seit ${esc(day(p.date).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }))}</small>` : ''}${logos(p)}</span></button>`;
// Der nächste Post groß in der Projektfarbe, mit dem Weg bis zum Posten
const stage = p => {
  const F = (project(p.project)?.flow || ST).filter(s => s[0] !== 'idee'), at = F.findIndex(s => s[0] === p.status), t = [when(p.date), p.time].filter(Boolean).join(', ');
  return `<section class="stage" data-farbe="${esc(p.project)}" aria-label="Als Nächstes"><p>${late(p) ? `${lateTag(p)} ${esc(t)}` : esc('Als Nächstes, ' + t.replace(/^(Heute|Morgen)/, x => x.toLowerCase()))}</p><h2>${esc(p.title || 'Ohne Titel')}</h2><div class="weg" aria-hidden="true">${F.map((_, i) => `<i${i <= at ? ' class="da"' : ''}></i>`).join('')}</div><p>${esc([step(p), project(p.project)?.name].filter(Boolean).join(' · '))}</p><button data-a="open" data-id="${esc(p.id)}">${p.status === 'bereit' ? 'Zum Posten' : 'Ansehen'}</button></section>`;
};

const V = {
  login() { const d = from || { url: H.konto?.url, key: H.konto?.key, email: H.konto?.email }; return `<h1>ContentOS am Handy</h1><p>${from ? `Gib nur noch dein Passwort ein. Es geht an ${esc(new URL(from.url).host)}, das muss dein eigenes Supabase-Projekt sein.` : 'Öffne ContentOS am Computer, dort unter Einstellungen „Weiteres Gerät verbinden“. Scann das QR-Bild oder füg den Code ein.'}</p><form id="login">
    <label ${from ? 'hidden' : ''}>Verbindungscode<input id="code" autocomplete="off" autocapitalize="off" spellcheck="false" ${from || H.konto ? '' : 'required'}></label><label>E-Mail<input id="mail" type="email" autocomplete="username" required value="${esc(d.email || '')}"></label><label>Passwort<input id="pw" type="password" autocomplete="current-password" required></label><p id="msg" role="alert"></p><button class="pri">Anmelden</button></form>` },
  heute() {
    const t = iso(new Date), L = posts().filter(p => p.date && p.status !== 'live').sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))), first = L.find(p => p.date >= t) || L[0], R = L.filter(p => p !== first), old = R.filter(late), next = R.filter(p => p.date >= t).slice(0, 30), days = [...new Set(next.map(p => p.date))];
    return `<h1>${esc(new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }))}</h1>${first ? stage(first) : ''}${old.length ? `<section><h2>Noch offen</h2>${old.map(row).join('')}</section>` : ''}${days.map(d => `<section><h2>${esc(when(d))}</h2>${next.filter(p => p.date === d).map(row).join('')}</section>`).join('')}${L.length ? '' : '<p class="leer">Nichts eingeplant. Halte unter „Ideen“ fest, was dir einfällt.</p>'}`;
  },
  ideen() {
    const P = H.all('projects').sort((a, b) => (a.order ?? 9) - (b.order ?? 9)), L = posts().filter(p => p.status === 'idee' && !p.date).sort((a, b) => (b.created || 0) - (a.created || 0)), last = localStorage.getItem('handy.projekt');
    return `<h1>Ideen</h1>${P.length ? `<form id="idee"><label class="sr" for="text">Neue Idee</label><textarea id="text" rows="3" placeholder="Einfach drauflos. Ordnen kannst du später am Computer.">${esc(draft)}</textarea><div class="zeile">${P.length > 1 ? `<select id="proj" aria-label="Projekt">${P.map(p => `<option value="${esc(p.id)}"${p.id === last ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select>` : ''}<button class="pri">Merken</button></div></form>` : '<p class="leer">Leg zuerst am Computer ein Projekt an.</p>'}<section>${L.slice(0, 100).map(row).join('')}</section>`;
  },
  home() { return `<button data-a="view" data-id="heute" class="back">${icon(BACK, 18)}Zurück</button><h1>Auf den Startbildschirm</h1><ol><li>Kopier hier den Verbindungscode. Dein Passwort ist nicht dabei.</li><li>Öffne das Menü des Browsers. Auf dem iPhone ist das „Teilen“, dann „Zum Home-Bildschirm“.</li><li>Öffne ContentOS vom Startbildschirm. Fragt es nach der Anmeldung, füg den Code ein und gib dein Passwort ein.</li></ol><button class="pri" data-a="code">Code kopieren</button><p class="leise">Lohnt sich auf dem iPhone: Safari vergisst die Anmeldung sonst, wenn du ContentOS eine Woche nicht öffnest.</p>` },
  post() {
    const p = H.get('posts', open); if (!p) return `<button data-a="back" class="back">${icon(BACK, 18)}Zurück</button><p class="leer">Diesen Post gibt es nicht mehr.</p>`; const cs = p.channels || [];
    return `<button data-a="back" class="back">${icon(BACK, 18)}Zurück</button><h1>${esc(p.title || 'Ohne Titel')}</h1><p class="leise">${esc([project(p.project)?.name, p.date ? when(p.date) + (p.time ? ', ' + p.time : '') : 'ohne Datum', step(p)].filter(Boolean).join(' · '))}</p>${late(p) ? `<p>${lateTag(p)}</p>` : ''}
      ${(p.beats || []).some(b => b.x) ? `<section><h2>Skript</h2>${p.beats.filter(b => b.x).map(b => `<h3>${esc(b.k)}</h3><p class="text">${esc(b.x)}</p>`).join('')}</section>` : p.hook ? `<section><h2>Erster Satz</h2><p class="text">${esc(p.hook)}</p></section>` : ''}
      <section><h2>Posten</h2>${cs.length ? cs.map(c => `<div class="karte"><h3 class="chn">${logo(c, 20)}${esc(channel(c))}</h3>${title(p, c) ? `<p class="text"><b>${esc(title(p, c))}</b></p>` : ''}<p class="text">${esc(caption(p, c) || 'Noch kein Text.')}</p><div class="zeile">${title(p, c) ? `<button data-a="copytitle" data-id="${esc(c)}">Titel kopieren</button>` : ''}<button class="pri" data-a="copy" data-id="${esc(c)}"${caption(p, c) ? '' : ' disabled'}>Text kopieren</button>${OPEN[c] ? `<a class="btn" href="${OPEN[c]}" target="_blank" rel="noopener">Öffnen</a>` : ''}<label class="haken"><input type="checkbox" data-post="${esc(c)}"${p.posted?.[c] ?? p.status === 'live' ? ' checked' : ''}>Gepostet</label></div></div>`).join('') : '<p class="leise">Am Computer ist noch kein Kanal ausgewählt.</p>'}</section>`;
  }
};
function head() { const n = H.offen.length, t = !H.konto ? '' : H.problem ? WHY[H.problem] || WHY.refused : n ? 'Wird übertragen …' : ''; $('#info').hidden = !t; $('#info').classList.toggle('bad', !!H.problem && H.problem !== 'offline'); $('#info').textContent = t + (H.problem && n ? ` ${n === 1 ? 'Eine Änderung wartet.' : n + ' Änderungen warten.'}` : '') }
function draw() {
  const inn = H.konto && H.problem !== 'signed_out'; head(); $('nav').hidden = !inn; $('#aus').hidden = !inn; $('#home').hidden = !inn || view === 'home' || matchMedia('(display-mode: standalone)').matches; $('main').innerHTML = V[inn ? (open ? 'post' : view) : 'login'](); paint();
  document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-current', b.dataset.id === view && !open ? 'page' : 'false'));
}
function toast(t, bad) { const e = $('#toast'); e.textContent = t; e.classList.toggle('bad', !!bad); e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { e.hidden = true }, 2600) }

async function copy(t, done) { try { await navigator.clipboard.writeText(t); toast(done) } catch { toast('Kopieren ging nicht. Versuch es noch einmal.', true) } }

const A = {
  view: id => { view = id; open = null; draw(); scrollTo(0, 0) }, open: id => { open = id; history.pushState({ open }, ''); draw(); scrollTo(0, 0) }, back: () => history.back(),
  copy: c => copy(caption(H.get('posts', open), c), `Text für ${channel(c)} kopiert`), copytitle: c => copy(title(H.get('posts', open), c), `Titel für ${channel(c)} kopiert`),
  home: () => { view = 'home'; open = null; draw(); scrollTo(0, 0) },
  code: () => copy(H.code(), 'Code kopiert'),
  aus: async (_, b) => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = H.offen.length ? 'Wirklich? Nicht Übertragenes geht verloren' : 'Wirklich abmelden?'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Abmelden' }, 5000); return } delete b.dataset.sure; b.textContent = 'Abmelden'; from = null; open = null; await H.logout(); H.problem = ''; draw() }
};
addEventListener('popstate', () => { open = history.state?.open || null; draw() });
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b.dataset.id, b) });
document.addEventListener('input', e => { if (e.target.id === 'text') draft = e.target.value });
document.addEventListener('change', e => {
  const c = e.target.dataset.post; if (e.target.id === 'proj') localStorage.setItem('handy.projekt', e.target.value); if (!c) return;
  const p = H.get('posts', open), posted = { ...(p.status === 'live' ? Object.fromEntries(p.channels.map(x => [x, true])) : {}), ...p.posted, [c]: e.target.checked }, all = p.channels.every(x => posted[x]), t = iso(new Date);
  // Aus Versehen angetippt: der Haken lässt sich wieder wegnehmen, dann ist der Post wieder bereit
  // Wie am Computer: sind alle Kanäle abgehakt, gilt der Post als gepostet
  H.change('posts', p.id, { ...p, posted, ...(all ? { status: 'live', ...(!p.date || p.date > t ? { date: t } : {}) } : p.status === 'live' ? { status: 'bereit' } : {}) }); if (all) toast('Geschafft, überall gepostet.');
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'idee') {
    const t = $('#text').value.trim(); if (!t) return; const P = H.all('projects').sort((a, b) => (a.order ?? 9) - (b.order ?? 9)), p = P.find(x => x.id === $('#proj')?.value) || P[0], long = t.includes('\n') || t.length > 120;
    const ok = H.change('posts', uid(), { project: p.id, title: t.split('\n')[0].slice(0, 120), status: 'idee', pillar: p.pillars?.[0]?.n || '', format: '', channels: [...(p.channels || [])], date: null, time: p.time || '18:00', hook: '', beats: long ? [{ k: 'Notiz', s: 20, h: '', x: t }] : [], shots: [], caption: '', tags: '', metrics: {}, created: Date.now() });
    draft = ''; document.activeElement?.blur(); draw(); toast(ok ? 'Idee gemerkt' : 'Gemerkt, aber der Speicher ist voll. Lass die Seite offen, bis alles übertragen ist.', !ok); return;
  }
  const d = from || Handy.code($('#code').value) || H.konto, m = $('#msg'); if (!d) { m.textContent = 'Dieser Code stimmt nicht. Kopier ihn noch einmal vom Computer.'; return }
  const b = $('#login button'); b.disabled = true; m.textContent = '';
  try { await H.login({ ...d, email: $('#mail').value.trim(), password: $('#pw').value }); from = null; H.problem = ''; document.activeElement?.blur(); draw(); H.sync() } catch (x) { m.textContent = WHY[x.code] || WHY.refused; b.disabled = false }
});
const look = () => { if (H.konto && H.problem !== 'signed_out' && !document.hidden) H.sync() };
addEventListener('online', look); document.addEventListener('visibilitychange', look); setInterval(look, 60000);
draw(); look();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
