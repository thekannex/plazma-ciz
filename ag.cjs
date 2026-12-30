// Ana süreçte karta HTTP: sayfadan yapılamaz (kart CORS izni vermez). Yalnız yerel ağ adresleri.
const http = require('http'), os = require('os');
const YEREL = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)\d*\.?\d*\.?\d*$/;
function adres(url) {
  const u = new URL(url), h = u.hostname;
  if (u.protocol !== 'http:' || !((/^\d+\.\d+\.\d+\.\d+$/.test(h) && YEREL.test(h)) || /^[a-z0-9-]+\.local$/i.test(h))) throw new Error('Yalnız yerel ağdaki karta bağlanılır');
  return u;
}
// Metin ya da null (hata, süre dolması)
function get(url, ms = 800) {
  const u = adres(url);
  return new Promise((tamam) => {
    const bit = (v) => { clearTimeout(z); tamam(v); r.destroy(); };
    const r = http.get(u, { agent: false }, (c) => { if (c.statusCode < 200 || c.statusCode >= 300) return bit(null); const p = []; c.on('data', (d) => p.push(d)); c.on('end', () => bit(Buffer.concat(p).toString('utf8'))); c.on('error', () => bit(null)); });
    const z = setTimeout(() => bit(null), ms); r.on('error', () => bit(null));
  });
}
// FluidNC'nin /upload kapısı (tabletteki LocalNet eklentisiyle aynı biçim) → kartın cevap metni
function yukle({ url, name, data }, ilerleme) {
  const u = adres(url), b = '----plazma' + Date.now(), ad = String(name).replace(/["\r\n]/g, '_'), veri = Buffer.from(data);
  const alan = (k, v) => `--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`;
  const bas = Buffer.from(alan('path', '/') + alan(ad + 'S', veri.length) + `--${b}\r\nContent-Disposition: form-data; name="myfile[]"; filename="${ad}"\r\nContent-Type: application/octet-stream\r\n\r\n`), son = Buffer.from(`\r\n--${b}--\r\n`);
  return new Promise((tamam, red) => {
    const hata = (m) => { red(new Error('Dosya karta yüklenemedi' + m)); r.destroy(); };
    const r = http.request(u, { method: 'POST', agent: false, headers: { 'Content-Type': 'multipart/form-data; boundary=' + b, 'Content-Length': bas.length + veri.length + son.length } }, (c) => {
      const p = []; c.on('data', (d) => p.push(d)); c.on('error', (e) => hata(': ' + e.message));
      c.on('end', () => (c.statusCode < 200 || c.statusCode >= 300 ? hata(` (HTTP ${c.statusCode})`) : tamam(Buffer.concat(p).toString('utf8'))));
    });
    r.setTimeout(30000, () => hata(' (kart cevap vermiyor)')); r.on('error', (e) => hata(': ' + e.message)); r.write(bas);
    let i = 0; const gonder = () => { if (r.destroyed) return; if (i >= veri.length) return r.end(son); const n = Math.min(4096, veri.length - i), p = veri.subarray(i, i + n); i += n; r.write(p, () => { ilerleme?.(i, veri.length); gonder(); }); };
    gonder();
  });
}
// Bilgisayarın yerel ağ adresleri
const adresler = () => Object.values(os.networkInterfaces()).flat().filter((a) => a && (a.family === 'IPv4' || a.family === 4) && !a.internal).map((a) => a.address);
module.exports = { get, yukle, adresler };
