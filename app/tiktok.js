// TikTok verbinden, Zahlen holen, ein fertiges Video als Entwurf schicken. Die Arbeit macht der Server (src/tiktok.js).
// Schlüssel und Ausweise kommen hier nie an. Veröffentlicht wird nichts: Der Entwurf wartet in der TikTok-App.
window.TIKTOK = (() => {
  const T = {}, busy = new Set(); let link = '', openSheet = false;
  const me = () => T[S.pid], pid = () => S.pid;
  const api = (p, body, id = pid()) => LOCAL.api(`tiktok${p}?project=${encodeURIComponent(id)}`, body ? { method: 'POST', body: JSON.stringify(body) } : {});
  const WHY = {
    no_app: 'Es fehlen noch die Schlüssel deiner TikTok-App.', bad_app: 'TikTok erkennt Client key und Client secret nicht an. Kopier beide noch einmal aus der Sandbox, nicht aus „Production“.',
    masked: 'Kopiert wurden nur Platzhalter, nicht der Schlüssel selbst. Blende ihn bei TikTok zuerst ein oder nimm den Knopf zum Kopieren daneben.', key_format: 'Der Client key ist unvollständig oder enthält Zeichen, die dort nicht hingehören. Kopier ihn noch einmal. An TikTok wurde noch nichts geschickt.', secret_format: 'Das Client secret ist unvollständig oder enthält Zeichen, die dort nicht hingehören. Kopier es noch einmal. An TikTok wurde noch nichts geschickt.', same_keys: 'In beiden Feldern steht dasselbe. Client key und Client secret sind zwei verschiedene Werte.',
    signed_out: 'Deine Anmeldung bei TikTok ist abgelaufen. Verbinde TikTok neu.', denied: 'Du hast die Anmeldung bei TikTok abgebrochen.', stale: 'Die Anmeldung hat zu lange gedauert. Versuch es noch einmal.', exchange: 'Die Anmeldung bei TikTok hat geklappt, aber TikTok gibt ContentOS danach keinen Zugang. An „Target users“ liegt das wahrscheinlich nicht.',
    login: 'TikTok hat die Anmeldung nicht abgeschlossen. Prüf in der Sandbox, ob das Konto unter „Target users“ steht, die Redirect URI genau stimmt und alle Änderungen mit „Apply changes“ übernommen sind.',
    scope: 'Dafür fehlt die Erlaubnis. Verbinde TikTok neu und lass dabei alle Schalter an.', offline: 'Keine Verbindung zu TikTok. Prüf dein Internet und versuch es noch einmal.', unavailable: 'TikTok antwortet gerade nicht richtig. Versuch es später noch einmal.', busy: 'Gerade waren es zu viele Anfragen. Warte eine Minute.',
    full: 'Bei TikTok warten schon fünf Entwürfe aus den letzten 24 Stunden, mehr erlaubt TikTok nicht. Veröffentliche einen davon oder warte bis morgen.', banned: 'TikTok lässt dieses Konto gerade nichts posten.', format: 'TikTok nimmt nur MP4, MOV und WebM.', too_large: 'Das Video ist zu groß. TikTok nimmt höchstens 4 GB.', empty: 'Das Video kam nicht vollständig an. Versuch es noch einmal.', upload: 'TikTok hat das Video nicht angenommen. Versuch es noch einmal.', refused: 'TikTok hat die Anfrage abgelehnt.'
  };
  // Bei Ablehnungen steht der Fehlertext von TikTok dabei, damit klar ist, woran es liegt
  const why = e => { const c = String(e?.code || '').replace('tiktok_', ''); return text(e, c) + (e?.said && ['bad_app', 'login', 'exchange', 'refused', 'scope', 'unavailable'].includes(c) ? ` TikTok meldet: „${e.said}“` : '') };
  const text = (e, c) => WHY[c] || (e?.code === 'offline' ? 'ContentOS läuft nicht mehr. Starte es neu.' : 'Das hat nicht geklappt. Versuch es noch einmal.');
  const FAIL = { duration_check_failed: 'Das Video ist zu lang oder zu kurz für TikTok.', frame_rate_check_failed: 'TikTok nimmt nur Videos mit 23 bis 60 Bildern pro Sekunde.', picture_size_check_failed: 'Die Bildgröße passt nicht zu TikTok.', file_format_check_failed: 'TikTok kann dieses Videoformat nicht lesen.' };
  const paint = () => { const b = $('#ttp'); if (b) { b.outerHTML = panel(); setDots() } else if (['zahlen', 'post'].includes(S.view) && quiet()) render() };
  const load = async (id = pid()) => { if (!id || busy.has('l' + id)) return; busy.add('l' + id); try { T[id] = await api('', null, id); if (id === pid()) paint() } catch {} finally { busy.delete('l' + id) } };
  const known = () => { if (!me()) load(); return me() };
  const ready = () => known()?.state === 'verbunden';

  // Im Browser war noch das andere TikTok-Konto angemeldet: Dann hängt dasselbe Konto an zwei Projekten. Das kann gewollt sein, deshalb nur ein Hinweis
  const twice = s => { const L = (s?.also || []).map(id => S.projects[id]?.name).filter(Boolean); return L.length ? `Dasselbe TikTok-Konto ist auch mit „${L.join('“, „')}“ verbunden. Gehört hierher ein anderes, melde dich im Browser auf tiktok.com zuerst um und verbinde dann neu.` : '' };

  /* ---- Einrichten ---- */
  function panel() {
    const s = known(), h = '<section class="panel" id="ttp"><h2 class="chn">' + logo('tiktok', 20) + 'TikTok</h2>'; if (!s) return h + '<p>Lade …</p></section>';
    const p = esc(P().name);
    if (s.state === 'verbunden') return h + `<p><b>Verbunden${s.name ? ` mit ${esc(s.name)}` : ''}</b></p><p class="small sub">Gilt für das Projekt „${p}“. ContentOS liest Zahlen und schickt Entwürfe. Gepostet wird nur von dir in der TikTok-App.</p>${twice(s) ? `<p class="note" role="alert">${esc(twice(s))}</p>` : ''}${s.numbers && s.drafts ? '' : `<p class="note" role="alert">${WHY.scope}</p>`}<div class="row"><button data-a="ttget">Zahlen holen</button><button data-a="ttconnect">Neu verbinden</button><button data-a="ttleave">Trennen</button></div></section>`;
    return h + `<p class="small sub">Zahlen direkt von TikTok holen und fertige Videos als Entwurf aufs Handy schicken. Freiwillig, gilt für das Projekt „${p}“.</p>${s.state === 'anmelden' ? `<p class="note" role="alert">${WHY.signed_out}</p>` : ''}<div class="row"><button class="pri" data-a="${s.state === 'aus' ? 'ttsetup' : 'ttconnect'}">${s.state === 'aus' ? 'Einrichten' : 'Bei TikTok anmelden'}</button>${s.state === 'aus' ? '' : '<button data-a="ttsetup">Anleitung und Schlüssel</button>'}</div></section>`;
  }
  const out = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`, copy = t => `<div class="cmdbox"><code>${esc(t)}</code><button data-a="lcmd" data-id="${esc(t)}">Kopieren</button></div>`;
  function setup() {
    sheet('TikTok einrichten', `<p class="lead">Einmal einrichten, etwa 20 Minuten. TikTok verlangt dafür eine eigene kleine App, sie kostet nichts und bleibt im Testmodus.</p><ol class="howto">
      <li><h2>App anlegen</h2><p>Melde dich auf ${out('https://developers.tiktok.com/', 'developers.tiktok.com')} an. Klick oben rechts auf dein Profil, dann „Manage apps“ und „Connect an app“.</p></li>
      <li><h2>Testmodus einschalten</h2><p>Stell oben neben dem Namen der App auf „Sandbox“ um und klick auf „Create Sandbox“. Alles Weitere stellst du dort ein.</p></li>
      <li><h2>Angaben und Produkte</h2><p>Trag Name, Symbol, Kategorie und Beschreibung ein und wähl als Plattform „Desktop“. Als Webseite passt diese Adresse:</p>${copy('https://github.com/leipdi/ContentOS')}<p>Füg dann die Produkte „Login Kit“ und „Content Posting API“ hinzu. „Direct Post“ bleibt aus. Bei „Login Kit“ kommt für Desktop diese Redirect URI hinein:</p>${copy(location.origin.replace('127.0.0.1', 'localhost') + '/tiktok/')}<p>Unter „Scopes“ brauchst du user.info.basic, user.info.stats, video.list und video.upload. Danach „Apply changes“.</p></li>
      <li><h2>Dein Konto freischalten</h2><p>Unter „Sandbox settings“, „Target users“ auf „Add account“ klicken und dich mit deinem TikTok-Konto anmelden. Es kann bis zu einer Stunde dauern, bis es dort steht.</p><p>Hast du mehrere Konten, füg jedes einzeln hinzu. In ContentOS verbindest du dann jedes mit seinem eigenen Projekt, die Schlüssel sind dieselben.</p><p class="small sub">Erscheint „Page not available“, nimm für diesen Schritt Chrome ohne Werbeblocker.</p></li>
      <li><h2>Schlüssel eintragen</h2><p>Beide stehen in der Sandbox unter „Credentials“. Sie bleiben auf diesem Computer. Gib sie niemandem und schick sie auch nicht in einen Chat.</p>
      <form data-s="ttkeys" class="stack"><label class="f">Client key<input name="key" id="tt-key" required autocomplete="off" spellcheck="false"></label><label class="f">Client secret<input name="secret" id="tt-secret" type="password" required autocomplete="off"></label><p id="tt-msg" class="note" role="alert" hidden></p><button class="pri">Speichern und weiter</button></form></li></ol>
      <p class="small sub">TikTok ändert seine Seiten ab und zu. ${out('https://developers.tiktok.com/docs/en/add-a-sandbox', 'Anleitung von TikTok zum Testmodus')}</p>`);
  }
  // Die Adresse zum Anmelden vorher holen: Ein echter Link wird nie als Pop-up blockiert
  async function connect() {
    try { link = (await api('/beginnen', {})).url } catch (e) { return e?.code === 'tiktok_no_app' ? setup() : oops(why(e)) }
    sheet('Bei TikTok anmelden', `<p class="lead">TikTok öffnet sich im Browser. Melde dich mit dem Konto für „${esc(P().name)}“ an und lass alle Schalter an. Ist dort noch ein anderes Konto angemeldet, melde dich auf tiktok.com zuerst um. Dein Passwort sieht ContentOS nicht.</p><div><a class="btn pri big" id="tt-go" href="${esc(link)}" target="_blank" rel="noopener">TikTok öffnen</a> <button data-a="ttcopy">Link kopieren</button></div><p id="tt-msg" class="sub" role="status">Danach geht es hier von selbst weiter.</p><p class="small sub">Zeigt TikTok eine Fehlerseite wie „Page not available“, kopier den Link und öffne ihn auf diesem Computer in Chrome ohne Werbeblocker. Er gilt einmal und 15 Minuten lang.</p>`); openSheet = true;
  }
  // Der Server meldet, dass der Browser von TikTok zurück ist
  async function back() {
    const id = pid(); busy.delete('l' + id); await load(id); const s = T[id], m = $('#tt-go') && $('#tt-msg');
    if (s?.problem) { const t = why({ code: s.problem, said: s.said }); if (m) { m.className = 'note'; m.textContent = t; if (s.problem === 'bad_app' && !$('#tt-keys')) m.insertAdjacentHTML('afterend', '<div><button id="tt-keys" data-a="ttsetup">Schlüssel neu eintragen</button></div>') } else oops(t); return }
    if (s?.state !== 'verbunden') return; if (openSheet && $('#tt-go') && DG.open) DG.close(); openSheet = false; if (s.also.length) { paint(); return toast(twice(s) || 'Dasselbe TikTok-Konto ist schon mit einem anderen Projekt verbunden.') } toast(`TikTok ist verbunden${s.name ? ` mit ${s.name}` : ''}`); if (s.numbers) get();
  }

  /* ---- Zahlen ---- */
  const entry = v => { const d = new Date(v.at), m = {}; for (const k of ['views', 'likes', 'comments', 'shares']) if (typeof v[k] === 'number') m[k] = v[k]; return { ext: v.id, title: (v.title || v.text).split('\n')[0].trim(), text: v.text || v.title, date: iso(d), time: `${p2(d.getHours())}:${p2(d.getMinutes())}`, m } };
  // Bekannte Videos bekommen die neuen Zahlen sofort, unbekannte ordnest du einmal zu. still: beim Öffnen der Zahlen, ohne Fenster und Meldung
  async function get(btn, still) {
    const id = pid(), key = 'g' + id; if (busy.has(key)) return; busy.add(key); const label = btn?.textContent; if (btn) { btn.disabled = true; btn.textContent = 'Hole Zahlen …' }
    try {
      const d = await api('/zahlen', {}, id), t = iso(new Date); ls.set('tiktok.' + id, Date.now());
      if (typeof d.followers === 'number' && S.stats[`${id}-tiktok-${t}`]?.followers !== d.followers) save('stats', { id: `${id}-tiktok-${t}`, project: id, channel: 'tiktok', date: t, followers: d.followers });
      const mine = posts(id), rest = []; let n = 0;
      for (const e of d.videos.map(entry)) { const p = mine.find(p => String(p.ext?.tiktok ?? '') === e.ext); if (!p) { rest.push(e); continue } n++; const m = { ...p.metrics?.tiktok, ...e.m }; if (JSON.stringify(m) !== JSON.stringify(p.metrics?.tiktok)) { p.metrics = { ...p.metrics, tiktok: m }; save('posts', p) } }
      ls.set('tiktokneu.' + id, rest.length); if (id !== pid()) return;
      if (still) { if (S.view === 'zahlen' && quiet()) render(); return }
      if (rest.length) { IM = { t: null, map: {}, ch: 'tiktok', from: 'TikTok', pick: [], list: Import.match(rest, mine, 'tiktok') }; IM.pick = IM.list.map(e => e.post || 'neu'); importReview() }
      else { render(); toast(n ? `Zahlen für ${n} ${n === 1 ? 'Video' : 'Videos'} aktualisiert` : 'Auf diesem Konto gibt es noch keine öffentlichen Videos.') }
    } catch (e) { if (/signed_out/.test(e?.code)) load(id); if (!still) oops(why(e)) } finally { busy.delete(key); if (btn?.isConnected) { btn.disabled = false; btn.textContent = label } }
  }
  const auto = () => { if (ready() && me().numbers && Date.now() - ls.get('tiktok.' + pid(), 0) > 6 * 36e5) { ls.set('tiktok.' + pid(), Date.now()); get(null, true) } };
  const fetchButton = () => ready() && me().numbers ? '<button data-a="ttget">Von TikTok holen</button>' : '';
  function note() {
    const s = known(); if (!s) return ''; if (s.state !== 'verbunden') return `<div class="panel row"><p class="grow">${s.state === 'anmelden' ? WHY.signed_out : 'ContentOS kann deine TikTok-Zahlen direkt holen, ohne Datei.'}</p><button data-a="${s.state === 'aus' ? 'ttsetup' : 'ttconnect'}">TikTok verbinden</button></div>`;
    const n = ls.get('tiktokneu.' + pid(), 0), t = ls.get('tiktok.' + pid(), 0);
    return `<p class="small sub">Aufrufe, Likes, Kommentare und Geteilt kommen direkt von TikTok${t ? `, zuletzt am ${new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}` : ''}. Sehdauer gibt TikTok nur in der Datei heraus.</p>${n ? `<p>${n} ${n === 1 ? 'Video ist' : 'Videos sind'} noch keinem Post zugeordnet. <button class="t linkbtn" data-a="ttget">Zuordnen</button></p>` : ''}`;
  }

  /* ---- Entwurf ---- */
  const button = (p, video) => !video || !ready() || !me().drafts ? '' : `<button data-a="ttdraft"${busy.has('d' + p.id) ? ' disabled' : ''}>${busy.has('d' + p.id) ? 'Wird geschickt …' : 'Als Entwurf an TikTok'}</button>${p.entwurf?.tiktok ? `<small class="sub">Zuletzt geschickt am ${fmtD(new Date(p.entwurf.tiktok), { day: 'numeric', month: 'short' })}</small>` : ''}`;
  async function draft() {
    const p = cur(), id = p.project, blob = OUT.blob, key = 'd' + p.id; if (!blob || OUT.id !== p.id || busy.has(key)) return; busy.add(key); redraw();
    const over = () => { busy.delete(key); if (S.view === 'post' && S.id === p.id && S.stage === 'posten' && !typing()) redraw() };
    try {
      const { id: pub } = await LOCAL.api('tiktok/entwurf?project=' + encodeURIComponent(id), { method: 'POST', body: blob, headers: { 'Content-Type': (blob.type || 'video/mp4').split(';')[0] } });
      const q = S.posts[p.id]; if (q) { q.entwurf = { ...q.entwurf, tiktok: Date.now() }; save('posts', q) }
      for (const wait of [2, 3, 5, 10, 20, 30, 50]) {
        await new Promise(r => setTimeout(r, wait * 1000)); let s; try { s = await api('/stand', { id: pub }, id) } catch { continue }
        if (s.state === 'da') return toast('Der Entwurf ist da. Öffne TikTok am Handy, dort steht er in den Benachrichtigungen. Den Text fügst du dort ein.');
        if (s.state === 'fehler') return oops(FAIL[s.why] || 'TikTok konnte das Video nicht verarbeiten.');
      }
      toast('Das Video ist bei TikTok, wird dort aber noch verarbeitet. Schau später in die Benachrichtigungen der TikTok-App.');
    } catch (e) { if (/signed_out/.test(e?.code)) load(id); oops(why(e)) } finally { over() }
  }

  Object.assign(MORE.click, { ttsetup: setup, ttconnect: connect,
    ttcopy: async () => { try { await navigator.clipboard.writeText(link); toast('Link kopiert. Füg ihn oben in die Adresszeile des anderen Browsers ein.') } catch { oops('Kopieren ging nicht. Klick mit der rechten Maustaste auf „TikTok öffnen“ und kopier dort die Adresse.') } }, ttget: (_, b) => get(b), ttdraft: draft,
    ttleave: async (_, b) => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Wirklich? Deine Zahlen bleiben hier'; return } try { T[pid()] = await api('/trennen', {}); paint(); toast('TikTok ist getrennt') } catch (e) { oops(why(e)) } } });
  MORE.submit.ttkeys = async (f, b) => { const m = $('#tt-msg'); b.disabled = true; m.hidden = true; try { T[pid()] = await api('/einrichten', { key: f.key.value, secret: f.secret.value }); paint(); await connect() } catch (e) { m.textContent = why(e); m.hidden = false } finally { b.disabled = false } };
  const alarm = () => me()?.state === 'anmelden';
  return { panel, alarm, back, load, auto, fetchButton, note, button };
})();
