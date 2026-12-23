// Zweite Kopie auf einer externen Festplatte oder in einem Cloud-Ordner (siehe src/kopie.js): einrichten, Stand zeigen, zurückholen
const KOPIE = (() => {
  let st = null, offer = null, found = null;
  const gb = n => n >= 1e9 ? nf(n / 1e9, 1) + ' GB' : n >= 1e5 ? nf(n / 1e6, 1) + ' MB' : 'unter 1 MB', WEEK = 7 * 864e5;
  const when = t => { const d = new Date(t), n = Math.round((day(iso(new Date)) - day(iso(d))) / 864e5); return `${n === 0 ? 'heute' : n === 1 ? 'gestern' : 'am ' + fmtD(d, { day: 'numeric', month: 'long' })} um ${p2(d.getHours())}:${p2(d.getMinutes())} Uhr` };
  // Eine abgezogene Festplatte ist normal. Erst nach einer Woche ohne Kopie wird daraus eine Warnung
  const old = () => !!st?.an && Date.now() - (st.zuletzt || st.seit) > WEEK, alarm = () => !!st?.an && (st.problem === 'weg' ? old() : !!st.problem);
  const TXT = { voll: () => `Dort ist zu wenig Platz${st.braucht ? `, es fehlen ${gb(st.braucht)}` : ''}. Mach Platz oder wähl einen anderen Ordner.`, rechte: () => 'ContentOS darf in diesen Ordner nicht schreiben. Erlaube es oder wähl einen anderen.', weg: () => 'Der Ordner ist gerade nicht da. Schließ die Festplatte an, dann geht es von selbst weiter.', fehler: () => 'Die letzte Kopie hat nicht geklappt. ContentOS versucht es in einer Stunde noch einmal.' };
  const ERRS = { kopie_pfad: 'Gib den ganzen Pfad an, zum Beispiel den Ordner auf deiner Festplatte.', kopie_fehlt: 'Diesen Ordner gibt es nicht. Prüf die Schreibweise.', kopie_innen: 'Dieser Ordner liegt in deinem ContentOS-Ordner. Nimm einen auf einer anderen Festplatte.', kopie_rechte: 'ContentOS darf in diesen Ordner nicht schreiben.', kopie_voll: 'Dort ist kein Platz mehr.', kopie_kaputt: 'Diese Kopie lässt sich nicht lesen.', voll: 'Auf diesem Computer ist zu wenig Platz.' };
  const err = e => oops(ERRS[e?.code] || 'Das hat nicht geklappt. Versuch es noch einmal.'), post = (p, o) => LOCAL.api('kopie/' + p, { method: 'POST', body: JSON.stringify(o || {}) });
  const load = async () => { try { st = await LOCAL.api('kopie') } catch { return } const e = $('#kopie'); if (e && quiet()) e.innerHTML = body(); setDots() };

  function body() {
    const back = '<button class="quiet" data-a="kpback">Zurückholen</button>';
    if (!st?.an) return setRow('Zweite Kopie', 'Geht dieser Computer kaputt, sind sonst auch deine Aufnahmen weg. ContentOS kann alles zusätzlich auf eine externe Festplatte oder in deinen Cloud-Ordner legen.', `${back}<button class="pri" data-a="kpset"${st ? '' : ' disabled'}>Einrichten</button>`);
    const run = st.laeuft, s = st.schritt, line = run ? `Kopiert gerade${s?.von ? `, ${gb(s.fertig)} von ${gb(s.von)}` : ''} …` : st.zuletzt ? `Zuletzt ${when(st.zuletzt)}, ${gb(st.menge)} Aufnahmen und Bilder.` : 'Noch keine Kopie.', p = !run && st.problem ? TXT[st.problem]?.() || '' : '';
    return setRow('Zweite Kopie', `${line}${p && !alarm() ? ' ' + p : ''}`, `<button data-a="kpnow"${run ? ' disabled' : ''}>Jetzt sichern</button>`, `${p && alarm() ? `<p class="note" role="alert">${p}</p>` : ''}<div class="cmdbox"><code>${esc(st.ort)}</code></div><div class="row"><button data-a="kpset">Ordner ändern</button>${back}<button class="quiet" data-a="kpoff">Ausschalten</button></div>`);
  }
  async function setup() {
    sheet('Zweite Kopie einrichten', '<p class="lead">Suche Festplatten und Cloud-Ordner …</p>'); try { offer = await LOCAL.api('kopie/orte') } catch (e) { DG.close(); return err(e) } if (!DG.open) return;
    const L = offer.orte, small = o => o.frei !== null && o.frei < offer.menge;
    sheet('Zweite Kopie einrichten', `<p class="lead">Wo soll die Kopie liegen? Sie braucht zurzeit etwa ${gb(offer.menge)} und wächst mit jeder Aufnahme.</p>
      ${L.length ? `<div class="list">${L.map((o, i) => `<div class="item"><div><b>${esc(o.name)}</b><p class="meta">${[o.frei === null ? '' : `${gb(o.frei)} frei${o.cloud ? ' auf diesem Computer' : ''}`, small(o) ? 'zu wenig Platz' : '', !o.cloud && o.gleich ? 'liegt auf derselben Festplatte wie deine Inhalte' : ''].filter(Boolean).join(', ')}</p></div><button data-a="kppick" data-id="${i}"${small(o) ? ' disabled' : ''}>Hier sichern</button></div>`).join('')}</div>` : '<p>Keine externe Festplatte und kein Cloud-Ordner gefunden. Schließ eine Festplatte an und öffne diese Seite neu, oder gib den Ordner selbst an.</p>'}
      ${L.some(o => o.cloud) ? '<p class="small sub">Bei einem Cloud-Ordner zählt auch der Platz in deinem Cloud-Konto. Den kann ContentOS nicht sehen.</p>' : ''}
      <form class="stack" data-s="kopie"><label class="f">Anderer Ordner<input name="ort" id="kp-ort" required placeholder="${/Win/.test(navigator.platform) ? 'E:\\Sicherung' : '/Volumes/Festplatte'}" autocomplete="off" spellcheck="false"></label><div><button>Diesen nehmen</button></div></form>
      <p class="small sub">Kopiert werden Posts, Bilder, Aufnahmen und fertige Videos. Videos, die du von deinem Computer ausgewählt hast, bleiben, wo sie sind, und sind nicht dabei.</p>`);
  }
  async function pick(ort) { try { st = await post('waehlen', { ort }) } catch (e) { return err(e) } DG.close(); render(); toast('Die zweite Kopie ist eingeschaltet.') }
  async function backSheet(ort) {
    if (!ort) sheet('Aus einer Kopie zurückholen', '<p class="lead">Suche nach Kopien …</p>'); try { found = await LOCAL.api('kopie/suchen' + (ort ? '?ort=' + encodeURIComponent(ort) : '')) } catch (e) { found ??= []; if (ort) return err(e) } if (!DG.open) return;
    sheet('Aus einer Kopie zurückholen', `<p class="lead">ContentOS ergänzt, was hier fehlt. Was schon da ist, bleibt, wie es ist.</p>${found.length ? `<div class="list">${found.map((k, i) => `<div class="item"><div><b>${esc(k.computer)}</b><p class="meta">${k.zuletzt ? 'Stand ' + when(k.zuletzt) : 'unvollständig'}<br>${esc(k.ort)}</p></div><button data-a="kptake" data-id="${i}">Zurückholen</button></div>`).join('')}</div>` : '<p>Hier liegt keine Kopie. Schließ die Festplatte an oder gib den Ordner an, den du damals gewählt hast.</p>'}
      <form class="stack" data-s="kopiesuche"><label class="f">In einem anderen Ordner suchen<input name="ort" id="kp-such" required autocomplete="off" spellcheck="false"></label><div><button>Suchen</button></div></form>`);
  }
  async function take(i, b) {
    const k = found[i]; b.disabled = true; b.textContent = 'Holt zurück …'; let r; try { r = await post('zurueck', { ort: k.ort, id: k.id }) } catch (e) { b.disabled = false; b.textContent = 'Zurückholen'; return err(e) }
    // Der Server meldet die neuen Einträge selbst. Auf einem leeren ContentOS auf das erste Projekt warten
    for (let n = 0; r.neu && !projs().length && n < 50; n++) await new Promise(x => setTimeout(x, 100)); if (!P() && projs().length) setPid(projs()[0].id); if (projs().length) wizEnd(); DG.close(); render();
    const t = r.neu || r.videos ? `${r.neu} ${r.neu === 1 ? 'Eintrag' : 'Einträge'} und ${r.videos} ${r.videos === 1 ? 'Video' : 'Videos'} zurückgeholt.` : 'Alles war schon da.'; r.fehlt ? oops(`${t} ${r.fehlt} ${r.fehlt === 1 ? 'Datei fehlte' : 'Dateien fehlten'} in der Kopie.`) : toast(t);
  }
  Object.assign(MORE.click, { kpset: () => setup(), kppick: i => pick(offer.orte[i].path), kpback: () => backSheet(), kptake: take, kpnow: async () => { try { st = await post('jetzt') } catch (e) { return err(e) } load() },
    kpoff: async () => { const ort = st.ort; try { st = await post('aus') } catch (e) { return err(e) } render(); toast('Ausgeschaltet. Die vorhandene Kopie bleibt liegen.', 'Rückgängig', () => pick(ort)) } });
  Object.assign(MORE.submit, { kopie: f => pick(f.ort.value), kopiesuche: f => backSheet(f.ort.value) });
  return { load, alarm, panel: () => `<div id="kopie">${body()}</div>` };
})();
