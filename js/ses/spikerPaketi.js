// Spiker ses paketleri (PROMPT-04-R1).
//
//   sesler/spiker/paketler.json         hangi paketler var, hangisi etkin, hangisi yedek
//   sesler/spiker/<klasör>/paket.json   paket bilgisi ve anahtar → dosya eşlemesi
//   sesler/spiker/<klasör>/*.mp3        kayıtlar
//
// Yeni bir paket eklemek kod değiştirmeyi gerektirmez: dosyalar standart adlarla klasöre konur,
// `node araclar/spiker-paketi.mjs ekle <klasör>` paket.json'u yazar ve paketi listeye ekler.
// Etkin pakette bir cümlenin kaydı yoksa yedek paketin kaydı, o da yoksa altyazı kullanılır.
// Bir cümlenin birden çok çekimi olabilir; çekimde duygu seviyesi (1–5) yazılıysa anlatımın o anki
// önceliğine en yakın çekim seçilir, aynı çekim arka arkaya gelmez.
import { SES_KOKU } from './sesBankasi.js';
import { istenenDuygu, spikerKaydi } from '../veri/spikerMetinleri.js';

export const PAKET_BICIMI = 1;
const KIMLIK = /^[a-z0-9][a-z0-9-]{0,39}$/;
const DOSYA = /^[a-z0-9][a-z0-9._-]*\.(mp3|m4a|ogg|wav)$/;

async function jsonGetir(yol) {
  const r = await fetch(new URL(yol, SES_KOKU), { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${yol}: ${r.status}`);
  return r.json();
}

/**
 * paket.json içeriğini doğrular ve çalışma biçimine çevirir. Hatalı satırlar atlanır, uyarı olarak döner.
 * kayitlar değeri: "dosya.mp3" | ["a.mp3", {"dosya": "b.mp3", "duygu": 5}] | {"dosya": "...", "duygu": 4}
 */
export function paketCozumle(veri, klasor) {
  const uyarilar = [];
  if (!veri || typeof veri !== 'object') throw new Error('paket.json bir nesne değil');
  const kimlik = String(veri.kimlik || klasor);
  if (!KIMLIK.test(kimlik)) throw new Error(`geçersiz paket kimliği: ${kimlik}`);
  const kazancDb = Number.isFinite(+veri.kazancDb) ? Math.max(-24, Math.min(12, +veri.kazancDb)) : 0;
  const kayitlar = new Map();
  for (const [anahtar, deger] of Object.entries(veri.kayitlar || {})) {
    const liste = [];
    for (const c of [].concat(deger)) {
      const dosya = typeof c === 'string' ? c : c && c.dosya;
      const duygu = c && typeof c === 'object' && Number.isInteger(c.duygu) && c.duygu >= 1 && c.duygu <= 5 ? c.duygu : null;
      if (typeof dosya !== 'string' || !DOSYA.test(dosya)) { uyarilar.push(`${anahtar}: geçersiz dosya adı ${JSON.stringify(dosya)}`); continue; }
      liste.push({ yol: `spiker/${klasor}/${dosya}`, dosya, duygu });
    }
    if (liste.length) kayitlar.set(anahtar, liste);
  }
  return {
    kimlik, klasor,
    ad: String(veri.ad || kimlik),
    aciklama: String(veri.aciklama || ''),
    lisans: String(veri.lisans || ''),
    kaynak: String(veri.kaynak || ''),
    kazancDb,
    kazanc: Math.pow(10, kazancDb / 20),
    kayitlar,
    uyarilar,
  };
}

export class SpikerPaketleri {
  /** @param {{ getir?: (yol: string) => Promise<any>, rng?: () => number }} [s] */
  constructor({ getir = jsonGetir, rng = Math.random } = {}) {
    this.getir = getir;
    this.rng = rng;
    this.paketler = new Map();
    this.sira = [];
    this.varsayilan = null;
    this.yedek = null;
    this.secili = '';          // '' → paketler.json'daki "etkin"
    this.hata = null;
    this.hazir = false;
    this._son = new Map();     // anahtar → son çalınan çekim yolu
    this._soz = null;
  }

  /** Paket listesini ve paketleri bir kez yükler. Hata oyunu durdurmaz: kayıt yoksa altyazı kalır. */
  hazirla() {
    if (!this._soz) {
      this._soz = (async () => {
        try {
          const kayit = await this.getir('spiker/paketler.json');
          const liste = Array.isArray(kayit && kayit.paketler) ? kayit.paketler : [];
          const sonuc = await Promise.all(liste.map(async (p) => {
            const klasor = typeof p === 'string' ? p : p && p.klasor;
            if (typeof klasor !== 'string' || !KIMLIK.test(klasor)) return null;
            try {
              return paketCozumle(await this.getir(`spiker/${klasor}/paket.json`), klasor);
            } catch (e) {
              console.warn('[spiker] paket yüklenemedi:', klasor, e.message);
              return null;
            }
          }));
          for (const p of sonuc) if (p && !this.paketler.has(p.kimlik)) { this.paketler.set(p.kimlik, p); this.sira.push(p.kimlik); }
          this.varsayilan = this.paketler.has(kayit.etkin) ? kayit.etkin : this.sira[0] || null;
          this.yedek = this.paketler.has(kayit.yedek) ? kayit.yedek : null;
        } catch (e) {
          this.hata = e.message;
        }
        this.hazir = true;
        return this;
      })();
    }
    return this._soz;
  }

  /** Ayarlardaki seçim; bilinmeyen paket ya da '' → varsayılan */
  sec(kimlik) {
    this.secili = typeof kimlik === 'string' ? kimlik : '';
  }

  /** Etkin paket kimliği */
  etkin() {
    return this.paketler.has(this.secili) ? this.secili : this.varsayilan;
  }

  etkinPaket() {
    const k = this.etkin();
    return k ? this.paketler.get(k) : null;
  }

  liste() {
    return this.sira.map((k) => {
      const p = this.paketler.get(k);
      return { kimlik: k, ad: p.ad, lisans: p.lisans, aciklama: p.aciklama, kayitSayisi: p.kayitlar.size };
    });
  }

  /** Cümlenin kaydını hangi paketten çalacağı: etkin → yedek → yok */
  _paketBul(anahtar) {
    const e = this.etkinPaket();
    if (e && e.kayitlar.has(anahtar)) return e;
    const y = this.yedek && this.paketler.get(this.yedek);
    if (y && y !== e && y.kayitlar.has(anahtar)) return y;
    return null;
  }

  /** Ön yükleme için anahtarın bütün çekim yolları */
  yollar(anahtar) {
    const p = this._paketBul(anahtar);
    return p ? p.kayitlar.get(anahtar).map((c) => c.yol) : [];
  }

  /**
   * Çalınacak kayıt: { yol, kazanc, paket, duygu } ya da null.
   * @param {string} anahtar
   * @param {number} [oncelik] anlatım önceliği (1–5); çekim seçiminde istenen duyguya çevrilir
   */
  kayitSec(anahtar, oncelik = 2) {
    const p = this._paketBul(anahtar);
    if (!p) return null;
    const cekimler = p.kayitlar.get(anahtar);
    let adaylar = cekimler;
    if (cekimler.length > 1) {
      const hedef = istenenDuygu(anahtar, oncelik);
      const temel = spikerKaydi(anahtar)?.duygu ?? 2;
      const fark = (c) => Math.abs((c.duygu ?? temel) - hedef);
      const en = Math.min(...cekimler.map(fark));
      adaylar = cekimler.filter((c) => fark(c) === en);
      const son = this._son.get(anahtar);
      if (adaylar.length > 1) adaylar = adaylar.filter((c) => c.yol !== son);
    }
    const c = adaylar[Math.floor(this.rng() * adaylar.length) % adaylar.length];
    this._son.set(anahtar, c.yol);
    return { yol: c.yol, kazanc: p.kazanc, paket: p.kimlik, duygu: c.duygu };
  }

  /** Verilen anahtarlardan kaçının etkin pakette, kaçının yedekte kaydı var */
  sayim(anahtarlar) {
    const e = this.etkinPaket();
    let etkin = 0; let yedek = 0;
    for (const a of anahtarlar) {
      const p = this._paketBul(a);
      if (!p) continue;
      if (p === e) etkin++; else yedek++;
    }
    return { toplam: anahtarlar.length, etkin, yedek, yok: anahtarlar.length - etkin - yedek };
  }
}
