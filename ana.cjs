// Electron kabuğu: pencere, dosya, G-code motoru, karta HTTP.
const { app, BrowserWindow, dialog, ipcMain, Menu, powerSaveBlocker, protocol } = require('electron');
const fs = require('fs'), path = require('path'), { guvenliYaz } = require('./dosya.cjs'), ag = require('./ag.cjs');

const KOK = __dirname, DENEME = process.env.PLAZMA_DENEME_KLASOR || null; // yalnız test: kayıt penceresi açılmaz
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
let pencere = null;

const veri = (ad) => path.join(app.getPath('userData'), { son: 'son.plazma', ayar: 'ayar.json', receteler: 'receteler.json', gcodelar: 'son-gcodelar.json', artiklar: 'artiklar.json' }[ad] ?? (() => { throw new Error('Bilinmeyen kayıt'); })());
const oku = (ad) => { try { return fs.readFileSync(veri(ad), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

function kanal(ad, f) { ipcMain.handle(ad, async (_, ...a) => { try { return { deger: await f(...a) }; } catch (e) { return { hata: e.message }; } }); }
kanal('oku', (ad) => oku(ad));
kanal('yaz', (ad, metin) => { guvenliYaz(veri(ad), metin); if (ad === 'son') kapanisUyarildi = false; });
// Kapanış: sayfa son hâli gönderir, yazılınca pencere kapanır. Yazılamazsa bir kez uyarılır; sonraki kapatmada yeniden denenir, yine olmazsa kapanır.
let kapanisDenendi = false, kapanisUyarildi = false, kapanisCevap = false;
kanal('kapat', (metin) => {
  try { if (metin !== null) guvenliYaz(veri('son'), metin); } catch (e) {
    if (!kapanisUyarildi) { kapanisUyarildi = true; kapanisDenendi = kapanisCevap = false; throw e; }
  }
  pencere?.destroy();
});
function kapanirken(e) {
  if (kapanisDenendi) return;
  e.preventDefault(); kapanisDenendi = true; const p = pencere; p.webContents.send('kapaniyor');
  setTimeout(() => { if (!p.isDestroyed() && !kapanisCevap) p.destroy(); }, 5000); // sayfa donmuşsa
}
// Kesim sürerken kapatılıyor: sayfa sorar. Bu arada yeniden basılırsa yine sorulur, pencere kendiliğinden kapanmaz.
kanal('kapanis-soru', () => { kapanisDenendi = kapanisCevap = false; });
// Testte ağa çıkılmaz: yalnız bu bilgisayardaki sahte kart, gerçek makineye istek gitmez
const testDisi = (url) => DENEME && new URL(url).hostname !== '127.0.0.1';
kanal('ag-get', (url, ms) => (testDisi(url) ? null : ag.get(url, ms))); kanal('ag-adresler', () => (DENEME ? [] : ag.adresler()));
kanal('ag-yukle', (no, i) => { if (testDisi(i.url)) throw new Error('Testte dış adres yok'); return ag.yukle(i, (a, b) => { if (pencere && !pencere.isDestroyed()) pencere.webContents.send('ag-ilerleme', no, a, b); }); });
let uyku = null; // kesim izlenirken bilgisayar uyumasın
kanal('uyanik', (acik) => { if (acik && uyku === null) uyku = powerSaveBlocker.start('prevent-display-sleep'); else if (!acik && uyku !== null) { powerSaveBlocker.stop(uyku); uyku = null; } });
ipcMain.on('kapanis-cevap', () => { kapanisCevap = true; });
kanal('bozuk', (ad) => { const y = veri(ad); let h = y + '.bozuk'; for (let i = 2; fs.existsSync(h); i++) h = y + '.bozuk' + i; fs.renameSync(y, h); return h; });
kanal('kaydet', async (tur, metin, ad, yol) => {
  if (tur !== 'plazma' && tur !== 'gcode') throw new Error('Bilinmeyen tür');
  if (!yol || path.extname(yol).toLowerCase() !== '.' + tur) {
    if (DENEME) yol = path.join(DENEME, path.basename(ad)); else {
      const r = await dialog.showSaveDialog(pencere, { defaultPath: ad, filters: [tur === 'gcode' ? { name: 'G-code', extensions: ['gcode'] } : { name: 'Plazma çizimi', extensions: ['plazma'] }] });
      if (r.canceled || !r.filePath) return null; yol = r.filePath;
    }
  }
  guvenliYaz(yol, metin); return yol;
});
const G_UZANTI = ['gcode', 'nc', 'tap', 'ngc', 'gc', 'cnc'];
kanal('ac', async (tur) => {
  const r = await dialog.showOpenDialog(pencere, { properties: ['openFile'], filters: tur === 'gcode' ? [{ name: 'G-code', extensions: G_UZANTI }] : [{ name: 'Çizim ve G-code', extensions: ['dxf', 'svg', 'plazma', ...G_UZANTI] }] });
  return r.canceled ? null : { ad: path.basename(r.filePaths[0]), yol: r.filePaths[0], veri: fs.readFileSync(r.filePaths[0]) };
});
// Yerleştirme: aynı anda bir iş. Durdurulunca o ana kadarki en iyi sonuç döner
let yerlesim = null;
kanal('yerles', async (no, is) => { yerlesim?.dur(); const { yerlesIscide } = await import('./motor/yerlesim-isci.js'), y = (yerlesim = yerlesIscide(is, (r) => { if (pencere && !pencere.isDestroyed()) pencere.webContents.send('yerles-iyi', no, r); })); try { return await y.sonuc; } finally { if (yerlesim === y) yerlesim = null; } });
kanal('yerles-dur', () => { yerlesim?.dur(); });
// Eski programın artık listesi: bilinen yerlerinde aranır, yoksa dosya sorulur. Yalnız okunur
kanal('eski-artik', async () => {
  const ad = 'plazma-remnants.json', D = DENEME ? [DENEME] : [...['Plasma Kontrol', 'PlasmaKontrol'].map((k) => path.join(app.getPath('appData'), k)), app.getPath('home')], y = D.map((k) => path.join(k, ad)).find((k) => fs.existsSync(k)); if (y) return fs.readFileSync(y, 'utf8'); if (DENEME) return null;
  const r = await dialog.showOpenDialog(pencere, { title: 'Eski programın artık listesi: ' + ad, properties: ['openFile'], filters: [{ name: 'Artık listesi', extensions: ['json'] }] }); return r.canceled ? null : fs.readFileSync(r.filePaths[0], 'utf8');
});
ipcMain.handle('uret', async (_, istek) => {
  try { const { uretIscide } = await import('./motor/isci.js'); return { deger: await uretIscide(istek) }; } catch (e) { return { motor: { mesaj: e.mesaj ?? e.message, konturlar: e.konturlar ?? [] } }; }
});

function menu() {
  const mac = process.platform === 'darwin', g = (label, m, accelerator) => ({ label, accelerator, registerAccelerator: false, click: () => pencere?.webContents.send('menu', m) });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ label: app.name, submenu: [{ role: 'about', label: 'Plazma Çiz hakkında' }, { type: 'separator' }, { role: 'hide', label: 'Gizle' }, { role: 'quit', label: 'Çık' }] }] : []),
    { label: 'Dosya', submenu: [g('Yeni', 'yeni', 'CmdOrCtrl+N'), g('Aç…', 'ac', 'CmdOrCtrl+O'), g('Kaydet', 'kaydet', 'CmdOrCtrl+S'), g('Farklı kaydet…', 'farkli', 'CmdOrCtrl+Shift+S'), ...(mac ? [] : [{ type: 'separator' }, { role: 'quit', label: 'Çık' }])] },
    { label: 'Düzen', submenu: [g('Geri al', 'geri', 'CmdOrCtrl+Z'), g('Yinele', 'yinele', 'CmdOrCtrl+Shift+Z'), { type: 'separator' }, { role: 'cut', label: 'Kes' }, { role: 'copy', label: 'Kopyala' }, { role: 'paste', label: 'Yapıştır' }, { role: 'selectAll', label: 'Tümünü seç' }] },
    { label: 'Pencere', submenu: [{ role: 'minimize', label: 'Küçült' }, { role: 'togglefullscreen', label: 'Tam ekran' }] },
  ]));
}
function ac() {
  pencere = new BrowserWindow({ width: 1360, height: 860, minWidth: 980, minHeight: 640, title: 'Plazma Çiz ' + app.getVersion(), backgroundColor: '#eef1f4', webPreferences: { preload: path.join(KOK, 'onyukleme.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, additionalArguments: ['--surum=' + app.getVersion()], backgroundThrottling: false } });
  pencere.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  pencere.webContents.on('will-navigate', (e) => e.preventDefault());
  pencere.on('close', kapanirken);
  pencere.on('closed', () => { pencere = null; });
  pencere.loadURL('app://plazma/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit(); else {
  app.on('second-instance', () => { if (pencere) { if (pencere.isMinimized()) pencere.restore(); pencere.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    protocol.registerFileProtocol('app', (istek, cevap) => {
      const y = path.normalize(path.join(KOK, decodeURIComponent(new URL(istek.url).pathname)));
      cevap(y.startsWith(KOK + path.sep) ? { path: y } : { error: -10 });
    });
    menu(); ac();
  });
}
