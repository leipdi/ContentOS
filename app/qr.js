// QR-Bild aus einem Text, ohne Zusatzpaket. Kann nur, was der Verbindungscode braucht: Bytes, Fehlerschutz L, Größen 1 bis 20 (bis 858 Zeichen).
// Aufbau nach ISO 18004: Daten in Blöcke teilen, Prüfbytes dazu, im Zickzack einzeichnen, die ruhigste von acht Masken nehmen.
var QR = (() => {
  const ECC = [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28], BLOCKS = [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8];
  const room = v => { let r = (16 * v + 128) * v + 64; if (v > 1) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v > 6) r -= 36 } return r >> 3 };
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >> 7) * 0x11d); z ^= ((y >> i) & 1) * x } return z };
  function check(data, n) {
    const g = Array(n).fill(0); g[n - 1] = 1; let r = 1; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { g[j] = mul(g[j], r); if (j + 1 < n) g[j] ^= g[j + 1] } r = mul(r, 2) }
    const out = Array(n).fill(0); for (const b of data) { const f = b ^ out.shift(); out.push(0); g.forEach((c, i) => { out[i] ^= mul(c, f) }) } return out;
  }
  const MASK = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];

  // Liefert ein Feld aus Zeilen, true ist schwarz
  function make(text) {
    const bytes = [...new TextEncoder().encode(text)]; let v = 1; const cap = v => room(v) - ECC[v - 1] * BLOCKS[v - 1]; while (v <= 20 && bytes.length * 8 + 4 + (v < 10 ? 8 : 16) > cap(v) * 8) v++; if (v > 20) throw Error('Text ist zu lang für ein QR-Bild');
    const bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1) }; put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    put(0, Math.min(4, cap(v) * 8 - bits.length)); while (bits.length % 8) bits.push(0); const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let p = 0xec; data.length < cap(v); p ^= 0xec ^ 0x11) data.push(p);
    // Die hinteren Blöcke sind ein Byte länger, wenn es nicht glatt aufgeht
    const nb = BLOCKS[v - 1], ne = ECC[v - 1], all = room(v), short = nb - all % nb, len = Math.floor(all / nb) - ne, D = [], E = []; for (let i = 0, k = 0; i < nb; i++) { const d = data.slice(k, k += len + (i >= short)); D.push(d); E.push(check(d, ne)) }
    const code = []; for (let i = 0; i <= len; i++) for (const d of D) if (i < d.length) code.push(d[i]); for (let i = 0; i < ne; i++) for (const e of E) code.push(e[i]);

    const n = v * 4 + 17, m = Array.from({ length: n }, () => Array(n).fill(false)), fix = m.map(r => r.slice()), set = (x, y, b) => { if (x < 0 || y < 0 || x >= n || y >= n) return; m[y][x] = !!b; fix[y][x] = true };
    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4) }
    if (v > 1) { const a = Math.floor(v / 7) + 2, s = Math.ceil((v * 4 + 4) / (a * 2 - 2)) * 2, pos = [6]; for (let p = n - 7; pos.length < a; p -= s) pos.splice(1, 0, p); pos.forEach((cx, i) => pos.forEach((cy, j) => { if ((!i && !j) || (!i && j === a - 1) || (i === a - 1 && !j)) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1) })) }
    if (v > 6) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >> 11) * 0x1f25); const b = v << 12 | r; for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, b >> i & 1); set(c, a, b >> i & 1) } }
    const format = k => { let r = 1 << 3 | k; const d = r; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >> 9) * 0x537); const b = (d << 10 | r) ^ 0x5412, at = i => b >> i & 1;
      for (let i = 0; i < 6; i++) set(8, i, at(i)); set(8, 7, at(6)); set(8, 8, at(7)); set(7, 8, at(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, at(i)); for (let i = 0; i < 8; i++) set(n - 1 - i, 8, at(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, at(i)); set(8, n - 8, 1) };
    format(0); let i = 0; for (let right = n - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) { const x = right - j, y = (right + 1) & 2 ? k : n - 1 - k; if (!fix[y][x] && i < code.length * 8) { m[y][x] = !!(code[i >> 3] >> (7 - (i & 7)) & 1); i++ } } }

    // Große Flächen und Muster, die wie die Ecken aussehen, stören beim Scannen
    const flip = k => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fix[y][x] && !MASK[k](x, y)) m[y][x] = !m[y][x] };
    const bad = () => { let s = 0, dark = 0; const lines = [...m, ...m.map((_, x) => m.map(r => r[x]))].map(r => r.map(b => b ? 1 : 0).join('')); for (const l of lines) { for (const r of l.match(/0{5,}|1{5,}/g) || []) s += r.length - 2; for (const p of ['00001011101', '10111010000']) for (let at = l.indexOf(p); at >= 0; at = l.indexOf(p, at + 1)) s += 40 }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { dark += m[y][x]; if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) s += 3 } return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10 };
    let best = 0, low = Infinity; for (let k = 0; k < 8; k++) { flip(k); format(k); const s = bad(); if (s < low) { low = s; best = k } flip(k) } flip(best); format(best); return m;
  }
  // Immer schwarz auf weiß mit Rand, auch im dunklen Design, sonst erkennen es manche Kameras nicht
  function svg(text, label = 'QR-Bild') { const m = make(text), n = m.length + 8; return `<svg class="qr" role="img" aria-label="${label}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path d="${m.map((r, y) => r.map((b, x) => b ? `M${x + 4} ${y + 4}h1v1h-1z` : '').join('')).join('')}"/></svg>` }
  return { make, svg };
})();
