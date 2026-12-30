// Tabletin Wi-Fi bağlantısı + sıkı yükleme denetimi: dosya karttan geri okunup gönderilenle karşılaştırılır.
// Tablet boyutu "$SD/List" ile denetliyor; gerçek kartta bu komut 6 sn sürüyor ya da boş dönüyor ve sağlam dosya reddediliyordu.
import { WifiConnection } from './tablet/fluidnc/wifi-connection.js';
import { classifyLine } from './tablet/fluidnc/parse.js';

export class KartBaglanti extends WifiConnection {
  #dogru = null;
  async uploadBytes(ad, bayt, ilerleme) {
    this.#dogru = null; await super.uploadBytes(ad, bayt, ilerleme);
    let m; try { m = await this.downloadText(ad); } catch { return; } // geri okunamadı: karar kartın listesinde
    if (m !== new TextDecoder().decode(bayt)) throw new Error('SD dosyası doğrulanamadı: karttaki dosya gönderilenle aynı değil');
    this.#dogru = { ad, boy: bayt.length };
  }
  sendLine(satir) {
    const d = this.#dogru; if (satir !== '$SD/List' || !d || !this.connected) return super.sendLine(satir);
    this.#dogru = null; setTimeout(() => { for (const l of [`[FILE: ${d.ad}|SIZE:${d.boy}]`, 'ok']) this.dispatchEvent(new CustomEvent('line', { detail: classifyLine(l) })); });
    return true;
  }
}
