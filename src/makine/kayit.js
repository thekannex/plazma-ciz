// Kesim defteri ve kara kutu: işin ve kartın başına geleni kendiliğinden yazar. Kesimi hiçbir koşulda etkilemez.
import { createJournal } from './tablet/job/journal.js';
import { createBlackbox, BlackboxWatcher } from './tablet/job/blackbox.js';

export class Kayit extends EventTarget {
  surum = 0; #bag = []; #conn = null; #once = 'idle';
  constructor(depo) { super(); this.defter = createJournal(depo); this.kutu = createBlackbox(depo); this.izci = new BlackboxWatcher({ box: { add: (e) => { this.kutu.add(e); this.degisti(); } } }); }
  degisti() { this.surum++; this.dispatchEvent(new Event('change')); }
  #guvenli(f) { try { return f(); } catch (e) { console.error(e); return undefined; } }
  basla(surum) { this.#guvenli(() => this.izci.appStart(surum)); }
  #an() { const s = this.s, st = s.status; return { connected: s.connected, boardName: s.boardName, noConfig: s.noConfig, state: st?.state ?? null, mpos: st?.mpos ?? null, sd: st?.sd ?? null, job: this.r.state, file: this.r.log.entry?.meta?.fileName ?? null }; }
  bagla(s, r) {
    Object.assign(this, { s, r }); this.#once = r.state; const d = (h, ad, f) => { const g = (e) => this.#guvenli(() => f(e)); h.addEventListener(ad, g); this.#bag.push(() => h.removeEventListener(ad, g)); };
    d(s, 'change', () => { if (s.conn !== this.#conn) this.#hat(s.conn); this.izci.session(this.#an()); this.izci.bootTick(); });
    d(s, 'message', ({ detail: m }) => { if (m.type === 'alarm') this.izci.alarm(m.code); else if (m.type === 'msg') { if (this.izci.boot) this.izci.message(m.text); else if (/^(ERR|WARN)\b/i.test(m.text)) this.izci.cardText(m.text); } });
    d(s, 'log', () => { const l = s.log.at(-1); if (l?.kind === 'error') this.izci.cardText(l.text); });
    d(r, 'change', () => { this.izci.job(r.state, r.log.entry?.meta?.fileName ?? null, r.interruption?.reason); this.#is(); });
    d(r, 'power', () => { if (!r.log.entry?.meta?.dryRun) this.isle(r.logId, { result: 'power' }); });
  }
  #durum = () => this.#guvenli(() => this.izci.status(this.#an())); #sifir = () => this.#guvenli(() => this.izci.reset());
  #hat(c) { this.#conn?.removeEventListener('status', this.#durum); this.#conn?.removeEventListener('reset', this.#sifir); this.#conn = c; c?.addEventListener('status', this.#durum); c?.addEventListener('reset', this.#sifir); }
  birak() { if (!this.s) return; this.#hat(null); this.#bag.splice(0).forEach((f) => f()); this.#guvenli(() => this.izci.session({ ...this.#an(), connected: false })); this.s = this.r = null; }
  // Kartın açılış kaydı ($SS) sorulmalı mı; soran, satırı kendisi gönderir
  get acilisSor() { return this.izci.bootDue; }
  acilisSoruldu() { this.izci.bootStart(); }

  #bul(logId) { return this.defter.list().find((e) => e.logId === logId); }
  isle(logId, y) { this.#guvenli(() => { const e = this.#bul(logId); if (e) { this.defter.update(e.id, y); this.degisti(); } }); }
  #is() {
    const r = this.r, st = r.state, e = r.log.entry; if (st === this.#once) return; this.#once = st; if (!e || e.meta?.dryRun || !['running', 'done', 'interrupted'].includes(st)) return;
    const m = e.meta, y = { logId: e.id, startedAt: e.startedAt, endedAt: st === 'running' ? null : e.endedAt ?? Date.now(), fileName: m.fileName ?? '', result: st === 'running' ? null : st === 'done' ? 'done' : r.interruption?.reason ?? 'other', degisen: m.degisen ?? [], edits: m.edits ?? {}, key: m.key ?? null, ozet: m.ozet ?? '', aci: m.aci ?? 0, resumeOf: m.resumeOf ?? null };
    const eski = this.#bul(e.id); if (eski) this.defter.update(eski.id, y); else { this.defter.add({ ...y, amps: m.amper ? String(m.amper) : '', note: '' }); if (m.resumeOf) this.isle(m.resumeOf, { resumed: true }); } this.degisti();
  }
}
