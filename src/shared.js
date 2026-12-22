// Liest app/shared.js ein, damit Kanäle, Formate und Arbeitsschritte nur an einer Stelle stehen.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const code = readFileSync(new URL('../app/shared.js', import.meta.url), 'utf8');
export const { CATALOG, ST, FMT, FONTS, TPL_PROJ } = vm.runInNewContext(code + '\n;({CATALOG,ST,FMT,FONTS,TPL_PROJ})');
