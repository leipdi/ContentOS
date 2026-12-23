// Sieht bei GitHub nach, ob es eine neuere Version gibt. Es wird nichts geladen und nichts installiert, und deine Inhalte bleiben hier.
// Zum Testen: CONTENTOS_NEU auf eine andere Adresse setzen oder auf „aus“
const REPO = 'leipdi/ContentOS', KEEP = 6 * 36e5, FILE = { win32: 'ContentOS-Setup.exe', darwin: 'ContentOS-Mac.dmg' };
const parts = v => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v))?.slice(1).map(Number);
export const newer = (a, b) => { const x = parts(a), y = parts(b); if (!x || !y) return false; const i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] > y[i] };

let last = { at: 0, tag: '' };
export async function news(version, platform = process.platform) {
  const url = process.env.CONTENTOS_NEU || `https://api.github.com/repos/${REPO}/releases/latest`; if (url === 'aus') return { neu: '' };
  if (last.url !== url || Date.now() - last.at > KEEP) {
    const r = await fetch(url, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'ContentOS' }, signal: AbortSignal.timeout(6000) }).then(r => r.ok ? r.json() : null).catch(() => null);
    // Ohne Internet beim nächsten Mal wieder versuchen
    if (!r) return { neu: '' };
    // Der Installer hängt erst einige Minuten nach dem Veröffentlichen dran. Vorher wäre der Hinweis verfrüht
    const ready = !FILE[platform] || (r.assets || []).some(a => a.name === FILE[platform]);
    if (!ready) return { neu: '' };
    last = { url, at: Date.now(), tag: String(r.tag_name || '') };
  }
  return newer(last.tag, version) ? { neu: last.tag.replace(/^v/, ''), url: `https://github.com/${REPO}/releases/tag/${last.tag}` } : { neu: '' };
}
