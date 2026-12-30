// Açık G-code dosyasının kesim ayarları: tabletteki "Parametreler" sekmesinin karşılığı
import { ayarSatirlari } from '../makine/dosyaayar.js';
import { kacis } from './panel.js';
import { kisa } from './tuval.js';

export function ayarKutu(d, receteler) {
  const yz = d.edits.cutFeedPercent ?? 100, satir = ayarSatirlari(d.gruplar, d.edits).filter((s) => s.l.length).map((s) => s.l.map((q) => `<label class="ay${q.degisti ? ' degisti' : ''}"><span>${s.ad}${s.l.length > 1 ? ` <span class="acik">(${q.sayi} yerde)</span>` : ''}</span><input data-f="${s.tur}|${q.asil}" inputmode="decimal" value="${kisa(q.v)}"><i>${s.birim}</i>${q.degisti ? `<small>dosyada ${kisa(q.asil)} · <button type="button" data-is="daGeri" data-f="${s.tur}|${q.asil}">geri al</button></small>` : ''}</label>`).join('')).join('');
  return `<p class="acik">Yalnız bu kesimde geçerli, dosyanın aslı değişmez.${d.degisen.length ? ` <b>${d.satir} satır</b> değişti.` : ''}</p>${d.kafaNot ? `<p>${kacis(d.kafaNot)}</p>` : ''}${satir || '<p class="acik">Dosyada tanınan kesim ayarı yok.</p>'}`
    + (d.gruplar.cutFeed.length ? `<div class="hiz"><span style="flex:2">Bütün hızlar</span><button data-is="daYuzde" data-d="-5" aria-label="Hızı yüzde 5 azalt">−5</button><b id="dYuzde">%${yz}</b><button data-is="daYuzde" data-d="5" aria-label="Hızı yüzde 5 artır">+5</button></div>` : '')
    + `<select id="dRec" aria-label="Reçete uygula" style="width:100%;margin-top:6px"><option value="">Reçete uygula…</option>${receteler.map((r) => `<option value="${kacis(r.id)}">${kacis(r.ad)}</option>`).join('')}</select>${d.degisen.length ? '<div class="iki"><button data-is="daHepsi">Hepsini geri al</button></div>' : ''}`;
}
