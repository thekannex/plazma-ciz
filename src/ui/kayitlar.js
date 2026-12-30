// Kesim defteri ve kara kutu pencereleri
import { eventText, eventTime } from '../makine/tablet/job/blackbox.js';
import { reasonText, fmtDuration, fmtDeg } from '../makine/tablet/job/precheck.js';
import { kacis } from './panel.js';

const EN_COK = 100;
const sonuc = (e) => (e.result === 'done' ? ['Bitti', 'iyi'] : e.resumed ? ['Yarım, devam edildi', 'is'] : e.birakildi ? ['Bırakıldı', 'kotu'] : e.result ? ['Yarım kaldı', 'kotu'] : ['Sonucu yazılmadı', '']);
export function defterKutu(l, varMi) {
  if (!l.length) return '<p class="acik">Henüz kesim yok. Her kesim buraya kendiliğinden yazılır; kuru çalıştırma yazılmaz.</p>';
  return (l.length > EN_COK ? `<p class="acik">Son ${EN_COK} kesim.</p>` : '') + l.slice(0, EN_COK).map((e) => {
    const [ad, r] = sonuc(e), sn = e.endedAt && e.startedAt ? (new Date(e.endedAt) - new Date(e.startedAt)) / 1000 : null;
    return `<div class="defter" data-id="${kacis(e.id)}"><div class="durum"><b>${kacis(e.fileName || 'adsız')}</b><span class="rozet ${r}">${ad}</span></div>
      <p class="acik">${eventTime(e.startedAt)}${sn > 0 ? ', ' + fmtDuration(sn) : ''}${e.ozet ? ', ' + kacis(e.ozet) : ''}${e.aci ? `, sac ${fmtDeg(e.aci)}°` : ''}${e.result && e.result !== 'done' ? '<br>' + kacis(reasonText(e.result)) : ''}${e.degisen?.length ? '<br>' + kacis(e.degisen.join(', ')) : ''}</p>
      <div class="iki"><label>Amper<input data-d="amps" inputmode="decimal" value="${kacis(e.amps ?? '')}"></label><label style="flex:4">Not<input data-d="note" maxlength="300" value="${kacis(e.note ?? '')}"></label></div>${e.key && varMi(e.key) ? '<button type="button" data-tekrar>Bu ayarlarla tekrar kes</button>' : ''}</div>`;
  }).join('');
}
export const kutuMetni = (l) => l.map((e) => { const [b, a] = eventText(e); return [eventTime(e.t), b, a].filter(Boolean).join('  '); }).join('\n');
export function kutuKutu(l) {
  if (!l.length) return '<p class="acik">Kayıt yok.</p>';
  return `<p class="acik">Bağlantı, kart ve alarm olayları. En yenisi üstte.</p><table class="kk">${l.map((e) => { const [b, a, r] = eventText(e); return `<tr><td>${eventTime(e.t)}</td><td class="${r === 'err' ? 'kotu' : ''}"><b>${kacis(b)}</b>${a ? '<br>' + kacis(a) : ''}</td></tr>`; }).join('')}</table>`;
}
