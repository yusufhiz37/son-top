// Ses bankası: dosyaları indirir, AudioContext hazır olunca çözer, bellekte tutar.
// Eksik ya da bozuk dosya oyunu durdurmaz: o ses sessiz kalır ve "eksik" listesine yazılır.
// Yollar modülün adresine göre çözülür; GitHub Pages alt klasöründe de çalışır.
export const SES_KOKU = new URL('../../sesler/', import.meta.url);

export class SesBankasi {
  constructor(kok = SES_KOKU) {
    this.kok = kok;
    this.ctx = null;
    this.ham = new Map();      // yol → Promise<ArrayBuffer|null>
    this.cozulen = new Map();  // yol → AudioBuffer
    this.cozuluyor = new Map(); // yol → Promise<AudioBuffer|null>
    this.eksik = new Set();
    this.indirilenBayt = 0;
  }

  baglamAyarla(ctx) {
    this.ctx = ctx;
  }

  /** Dosyayı indirir (bir kez). Hata olursa null. */
  getir(yol) {
    let p = this.ham.get(yol);
    if (p) return p;
    p = fetch(new URL(yol, this.kok))
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status}`);
        return r.arrayBuffer();
      })
      .then((ab) => {
        this.indirilenBayt += ab.byteLength;
        return ab;
      })
      .catch(() => {
        this.eksik.add(yol);
        return null;
      });
    this.ham.set(yol, p);
    return p;
  }

  /** Çözülmüş ses (bağlam yoksa ya da dosya yoksa null) */
  coz(yol) {
    const hazir = this.cozulen.get(yol);
    if (hazir) return Promise.resolve(hazir);
    let p = this.cozuluyor.get(yol);
    if (p) return p;
    if (!this.ctx) return Promise.resolve(null);
    const ctx = this.ctx;
    p = this.getir(yol).then((ab) => {
      if (!ab) return null;
      // decodeAudioData tamponu tüketir: kopya çözülür, ham veri yeniden kullanılabilir kalır
      return new Promise((coz) => {
        try {
          ctx.decodeAudioData(ab.slice(0), (b) => coz(b), () => coz(null));
        } catch {
          coz(null);
        }
      });
    }).then((b) => {
      this.cozuluyor.delete(yol);
      if (b) {
        this.cozulen.set(yol, b);
        this.ham.delete(yol); // çözülen dosyanın ham kopyası tutulmaz
      } else this.eksik.add(yol);
      return b;
    });
    this.cozuluyor.set(yol, p);
    return p;
  }

  /** Hemen çalınabilir ses ya da null (eşzamanlı; yüklemeyi tetiklemez) */
  hemen(yol) {
    return this.cozulen.get(yol) || null;
  }

  /** Birden çok dosyayı sırayla, en çok `es` tanesi aynı anda olacak biçimde indirir */
  async onIndir(yollar, es = 4) {
    let i = 0;
    const isci = async () => {
      while (i < yollar.length) {
        const y = yollar[i++];
        await (this.ctx ? this.coz(y) : this.getir(y));
      }
    };
    await Promise.all(Array.from({ length: Math.min(es, yollar.length) }, isci));
  }

  durum() {
    return { cozulen: this.cozulen.size, eksik: [...this.eksik], indirilenBayt: this.indirilenBayt };
  }
}
