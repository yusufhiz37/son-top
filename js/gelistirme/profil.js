// Kare profili: yalnızca ?test=1 ile açılan ölçüm aracı. Normal oyunda hiç oluşturulmaz.
// Her kare için bölüm süreleri (ms) toplanır; kare bitince satır olarak kaydedilir.
// gpuSenkron açıksa çizimden sonra 1 piksel okunur: GPU işi bitene kadar beklenir ve
// "gpu" bölümü çizimin GPU dahil gerçek süresini verir (ölçümün kendisi kareyi biraz yavaşlatır).

export class Profil {
  constructor({ gpuSenkron = false } = {}) {
    this.gpuSenkron = gpuSenkron;
    this.satirlar = [];
    this.su = Object.create(null);
    this.sonKare = 0;
    this.yigin = [];
    this.basla = performance.now();
  }

  ekle(ad, ms) {
    this.su[ad] = (this.su[ad] || 0) + ms;
  }

  /** rAF zaman damgasıyla bir kareyi kapatır */
  kareBitti(zaman) {
    if (this.sonKare) {
      const satir = this.su;
      satir.aralik = zaman - this.sonKare;
      this.satirlar.push(satir);
    }
    this.sonKare = zaman;
    this.su = Object.create(null);
    const m = performance.memory;
    if (m) this.yigin.push(m.usedJSHeapSize);
  }

  ozet() {
    const s = this.satirlar;
    const sirala = (l) => l.slice().sort((a, b) => a - b);
    const yuzdelik = (l, p) => (l.length ? sirala(l)[Math.min(l.length - 1, Math.floor(p * l.length))] : 0);
    const ort = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
    const araliklar = s.map((r) => r.aralik);
    const bolumler = {};
    const adlar = new Set();
    for (const r of s) for (const k of Object.keys(r)) if (k !== 'aralik') adlar.add(k);
    for (const k of adlar) {
      const l = s.map((r) => r[k] || 0);
      bolumler[k] = { ort: +ort(l).toFixed(3), p95: +yuzdelik(l, 0.95).toFixed(3) };
    }
    // Çöp toplama: yığında 512 KB'tan büyük düşüşler; ayırma hızı: artışların toplamı / süre
    let gc = 0;
    let artis = 0;
    for (let i = 1; i < this.yigin.length; i++) {
      const d = this.yigin[i] - this.yigin[i - 1];
      if (d < -512 * 1024) gc++;
      else if (d > 0) artis += d;
    }
    const sure = ort(araliklar) * araliklar.length / 1000;
    return {
      kare: s.length,
      fps: +(1000 / ort(araliklar)).toFixed(1),
      medyanMs: +yuzdelik(araliklar, 0.5).toFixed(2),
      p95Ms: +yuzdelik(araliklar, 0.95).toFixed(2),
      bolumler,
      gc,
      ayirmaKBsn: sure > 0 ? Math.round(artis / 1024 / sure) : null,
      yiginMB: this.yigin.length ? +(this.yigin[this.yigin.length - 1] / 1048576).toFixed(1) : null,
    };
  }
}
