// Konto und Abgleich: einrichten, anmelden, Stand anzeigen und fragen, wenn zwei Geräte dasselbe geändert haben.
// Die Arbeit macht der Server (src/sync.js). Hier kommen nie Ausweise oder Schlüssel an, nur der Stand.
window.KONTO = (() => {
  // sure: wann „Abmelden“ zum ersten Mal gedrückt wurde. Steht nicht am Knopf, weil die Seite zwischendurch neu gezeichnet werden kann
  let k = null, sure = 0, asked = 0, openSheet = '', draft = {};
  const api = (p, body) => LOCAL.api('konto' + p, body ? { method: 'POST', body: JSON.stringify(body) } : {});
  const n = (x, one, many) => `${x} ${x === 1 ? one : many}`;
  const ago = t => { const s = (Date.now() - t) / 1000; return s < 90 ? 'gerade eben' : s < 5400 ? `vor ${Math.round(s / 60)} Minuten` : 'am ' + new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) };
  const WHY = {
    offline: 'Keine Verbindung. Entweder fehlt gerade das Internet, oder dein Supabase-Projekt ist pausiert. Du kannst normal weiterarbeiten, alles wird später nachgeholt.',
    paused: 'Dein Supabase-Projekt ist pausiert. Das passiert im kostenlosen Tarif nach einer Woche ohne Nutzung. Öffne es bei Supabase und klick auf „Resume project“.',
    unavailable: 'Supabase antwortet gerade nicht richtig. ContentOS versucht es von selbst weiter.', busy: 'Gerade sind zu viele Anfragen unterwegs. ContentOS versucht es gleich noch einmal.',
    signed_out: 'Deine Anmeldung ist abgelaufen. Melde dich neu an, deine Inhalte sind alle noch da.', wrong_login: 'E-Mail oder Passwort stimmt nicht.', unconfirmed: 'Diese E-Mail ist noch nicht bestätigt. Lösch den Nutzer bei Supabase und leg ihn mit „Auto Confirm User“ neu an.',
    bad_url: 'Diese Adresse passt nicht. Sie sieht so aus: https://abcdefgh.supabase.co', bad_key: 'Dieser Schlüssel passt nicht zu dem Projekt. Du brauchst den „Publishable key“.', secret_key: 'Das ist der geheime Schlüssel, der gehört nirgends hin. Nimm den „Publishable key“.',
    weak_password: 'Das neue Passwort ist zu einfach. Nimm mindestens zehn Zeichen, am besten mehrere Wörter.', same_password: 'Das ist dein bisheriges Passwort. Such dir ein neues aus.',
    no_schema: 'Die Anmeldung klappt, aber in der Datenbank fehlt noch die Einrichtung. Mach Schritt 2 der Anleitung, dann versuch es noch einmal.', refused: 'Supabase hat die Anfrage abgelehnt. Spiel die Einrichtung (Schritt 2 der Anleitung) noch einmal ein.'
  };
  const asking = () => Date.now() - sure < 10000;
  const why = c => WHY[String(c || '').replace('konto_', '')] || 'Das hat nicht geklappt. Versuch es noch einmal.';

  /* ---- Stand ---- */
  const on = () => !!k && k.state !== 'aus';
  // Kurz für die Leiste: Art, Text
  function brief() {
    if (k.state === 'anmelden') return ['warn', 'Neu anmelden']; if (k.state === 'bereit') return ['warn', 'Abgleich starten'];
    if (k.conflicts) return ['warn', n(k.conflicts, 'Frage zum Abgleich', 'Fragen zum Abgleich')]; if (k.state === 'fehler') return ['warn', 'Abgleich gestört'];
    if (k.state === 'wartet') return ['wait', k.problem === 'paused' ? 'Supabase ist pausiert' : 'Wartet auf Verbindung']; return k.state === 'laeuft' ? ['run', 'Wird abgeglichen'] : ['ok', 'Abgeglichen'];
  }
  const ICON = { ok: 'M7 18a4.5 4.5 0 0 1-.5-8.97A6 6 0 0 1 18 10.5a3.8 3.8 0 0 1-.5 7.5zM9 13.5l2.2 2 3.8-4', run: 'M7 18a4.5 4.5 0 0 1-.5-8.97A6 6 0 0 1 18 10.5a3.8 3.8 0 0 1-.5 7.5zM12 15.5v-5M10 12l2-2 2 2', wait: 'M7 18a4.5 4.5 0 0 1-.5-8.97A6 6 0 0 1 18 10.5a3.8 3.8 0 0 1-.5 7.5zM4 4l16 16', warn: 'M12 4l9 16H3zM12 10v4M12 17v.1' };
  function chip() {
    let b = $('#kontobtn'); if (!on()) return b?.remove(); const [kind, text] = brief();
    if (!b) { b = document.createElement('button'); b.id = 'kontobtn'; b.dataset.a = 'konto'; $('#side').append(b) }
    if (b.dataset.t !== kind + text) { b.dataset.t = kind + text; b.className = kind; b.innerHTML = icon(ICON[kind], 18) + `<span>${esc(text)}</span>`; b.setAttribute('aria-label', 'Konto: ' + text) }
  }
  function got(s) {
    const old = k; k = s; chip(); const box = $('#kontop'); if (box) box.outerHTML = panel(); setDots();
    if (s.conflicts > (old?.conflicts || 0) && !$('dialog[open]')) toast(s.conflicts === 1 ? 'Dasselbe wurde auf zwei Geräten geändert.' : 'Einiges wurde auf zwei Geräten geändert.', 'Ansehen', disputes);
    if (openSheet === 'first' && s.state === 'aktuell' && DG.open) { DG.close(); toast('Fertig. Ab jetzt gleicht sich alles von selbst ab.') }
  }
  const load = async () => { try { got(await api('')) } catch {} };
  // Zurück am Fenster oder wieder online: gleich nachsehen statt auf den nächsten Takt zu warten
  const now = () => { if (on() && !['bereit', 'anmelden'].includes(k.state) && Date.now() - asked > 8000) { asked = Date.now(); api('/jetzt', {}).then(got, () => {}) } };
  addEventListener('focus', now); addEventListener('online', now);

  /* ---- Einstellungen ---- */
  function panel() {
    const h = '<section class="panel" id="kontop"><h2>Konto und Geräte</h2>'; if (!k) return h + '<p>Lade …</p></section>';
    if (!on()) return h + `<p class="small sub">Sieh dieselben Projekte, Posts und Schnitte auf all deinen Computern. Freiwillig: ohne Konto läuft alles wie bisher. Du brauchst ein eigenes, kostenloses Supabase-Projekt, dort liegen die Daten.</p><div class="row"><button class="pri" data-a="ksetup">Einrichten</button><button data-a="klogin">Ich habe schon ein Konto</button></div></section>`;
    const [kind, text] = brief();
    return h + `<p><b>${esc(text)}</b>${k.last && kind !== 'run' ? `, zuletzt ${ago(k.last)}` : ''}</p><p class="small sub">Angemeldet als ${esc(k.email)}</p>${k.problem ? `<p class="note" role="alert">${esc(why(k.problem))}</p>` : ''}
      ${k.stuck ? `<p class="note" role="alert">${n(k.stuck, 'Eintrag lässt', 'Einträge lassen')} sich nicht abgleichen, meist weil etwas zu groß oder eine Datei beschädigt ist. Hier ist alles noch da.</p>` : ''}
      <div class="row">${k.conflicts ? `<button class="pri" data-a="kstreit">${n(k.conflicts, 'Frage', 'Fragen')} beantworten</button>` : k.state === 'anmelden' ? '<button class="pri" data-a="klogin">Neu anmelden</button>' : k.state === 'bereit' ? '<button class="pri" data-a="konto">Abgleich starten</button>' : '<button data-a="kjetzt">Jetzt abgleichen</button>'}<button data-a="kcode">Weiteres Gerät verbinden</button>${k.state === 'anmelden' ? '' : '<button data-a="ksicher">Passwort und Sicherheit</button>'}<button data-a="kaus">${asking() ? 'Wirklich? Deine Inhalte bleiben hier' : 'Abmelden'}</button></div>
      <p class="small sub">Videos und Aufnahmen bleiben auf dem Gerät, auf dem sie liegen. Den Schnitt siehst du überall, das Video wählst du dort noch einmal aus.</p></section>`;
  }

  /* ---- Einrichten und anmelden ---- */
  const show = (name, title, body) => { DG._r = true; sheet(title, body); openSheet = name };
  const link = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
  function setup() {
    show('setup', 'Geräte verbinden', `<p class="lead">Einmal einrichten, etwa zehn Minuten. Danach meldest du dich auf jedem weiteren Gerät nur noch an.</p><ol class="howto">
      <li><h2>Projekt bei Supabase anlegen</h2><p>Melde dich bei ${link('https://supabase.com/dashboard', 'supabase.com')} an und klick auf „New project“. Als Region passt Frankfurt. Der kostenlose Tarif reicht.</p></li>
      <li><h2>Datenbank einrichten</h2><p>Kopier die Einrichtung, öffne bei Supabase links den „SQL Editor“, füg sie ein und klick auf „Run“. Sie legt die Tabellen an und sorgt dafür, dass nur du deine Einträge siehst.</p><button data-a="ksql">Einrichtung kopieren</button></li>
      <li><h2>Dich als Nutzer anlegen</h2><p>Unter „Authentication“, „Users“ auf „Add user“ und „Create new user“. Gib E-Mail und ein langes Passwort ein und lass „Auto Confirm User“ an.</p><p>Danach unter „Authentication“, „Sign In / Providers“ den Schalter „Allow new users to sign up“ ausschalten. Dann kann sich dort niemand sonst anmelden.</p></li>
      <li><h2>Hier anmelden</h2><p>Adresse und Schlüssel stehen bei Supabase oben unter „Connect“ oder in den Einstellungen unter „API Keys“. Nimm den „Publishable key“, nie den geheimen.</p><button class="pri" data-a="klogin">Weiter zur Anmeldung</button></li></ol>`);
  }
  function login() {
    const again = k?.state === 'anmelden', d = { url: again ? k.url : '', email: again ? k.email : '', ...draft };
    show('login', again ? 'Neu anmelden' : 'Anmelden', `<form data-konto="login" class="stack">
      <label class="f">Verbindungscode oder Project URL<input id="ko-url" name="url" required autocomplete="off" spellcheck="false" value="${esc(d.url)}" placeholder="https://….supabase.co"></label><p class="small sub">Den Verbindungscode findest du auf deinem anderen Gerät in den Einstellungen unter „Weiteres Gerät verbinden“.</p>
      <label class="f" id="ko-kf">Publishable key<input id="ko-key" name="key" required autocomplete="off" spellcheck="false" value="${esc(d.key || '')}" placeholder="sb_publishable_…"></label>
      <label class="f">E-Mail<input id="ko-mail" name="email" type="email" required autocomplete="username" value="${esc(d.email)}"></label><label class="f">Passwort<input id="ko-pw" name="password" type="password" required autocomplete="current-password"></label>
      <p id="ko-msg" class="note" role="alert" hidden></p><button class="pri big">Anmelden</button></form><p class="small sub">Noch nichts eingerichtet? <button class="linkbtn t" data-a="ksetup">Zur Anleitung</button></p>`);
  }
  // Verbindungscode: enthält nur Adresse, öffentlichen Schlüssel und E-Mail. Das Passwort gehört nicht hinein
  function unpack(t) { const m = String(t).trim().match(/^contentos-([\w-]+)$/); if (!m) return null; try { const [url, key, email] = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))); return { url, key, email } } catch { return null } }
  document.addEventListener('input', e => { const t = e.target; if (t.id !== 'ko-url') return; const c = unpack(t.value); if (c) { t.value = c.url; $('#ko-key').value = c.key; $('#ko-mail').value = c.email; $('#ko-pw').focus() } });
  document.addEventListener('submit', async e => {
    const f = e.target; if (f.dataset.konto !== 'login') return; const b = $('button.pri', f), m = $('#ko-msg'); if (b.disabled) return;
    b.disabled = true; b.textContent = 'Melde an …'; m.hidden = true;
    try { const s = await api('/anmelden', { url: f.elements.url.value, key: f.elements.key.value, email: f.elements.email.value, password: f.elements.password.value }); got(s); if (s.state === 'bereit') first(); else { DG.close(); toast('Angemeldet. Dein Abgleich läuft wieder.') } }
    catch (x) { m.textContent = why(x?.code); m.hidden = false; b.disabled = false; b.textContent = 'Anmelden' }
  });
  function safety() {
    show('sicher', 'Passwort und Sicherheit', `<section class="stack"><h2>Gerät verloren?</h2><p>Melde alle anderen Geräte ab. Sie bekommen dann spätestens nach einer Stunde nichts Neues mehr. Was schon darauf liegt, bleibt dort.</p><button data-a="kandere">Andere Geräte abmelden</button></section>
      <form data-konto="passwort" class="stack"><h2>Passwort ändern</h2><p>Danach meldest du dich auf deinen anderen Geräten einmal neu an.</p><input type="email" autocomplete="username" value="${esc(k.email)}" hidden>
      <label class="f">Bisheriges Passwort<input name="old" type="password" required autocomplete="current-password"></label><label class="f">Neues Passwort, mindestens zehn Zeichen<input name="next" type="password" required minlength="10" autocomplete="new-password"></label><p id="ko-pm" class="note" role="alert" hidden></p><button class="pri big">Passwort ändern</button></form>`);
  }
  document.addEventListener('submit', async e => {
    const f = e.target; if (f.dataset.konto !== 'passwort') return; const b = $('button.pri', f), m = $('#ko-pm'); if (b.disabled) return; b.disabled = true; m.hidden = true;
    try { got(await api('/passwort', { old: f.elements.old.value, next: f.elements.next.value })); DG.close(); toast('Neues Passwort gilt. Die anderen Geräte sind abgemeldet.') }
    catch (x) { m.textContent = x?.code === 'konto_wrong_login' ? 'Das bisherige Passwort stimmt nicht.' : why(x?.code); m.hidden = false; b.disabled = false }
  });
  const amount = c => `${n(c.projects, 'Projekt', 'Projekte')}, ${n(c.posts, 'Post', 'Posts')}`;
  function first() {
    const f = k.first || {}, here = f.mine || { projects: 0, posts: 0 }, there = f.there;
    show('first', 'Abgleich starten', `${f.other ? `<p class="note" role="alert">Die Inhalte auf diesem Computer gehören bisher zu ${esc(f.other)}. Wenn du startest, kommen sie auch in das Konto ${esc(k.email)}.</p>` : ''}
      <div class="kduo"><div><h2>Auf diesem Computer</h2><p>${amount(here)}</p></div><div><h2>Im Konto</h2><p>${there ? there.posts + there.projects ? amount(there) : 'noch leer' : 'gerade nicht lesbar'}</p></div></div>
      <p>${here.posts + here.projects && there?.posts + there?.projects ? 'Beides wird zusammengeführt, es geht nichts verloren. Weichen zwei Fassungen voneinander ab, fragt ContentOS dich.' : here.posts + here.projects ? 'Deine Inhalte werden in dein Konto kopiert und bleiben auch hier.' : 'Deine Inhalte werden hierher kopiert.'} ${here.posts + here.projects ? 'Vorher legt ContentOS eine Sicherung an.' : ''}</p>
      <div class="row"><button class="pri big" data-a="kstart">Starten</button><button class="big" data-a="kaus">Abmelden</button></div>`);
  }

  /* ---- Zwei Fassungen: der Mensch entscheidet ---- */
  const NAME = { title: 'Titel', name: 'Name', hook: 'Erster Satz', beats: 'Skript', caption: 'Text', caps: 'Texte pro Kanal', tags: 'Hashtags', date: 'Datum', time: 'Uhrzeit', status: 'Status', edit: 'Schnitt', cutv: 'Fassungen', anf: 'Anfänge', subs: 'Übersetzungen', shots: 'Aufnahmeliste', metrics: 'Zahlen', learn: 'Erkenntnisse', channels: 'Kanäle', pillars: 'Themen', days: 'Tage', goal: 'Posts pro Woche', audience: 'Zielgruppe', tone: 'Ton', series: 'Serien', events: 'Anlässe', noDays: 'Feiertage', flow: 'Arbeitsschritte', main: 'Hauptfarbe', accent: 'Akzentfarbe', font: 'Schrift', logo: 'Logo', format: 'Format', pillar: 'Thema', cover: 'Titelbild', followers: 'Follower', off: 'Ausgeblendete Bereiche', posted: 'Schon gepostet' };
  function text(f, v, d) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return '(leer)';
    if (f === 'edit') { const on = (v.segs || []).filter(s => s.on).reduce((a, s) => a + s.b - s.a, 0); return `${secs(on / (v.E?.speed || 1))}, ${n((v.ov || []).length, 'Grafik', 'Grafiken')}, ${n((v.words || []).length, 'Wort', 'Wörter')} erkannt` }
    if (f === 'date') return fmtD(day(v), { weekday: 'long', day: 'numeric', month: 'long' }); if (f === 'status') return stN(v, S.projects[d.project]);
    if (f === 'days') return v.map(x => fmtD(add(monday(new Date), (x + 6) % 7), { weekday: 'long' })).join(', '); if (f === 'channels') return v.map(c => CH[c]?.n || c.n || c).join(', ');
    if (f === 'beats') return v.map(b => `${b.k}: ${b.x || '…'}`).join('\n\n'); if (f === 'shots' || f === 'learn') return v.map(x => '• ' + x.t).join('\n'); if (f === 'logo') return 'ein Bild';
    if (Array.isArray(v)) return v.map(x => typeof x === 'object' ? x?.n || x?.name || x?.[1] || JSON.stringify(x) : x).join(', ');
    if (typeof v === 'object') return Object.entries(v).map(([a, b]) => `${CH[a]?.n || a}: ${typeof b === 'object' && b ? Object.values(b).join(', ') : b === true ? 'ja' : b}`).join('\n'); return String(v);
  }
  // Unerwartete Inhalte dürfen die Frage nicht verhindern
  const safe = (f, v, d) => { try { return text(f, v, d) } catch { return JSON.stringify(v) } };
  let list = [];
  async function disputes() {
    try { list = await api('/streit') } catch { return oops('Das ließ sich gerade nicht laden. Versuch es noch einmal.') }
    if (!list.length) { if (openSheet === 'streit' && DG.open) { DG.close(); toast('Alles geklärt.') } else status(); return }
    const all = list.reduce((a, c) => a + c.fields.length, 0), KIND = { projects: 'Projekt', posts: 'Post', stats: 'Zahlen', formats: 'Format', inspo: 'Beispiel', config: 'Einstellungen' };
    show('streit', 'Welche Fassung gilt?', `<p class="lead">Das wurde auf zwei Geräten geändert, bevor sie sich abgleichen konnten. Such dir jeweils eine Fassung aus. Die andere liegt danach 30 Tage im Papierkorb.</p>
      ${all > 3 ? `<div class="row"><button data-a="kalle" data-id="hier">Überall die von diesem Gerät</button><button data-a="kalle" data-id="dort">Überall die vom anderen Gerät</button></div>` : ''}
      ${list.map((c, i) => `<section class="kstreit"><h2>${esc(c.title || KIND[c.col])}</h2>${c.fields.map(f => `<div><h3>${esc(NAME[f.field] || 'Weitere Angaben')}</h3><div class="kduo">${[['hier', 'Dieses Gerät', f.here], ['dort', c.by ? 'Anderes Gerät: ' + c.by : 'Anderes Gerät', f.there]].map(([w, t, v]) => `<div><p class="small sub">${esc(t)}</p><p class="kv">${esc(safe(f.field, v, c))}</p><button data-a="kwahl" data-id="${i}|${esc(f.field)}|${w}">Diese nehmen</button></div>`).join('')}</div></div>`).join('')}</section>`).join('')}`);
  }
  async function choose(c, field, choice) { try { got(await api('/streit', { col: c.col, id: c.id, rev: c.rev, field, choice })); return true } catch (x) { if (x?.code === 'changed') toast('Inzwischen kam eine neuere Fassung an. Sieh sie dir kurz an.'); else oops(why(x?.code)); return false } }

  const status = () => { if (!k) return; if (k.state === 'bereit') return first(); if (k.state === 'anmelden') return login(); if (k.conflicts) return disputes(); goSet('konto') };
  const lock = (b, t) => { b.disabled = true; if (t) b.textContent = t };
  Object.assign(LOCAL.actions, {
    konto: async () => { await load(); if (!on()) return login(); status() }, ksetup: setup, klogin: login, kstreit: disputes,
    ksql: async (_, b) => { try { await navigator.clipboard.writeText((await api('/einrichtung')).sql); b.textContent = 'Kopiert. Jetzt bei Supabase einfügen' } catch { oops('Kopieren ging nicht. Die Datei liegt im ContentOS-Ordner unter supabase/schema.sql.') } },
    kstart: async (_, b) => { lock(b, 'Gleiche ab …'); try { got(await api('/beginnen', {})); if (k.state !== 'aktuell') { DG.close(); oops(why(k.problem)) } } catch (x) { b.disabled = false; b.textContent = 'Starten'; oops(why(x?.code)) } },
    kjetzt: async (_, b) => { lock(b, 'Gleiche ab …'); try { got(await api('/jetzt', {})); if (k.state === 'aktuell') toast('Alles auf dem neuesten Stand.') } catch (x) { load(); oops(why(x?.code)) } },
    kaus: async (_, b) => { if (k.state !== 'bereit' && !asking()) { sure = Date.now(); b.textContent = 'Wirklich? Deine Inhalte bleiben hier'; return } sure = 0; lock(b); try { got(await api('/abmelden', {})); if (DG.open) DG.close(); toast('Abgemeldet. Deine Inhalte liegen weiter auf diesem Computer.') } catch (x) { b.disabled = false; oops(why(x?.code)) } },
    kcode: async () => {
      const [{ code }, { url }] = await Promise.all([api('/code').catch(() => ({})), api('/handy').catch(() => ({}))]); if (!code) return oops(why());
      const phone = url ? `<section class="stack"><h2>Handy</h2><p>Scann das Bild mit der Kamera, öffne die Seite und gib dein Passwort ein. Du siehst deinen Plan, hältst Ideen fest und kopierst fertige Texte.</p>${QR.svg(url + '#' + code, 'QR-Bild mit dem Verbindungscode für dein Handy')}</section>` : '';
      show('code', 'Weiteres Gerät verbinden', `${phone}<section class="stack"><h2>Computer</h2><p>Öffne ContentOS dort und wähl „Mit Konto anmelden“. Beim ersten Start steht es unten, später in den Einstellungen. Füg diesen Code ein und gib dein Passwort ein.</p><div class="cmdbox"><code>${esc(code)}</code><button data-a="lcmd" data-id="${esc(code)}">Kopieren</button></div></section><p class="small sub">Der Code enthält Adresse, öffentlichen Schlüssel und deine E-Mail, aber kein Passwort.</p>`)
    },
    ksicher: safety, kandere: async (_, b) => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Wirklich alle anderen abmelden?'; return } lock(b); try { got(await api('/andere', {})); b.textContent = 'Erledigt' } catch (x) { delete b.dataset.sure; b.disabled = false; b.textContent = 'Andere Geräte abmelden'; oops(why(x?.code)) } },
    kwahl: async (id, b) => { const [i, field, choice] = id.split('|'); lock(b); await choose(list[+i], field, choice); disputes() },
    kalle: async (choice, b) => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Wirklich überall?'; return } $$('button', DG).forEach(x => lock(x)); for (const c of list) if (!await choose(c, null, choice)) break; disputes() }
  });
  DG.addEventListener('close', () => { openSheet = '' });
  load();
  const alarm = () => on() && brief()[0] === 'warn';
  return { got, load, panel, on, alarm, pictures: () => { logos.clear(); if (quiet()) render() } };
})();
