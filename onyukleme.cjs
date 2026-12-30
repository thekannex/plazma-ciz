// Sayfa ile ana süreç arasındaki tek köprü
const { contextBridge, ipcRenderer } = require('electron');
const cagir = async (k, ...a) => { const r = await ipcRenderer.invoke(k, ...a); if (r?.hata) throw new Error(r.hata); return r?.deger; };
let isNo = 0;
contextBridge.exposeInMainWorld('pk', {
  platform: process.platform,
  surum: process.argv.find((a) => a.startsWith('--surum='))?.slice(8) ?? '',
  oku: (ad) => cagir('oku', ad),
  // Hata sınıfı köprüden geçmez: motor hatası düz nesne olarak döner, burada fırlatılır
  uret: async (istek) => { const r = await ipcRenderer.invoke('uret', istek); if (r.motor) throw r.motor; return r.deger; },
  // iyi(sonuc): daha iyisi bulundukça
  yerles: async (is, iyi) => { const no = ++isNo, f = (_, n, r) => { if (n === no) iyi(r); }; ipcRenderer.on('yerles-iyi', f); try { return await cagir('yerles', no, is); } finally { ipcRenderer.removeListener('yerles-iyi', f); } },
  yerlesDur: () => cagir('yerles-dur'), eskiArtik: () => cagir('eski-artik'),
  kaydet: (tur, metin, ad, yol) => cagir('kaydet', tur, metin, ad, yol),
  ac: (tur) => cagir('ac', tur),
  otomatikKayit: (metin) => cagir('yaz', 'son', metin),
  kapaniyor: (f) => { ipcRenderer.on('kapaniyor', () => { ipcRenderer.send('kapanis-cevap'); f(); }); },
  kapat: (metin) => cagir('kapat', metin),
  kapanisSoruluyor: () => cagir('kapanis-soru'),
  uyanik: (acik) => cagir('uyanik', acik),
  // Karta HTTP (kart sayfadan gelen isteğe izin vermiyor, ana süreç yapar)
  ag: {
    get: (url, ms) => cagir('ag-get', url, ms), adresler: () => cagir('ag-adresler'),
    yukle: async (i, ilerleme) => { const no = ++isNo, f = (_, n, a, b) => { if (n === no) ilerleme?.(a, b); }; ipcRenderer.on('ag-ilerleme', f); try { return await cagir('ag-yukle', no, i); } finally { ipcRenderer.removeListener('ag-ilerleme', f); } },
  },
  yaz: (ad, metin) => cagir('yaz', ad, metin),
  bozuk: (ad) => cagir('bozuk', ad),
  menu: (f) => { ipcRenderer.on('menu', (_, m) => f(m)); },
});
