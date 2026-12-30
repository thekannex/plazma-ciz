import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { yaziTipi } from '../src/geo/yazi.js';
const b = readFileSync(new URL('../varlik/DejaVuSans-Bold.ttf', import.meta.url)), c = { navigator: { userAgent: '' } };
c.self = c; vm.runInNewContext(readFileSync(new URL('../motor/legacy/lib/clipperjs/clipper_unminified.js', import.meta.url), 'utf8'), c);
yaziTipi(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), c.ClipperLib);
