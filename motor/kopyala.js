// Eski CAM'in motor dosyalarını DEĞİŞTİRMEDEN kopyalar ve sha256 özetlerini yazar.
// Kullanım: node motor/kopyala.js
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const burasi = dirname(fileURLToPath(import.meta.url));
export const KAYNAK = join(burasi, '../../cnc_control/openbuilds-control/cam');
export const HEDEF = join(burasi, 'legacy');
export const DOSYALAR = [
  'lib/threejs/three.min.js', 'lib/clipperjs/clipper_unminified.js', 'workers/toolpath/worker/toolpathworker.js',
  'js/plazma-geom.js', 'js/advanced-cam-gcode.js', 'js/plazma-leadio.js', 'js/plazma-material.js', 'js/plazma-joints.js',
  'js/plazma-ramp.js', 'js/plazma-arcs.js', 'js/plazma-quality.js', 'workers/plazma-nest/nest-engine.js',
];
// Tabletin yorumlayıcısı (kural denetimi ve takım yolu çizimi bununla çözer)
export const TABLET = { kaynak: join(burasi, '../../plazma-tablet/www/js/gcode/interp.js'), hedef: join(burasi, '../src/tablet/interp.js') };
export const ozet = (yol) => createHash('sha256').update(readFileSync(yol)).digest('hex');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const o = {};
  for (const d of DOSYALAR) {
    mkdirSync(dirname(join(HEDEF, d)), { recursive: true });
    copyFileSync(join(KAYNAK, d), join(HEDEF, d));
    o[d] = ozet(join(HEDEF, d));
  }
  mkdirSync(dirname(TABLET.hedef), { recursive: true });
  copyFileSync(TABLET.kaynak, TABLET.hedef);
  o['tablet/interp.js'] = ozet(TABLET.hedef);
  writeFileSync(join(burasi, 'OZET.json'), JSON.stringify(o, null, 2) + '\n');
  console.log(DOSYALAR.length + 1 + ' dosya kopyalandı');
}
