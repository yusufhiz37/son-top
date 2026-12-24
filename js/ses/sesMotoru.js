// Ses motoru: tek AudioContext, kanal (veri yolu) yapısı, kayıtlı seslerin çalınması.
//
//   spiker ─────────────┐
//   tribün → kısma ─────┼→ maç ──┐
//   efekt  → kısma ─────┘        ├→ ana → sınırlayıcı → hoparlör
//   müzik ───────────────────────┤
//   arayüz ──────────────────────┘
//
// "maç" düğümü duraklatmada maç seslerini (spiker, tribün, efekt) birlikte susturur; menü sesleri sürer.
// Spiker konuşurken tribün ve efekt kısılır, bitince yumuşakça geri gelir.
// Motor ilk kullanıcı etkileşiminde bir kez kurulur (tarayıcının otomatik oynatma kuralı). Maç başına
// yeni motor ya da bağlam açılmaz. Her çağrı hatayı yutar: ses sorunu oyunu durdurmaz.
import { SesBankasi } from './sesBankasi.js';
import { GRUPLAR } from './sesListesi.js';
import { CesitSecici } from '../oyun/cesit.js';

const SINIR = { efekt: 14, tribun: 6, arayuz: 4, muzik: 2 };
const dB = (d) => Math.pow(10, d / 20);
/**
 * Spiker konuşurken kısma (PROMPT-04-R1): tribün −6 dB (istenen aralık 5–7 dB), saha efektleri −3 dB.
 * İniş: zaman sabiti 0,05 s (~150 ms'de yerine oturur). Konuşma bitince 0,35 s beklenir (ardışık iki cümle
 * arasında tribün yükselip yeniden inmesin), sonra zaman sabiti 0,32 s ile (~1 s) yumuşakça eski düzeye döner.
 */
export const KISMA = { tribunDb: -6, efektDb: -3, inis: 0.05, bekleme: 0.35, donus: 0.32 };
const KISMA_KAZANC = { tribun: dB(KISMA.tribunDb), efekt: dB(KISMA.efektDb) };
const sinirla = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Saha x konumunu (−14..14 m) hafif stereo konumuna çevirir: kamera hep aynı yandan bakar (sağ +x) */
export function sahaPan(x) {
  if (typeof x !== 'number' || !Number.isFinite(x)) return 0;
  return sinirla(x / 15, -1, 1) * 0.55;
}

export class SesMotoru {
  constructor(ayarlar, { rng = Math.random } = {}) {
    this.ayarlar = { ...ayarlar };
    this.rng = rng;
    this.ctx = null;
    this.hata = null;
    this.banka = new SesBankasi();
    this.secici = new Map();
    this.aktif = { efekt: [], tribun: [], arayuz: [], muzik: [] };
    this.kisik = false;
    this.macSustu = false;
    this.askida = false;           // sekme arka planda
    this.baglamSayisi = 0;         // testler: tek bağlam açıldığını doğrular
    this.calinanSayisi = 0;
    this.ugultu = null;
    this.ugultuIstegi = false;
    this.ugultuHedef = 0.15;
    this.ugultuSon = -1;
    this.muzik = null;
    this.muzikIstegi = false;
    this.muzikSira = 0;
    this.smacZamani = -1;
  }

  get hazir() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /**
   * Kullanıcı etkileşimi içinden çağrılır (tıklama, tuş, dokunma). Bağlamı bir kez kurar;
   * sonraki çağrılarda yalnızca askıdaysa sürdürür.
   */
  baslat() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) {
          this.hata = 'Bu tarayıcı Web Audio desteklemiyor.';
          return false;
        }
        this.ctx = new AC({ latencyHint: 'interactive' });
        this.baglamSayisi++;
        // Banka bağlamı grafikten önce alır: grafik kurulurken istenen müzik hemen çözülebilsin
        this.banka.baglamAyarla(this.ctx);
        this._grafikKur();
        // Önden indirilmiş kısa efektler şimdi çözülür
        this.banka.onIndir(this._onDosyalar(), 3);
        if (this.muzikIstegi) this.muzikBaslat();
        if (this.ugultuIstegi) this.tribunBaslat();
      }
      if (this.ctx.state === 'suspended' && !this.askida) {
        this.ctx.resume().catch(() => {});
        // Bazı mobil tarayıcılar sesi ancak etkileşim içinde bir kaynak çalınınca açar: sessiz kısa tampon
        try {
          const k = this.ctx.createBufferSource();
          k.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
          k.connect(this.ctx.destination);
          k.start();
        } catch { /* yoksay */ }
      }
      return true;
    } catch (e) {
      this.hata = String(e && e.message ? e.message : e);
      this.ctx = null;
      return false;
    }
  }

  /** Kısa efektleri bağlam açılmadan da indirmeye başlar (menü bunu beklemez) */
  onYukle() {
    this.banka.onIndir(this._onDosyalar(), 3);
  }

  _onDosyalar() {
    const l = [];
    for (const g of Object.values(GRUPLAR)) if (g.on) l.push(...g.dosyalar);
    return l;
  }

  _grafikKur() {
    const c = this.ctx;
    const g = () => c.createGain();
    this.ana = g();
    // Sınırlayıcı: ani tepeleri yakalar, toplam çıkış kırpılmaz
    this.sinirlayici = c.createDynamicsCompressor();
    this.sinirlayici.threshold.value = -6;
    this.sinirlayici.knee.value = 3;
    this.sinirlayici.ratio.value = 16;
    this.sinirlayici.attack.value = 0.002;
    this.sinirlayici.release.value = 0.15;
    this.ana.connect(this.sinirlayici).connect(c.destination);

    this.mac = g();
    this.mac.connect(this.ana);
    this.veri = { spiker: g(), tribun: g(), efekt: g(), muzik: g(), arayuz: g() };
    this.kisma = { tribun: g(), efekt: g() };
    this.veri.spiker.connect(this.mac);
    this.veri.tribun.connect(this.kisma.tribun).connect(this.mac);
    this.veri.efekt.connect(this.kisma.efekt).connect(this.mac);
    this.veri.muzik.connect(this.ana);
    this.veri.arayuz.connect(this.ana);
    this.ayarlariUygula(this.ayarlar);
  }

  _hedef(param, deger, sure = 0.05) {
    try {
      const t = this.ctx.currentTime;
      param.cancelScheduledValues(t);
      param.setTargetAtTime(deger, t, sure);
    } catch { /* yoksay */ }
  }

  /** Kanal düzeyleri. sessiz → ana çıkış 0 (bütün kanallar gerçekten susar). */
  ayarlariUygula(ayarlar = this.ayarlar) {
    this.ayarlar = { ...ayarlar };
    if (!this.ctx) return;
    const a = this.ayarlar;
    this._hedef(this.ana.gain, a.sessiz ? 0 : a.sesAna, 0.03);
    this._hedef(this.veri.spiker.gain, a.sesSpiker, 0.03);
    this._hedef(this.veri.tribun.gain, a.sesTribun, 0.05);
    this._hedef(this.veri.efekt.gain, a.sesEfekt, 0.05);
    this._hedef(this.veri.muzik.gain, a.sesMuzik * 0.55, 0.1);
    this._hedef(this.veri.arayuz.gain, a.sesArayuz, 0.03);
    this._hedef(this.mac.gain, this.macSustu ? 0 : 1, 0.04);
    this._kismaUygula();
    if (this.muzikIstegi && !this.muzik && a.sesMuzik > 0) this.muzikBaslat();
  }

  _kismaUygula() {
    if (!this.ctx) return;
    const k = this.kisik;
    for (const kanal of ['tribun', 'efekt']) {
      const p = this.kisma[kanal].gain;
      try {
        const t = this.ctx.currentTime;
        // O anki değerde tut (sıçrama olmasın), sonra hedefe yumuşakça git
        if (typeof p.cancelAndHoldAtTime === 'function') p.cancelAndHoldAtTime(t);
        else { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); }
        if (k) p.setTargetAtTime(KISMA_KAZANC[kanal], t, KISMA.inis);
        else p.setTargetAtTime(1, t + KISMA.bekleme, KISMA.donus);
      } catch { /* yoksay */ }
    }
  }

  /** Spiker konuşurken tribün ve efekt kısılır; bitince yumuşakça geri gelir */
  kis(acik) {
    this.kisik = !!acik;
    this._kismaUygula();
  }

  /** Duraklatma: maç sesleri (spiker, tribün, efekt) susar; menü ve arayüz sesleri sürer */
  macSustur(acik) {
    this.macSustu = !!acik;
    if (!this.ctx) return;
    this._hedef(this.mac.gain, acik ? 0 : 1, acik ? 0.03 : 0.2);
    if (acik) this._durdurKanal('efekt');
  }

  /** Sekme arka plana geçince bağlam askıya alınır, öne gelince sürer */
  gorunurluk(gizli) {
    this.askida = !!gizli;
    if (!this.ctx) return;
    try {
      if (gizli) this.ctx.suspend();
      else this.ctx.resume();
    } catch { /* yoksay */ }
  }

  // --- Çalma ------------------------------------------------------------

  _secici(grup, n) {
    let s = this.secici.get(grup);
    if (!s || s.n !== n) {
      s = new CesitSecici(n, this.rng);
      this.secici.set(grup, s);
    }
    return s;
  }

  _temizle(liste) {
    const t = this.ctx.currentTime;
    for (let i = liste.length - 1; i >= 0; i--) if (liste[i].bitis <= t) liste.splice(i, 1);
  }

  _durdurKanal(ad) {
    const liste = this.aktif[ad];
    for (const s of liste) {
      try {
        s.kaynak.stop();
      } catch { /* zaten durmuş */ }
    }
    liste.length = 0;
  }

  /**
   * Gruptan bir çeşit çalar (bir önceki çeşit tekrar edilmez). Ses yüklenmediyse yüklemeyi başlatır,
   * bu sefer sessiz kalır. Eşzamanlı ses sınırı aşılırsa en eski ses kesilir.
   * @returns {boolean} çalındı mı
   */
  cal(grup, { kazanc = 1, perde = 1, pan = 0, gecikme = 0 } = {}) {
    const g = GRUPLAR[grup];
    if (!g || !this.ctx || this.ctx.state !== 'running') return false;
    if (g.veriyolu !== 'arayuz' && g.veriyolu !== 'muzik' && this.macSustu) return false;
    try {
      const n = g.dosyalar.length;
      const s = this._secici(grup, n);
      let i = s.sec();
      let buf = this.banka.hemen(g.dosyalar[i]);
      if (!buf) {
        // Seçilen çeşit henüz hazır değil: hazır olan başka çeşide geç, yoksa yüklemeyi başlat
        for (let j = 1; j < n && !buf; j++) {
          const k = (i + j) % n;
          buf = this.banka.hemen(g.dosyalar[k]);
          if (buf) i = k;
        }
        if (!buf) {
          for (const d of g.dosyalar) this.banka.coz(d);
          return false;
        }
      }
      const kanal = g.veriyolu;
      const liste = this.aktif[kanal];
      this._temizle(liste);
      let ayni = 0;
      for (const a of liste) if (a.grup === grup) ayni++;
      if (ayni >= g.esZaman) {
        const eski = liste.find((a) => a.grup === grup);
        try { eski.kaynak.stop(); } catch { /* yoksay */ }
        liste.splice(liste.indexOf(eski), 1);
      }
      if (liste.length >= SINIR[kanal]) {
        try { liste[0].kaynak.stop(); } catch { /* yoksay */ }
        liste.shift();
      }
      const c = this.ctx;
      const kaynak = c.createBufferSource();
      kaynak.buffer = buf;
      const oran = perde * (1 + (this.rng() * 2 - 1) * g.perde);
      kaynak.playbackRate.value = oran;
      const kaz = c.createGain();
      kaz.gain.value = kazanc * g.kazanc * dB((this.rng() * 2 - 1) * g.ses);
      let son = kaz;
      if (pan && c.createStereoPanner) {
        const p = c.createStereoPanner();
        p.pan.value = sinirla(pan, -1, 1);
        kaz.connect(p);
        son = p;
      }
      kaynak.connect(kaz);
      son.connect(this.veri[kanal]);
      const t = c.currentTime + gecikme;
      kaynak.start(t);
      const kayit = { kaynak, grup, dosya: g.dosyalar[i], bitis: t + buf.duration / oran };
      liste.push(kayit);
      kaynak.onended = () => {
        try {
          kaynak.disconnect();
          son.disconnect();
        } catch { /* yoksay */ }
      };
      this.calinanSayisi++;
      return true;
    } catch {
      return false;
    }
  }

  // --- Saha sesleri ----------------------------------------------------

  topSurme(guc = 1, x) {
    this.cal('surme', { kazanc: 0.45 + 0.4 * guc, pan: sahaPan(x) });
  }

  /** Pas tutma, ribaund yakalama: elle topa temas */
  tutma(guc = 0.7, x) {
    this.cal('tutma', { kazanc: 0.4 + 0.5 * guc, pan: sahaPan(x) });
  }

  gicirt(guc = 0.6, x) {
    this.cal('gicirt', { kazanc: 0.35 + 0.65 * guc, pan: sahaPan(x) });
  }

  /** Çember teması: ön ve arka çember ayrı kayıtlardan */
  cember(guc = 1, yer = 'on', x) {
    this.cal(yer === 'arka' ? 'cemberArka' : 'cemberOn', { kazanc: 0.3 + 0.7 * guc, pan: sahaPan(x) });
  }

  panya(guc = 1, x) {
    this.cal('panya', { kazanc: 0.3 + 0.7 * guc, pan: sahaPan(x) });
  }

  /** File: temiz geçişte tam, çembere değerek girişte daha kısık. Smaçta smaç sesi zaten fileyi içerir. */
  file(temiz = true, x) {
    if (this.ctx && this.ctx.currentTime - this.smacZamani < 0.5) return;
    this.cal('file', { kazanc: temiz ? 1 : 0.7, pan: sahaPan(x) });
  }

  smac(x) {
    if (this.cal('smac', { kazanc: 1, pan: sahaPan(x) })) this.smacZamani = this.ctx.currentTime;
  }

  /** Serbest top zemine çarptı (ribaund sekmesi) */
  zemin(guc = 1, x) {
    this.cal('surme', { kazanc: 0.3 + 0.7 * guc, perde: 0.96, pan: sahaPan(x) });
  }

  korna() {
    this.cal('korna');
  }

  hucumKornasi() {
    this.cal('hucumKornasi');
  }

  duduk() {
    this.cal('duduk');
  }

  /** Hücum saati son saniyeleri: elektronik bip (kodla üretilir; gerçekte de elektronik bir sestir) */
  bip(yuksek = false) {
    if (!this.ctx || this.ctx.state !== 'running' || this.macSustu) return;
    try {
      const c = this.ctx;
      const t = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = yuksek ? 1320 : 990;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.07, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g).connect(this.veri.efekt);
      o.start(t);
      o.stop(t + 0.1);
      o.onended = () => g.disconnect();
    } catch { /* yoksay */ }
  }

  // --- Arayüz ------------------------------------------------------------

  arayuz(ad) {
    this.cal(ad);
  }

  /** Eski arayüz çağrıları (kadro ekranı) */
  tik() {
    this.cal('tik');
  }

  kadroSesi(taraf) {
    this.cal('kart', { kazanc: taraf === 'rakip' ? 0.6 : 1, perde: taraf === 'rakip' ? 0.94 : 1, pan: taraf === 'rakip' ? 0.25 : -0.25 });
  }

  // --- Tribün ------------------------------------------------------------

  /** Maç başında uğultu döngüleri (tembel yüklenir). Önceki maçtan kalan döngü varsa kapatılır. */
  tribunBaslat() {
    this.ugultuIstegi = true;
    this.ugultuSon = -1;
    if (!this.ctx) return;
    this._ugultuKapat(0.05);
    const istek = (this._ugultuIstekNo = (this._ugultuIstekNo || 0) + 1);
    const [d1, d2] = GRUPLAR.ugultu.dosyalar;
    Promise.all([this.banka.coz(d1), this.banka.coz(d2)]).then(([b1, b2]) => {
      if (!this.ugultuIstegi || istek !== this._ugultuIstekNo || !this.ctx) return;
      try {
        const c = this.ctx;
        const kur = (b) => {
          if (!b) return null;
          const k = c.createBufferSource();
          k.buffer = b;
          k.loop = true;
          const g = c.createGain();
          g.gain.value = 0;
          k.connect(g).connect(this.veri.tribun);
          // Her maçta döngü farklı noktadan başlar
          k.start(0, this.rng() * b.duration * 0.9);
          return { k, g };
        };
        this.ugultu = { taban: kur(b1), coskun: kur(b2) };
        this.ugultuSon = -1;
        this.tribunGerilim(this.ugultuHedef, true);
      } catch { /* yoksay */ }
    });
  }

  /**
   * Sürekli tribün gerilimi (0..1). Her kare çağrılabilir: yalnızca belirgin değişimde düzey ayarlanır.
   */
  tribunGerilim(g, zorla = false) {
    this.ugultuHedef = g;
    const u = this.ugultu;
    if (!u || !this.ctx) return;
    if (!zorla && Math.abs(g - this.ugultuSon) < 0.025) return;
    this.ugultuSon = g;
    // Taban uğultu hep vardır; coşkun katman gerilimle açılır
    if (u.taban) this._hedef(u.taban.g.gain, 0.5 + 0.35 * g, 0.7);
    if (u.coskun) this._hedef(u.coskun.g.gain, 0.9 * Math.pow(g, 1.5), 0.6);
  }

  /** Olay tepkisi: js/oyun/tribun.js'in verdiği katmanlar */
  tribunTepki(tepki) {
    if (!tepki) return;
    for (const k of tepki.katmanlar) this.cal(k.ses, { kazanc: k.kazanc, gecikme: k.gecikme });
  }

  _ugultuKapat(sure = 0.6) {
    const u = this.ugultu;
    this.ugultu = null;
    if (!u || !this.ctx) return;
    const t = this.ctx.currentTime;
    for (const p of [u.taban, u.coskun]) {
      if (!p) continue;
      try {
        p.g.gain.cancelScheduledValues(t);
        p.g.gain.setTargetAtTime(0, t, sure / 3);
        p.k.stop(t + sure + 0.05);
        p.k.onended = () => p.g.disconnect();
      } catch { /* yoksay */ }
    }
  }

  /** Tribün susar (maçtan çıkış). Tepki sesleri de kesilir. */
  tribunDurdur(sure = 0.6) {
    this.ugultuIstegi = false;
    this._ugultuIstekNo = (this._ugultuIstekNo || 0) + 1;
    this._ugultuKapat(sure);
    if (this.ctx) this._durdurKanal('tribun');
  }

  /** Maçtan menüye ya da yeni maça geçerken bütün maç sesleri temizlenir */
  macSesleriniTemizle() {
    this.tribunDurdur(0.25);
    if (this.ctx) this._durdurKanal('efekt');
    this.macSustur(false);
    this.kis(false);
  }

  // --- Menü müziği ----------------------------------------------------------

  /** Menü müziği: düşük düzeyde, döngüde. Bağlam yoksa ilk etkileşimde başlar. */
  muzikBaslat() {
    this.muzikIstegi = true;
    if (!this.ctx || this.muzik || this.ayarlar.sesMuzik <= 0) return;
    const dosyalar = GRUPLAR.muzik.dosyalar;
    const dosya = dosyalar[this.muzikSira % dosyalar.length];
    const istek = (this._muzikIstekNo = (this._muzikIstekNo || 0) + 1);
    this.muzik = { yukleniyor: true };
    this.banka.coz(dosya).then((b) => {
      if (istek !== this._muzikIstekNo) return;
      if (!b || !this.muzikIstegi || !this.ctx) {
        this.muzik = null;
        return;
      }
      try {
        const c = this.ctx;
        const k = c.createBufferSource();
        k.buffer = b;
        k.loop = true;
        const [bas, son] = dongNoktalari(b);
        k.loopStart = bas;
        k.loopEnd = son;
        const g = c.createGain();
        g.gain.value = 0;
        k.connect(g).connect(this.veri.muzik);
        k.start(0, bas);
        this._hedef(g.gain, 1, 0.8);
        this.muzik = { k, g, dosya };
        this.muzikSira++;
      } catch {
        this.muzik = null;
      }
    });
  }

  /** Müzik yumuşakça susar (maç başlarken) */
  muzikDurdur(sure = 1.2) {
    this.muzikIstegi = false;
    this._muzikIstekNo = (this._muzikIstekNo || 0) + 1;
    const m = this.muzik;
    this.muzik = null;
    if (!m || !m.k || !this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      m.g.gain.cancelScheduledValues(t);
      m.g.gain.setTargetAtTime(0, t, sure / 4);
      m.k.stop(t + sure + 0.1);
      m.k.onended = () => m.g.disconnect();
    } catch { /* yoksay */ }
  }

  // --- Spiker ---------------------------------------------------------------

  /**
   * Spiker kaydını spiker kanalında çalar.
   * @param {AudioBuffer} buf
   * @param {number} [duzey] paketin düzey düzeltmesi (doğrusal kazanç, paket.json kazancDb)
   * @param {() => void} [bitince]
   * @returns {{kaynak, kazanc, sure}|null}
   */
  spikerCal(buf, duzey = 1, bitince) {
    if (typeof duzey === 'function') { bitince = duzey; duzey = 1; }
    if (!buf || !this.ctx || this.ctx.state !== 'running') return null;
    try {
      const c = this.ctx;
      const kaynak = c.createBufferSource();
      kaynak.buffer = buf;
      const kazanc = c.createGain();
      kazanc.gain.value = Number.isFinite(duzey) ? duzey : 1;
      kaynak.connect(kazanc).connect(this.veri.spiker);
      kaynak.onended = () => {
        try { kazanc.disconnect(); } catch { /* yoksay */ }
        bitince?.();
      };
      kaynak.start();
      return { kaynak, kazanc, sure: buf.duration };
    } catch {
      return null;
    }
  }

  spikerDurdur(h) {
    if (!h) return;
    try {
      h.kaynak.onended = null;
      const t = this.ctx.currentTime;
      h.kazanc.gain.setTargetAtTime(0, t, 0.02);
      h.kaynak.stop(t + 0.08);
    } catch { /* yoksay */ }
  }

  /** Testler ve tanı için durum özeti */
  durum() {
    const c = this.ctx;
    return {
      baglam: c ? c.state : null,
      baglamSayisi: this.baglamSayisi,
      calinan: this.calinanSayisi,
      etkin: c ? Object.fromEntries(Object.entries(this.aktif).map(([k, l]) => [k, l.filter((a) => a.bitis > c.currentTime).length])) : null,
      kanallar: c ? Object.fromEntries(Object.entries(this.veri).map(([k, n]) => [k, +n.gain.value.toFixed(3)])) : null,
      ana: c ? +this.ana.gain.value.toFixed(3) : null,
      mac: c ? +this.mac.gain.value.toFixed(3) : null,
      ugultu: !!this.ugultu,
      muzik: !!(this.muzik && this.muzik.k),
      banka: this.banka.durum(),
    };
  }
}

/**
 * Döngü noktaları: kodlayıcının baş ve sona eklediği sessizlik atlanır (MP3 döngüsünde boşluk olmasın).
 * @returns {[number, number]} saniye
 */
export function dongNoktalari(b) {
  const v = b.getChannelData(0);
  const esik = 0.0015;
  let i = 0;
  while (i < v.length && Math.abs(v[i]) < esik) i++;
  let j = v.length - 1;
  while (j > i && Math.abs(v[j]) < esik) j--;
  const bas = i / b.sampleRate;
  const son = (j + 1) / b.sampleRate;
  return son - bas > 1 ? [bas, son] : [0, b.duration];
}
