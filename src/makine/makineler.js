// Kayıtlı makineler ve aramada bulunanlarla eşleme (kural tabletle aynı, testle denetlenir)
export function eslestir(kayitli, bulunan) {
  const es = {}, belirsiz = [], dolu = new Set(), say = (l, h) => l.filter((x) => x.hostname === h).length;
  for (const f of bulunan) {
    if (f.hostname && say(kayitli, f.hostname) > 1) continue; // aynı adlı iki makine: adres değişmiş olabilir, tahmin edilmez
    const l = kayitli.filter((m) => m.ip === f.ip && (!m.hostname || !f.hostname || m.hostname === f.hostname)); if (l.length === 1 && !dolu.has(l[0].id)) { es[f.ip] = l[0].id; dolu.add(l[0].id); }
  }
  for (const f of bulunan) {
    if (es[f.ip] || !f.hostname) continue; const l = kayitli.filter((m) => m.hostname === f.hostname && !dolu.has(m.id)); if (!l.length) continue;
    if (l.length === 1 && say(bulunan, f.hostname) === 1 && say(kayitli, f.hostname) === 1) { es[f.ip] = l[0].id; dolu.add(l[0].id); } else belirsiz.push(f.ip);
  }
  return { es, belirsiz };
}
export class Makineler {
  constructor(depo) {
    this.depo = depo; // 0.4'te yalnız son makine tutuluyordu
    if (depo.getItem('makineler') === null) { let k = null; try { k = JSON.parse(depo.getItem('kart')); } catch { /* yok */ } if (k?.ip) this.kaydet({ ...k, hostname: k.ad === k.ip ? null : k.ad }); }
  }
  get liste() { try { const l = JSON.parse(this.depo.getItem('makineler')); return Array.isArray(l) ? l.filter((m) => m && typeof m.id === 'string' && typeof m.ip === 'string' && typeof m.ad === 'string') : []; } catch { return []; } }
  #yaz(l) { this.depo.setItem('makineler', JSON.stringify(l)); }
  // m: { id?, ad, hostname, ip, port, wsPort }. Kimliksizse aynı adresteki aynı makinenin üstüne yazılır, verdiğin ad kalır
  kaydet({ id, ad, hostname = null, ip, port = 80, wsPort = null }) {
    const l = this.liste, e = l.find((m) => (id ? m.id === id : m.ip === ip && m.port === port && (!m.hostname || !hostname || m.hostname === hostname))), m = { id: e?.id ?? id ?? globalThis.crypto.randomUUID(), ad: id ? ad : e?.ad ?? ad, hostname, ip, port, wsPort };
    this.#yaz(e ? l.map((q) => (q === e ? m : q)) : [...l, m]); return m;
  }
  sil(id) { this.#yaz(this.liste.filter((m) => m.id !== id)); }
}
