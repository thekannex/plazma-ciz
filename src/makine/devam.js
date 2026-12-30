// Yarım kalan kesim: nerede kaldığını bulur, devam dosyasını yazar. Her zaman KAYITTAKİ metinden (çizim bu arada değişmiş olabilir).
import { interpret } from './tablet/gcode/interp.js';
import { locateStop, buildResume, canResumeAtPoint, backoffMm, resumeBlockReason } from './tablet/gcode/resume.js';
import { cardText } from './tablet/gcode/card-text.js';
import { reasonText, contourPercent } from './tablet/job/precheck.js';

function kayitAraligi(ornekler) {
  const u = ornekler.filter((s) => Array.isArray(s) && (s[1] === 'Run' || s[1] === 'Hold') && Number.isFinite(s[0])); let g = 100;
  for (let i = u.length - 1; i > 0 && i > u.length - 20; i--) g = Math.max(g, u[i][0] - u[i - 1][0]);
  return g;
}
// kayit: JobLog.load çıktısı; kesinti: runner.interruption ya da null (program yeniden açıldı)
export function yarimBilgi(kayit, kesinti = null) {
  let P; try { P = interpret(kayit.meta.text); } catch { return null; }
  const ornekler = kayit.samples ?? [], neden = kesinti?.reason ?? kayit.result ?? 'app';
  let dur; try { dur = locateStop(P, ornekler, { stopAt: kesinti?.at ?? ornekler.at(-1)?.[0] ?? 0, exact: !!kesinti?.exact }); } catch { dur = { kind: 'unknown', contour: null, line: null, point: null, gapOk: false, exact: false }; }
  // Bağlantı koptuysa ya da program kapandıysa kart işi sürdürmüş olabilir: son kayıt durduğu yer değildir, yeri kullanıcı seçer
  const belirsiz = dur.kind === 'unknown' || neden === 'app' || neden === 'usb', temel = Number.isInteger(kayit.meta.contourBase) ? kayit.meta.contourBase : 0;
  return { kayit, P, dur, neden, nedenMetni: reasonText(neden), belirsiz, bakilacak: neden === 'power', bitmis: dur.kind === 'between' && dur.contour === null, temel, sayi: P.contours.length,
    kontur: dur.contour ?? 0, yuzde: contourPercent(P, dur), noktadan: !belirsiz && canResumeAtPoint(P, dur), nokta: Array.isArray(dur.point) ? dur.point : null, engel: (i) => resumeBlockReason(P, i) };
}
// mod: 'point' (kaldığı nokta) ya da 'contour' (kontur başı)
export function devamDosyasi(b, mod, kontur = b.kontur) {
  if (mod === 'point' && !b.noktadan) throw new Error('Kaldığı noktadan devam güvenli değil');
  const dur = mod === 'point' ? b.dur : { kind: 'between', contour: kontur, line: null, point: null, fraction: null, gapOk: false, exact: false }; let geri = 0;
  if (mod === 'point' && !b.dur.exact) { const ov = Math.max(100, (b.kayit.notes ?? []).filter((n) => n?.kind === 'ov' && Number.isFinite(n.ov)).at(-1)?.ov ?? 100); geri = backoffMm(((b.P.lines[b.dur.line]?.feed ?? 2500) * ov) / 100, kayitAraligi(b.kayit.samples)); }
  const r = buildResume(b.kayit.meta.text, b.P, dur, mod, { backoff: geri, fileName: b.kayit.meta.fileName ?? '' });
  const text = cardText(r.text); return { text, program: interpret(text), geri, kontur: dur.contour };
}
