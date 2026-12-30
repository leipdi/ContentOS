// Einstellungen: links die Bereiche, rechts immer nur einer. Alles gilt sofort, es gibt keinen Knopf zum Speichern.
// Jeder Bereich hat eine Adresse (#mehr-konto). Auf dem Handy kommt zuerst die Liste, dann der Bereich.
// Oben stehen die Bereiche des Projekts, darunter die für ContentOS. Ein neuer Kanal mit Anmeldung (wie tiktok.js) kommt in CONNECT dazu.
const SETS = [
  ['projekt', 'Projekt', 'M4 7h6l2 2.5h8V19H4z', 1], ['kanaele', 'Kanäle', 'M12 12.500v.1M8.500 16a5 5 0 0 1 0-7M15.500 9a5 5 0 0 1 0 7M5.800 18.500a8.500 8.500 0 0 1 0-12M18.200 6.500a8.500 8.500 0 0 1 0 12', 1], ['ablauf', 'Ablauf und Formate', 'M5 6h.1M5 12h.1M5 18h.1M9 6h11M9 12h11M9 18h11', 1],
  ['allgemein', 'Allgemein', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5'], ['claude', 'Claude und vidIQ', ''], ['konto', 'Konto und Geräte', 'M4 5h16v11H4zM9 20h6M12 16v4'], ['sicherung', 'Sicherung', 'M12 4v11M7.500 10.500L12 15l4.500-4.500M5 19.500h14'], ['tasten', 'Tastenkürzel', 'M3 6.500h18v11H3zM7 10.500h.1M12 10.500h.1M17 10.500h.1M8 14h8']
];
const setList = () => SETS.filter(s => s[0] !== 'konto' || window.KONTO), CONNECT = () => [window.TIKTOK, window.YOUTUBE].filter(Boolean);
const setAt = () => setList().some(s => s[0] === S.set) ? S.set : 'projekt';
const goSet = k => { if (DG.open) DG.close(); if (location.hash === '#mehr-' + k) { S.set = k; S.view = 'mehr'; render() } else location.hash = 'mehr-' + k };
const SETALARM = { kanaele: () => CONNECT().some(c => c.alarm()), konto: () => window.KONTO?.alarm(), sicherung: () => window.LOCAL?.alarm() };
// Roter Punkt: Hier stimmt etwas nicht
const setDots = () => $$('#setn [data-id]').forEach(b => { const on = !!SETALARM[b.dataset.id]?.(); b.classList.toggle('alarm', on); on ? b.setAttribute('aria-label', b.textContent + ', braucht dich') : b.removeAttribute('aria-label') });

// Eine Zeile: links, worum es geht, rechts die Bedienung. more steht darunter über die ganze Breite
const setRow = (t, sub, ctl = '', more = '') => `<div class="srow"><div><h3>${t}</h3>${sub ? `<p class="small sub">${sub}</p>` : ''}</div>${ctl ? `<div class="sctl">${ctl}</div>` : ''}${more ? `<div class="smore">${more}</div>` : ''}</div>`;
const setOk = t => `<span class="sok">${esc(t)}</span>`, setBox = (body, t = '') => `<section class="panel sbox">${t ? `<h2>${t}</h2>` : ''}${body}</section>`;
const flip = (attr, on, label) => `<input type="checkbox" class="flip" role="switch" ${attr}${on ? ' checked' : ''} aria-label="${esc(label)}">`;
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

const SETV = {
  projekt() {
    const p = P(), l = look(p), days = [...(p.days || [])].sort((a, b) => (a + 6) % 7 - (b + 6) % 7).map(d => WD[d]).join(', '), n = (p.series || []).length, edit = (i, t) => `<button data-a="editproj" data-id="${i}" aria-label="${t} bearbeiten">Bearbeiten</button>`;
    return setBox(setRow('Name und Ton', [p.handle, p.audience && 'Für ' + p.audience].filter(Boolean).map(esc).join('. ') || 'Für wen ist der Content, und wie soll er klingen?', edit(0, 'Name und Ton'))
      + setRow('Themen', (p.pillars || []).map(x => esc(x.n)).join(', ') || 'Noch keine', edit(1, 'Themen'))
      + setRow('Look', `${hasCol(p) ? 'Eigene Farben' : 'Neutral'}, Schrift ${esc(l.font)}${p.logo ? ', mit Logo' : ''}`, `<span class="duo" aria-hidden="true"><i style="background:${l.main}"></i><i style="background:${l.accent}"></i></span>${edit(2, 'Look')}`)
      + (hasCol(p) ? setRow('Oberfläche in Projektfarben', 'Färbt auch ContentOS selbst, solange dieses Projekt offen ist.', flip('data-tint id="j-tintnow"', p.tint, 'Oberfläche in Projektfarben')) : '')
      + setRow('Rhythmus', `${p.goal || 1} ${p.goal > 1 ? 'Posts' : 'Post'} pro Woche${days ? `: ${days}` : ''}, meist um ${esc(p.time || '18:00')}`, edit(3, 'Rhythmus'))
      + setRow('Serien', n ? (p.series).map(s => esc(s.n)).join(', ') : 'Posts mit festem Wochentag', '<button data-a="series">Verwalten</button>'))
      + setBox(setRow('Weiteres Projekt', 'Jedes Projekt hat eigene Kanäle, Themen und Farben.', '<button data-a="newproj">Neues Projekt</button>'));
  },
  kanaele() {
    const p = P(), own = S.config.main?.channels || [], mine = p.channels || [];
    return `${CONNECT().map(c => c.panel()).join('')}${setBox(`<p class="small sub">Die eingeschalteten Kanäle sind bei jedem neuen Post schon ausgewählt.</p>${Object.keys(CH).map(k => setRow(chN(k), '', `${own.some(c => c.id === k) ? `<button class="quiet" data-a="delch" data-id="${esc(k)}">Entfernen</button>` : ''}${flip(`data-usech="${esc(k)}" id="uc-${esc(k)}"`, mine.includes(k), CH[k].n)}`)).join('')}`, 'Wo du postest')}
      <form class="panel" data-s="addch"><h2>Eigener Kanal</h2><div class="g2 wide"><label class="f">Name<input id="c-n" name="n" required placeholder="z. B. Discord"></label><label class="f">Seite zum Hochladen, wenn es eine gibt<input id="c-u" name="u" type="url" placeholder="https://"></label></div><div><button>Kanal anlegen</button></div></form>`;
  },
  ablauf() {
    const p = P(), f = flow();
    return setBox(`<p class="small sub">Diese Schritte geht jeder Post durch. Tipp auf einen Namen, um ihn zu ändern. Der erste und der letzte bleiben.</p><ol class="flowl">${f.map(([k, n], i) => `<li><input data-flow="${esc(k)}" id="fl-${i}" value="${esc(n)}" aria-label="Schritt ${i + 1}">${i && i < f.length - 1 ? `<button class="icon quiet" data-a="flowup" data-id="${i}" aria-label="${esc(n)} nach vorn"${i < 2 ? ' disabled' : ''}>${icon('M6 15l6-6 6 6', 18)}</button><button class="icon quiet" data-a="flowdel" data-id="${i}" aria-label="${esc(n)} entfernen">${icon('M6 6l12 12M18 6L6 18', 18)}</button>` : ''}</li>`).join('')}</ol><div class="row"><button data-a="flowadd">Schritt hinzufügen</button>${p.flow ? '<button class="quiet" data-a="flowreset">Auf Standard zurücksetzen</button>' : ''}</div>`, 'Arbeitsschritte')
      + setBox(`<p class="small sub">Ausgeschaltete Formate tauchen in der Auswahl nicht auf.</p>${FMT.map(x => setRow(esc(x.name), esc(x.use || ''), flip(`data-fo="${x.id}" id="fo-${x.id}"`, !(p.fmtOff || []).includes(x.id), x.name))).join('')}<div class="row"><button data-a="newfmt">Eigenes Format</button></div>`, 'Formate');
  },
  allgemein() {
    const m = ls.get('mode', ''), v = window.LOCAL?.version(), WHAT = { ideen: 'Ideen sammeln und Vorschläge holen', plan: 'Monat, Arbeitsstand und Drehtag', schnitt: 'Alle Videos schneiden, ohne Umweg über den Post', motion: 'Animierte Grafiken als eigenes Video', zahlen: 'Dashboards und Auswertung' };
    return setBox(`<div class="modes" role="radiogroup" aria-label="Darstellung">${[['', 'Wie der Computer', 'auto'], ['light', 'Hell', 'hell'], ['dark', 'Dunkel', 'dunkel']].map(([k, n, c]) => `<label><i class="${c}" aria-hidden="true"><b></b><b></b></i><span><input type="radio" name="mode" data-mode="${k}"${m === k ? ' checked' : ''}>${n}</span></label>`).join('')}</div><p class="small sub">Gilt nur auf diesem Gerät.</p>`, 'Darstellung')
      + setBox(`<p class="small sub">Was du nicht brauchst, verschwindet aus der Leiste. Gilt für alle Projekte.</p>${MODULES.map(([k, n]) => setRow(n, WHAT[k], flip(`data-mod="${k}" id="mod-${k}"`, hasMod(k), n))).join('')}`, 'Bereiche in der Leiste')
      + setBox(remindRow(), 'Erinnerung')
      + setBox(setRow('ContentOS', `${v ? `Version ${esc(v)}. ` : ''}Läuft auf deinem Computer, deine Inhalte gehören dir.`, desk ? '<button data-a="install">Als Programm installieren</button>' : '') + (window.LOCAL?.news() || ''));
  },
  claude: () => setBox(window.LOCAL ? LOCAL.claudeSet() : setRow('Claude', sample ? 'Verbunden' : 'Hier nicht verfügbar'), `${CL} Claude`)
    + setBox(setRow('Zahlen und Beispiele', 'Von Instagram, TikTok und YouTube, über dein vidIQ-Konto.', '', `<p class="small">${mcp ? 'Über dein Claude-Konto erreichbar.' : window.LOCAL ? 'Frag dafür im Claude-Chat, dort ist vidIQ nutzbar.' : 'Nicht verbunden.'}</p>`), 'vidIQ'),
  konto: () => window.KONTO.panel(),
  sicherung: () => setBox(setRow('Alles sichern', 'Alle Projekte in einer Datei, ohne Aufnahmen und Videos.', '<button class="pri" data-a="backup">Herunterladen</button>') + setRow('Nur dieses Projekt', `„${esc(P().name)}“ zum Weitergeben oder Aufheben.`, '<button data-a="backup1">Herunterladen</button>')
    + setRow('Sicherung einspielen', 'Ergänzt, was fehlt. Vorhandenes bleibt, wie es ist.', '<label class="btn">Datei wählen<input type="file" id="restore" accept=".json,application/json"></label>') + setRow('Plan als Kalenderdatei', 'Für den Kalender auf dem Handy oder Computer, mit Erinnerung zur geplanten Zeit.', '<button data-a="ics">Herunterladen</button>'))
    + (window.LOCAL ? setBox(KOPIE.panel()) + setBox(setRow('Papierkorb', 'Gelöschte Posts und Projekte bleiben 30 Tage erhalten.', '<button data-a="bin">Ansehen</button>') + LOCAL.space() + LOCAL.history() + LOCAL.folder()) : ''),
  tasten: () => setBox(keysHtml())
};

V.mehr = () => {
  const at = setAt(), L = setList(), it = ([k, n, d]) => `<button data-a="setgo" data-id="${k}"${k === at ? ' aria-current="true"' : ''}>${k === 'claude' ? CL : icon(d, 18)}<span>${n}</span></button>`;
  return `<div class="wrap setw"><div class="setl${S.set ? ' open' : ''}"><nav id="setn" aria-label="Einstellungen"><h1>Einstellungen</h1><h2>${swatch(P())}<span>${esc(P().name)}</span></h2>${L.filter(s => s[3]).map(it).join('')}<h2>ContentOS</h2>${L.filter(s => !s[3]).map(it).join('')}</nav>
    <div class="sets"><div class="seth"><button class="icon quiet setback" data-a="nav" data-id="mehr" aria-label="Alle Einstellungen">${arrow(-1)}</button><h1>${L.find(s => s[0] === at)[1]}</h1></div>${SETV[at]()}</div></div></div>`;
};
after.mehr = () => { setDots(); if (setAt() === 'sicherung' && window.LOCAL) { LOCAL.showSpace(); KOPIE.load() } };
