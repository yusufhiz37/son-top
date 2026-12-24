// Ayakkabı gıcırtısı algılayıcı: oyuncu hızlarını yalnızca OKUR, fiziği değiştirmez. Saf mantık.
// Gıcırtı yalnızca ani duruşta, sert yön değişiminde (100°+) ve topa baskı yapan savunmacının ani
// yan adımında çıkar. Yürürken sürekli çıkmaz; aynı anda en çok iki gıcırtı, oyuncu başına bekleme var.
// Kare içinde nesne üretilmez: durum oyuncu indisine göre sabit Float32Array'lerde tutulur.

const EN_COK = 12;
const OYUNCU_BEKLEME = 1.1;  // s
const GENEL_BEKLEME = 0.22;  // s
const ESZAMANLI = 2;         // 0,5 s penceresinde en çok
const PENCERE = 0.5;

export class GicirtiAlgilayici {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.pvx = new Float32Array(EN_COK); // yumuşatılmış geçmiş hız
    this.pvz = new Float32Array(EN_COK);
    this.bekleme = new Float32Array(EN_COK);
    this.hazir = new Uint8Array(EN_COK);
    this.genel = 0;
    this.pencere = new Float32Array(ESZAMANLI); // son gıcırtıların zamanları
    this.zaman = 0;
    this.sayac = 0;
    this.sifirla();
  }

  sifirla() {
    this.hazir.fill(0);
    this.bekleme.fill(0);
    this.pencere.fill(-10);
    this.genel = 0;
    this.zaman = 0;
    this.sayac = 0;
  }

  /**
   * @param {object} mac Mac örneği (yalnızca okunur)
   * @param {number} dt
   * @param {(oyuncu: object, guc: number) => void} cal gıcırtı çalınacak oyuncu için çağrılır
   */
  guncelle(mac, dt, cal) {
    this.zaman += dt;
    this.genel -= dt;
    const oynaniyor = mac.durum === 'oyun';
    const k = 1 - Math.exp(-dt / 0.16);
    const sahip = mac.top.sahip;
    const liste = mac.oyuncular;
    for (let i = 0; i < liste.length && i < EN_COK; i++) {
      const o = liste[i];
      this.bekleme[i] -= dt;
      const vx = o.vx, vz = o.vz;
      if (!this.hazir[i] || !oynaniyor || o.inbound || o.ziplama) {
        this.pvx[i] = vx;
        this.pvz[i] = vz;
        this.hazir[i] = 1;
        continue;
      }
      const px = this.pvx[i], pz = this.pvz[i];
      const once = Math.hypot(px, pz);
      const simdi = Math.hypot(vx, vz);
      let guc = 0;
      // Ani duruş: hızlı koşudan neredeyse durmaya
      if (once > 3.4 && simdi < once * 0.35) guc = Math.min(1, once / 6);
      // Sert yön değişimi: iki hız da yüksek, aradaki açı 100°'den büyük
      else if (once > 2.6 && simdi > 2.2 && (px * vx + pz * vz) / (once * simdi) < -0.17) guc = Math.min(1, (once + simdi) / 10);
      // Sert savunma: topa sahip rakibin 1,6 m yakınındaki savunmacının ani yan hızlanması
      else if (sahip && o.takim !== sahip.takim && Math.hypot(o.x - sahip.x, o.z - sahip.z) < 1.6) {
        const ax = vx - px, az = vz - pz;
        if (Math.hypot(ax, az) > 3.0) guc = 0.55;
      }
      this.pvx[i] += (vx - px) * k;
      this.pvz[i] += (vz - pz) * k;
      if (guc <= 0 || this.bekleme[i] > 0 || this.genel > 0) continue;
      // Pencerede yer var mı? (aynı anda en çok iki gıcırtı)
      let bos = -1;
      for (let j = 0; j < ESZAMANLI; j++) if (this.zaman - this.pencere[j] > PENCERE) { bos = j; break; }
      if (bos < 0) continue;
      // Her uygun anı değil, çoğunu çal: mekanik tekrar hissi azalır
      if (this.rng() > 0.75) {
        this.bekleme[i] = 0.4;
        continue;
      }
      this.pencere[bos] = this.zaman;
      this.bekleme[i] = OYUNCU_BEKLEME;
      this.genel = GENEL_BEKLEME;
      this.pvx[i] = vx;
      this.pvz[i] = vz;
      this.sayac++;
      cal(o, guc);
    }
  }
}
