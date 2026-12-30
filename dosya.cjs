// Güvenli yazma: önce geçici dosya, boyut denetimi, sonra ad değişimi. Yarım dosya asla eskisinin yerine geçmez.
const fs = require('fs');
exports.guvenliYaz = (yol, metin) => {
  const g = yol + '.yeni', b = Buffer.from(metin, 'utf8');
  try {
    const f = fs.openSync(g, 'w');
    try {
      for (let o = 0; o < b.length;) { const n = fs.writeSync(f, b, o, b.length - o); if (!(n > 0)) throw new Error('disk yazmayı kabul etmiyor'); o += n; }
      fs.fsyncSync(f);
    } finally { fs.closeSync(f); }
    if (fs.statSync(g).size !== b.length) throw new Error('dosya eksik yazıldı');
    fs.renameSync(g, yol);
  } catch (e) { try { fs.unlinkSync(g); } catch {} throw e.code === 'ENOSPC' ? new Error('diskte yer yok') : e; }
};
