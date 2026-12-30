// FreeCAD karşılaştırmasını çalıştırır (test/freecad/karsilastir.py)
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FC = '/Applications/FreeCAD.app/Contents/Resources/bin/freecadcmd';
export const FC_VAR = existsSync(FC);
const kos = promisify(execFile);
export async function karsilastir(isler) {
  const d = mkdtempSync(join(tmpdir(), 'plazma-fc-')), yol = join(d, 'is.json');
  writeFileSync(yol, JSON.stringify(isler));
  await kos(FC, [fileURLToPath(new URL('freecad/karsilastir.py', import.meta.url))], { env: { ...process.env, IS: yol, FREECAD_USER_HOME: d }, timeout: 170000 });
  return JSON.parse(readFileSync(yol + '.sonuc'));
}
