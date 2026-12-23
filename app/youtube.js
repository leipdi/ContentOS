// YouTube verbinden, Zahlen samt Sehdauer holen, ein fertiges Video hochladen oder planen. Die Arbeit macht der Server (src/youtube.js).
// Schlüssel und Ausweise kommen hier nie an. Ohne eigene Auswahl ist ein Video privat, öffentlich wird es nur nach einer Auswahl und einem Klick.
window.YOUTUBE = (() => {
  const T = {}, busy = new Set(); let link = '';
  const pid = () => S.pid, me = () => T[S.pid];
  const api = (p, body, id = pid()) => LOCAL.api(`youtube${p}${p.includes('?') ? '&' : '?'}project=${encodeURIComponent(id)}`, body ? { method: 'POST', body: JSON.stringify(body) } : {});
  const WHY = {
    no_app: 'Es fehlen noch die Schlüssel deines Google-Projekts.', bad_app: 'Google erkennt Client-ID und Clientschlüssel nicht an. Kopier beide noch einmal.',
    masked: 'Kopiert wurden nur Platzhalter, nicht der Schlüssel selbst. Google zeigt ihn nur einmal beim Anlegen, danach hilft nur ein neuer.', key_format: 'Die Client-ID ist unvollständig. Sie endet auf „.apps.googleusercontent.com“. An Google wurde noch nichts geschickt.', secret_format: 'Der Clientschlüssel ist unvollständig oder enthält Zeichen, die dort nicht hingehören. An Google wurde noch nichts geschickt.', same_keys: 'In beiden Feldern steht dasselbe. Client-ID und Clientschlüssel sind zwei verschiedene Werte.',
    signed_out: 'Deine Anmeldung bei YouTube ist abgelaufen. Verbinde YouTube neu.', denied: 'Du hast die Anmeldung bei Google abgebrochen.', stale: 'Die Anmeldung hat zu lange gedauert. Versuch es noch einmal.', exchange: 'Die Anmeldung bei Google hat geklappt, aber Google gibt ContentOS danach keinen Zugang.', login: 'Google hat die Anmeldung nicht abgeschlossen. Melde dich mit dem Google-Konto an, mit dem du das Google-Projekt angelegt hast.',
    no_channel: 'Zu diesem Google-Konto gehört kein YouTube-Kanal. Wähl beim Anmelden den richtigen Kanal aus.', api_off: 'In deinem Google-Projekt sind noch nicht beide Schnittstellen eingeschaltet: „YouTube Data API v3“ und „YouTube Analytics API“. Nach dem Einschalten dauert es ein paar Minuten.',
    scope: 'Dafür fehlt die Erlaubnis. Verbinde YouTube neu und setz dabei alle Häkchen.', offline: 'Keine Verbindung zu YouTube. Prüf dein Internet und versuch es noch einmal.', unavailable: 'YouTube antwortet gerade nicht richtig. Versuch es später noch einmal.', busy: 'Gerade waren es zu viele Anfragen. Warte eine Minute.', quota: 'Für heute ist das Kontingent deines Google-Projekts aufgebraucht. Morgen geht es weiter.', limit: 'YouTube nimmt von diesem Kanal gerade keine weiteren Videos an. Versuch es morgen noch einmal.',
    title: 'Der Titel fehlt, ist länger als 100 Zeichen oder enthält < oder >. Das nimmt YouTube nicht.', text: 'Die Beschreibung ist länger als 5.000 Zeichen oder enthält < oder >. Das nimmt YouTube nicht.', tags: 'YouTube nimmt die Hashtags so nicht an.', kids: 'Sag noch, ob das Video speziell für Kinder ist. YouTube verlangt das.', past: 'Der Termin ist vorbei oder zu nah. Setz ihn mindestens fünf Minuten in die Zukunft.',
    format: 'YouTube kann dieses Videoformat nicht lesen.', too_large: 'Das Video ist zu groß für YouTube.', empty: 'Das Video kam nicht vollständig an. Versuch es noch einmal.', stale_upload: 'Das hat zu lange gedauert. Versuch es noch einmal.', running: 'Dieses Video wird gerade schon hochgeladen.', upload: 'Die Verbindung ist mehrmals abgebrochen. Auf YouTube ist davon nichts zu sehen, du kannst es noch einmal versuchen.', unsure: 'YouTube hat am Ende nicht mehr geantwortet. Schau in YouTube Studio nach, ob das Video da ist, bevor du es noch einmal hochlädst.', refused: 'YouTube hat die Anfrage abgelehnt.'
  };
  const why = e => { const c = String(e?.code || '').replace('youtube_', ''); return (WHY[c] || (e?.code === 'offline' ? 'ContentOS läuft nicht mehr. Starte es neu.' : 'Das hat nicht geklappt. Versuch es noch einmal.')) + (e?.said && ['bad_app', 'login', 'exchange', 'refused', 'unavailable', 'tags'].includes(c) ? ` Google meldet: „${e.said}“` : '') };
  const NO = { duplicate: 'Dasselbe Video gibt es auf YouTube schon.', length: 'Das Video ist zu lang für deinen Kanal. Bestätige dort deine Telefonnummer, dann sind längere Videos erlaubt.', copyright: 'Es enthält geschütztes Material.', claim: 'Es enthält geschütztes Material.', codec: 'Das Videoformat kann YouTube nicht lesen.', conversion: 'YouTube konnte es nicht umwandeln.', invalidFile: 'Die Datei kann YouTube nicht lesen.', inappropriate: 'Es verstößt laut YouTube gegen die Richtlinien.', termsOfUse: 'Es verstößt laut YouTube gegen die Nutzungsbedingungen.' };
  const out = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`, copy = t => `<div class="cmdbox"><code>${esc(t)}</code><button data-a="lcmd" data-id="${esc(t)}">Kopieren</button></div>`;
  const TERMS = out('https://www.youtube.com/t/terms', 'Nutzungsbedingungen von YouTube'), PRIV = out('https://policies.google.com/privacy', 'Datenschutzerklärung von Google'), studio = id => `https://studio.youtube.com/video/${encodeURIComponent(id)}/edit`;
  const paint = () => { const b = $('#ytp'); if (b) { b.outerHTML = panel(); setDots() } else if (['zahlen', 'post'].includes(S.view) && quiet()) render() };
  const load = async (id = pid()) => { if (!id || busy.has('l' + id)) return; busy.add('l' + id); try { T[id] = await api('', null, id); if (id === pid()) paint() } catch {} finally { busy.delete('l' + id) } };
  const known = () => { if (!me()) load(); return me() }, ready = () => known()?.state === 'verbunden';
  const twice = s => { const L = (s?.also || []).map(id => S.projects[id]?.name).filter(Boolean); return L.length ? `Derselbe Kanal ist auch mit „${L.join('“, „')}“ verbunden. Gehört hierher ein anderer, verbinde neu und wähl ihn bei Google aus.` : '' };

  /* ---- Einrichten ---- */
  function panel() {
    const s = known(), h = '<section class="panel" id="ytp"><h2 class="chn">' + logo('youtube', 20) + 'YouTube</h2>'; if (!s) return h + '<p>Lade …</p></section>'; const p = esc(P().name);
    if (s.state === 'verbunden') return h + `<p><b>Verbunden${s.name ? ` mit ${esc(s.name)}` : ''}</b></p><p class="small sub">Gilt für das Projekt „${p}“. ContentOS liest Zahlen und lädt Videos hoch, wenn du es beim Post anklickst. Ohne deine Auswahl bleiben sie privat.</p>${twice(s) ? `<p class="note" role="alert">${esc(twice(s))}</p>` : ''}${s.numbers && s.watch && s.upload ? '' : `<p class="note" role="alert">${WHY.scope}</p>`}<div class="row"><button data-a="ytget">Zahlen holen</button><button data-a="ytconnect">Neu verbinden</button><button data-a="ytleave">Trennen</button></div><p class="small sub">Es gelten die ${TERMS} und die ${PRIV}.</p></section>`;
    return h + `<p class="small sub">Zahlen und Sehdauer direkt von YouTube holen, fertige Videos hochladen und planen. Freiwillig, gilt für das Projekt „${p}“.</p>${s.state === 'anmelden' ? `<p class="note" role="alert">${WHY.signed_out}</p>` : ''}<div class="row"><button class="pri" data-a="${s.state === 'aus' ? 'ytsetup' : 'ytconnect'}">${s.state === 'aus' ? 'Einrichten' : 'Bei YouTube anmelden'}</button>${s.state === 'aus' ? '' : '<button data-a="ytsetup">Anleitung und Schlüssel</button>'}</div></section>`;
  }
  function setup() {
    sheet('YouTube einrichten', `<p class="lead">Einmal einrichten, etwa 10 Minuten. Google verlangt dafür ein eigenes kleines Projekt. Es kostet nichts und braucht keine Prüfung, solange nur du es nutzt.</p><ol class="howto">
      <li><h2>Persönliches Google-Projekt anlegen</h2><p>Öffne ${out('https://console.cloud.google.com/auth/overview/personal', 'die Google-Seite für den persönlichen Modus')}. Melde dich mit dem Google-Konto an, zu dem dein YouTube-Kanal gehört. Nur dieses Konto kann sich später verbinden.</p><p>Leg ein neues Projekt an und wähl als Art der Anwendung „Desktop-App“ („Desktop app“). Bestätige mit „Weiter“ („Continue“).</p></li>
      <li><h2>Schlüssel eintragen</h2><p>Google zeigt jetzt Client-ID und Clientschlüssel. Den Schlüssel zeigt Google nur dieses eine Mal. Beide bleiben auf diesem Computer. Gib sie niemandem und schick sie auch nicht in einen Chat.</p>
      <form data-s="ytkeys" id="yt-form" class="stack"><label class="f">Client-ID<input name="key" id="yt-key" required autocomplete="off" spellcheck="false" placeholder="….apps.googleusercontent.com"></label><label class="f">Clientschlüssel<input name="secret" id="yt-secret" type="password" required autocomplete="off"></label></form></li>
      <li><h2>Zwei Schnittstellen einschalten</h2><p>Öffne beide Seiten, wähl oben dasselbe Projekt und klick jeweils auf „Aktivieren“ („Enable“):</p><p>${out('https://console.cloud.google.com/apis/library/youtube.googleapis.com', 'YouTube Data API v3')} für Zahlen und Hochladen</p><p>${out('https://console.cloud.google.com/apis/library/youtubeanalytics.googleapis.com', 'YouTube Analytics API')} für die Sehdauer</p></li></ol>
      <p id="yt-msg" class="note" role="alert" hidden></p><div><button class="pri" form="yt-form">Speichern und weiter</button></div>
      <p class="small sub">Hast du Kanäle bei verschiedenen Google-Konten, braucht jedes Konto sein eigenes Google-Projekt. Trag die Schlüssel dann im passenden Projekt in ContentOS ein. Google ändert seine Seiten ab und zu. ${out('https://support.google.com/cloud/answer/15544987', 'Anleitung von Google')}</p>`);
  }
  // Die Adresse zum Anmelden vorher holen: Ein echter Link wird nie als Pop-up blockiert
  async function connect() {
    try { link = (await api('/beginnen', {})).url } catch (e) { return e?.code === 'youtube_no_app' ? setup() : oops(why(e)) }
    sheet('Bei YouTube anmelden', `<p class="lead">Google öffnet sich im Browser. Wähl das Konto und den Kanal für „${esc(P().name)}“ und setz alle Häkchen. Dein Passwort sieht ContentOS nicht.</p><div><a class="btn pri big" id="yt-go" href="${esc(link)}" target="_blank" rel="noopener">Google öffnen</a> <button data-a="ytcopy">Link kopieren</button></div><p id="yt-msg" class="sub" role="status">Danach geht es hier von selbst weiter.</p><p class="small sub">Der Link gilt einmal und 15 Minuten lang, nur auf diesem Computer. Mit dem Verbinden gelten die ${TERMS} und die ${PRIV}. Die Erlaubnis kannst du jederzeit ${out('https://myaccount.google.com/connections', 'in deinem Google-Konto')} zurücknehmen.</p>`);
  }
  // Der Server meldet, dass der Browser von Google zurück ist
  async function back() {
    const id = pid(); busy.delete('l' + id); await load(id); const s = T[id], m = $('#yt-go') && $('#yt-msg');
    if (s?.problem) { const t = why({ code: s.problem, said: s.said }); if (m) { m.className = 'note'; m.textContent = t; if (['bad_app', 'api_off'].includes(s.problem) && !$('#yt-keys')) m.insertAdjacentHTML('afterend', '<div><button id="yt-keys" data-a="ytsetup">Zur Anleitung</button></div>') } else oops(t); return }
    if (s?.state !== 'verbunden') return; if ($('#yt-go') && DG.open) DG.close(); if (s.also.length) { paint(); return toast(twice(s) || 'Derselbe Kanal ist schon mit einem anderen Projekt verbunden.') } toast(`YouTube ist verbunden${s.name ? ` mit ${s.name}` : ''}`); if (s.numbers) get();
  }
  function leaveSheet() {
    const n = posts().filter(p => p.metrics?.youtube).length;
    sheet('YouTube trennen', `<p>ContentOS meldet sich bei Google ab. Deine Videos auf YouTube bleiben, wie sie sind.</p><form data-s="ytleave" class="stack"><label class="row nowrap ck"><input type="checkbox" name="wipe" id="yt-wipe" checked> Alle YouTube-Zahlen in „${esc(P().name)}“ löschen${n ? ` (${n} ${n === 1 ? 'Post' : 'Posts'} und die Abonnenten)` : ''}</label><p class="small sub">YouTube möchte, dass geholte Zahlen mit der Verbindung verschwinden. Das betrifft auch Zahlen, die du von Hand oder aus einer Datei eingetragen hast. Nimm das Häkchen weg, wenn du sie behalten willst.</p><div><button class="pri">Trennen</button></div></form>`);
  }
  async function leave(f) {
    const id = pid(), wipe = f.elements.wipe.checked; try { T[id] = await api('/trennen', {}, id) } catch (e) { return oops(why(e)) } DG.close(); ls.set('youtube.' + id, 0); ls.set('youtubeneu.' + id, 0);
    if (!wipe) { render(); return toast('YouTube ist getrennt') }
    const undo = [], gone = Object.values(S.stats).filter(s => s.project === id && s.channel === 'youtube');
    for (const p of posts(id).filter(p => p.metrics?.youtube)) { const old = plain(p), m = { ...p.metrics }; delete m.youtube; p.metrics = m; save('posts', p); undo.push(backTo('posts', old)) }
    for (const s of gone) await del('stats', s.id); render();
    toast('YouTube ist getrennt, die Zahlen sind gelöscht', 'Zahlen zurückholen', () => { gone.forEach(s => save('stats', plain(s))); const no = undo.map(f => f()).find(Boolean); render(); return no });
  }

  /* ---- Zahlen ---- */
  const KEYS = ['views', 'likes', 'comments', 'shares', 'watch', 'kept', 'minutes'];
  const entry = v => { const d = new Date(v.at), m = {}; for (const k of KEYS) if (typeof v[k] === 'number') m[k] = v[k]; return { ext: v.id, title: v.title.trim(), text: v.text || v.title, date: iso(d), time: `${p2(d.getHours())}:${p2(d.getMinutes())}`, m } };
  // Ein geplantes oder privates Video ist inzwischen öffentlich: Dann ist der Post dort gepostet
  function online(p) {
    if (p.hoch?.youtube) { const { plan, ...h } = p.hoch.youtube; p.hoch = { ...p.hoch, youtube: { ...h, privacy: 'public' } } } p.posted = { ...p.posted, youtube: true };
    if (p.status !== 'live' && (p.channels || []).every(c => p.posted[c])) { p.status = 'live'; const t = iso(new Date); if (!p.date || p.date > t) p.date = t }
  }
  // Bekannte Videos bekommen die neuen Zahlen sofort, unbekannte ordnest du einmal zu. still: beim Öffnen der Zahlen, ohne Fenster und Meldung
  async function get(btn, still) {
    const id = pid(), key = 'g' + id; if (busy.has(key)) return; busy.add(key); const label = btn?.textContent; if (btn) { btn.disabled = true; btn.textContent = 'Hole Zahlen …' }
    try {
      const d = await api('/zahlen', {}, id), t = iso(new Date), mine = posts(id), rest = []; let n = 0; ls.set('youtube.' + id, Date.now()); ls.set('youtubelate.' + id, d.late?.code || '');
      if (typeof d.followers === 'number' && S.stats[`${id}-youtube-${t}`]?.followers !== d.followers) save('stats', { id: `${id}-youtube-${t}`, project: id, channel: 'youtube', date: t, followers: d.followers });
      for (const v of d.videos) {
        if (v.privacy === 'private') continue; const e = entry(v), p = mine.find(p => String(p.ext?.youtube ?? '') === e.ext); if (!p) { rest.push(e); continue } n++;
        const was = JSON.stringify(p); p.metrics = { ...p.metrics, youtube: { ...p.metrics?.youtube, ...e.m } }; if (v.privacy === 'public' && p.hoch?.youtube?.id === v.id && p.hoch.youtube.privacy !== 'public') online(p); if (JSON.stringify(p) !== was) save('posts', p);
      }
      ls.set('youtubeneu.' + id, rest.length); if (id !== pid()) return;
      if (still) { if (S.view === 'zahlen' && quiet()) render(); return }
      if (rest.length) { IM = { t: null, map: {}, ch: 'youtube', from: 'YouTube', pick: [], list: Import.match(rest, mine, 'youtube') }; IM.pick = IM.list.map(e => e.post || 'neu'); importReview() }
      else { render(); if (d.late) oops(`Aufrufe und Likes sind da, die Sehdauer fehlt. ${why(d.late)}`); else toast(n ? `Zahlen für ${n} ${n === 1 ? 'Video' : 'Videos'} aktualisiert` : 'Auf diesem Kanal gibt es noch keine öffentlichen Videos.') }
    } catch (e) { if (/signed_out/.test(e?.code)) load(id); if (!still) oops(why(e)) } finally { busy.delete(key); if (btn?.isConnected) { btn.disabled = false; btn.textContent = label } }
  }
  const auto = () => { if (ready() && me().numbers && Date.now() - ls.get('youtube.' + pid(), 0) > 6 * 36e5) { ls.set('youtube.' + pid(), Date.now()); get(null, true) } };
  const fetchButton = () => ready() && me().numbers ? '<button data-a="ytget">Von YouTube holen</button>' : '';
  function note() {
    const s = known(); if (!s) return ''; if (s.state !== 'verbunden') return `<div class="panel row"><p class="grow">${s.state === 'anmelden' ? WHY.signed_out : 'ContentOS kann deine YouTube-Zahlen samt Sehdauer direkt holen, ohne Datei.'}</p><button data-a="${s.state === 'aus' ? 'ytsetup' : 'ytconnect'}">YouTube verbinden</button></div>`;
    const n = ls.get('youtubeneu.' + pid(), 0), t = ls.get('youtube.' + pid(), 0), late = ls.get('youtubelate.' + pid(), '');
    return `<p class="small sub">Die Zahlen kommen direkt von YouTube${t ? `, zuletzt am ${new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}` : ''}. Die Sehdauer liefert YouTube erst nach ein paar Tagen.</p>${late ? `<p class="note" role="alert">Die Sehdauer fehlt. ${esc(why({ code: late }))}</p>` : ''}${n ? `<p>${n} ${n === 1 ? 'Video ist' : 'Videos sind'} noch keinem Post zugeordnet. <button class="t linkbtn" data-a="ytget">Zuordnen</button></p>` : ''}`;
  }
  // Im Ergebnis eines Posts: was es zur Sehdauer noch gibt
  const result = p => { const m = p.metrics?.youtube; return m?.kept || m?.minutes ? `<p class="small sub">${[m.kept && `Im Schnitt ${nf(m.kept, 1)} % des Videos gesehen`, m.minutes && `zusammen ${hours(m.minutes)} Wiedergabe`].filter(Boolean).join(', ')}, laut YouTube.</p>` : '' };

  /* ---- Hochladen ---- */
  const when = t => new Date(t).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }), planAt = p => p.date ? new Date(`${p.date}T${p.time || '18:00'}`).getTime() : 0;
  const job = p => me()?.jobs?.[p.id], runs = j => ['kommt', 'hoch'].includes(j?.state);
  function button(p, video) { if (!ready() && !p.hoch?.youtube) return ''; return `<div class="ytj" id="yt-job" data-id="${esc(p.id)}">${row(p, video)}</div>` }
  function row(p, video) {
    const j = job(p), h = p.hoch?.youtube, up = t => video && ready() && me().upload ? `<button data-a="ytup">${t}</button>` : '';
    if (runs(j)) { const n = Math.floor(j.sent / j.size * 100); return `<label class="small sub grow">${n ? `Wird zu YouTube hochgeladen, ${n} %` : 'Wird zu YouTube hochgeladen'}. Lass ContentOS solange offen.<progress max="100" value="${n}"></progress></label>` }
    const bad = j?.state === 'fehler' ? why({ code: j.error, said: j.said }) : j?.state === 'abgelehnt' ? `YouTube hat das Video abgelehnt. ${NO[j.error] || 'Den Grund findest du in YouTube Studio.'}` : '', note = bad ? `<p class="note grow" role="alert">${esc(bad)}</p>` : ''; if (!h) return note + up(bad ? 'Noch einmal versuchen' : 'Zu YouTube hochladen');
    const past = h.plan && h.plan < Date.now(), moved = h.plan && !past && p.status !== 'live' && planAt(p) && Math.abs(planAt(p) - h.plan) > 6e4;
    return `${note}<small class="sub grow">${h.plan ? past ? `War für ${when(h.plan)} geplant` : `Geplant, wird am ${when(h.plan)} öffentlich` : h.privacy === 'public' ? 'Öffentlich auf YouTube' : h.privacy === 'unlisted' ? 'Auf YouTube, nur mit Link zu sehen' : 'Liegt privat auf YouTube'}${j?.state === 'da' ? '. YouTube verarbeitet es noch' : ''}. ${out(studio(h.id), 'In YouTube Studio öffnen')}</small>${up('Noch einmal hochladen')}${moved ? '<p class="note grow" role="alert">Der Termin hier ist inzwischen ein anderer. Ändere ihn auch in YouTube Studio.</p>' : ''}`;
  }
  function form() {
    const p = cur(), at = planAt(p), can = at > Date.now() + 6 * 6e4, title = ytTitle(p), text = capFor(p, 'youtube'), kids = ls.get('ytkids.' + p.project, null), old = p.hoch?.youtube, ad = p.deal && typeof Deals !== 'undefined';
    const pick = (v, t, sub, off) => `<label class="ytpick"><input type="radio" name="see" value="${v}"${v === 'private' ? ' checked' : ''}${off ? ' disabled' : ''}><span><b>${t}</b><small class="sub">${sub}</small></span></label>`;
    sheet('Zu YouTube hochladen', `${old ? `<p class="note" role="alert"><span>Dieses Video liegt schon auf YouTube. Lädst du es noch einmal hoch, gibt es dort zwei. ${out(studio(old.id), 'Vorhandenes öffnen')}</span></p>` : ''}<p>Kanal: <b>${esc(me().name || 'dein YouTube-Kanal')}</b></p><form data-s="ytup" class="stack">
      <label class="f">Titel<input name="title" id="yt-title" required maxlength="100" value="${esc(title.slice(0, 100))}"></label><label class="f">Beschreibung<textarea name="text" id="yt-text" rows="5" maxlength="5000">${esc(text)}</textarea></label>
      <fieldset class="ytf"><legend>Wer soll es sehen?</legend>${pick('private', 'Nur du', 'Privat. Veröffentlichen kannst du später in YouTube Studio.')}${pick('plan', can ? `Alle, ab ${when(at)}` : 'Alle, ab dem Termin des Posts', can ? 'Bis dahin privat. YouTube veröffentlicht dann von selbst, auch wenn ContentOS zu ist.' : 'Gib dem Post dafür oben einen Termin in der Zukunft.', !can)}${pick('unlisted', 'Alle mit dem Link', 'Nicht gelistet. In Suche und Kanal taucht es nicht auf.')}${pick('public', 'Alle, sofort', 'Öffentlich, sobald es hochgeladen ist.')}</fieldset>
      <fieldset class="ytf"><legend>Ist das Video speziell für Kinder?</legend><div class="row">${[['nein', 'Nein'], ['ja', 'Ja']].map(([v, t]) => `<label class="row nowrap ck"><input type="radio" name="kids" id="yt-kids-${v}" value="${v}" required${kids === (v === 'ja') ? ' checked' : ''}> ${t}</label>`).join('')}</div><p class="small sub">YouTube verlangt diese Angabe. Bei „Ja“ gibt es keine Kommentare.</p></fieldset>
      <label class="row nowrap ck"><input type="checkbox" name="synthetic" id="yt-syn"> Zeigt echt wirkende Szenen, die mit KI erzeugt oder verändert sind</label>${ad ? '<label class="row nowrap ck"><input type="checkbox" name="ad" id="yt-ad" checked> Enthält bezahlte Werbung</label>' : ''}
      <p id="yt-msg" class="note" role="alert" hidden></p><div><button class="pri big" id="yt-send">Privat hochladen</button></div><p class="small sub">Mit dem Hochladen bestätigst du, dass du die Rechte am Video hast und die ${TERMS} einhältst.</p></form>`);
  }
  const SEND = { private: () => 'Privat hochladen', unlisted: () => 'Hochladen, nur mit Link sichtbar', public: () => 'Jetzt öffentlich hochladen', plan: () => 'Hochladen und Veröffentlichung planen' };
  async function send(f, b) {
    const p = cur(), id = p.project, blob = OUT.blob, m = $('#yt-msg'), g = f.elements, see = g.see.value, title = g.title.value.trim(), text = g.text.value.trim(), kids = g.kids.value === 'ja', at = planAt(p); if (!blob || OUT.id !== p.id) return; b.disabled = true; m.hidden = true;
    try {
      const { karte } = await api('/vorbereiten', { post: p.id, title, text, kids, tags: ((text.match(/#[\p{L}\p{N}_]+/gu) || []).join(' ') || p.tags || '').split(/\s+/).filter(Boolean), synthetic: g.synthetic.checked, ad: !!g.ad?.checked, privacy: see === 'plan' ? 'private' : see, ...(see === 'plan' ? { at: new Date(at).toISOString() } : {}) }, id);
      // Was hier geändert wurde, gilt auch für den Post
      const same = text === capFor(p, 'youtube').trim(); if (title !== ytTitle(p).trim() || !same) { p.caps = { ...p.caps, youtube: { ...p.caps?.youtube, title, ...(same ? {} : { text }) } }; save('posts', p) }
      ls.set('ytkids.' + id, kids); DG.close(); T[id].jobs = { ...T[id].jobs, [p.id]: { state: 'kommt', sent: 0, size: blob.size } }; show(p.id);
      try { await LOCAL.api(`youtube/hochladen?karte=${karte}&project=${encodeURIComponent(id)}`, { method: 'POST', body: blob, headers: { 'Content-Type': (blob.type || 'video/mp4').split(';')[0] } }) } catch (e) { delete T[id].jobs[p.id]; show(p.id); if (/signed_out/.test(e?.code)) load(id); oops(why(e)) }
    } catch (e) { if (m.isConnected) { m.textContent = why(e); m.hidden = false } else oops(why(e)); if (/signed_out/.test(e?.code)) load(id) } finally { b.disabled = false }
  }
  // Nur die Zeile neu zeichnen, damit niemand beim Schreiben gestört wird
  const show = id => { const el = $('#yt-job'), p = S.posts[id]; if (el && p && el.dataset.id === id) el.innerHTML = row(p, OUT.blob && OUT.id === id) };
  const DONE = { private: 'Das Video liegt jetzt privat auf YouTube.', unlisted: 'Das Video ist auf YouTube, zu sehen nur mit dem Link.', public: 'Das Video ist öffentlich auf YouTube.' };
  // Der Server meldet Fortschritt und Ende. Den Post hat er dann schon selbst ergänzt
  async function got(id) {
    const p = S.posts[id], proj = p?.project; if (!proj) return; const was = T[proj]?.jobs?.[id]?.state; let s; try { s = await api('', null, proj) } catch { return } T[proj] = s; const j = s.jobs[id]; show(id); if (!j || j.state === was) return;
    if (j.state === 'da' && was) { toast(j.at ? `Das Video ist auf YouTube und wird am ${when(j.at)} öffentlich.` : DONE[j.privacy]); setTimeout(() => { show(id); const c = $('#pd-youtube'), q = S.posts[id]; if (c && S.id === id) c.checked = !!q.posted?.youtube }, 600) }
    if (['fehler', 'abgelehnt'].includes(j.state)) oops(j.state === 'fehler' ? why({ code: j.error, said: j.said }) : `YouTube hat „${p.title || 'dein Video'}“ abgelehnt. ${NO[j.error] || 'Den Grund findest du in YouTube Studio.'}`);
  }

  document.addEventListener('change', e => { if (e.target.name === 'see' && $('#yt-send')) $('#yt-send').textContent = SEND[e.target.value]() });
  Object.assign(MORE.click, { ytsetup: setup, ytconnect: connect, ytget: (_, b) => get(b), ytup: form, ytleave: leaveSheet,
    ytcopy: async () => { try { await navigator.clipboard.writeText(link); toast('Link kopiert. Füg ihn oben in die Adresszeile des anderen Browsers ein.') } catch { oops('Kopieren ging nicht. Klick mit der rechten Maustaste auf „Google öffnen“ und kopier dort die Adresse.') } } });
  Object.assign(MORE.submit, { ytup: send, ytleave: leave, ytkeys: async f => { const m = $('#yt-msg'), b = $('[form="yt-form"]'); b.disabled = true; m.hidden = true; try { T[pid()] = await api('/einrichten', { key: f.elements.key.value, secret: f.elements.secret.value }); paint(); await connect() } catch (e) { m.textContent = why(e); m.hidden = false } finally { b.disabled = false } } });
  return { panel, alarm: () => me()?.state === 'anmelden', back, load, auto, fetchButton, note, button, result, got };
})();
