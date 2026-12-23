// Mediakit: eine Seite für Firmen, aus den Zahlen in ContentOS. Du ergänzt nur, was die App nicht wissen kann.
// Der obere Teil sind reine Regeln ohne Browser-Funktionen, damit test/test.js sie prüfen kann.
const Kit = (() => {
  const mid = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : null };
  const REACT = ['likes', 'comments', 'shares', 'saves'];
  // Pro Kanal: letzter Followerstand, mittlere Aufrufe und Reaktionen der Posts seit `since`.
  // Der mittlere Wert statt des Durchschnitts, damit ein einzelner Ausreißer nichts verspricht, was sonst nicht eintritt
  function channels(posts, stats, list, since) {
    return list.map(channel => {
      const last = stats.filter(s => s.channel === channel && Number(s.followers)).sort((a, b) => a.date < b.date ? -1 : 1).at(-1);
      const M = posts.filter(p => p.status === 'live' && p.date >= since).map(p => p.metrics?.[channel]).filter(m => Number(m?.views) > 0), rated = M.filter(m => REACT.some(k => Number(m[k]) > 0));
      return { channel, followers: last ? Number(last.followers) : null, date: last?.date || null, posts: M.length, views: mid(M.map(m => Number(m.views))), rate: rated.length >= 3 ? mid(rated.map(m => REACT.reduce((a, k) => a + Number(m[k] || 0), 0) / m.views * 100)) : null };
    }).filter(c => c.followers || c.posts);
  }
  // PDF mit einer Seite in A4, die aus einem JPEG besteht. Dafür braucht es keine Bibliothek
  function pdf(jpeg, w, h, title) {
    const enc = new TextEncoder(), parts = [], at = []; let size = 0;
    const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); size += b.length };
    const obj = (n, head, stream) => { at[n] = size; put(`${n} 0 obj\n${head}\n`); if (stream) { put('stream\n'); put(stream); put('\nendstream\n') } put('endobj\n') };
    // Titel als UTF-16, sonst werden Umlaute im PDF-Programm falsch angezeigt
    const hex = 'FEFF' + [...Array(title.length)].map((_, i) => title.charCodeAt(i).toString(16).padStart(4, '0')).join('').toUpperCase(), page = 'q 595.28 0 0 841.89 0 0 cm /I Do Q';
    put('%PDF-1.4\n%'); put(new Uint8Array([226, 227, 207, 211, 10]));
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /I 4 0 R >> >> /Contents 5 0 R >>');
    obj(4, `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
    obj(5, `<< /Length ${page.length} >>`, enc.encode(page)); obj(6, `<< /Title <${hex}> >>`);
    const xref = size; put(`xref\n0 7\n0000000000 65535 f \n${[1, 2, 3, 4, 5, 6].map(n => String(at[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(size); let o = 0; for (const b of parts) { out.set(b, o); o += b.length } return out;
  }
  return { channels, pdf };
})();

/* ---------- Oberfläche ---------- */
const KITF = [['about', 'Wofür stehst du?', 'Zwei Sätze: worum es geht und warum dir Leute zuhören.', 3], ['who', 'Wer schaut dir zu?', 'z. B. 60 % Frauen, meist 25 bis 34, vor allem Deutschland. Steht in den Insights deiner Kanäle.', 2], ['offer', 'Was bietest du an?', 'Eine Sache pro Zeile, z. B. ein Reel mit drei Storys', 3], ['mail', 'Kontakt', 'E-Mail-Adresse für Anfragen', 1]];
const kitPosts = () => { const since = iso(add(new Date, -90)); return live().filter(p => p.date >= since && sumM(p, 'views')).sort((a, b) => sumM(b, 'views') - sumM(a, 'views')) };

// Ausgewählte Posts. Sind alle älter als 90 Tage, springen die drei meistgesehenen ein, sonst wäre der Platz auf einmal leer
const kitTop = () => { const L = kitPosts(), want = P().kit?.top, hit = L.filter(p => want?.includes(p.id)); return hit.length || want && !want.length ? hit : L.slice(0, 3) };

function kitSheet() {
  const k = P().kit || {}, chosen = kitTop(), on = chosen.map(p => p.id), top = [...new Set([...kitPosts().slice(0, 8), ...chosen])];
  sheet('Mediakit', `<p class="lead">Eine Seite für Firmen, die mit dir arbeiten wollen. Die Zahlen kommen aus ContentOS, der Rest von dir.</p>
  <div class="kitg"><form data-s="kit" class="stack" id="kitf">${KITF.map(([id, n, h, r]) => `<label class="f">${n}${r > 1 ? `<textarea id="kit-${id}" data-kit="${id}" rows="${r}" placeholder="${esc(h)}">${esc(k[id] || '')}</textarea>` : `<input id="kit-${id}" data-kit="${id}" placeholder="${esc(h)}" value="${esc(k[id] || '')}">`}</label>`).join('')}
  ${top.length ? `<fieldset class="stack"><legend>Diese Posts zeigen, höchstens drei</legend>${top.map(p => `<label class="row nowrap ck"><input type="checkbox" data-kittop="${esc(p.id)}"${on.includes(p.id) ? ' checked' : ''}> <span>${esc(p.title)}<span class="sub"> ${short(sumM(p, 'views'))}</span></span></label>`).join('')}</fieldset>` : ''}
  <div class="row"><button class="pri">Als PDF speichern</button><button type="button" data-a="kitpng">Als Bild speichern</button></div>
  <p class="small sub">Prüf die Zahlen, bevor du die Seite verschickst. Sie sind so aktuell wie dein letzter Eintrag. Preise nennst du am besten erst auf Anfrage, dann kannst du noch verhandeln.</p></form>
  <canvas id="kitc" width="1240" height="1754" role="img" aria-label="Vorschau des Mediakits"></canvas></div>`);
  kitDraw();
}
// Text umbrechen. Zu Langes endet mit drei Punkten, damit nichts über die Seite hinausläuft
function kitText(c, text, x, y, w, lh, max) {
  const L = []; for (const para of String(text).split('\n')) { let l = ''; for (const word of para.split(/\s+/)) { const t = l ? l + ' ' + word : word; if (c.measureText(t).width > w && l) { L.push(l); l = word } else l = t } if (l) L.push(l) }
  const cut = L.slice(0, max); if (L.length > max) cut[max - 1] = cut[max - 1].replace(/\s*\S*$/, '') + ' …';
  cut.forEach((l, i) => { while (l.length > 2 && c.measureText(l).width > w) l = l.slice(0, -2) + '…'; c.fillText(l, x, y + i * lh) }); return y + cut.length * lh;
}
async function kitDraw() {
  const cv = $('#kitc'); if (!cv) return; const l = mp(), pr = P(), k = pr.kit || {}; await Promise.all([Motion.fonts(l), Motion.fonts({ font: 'Schibsted Grotesk' })]); if (!cv.isConnected) return;
  const c = cv.getContext('2d'), W = 1240, H = 1754, M = 90, IW = W - 2 * M, body = '"Schibsted Grotesk",sans-serif', head = `"${l.font}",${body}`, hw = Motion.weight(l.font), on = Motion.on(l.main), f = (s, w = 400, fam = body) => { c.font = `${w} ${s}px ${fam}` };
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  // Kopf
  c.fillStyle = l.main; c.fillRect(0, 0, W, 400); c.fillStyle = on; let size = 92; f(size, hw, head); while (c.measureText(pr.name).width > IW && size > 40) f(size -= 4, hw, head); c.fillText(pr.name, M, 165);
  f(30, 600); if (pr.handle) c.fillText('@' + pr.handle.replace(/^@/, ''), M, 215); f(31); kitText(c, k.about || pr.audience || '', M, 275, IW, 42, 3);
  // Kanäle
  const since = iso(add(new Date, -90)), C = Kit.channels(live(), stats(), (pr.channels || []).filter(x => CH[x]), since).slice(0, 4), title = (t, y) => { c.fillStyle = '#111'; f(34, 800); c.fillText(t, M, y); return y + 26 };
  let y = title('Reichweite', 480); const cols = [M, M + 370, M + 640, M + 890];
  c.fillStyle = '#5c5c62'; f(23); ['', 'Follower', 'Aufrufe pro Post', 'Reaktionen'].forEach((t, i) => c.fillText(t, cols[i], y + 24)); y += 44;
  for (const r of C) { c.fillStyle = '#dddde0'; c.fillRect(M, y, IW, 2); c.fillStyle = '#111'; f(30, 700); c.fillText(CH[r.channel].n, cols[0], y + 50); f(38, 800); [r.followers ? short(r.followers) : '–', r.views ? short(Math.round(r.views)) : '–', r.rate != null ? nf(r.rate, 1) + ' %' : '–'].forEach((t, i) => c.fillText(t, cols[i + 1], y + 52)); y += 78 }
  if (!C.length) { c.fillStyle = '#5c5c62'; f(27); c.fillText('Noch keine Zahlen eingetragen.', M, y + 40); y += 70 }
  c.fillStyle = '#5c5c62'; f(21); y = kitText(c, 'Mittlerer Wert der Posts aus den letzten 90 Tagen. Reaktionen: Likes, Kommentare, Geteiltes und Gespeichertes im Verhältnis zu den Aufrufen.', M, y + 32, IW, 28, 2) + 48;
  if (k.who) { y = title('Wer zuschaut', y); c.fillStyle = '#333'; f(28); y = kitText(c, k.who, M, y + 26, IW, 38, 2) + 40 }
  // Posts und Angebot nebeneinander
  const chosen = kitTop().slice(0, 3), colW = (IW - 70) / 2, top = y; let y1 = y, y2 = y;
  if (chosen.length) { y1 = title('Lief besonders gut', top) + 22; for (const p of chosen) { c.fillStyle = '#111'; f(27, 600); y1 = kitText(c, p.title, M, y1 + 8, colW, 34, 2); c.fillStyle = '#5c5c62'; f(24); c.fillText(`${short(sumM(p, 'views'))} Aufrufe`, M, y1 + 2); y1 += 52 } }
  const x2 = chosen.length ? M + colW + 70 : M; c.save(); c.translate(x2 - M, 0); if (k.offer) { y2 = title('Das biete ich an', top) + 30; const offers = k.offer.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 6), end = H - 160, lines = y2 + offers.length * 84 > end ? 1 : 2; for (const o of offers) { if (y2 > end) break; c.fillStyle = l.own ? l.main : '#111'; c.fillRect(M, y2 - 15, 12, 12); c.fillStyle = '#333'; f(27); y2 = kitText(c, o, M + 30, y2, (chosen.length ? colW : IW) - 30, 35, lines) + 14 } } c.restore();
  y = Math.max(y1, y2) + 30; const T = (pr.pillars || []).map(x => x.n).filter(Boolean); if (T.length && y < H - 290) { y = title('Meine Themen', y); c.fillStyle = '#333'; f(28); kitText(c, T.join(', '), M, y + 26, IW, 38, 2) }
  c.fillStyle = l.main; c.fillRect(0, H - 130, W, 130); c.fillStyle = on; for (let s = 32; s > 13; s--) { f(s, 700); if (c.measureText(k.mail || '').width <= IW - 330) break } kitText(c, k.mail || '', M, H - 55, IW - 330, 30, 1); f(22); c.textAlign = 'right'; c.fillText('Stand ' + fmtD(new Date, { month: 'long', year: 'numeric' }), W - M, H - 57); c.textAlign = 'left';
}
const kitBlob = (type, q) => new Promise(r => $('#kitc').toBlob(r, type, q));
let kitT;
// Kurz warten, damit nicht jeder Buchstabe gespeichert und gezeichnet wird. Beim Speichern der Datei gilt immer der letzte Stand
const kitSave = async () => { clearTimeout(kitT); kitT = 0; save('projects', P()); await kitDraw() };
document.addEventListener('input', e => { const id = e.target.dataset?.kit; if (!id) return; const p = P(); (p.kit ??= {})[id] = e.target.value; clearTimeout(kitT); kitT = setTimeout(kitSave, 350) });
document.addEventListener('change', e => { if (e.target.dataset?.kittop === undefined) return; const on = $$('[data-kittop]').filter(x => x.checked); if (on.length > 3) { e.target.checked = false; return toast('Mehr als drei passen nicht auf die Seite.') } (P().kit ??= {}).top = on.map(x => x.dataset.kittop); kitSave() });
document.addEventListener('close', () => { if (kitT) { clearTimeout(kitT); kitT = 0; save('projects', P()) } }, true);
Object.assign(MORE.click, { kit: kitSheet, kitpng: async () => { await kitSave(); if (await saveFile(fileN(P().name, 'Mediakit') + '.png', await kitBlob('image/png'))) toast('Bild gespeichert') } });
MORE.submit.kit = async () => { await kitSave(); const cv = $('#kitc'), j = new Uint8Array(await (await kitBlob('image/jpeg', .93)).arrayBuffer()); if (await saveFile(fileN(P().name, 'Mediakit') + '.pdf', new Blob([Kit.pdf(j, cv.width, cv.height, `Mediakit ${P().name}`)], { type: 'application/pdf' }))) toast('PDF gespeichert') };
