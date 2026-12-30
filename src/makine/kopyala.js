// Tabletin makine modüllerini DEĞİŞTİRMEDEN kopyalar ve sha256 özetlerini yazar. Kullanım: node src/makine/kopyala.js
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const burasi = dirname(fileURLToPath(import.meta.url));
export const KAYNAK = join(burasi, '../../../plazma-tablet/www/js'), HEDEF = join(burasi, 'tablet');
export const DOSYALAR = ['session.js', 'safety.js', 'native.js', 'feedback.js', 'jog/jog.js', 'jog/keypress.js', 'macros/macros.js', 'net/http.js', 'net/scan.js', 'net/subnet.js',
  'fluidnc/alarms.js', 'fluidnc/axes.js', 'fluidnc/parse.js', 'fluidnc/sdfile.js', 'fluidnc/sdread.js', 'fluidnc/xmodem.js', 'fluidnc/usb-connection.js', 'fluidnc/wifi-connection.js', 'fluidnc/wifi-files.js',
  'job/runner.js', 'job/log.js', 'job/journal.js', 'job/blackbox.js', 'job/precheck.js', 'job/sheet-angle.js', 'gcode/interp.js', 'gcode/card-text.js', 'gcode/params.js', 'gcode/limits.js', 'gcode/resume.js', 'gcode/dryrun.js', 'gcode/rotate.js', 'gcode/nest.js', 'gcode/packing.js'];
export const ozet = (yol) => createHash('sha256').update(readFileSync(yol)).digest('hex');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const o = {};
  for (const d of DOSYALAR) { mkdirSync(dirname(join(HEDEF, d)), { recursive: true }); copyFileSync(join(KAYNAK, d), join(HEDEF, d)); o[d] = ozet(join(HEDEF, d)); }
  writeFileSync(join(burasi, 'OZET.json'), JSON.stringify(o, null, 2) + '\n'); console.log(DOSYALAR.length + ' dosya kopyalandı');
}
