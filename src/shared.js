// Liest app/shared.js, app/edit.js, app/merge.js und app/film.js ein, damit Kanäle, Formate, Grafiken und die Schnittregeln nur an einer Stelle stehen.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const code = ['shared.js', 'edit.js', 'merge.js', 'film.js'].map(f => readFileSync(new URL('../app/' + f, import.meta.url), 'utf8')).join('\n');
export const { CATALOG, ST, FMT, FONTS, TPL_PROJ, GFX, STYLES, TURNS, SOUNDS, needsPic, Days, Edit, Merge, Film } = vm.runInNewContext(code + '\n;({CATALOG,ST,FMT,FONTS,TPL_PROJ,GFX,STYLES,TURNS,SOUNDS,needsPic,Days,Edit,Merge,Film})');
