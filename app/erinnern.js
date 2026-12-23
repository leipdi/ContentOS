// Erinnert zur geplanten Zeit ans Posten, solange ContentOS offen ist. Gilt für alle Projekte, einstellbar pro Gerät.
// Der obere Teil rechnet nur, ohne Browser-Funktionen
const Remind = {
  key: p => `${p.id}|${p.date}|${p.time || '18:00'}`,
  // YouTube veröffentlicht ein geplantes Video selbst. Ist sonst nichts zu tun, wird nicht erinnert
  self: p => !!p.channels?.length && p.channels.every(c => p.posted?.[c] || (c === 'youtube' && p.hoch?.youtube?.plan)),
  // Was heute dran ist oder war, noch nicht online ist und noch nicht gemeldet wurde. today: 2026-01-31, clock: 18:00
  due: (posts, seen, today, clock) => posts.filter(p => p.date === today && p.status !== 'live' && !Remind.self(p) && (p.time || '18:00') <= clock && !seen.includes(Remind.key(p))).sort((a, b) => (a.time || '18:00').localeCompare(b.time || '18:00'))
};

/* ---------- Oberfläche ---------- */
const canNotify = () => 'Notification' in window && Notification.permission === 'granted';
// In der Desktop-App holt window.focus() ein verkleinertes Fenster nicht zurück. Dort übernimmt das desktop/main.js
const toFront = () => /Electron/.test(navigator.userAgent) ? window.open(location.origin) : window.focus();
function remind() {
  if (!S.ready || inSetup() || !ls.get('erinnern', true)) return;
  // Beim Aufnehmen und am Teleprompter stört jede Meldung. Sie kommt danach
  if (R.rec?.state === 'recording' || F.rec || TD.open) return;
  const now = new Date(), today = iso(now), seen = ls.get('erinnert', []).filter(k => k.split('|')[1] === today), L = Remind.due(Object.values(S.posts).filter(projOf), seen, today, `${p2(now.getHours())}:${p2(now.getMinutes())}`);
  if (!L.length || (document.hidden && !canNotify())) return;
  ls.set('erinnert', [...seen, ...L.map(Remind.key)]);
  const p = L[0], ready = nextStage(p) === 'posten', time = p.time || '18:00', title = L.length > 1 ? `${L.length} Posts sind dran` : ready ? 'Zeit zum Posten' : 'Für jetzt geplant, aber noch nicht fertig';
  const names = L.slice(0, 3).map(q => `„${q.title || 'Ohne Titel'}“`).join(', ') + (L.length > 3 ? ` und ${L.length - 3} weitere` : ''), text = `${names}, geplant für ${time} Uhr${L.length > 1 ? ' und später' : ''}`;
  const show = () => L.length > 1 ? go('heute', true) : openPost(p.id);
  if (canNotify() && !document.hasFocus()) { const n = new Notification(title, { body: text, tag: 'contentos-posten' }); n.onclick = () => { toFront(); n.close(); show() } }
  else toast(`${title}: ${text}.`, 'Öffnen', show);
}
setInterval(remind, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(remind, 600) });

function remindRow() {
  const on = ls.get('erinnern', true), can = 'Notification' in window ? Notification.permission : 'denied';
  return setRow('Ans Posten erinnern', 'Meldet sich zur geplanten Zeit, solange ContentOS offen ist. Für unterwegs gibt es unter „Sicherung“ den Plan als Kalenderdatei mit Erinnerungen.', flip('data-remind id="j-remind"', on, 'Ans Posten erinnern'),
    !on || can === 'granted' ? '' : can === 'default' ? '<div><button data-a="notifyok">Auch melden, wenn ContentOS im Hintergrund ist</button></div>' : '<p class="small sub">Im Hintergrund kann ContentOS sich nicht melden, weil Mitteilungen in diesem Browser abgeschaltet sind.</p>');
}
MORE.click.notifyok = async () => { await Notification.requestPermission(); render() };
document.addEventListener('change', e => { if (e.target.dataset?.remind != null) { ls.set('erinnern', e.target.checked); render() } });
