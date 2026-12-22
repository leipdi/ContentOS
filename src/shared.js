// Liest app/shared.js und app/edit.js ein, damit Kanäle, Formate, Grafiken und die Schnittregeln nur an einer Stelle stehen.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const code = ['shared.js', 'edit.js'].map(f => readFileSync(new URL('../app/' + f, import.meta.url), 'utf8')).join('\n');
export const { CATALOG, ST, FMT, FONTS, TPL_PROJ, GFX, STYLES, Edit } = vm.runInNewContext(code + '\n;({CATALOG,ST,FMT,FONTS,TPL_PROJ,GFX,STYLES,Edit})');
