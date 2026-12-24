// Spiker: anlatım kararlarını seslendirir ve altyazıyı gösterir.
// 1) Etkin spiker ses paketindeki kayıt (sesler/spiker/<paket>/, bkz. spikerPaketi.js) spiker kanalında
//    çalar; etkin pakette yoksa yedek paketin kaydı. Kayıtlar maç açılınca tembel yüklenir.
// 2) Kaydı olmayan cümle: altyazı gösterilir. Tarayıcının konuşma sentezi yalnızca Ayarlar'dan
//    açıkça seçilirse kullanılır (varsayılan kapalı).
// Öncelik kuralı js/oyun/anlatim.js içindeki konusmaHakemi ile verilir: düşük öncelik yüksek olanı
// kesmez, kuyruk oluşmaz. Tek bekleyen yer "ardından" kararıdır ve en çok BEKLEME_SINIRI saniye bekler.
import { oyuncuBul } from '../veri/kadro.js';
import { konusmaHakemi } from '../oyun/anlatim.js';
import { spikerKayitListesi } from '../veri/spikerMetinleri.js';
import { SpikerPaketleri } from './spikerPaketi.js';

const TUM_ANAHTARLAR = spikerKayitListesi().map((k) => k.anahtar);
const BEKLEME_SINIRI = 2.2; // s: sonuç cümlesi basket cümlesini en çok bu kadar bekler
const GEC_KALDI = 0.7;      // s: yüklenmesi bundan uzun süren kayıt artık çalınmaz (bayat olur)

export class Spiker {
  /**
   * @param {import('./sesMotoru.js').SesMotoru} ses
   * @param {{ altyazi: (metin: string, oyuncu: object|null, sure: number, rakip?: boolean) => void }} arayuz
   */
  constructor(ses, arayuz, { paketler = new SpikerPaketleri() } = {}) {
    this.ses = ses;
    this.arayuz = arayuz;
    this.ayarlar = { ...ses.ayarlar };
    this.paketler = paketler;
    this.paketler.sec(this.ayarlar.spikerPaketi || '');
    this.paketler.hazirla();
    this.simdiki = null;     // { karar, tutamac, bitis }
    this.bekleyen = null;    // { karar, sonZaman }
    this.gunluk = [];
    this.sayac = 0;
    this._bekleyenZamanlayici = 0;
    this._sentezVar = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
    this.turkceSes = null;
    if (this._sentezVar) {
      this._sesleriOku();
      try {
        window.speechSynthesis.addEventListener('voiceschanged', () => this._sesleriOku());
      } catch { /* eski tarayıcı */ }
    }
  }

  ayarlariUygula(ayarlar) {
    this.ayarlar = { ...ayarlar };
    this.paketler.sec(ayarlar.spikerPaketi || '');
    if (ayarlar.sessiz || ayarlar.sesSpiker <= 0) this.sustur();
  }

  _sesleriOku() {
    try {
      const liste = window.speechSynthesis.getVoices() || [];
      const turkce = liste.filter((v) => /^tr([-_]|$)/i.test(v.lang || ''));
      this.turkceSes = turkce.find((v) => /google/i.test(v.name)) || turkce[0] || null;
    } catch {
      this.turkceSes = null;
    }
  }

  /** Kayıtlı cümle sayısı (etkin + yedek paket) */
  kayitSayisi() {
    const s = this.paketler.sayim(TUM_ANAHTARLAR);
    return s.etkin + s.yedek;
  }

  toplamCumle() {
    return TUM_ANAHTARLAR.length;
  }

  /** Ayarlar penceresindeki açıklama */
  durumMetni() {
    if (!this.paketler.hazir) return 'Spiker kayıtları yükleniyor…';
    const p = this.paketler.etkinPaket();
    if (!p) return `Spiker ses paketi bulunamadı; ${TUM_ANAHTARLAR.length} cümlenin hepsi altyazıyla gösterilir.`;
    const s = this.paketler.sayim(TUM_ANAHTARLAR);
    let yuklenemeyen = 0;
    for (const d of this.ses.banka.eksik) if (d.startsWith('spiker/')) yuklenemeyen++;
    const parcalar = [`Spiker sesi: ${p.ad}. ${s.toplam} cümlenin ${s.etkin + s.yedek} tanesi için yerel ses kaydı var.`];
    if (s.yedek) parcalar.push(`${s.yedek} cümle yedek paketten çalar.`);
    if (s.yok) parcalar.push(`${s.yok} cümle yalnızca altyazıyla gösterilir.`);
    if (yuklenemeyen) parcalar.push(`${yuklenemeyen} kayıt yüklenemedi; o cümleler altyazıyla sürer.`);
    return parcalar.join(' ');
  }

  /** Verilen anahtarların kayıtlarını arka planda indirir ve çözer (maç başında) */
  async onYukle(anahtarlar) {
    await this.paketler.hazirla();
    const yollar = [];
    for (const a of anahtarlar) yollar.push(...this.paketler.yollar(a));
    return this.ses.banka.onIndir(yollar, 3);
  }

  /** Konuşmayı ve bekleyen cümleyi keser (duraklat, menü, yeni maç) */
  sustur() {
    clearTimeout(this._bekleyenZamanlayici);
    this.bekleyen = null;
    const s = this.simdiki;
    this.simdiki = null;
    if (s && s.tutamac) this.ses.spikerDurdur(s.tutamac);
    try {
      if (this._sentezVar) window.speechSynthesis.cancel();
    } catch { /* yoksay */ }
    this.ses.kis(false);
  }

  _kaydet(katman, karar, durum = '') {
    const r = karar.replik;
    this.gunluk.push({ katman, anahtar: r.anahtar, metin: r.metin, oncelik: karar.oncelik, durum, zaman: Date.now() });
    if (this.gunluk.length > 80) this.gunluk.shift();
  }

  _konusuyor() {
    const s = this.simdiki;
    if (!s) return false;
    return performance.now() / 1000 < s.bitis;
  }

  /**
   * Anlatım kararını uygular.
   * @param {{replik: object, oncelik: number, ardindan?: boolean}} karar
   * @returns {string} 'kayit' | 'altyazi' | 'konusma' | 'bekliyor' | 'atlandi'
   */
  soyle(karar) {
    if (!karar || !karar.replik) return 'atlandi';
    const simdiki = this._konusuyor() ? this.simdiki.karar : null;
    const hakem = konusmaHakemi(simdiki, karar);
    if (hakem === 'atla') {
      this._kaydet('atlandi', karar, 'öncelik düşük');
      return 'atlandi';
    }
    if (hakem === 'ardindan') {
      // Basket cümlesi bitince söylenir; çok uzun sürerse onu keserek söylenir
      clearTimeout(this._bekleyenZamanlayici);
      this.bekleyen = { karar };
      const kalan = Math.max(0, this.simdiki.bitis - performance.now() / 1000);
      const bekle = Math.min(kalan + 0.15, BEKLEME_SINIRI);
      this._bekleyenZamanlayici = setTimeout(() => {
        const b = this.bekleyen;
        this.bekleyen = null;
        if (b) this._baslat(b.karar);
      }, bekle * 1000);
      this._kaydet('bekliyor', karar);
      return 'bekliyor';
    }
    return this._baslat(karar);
  }

  _baslat(karar) {
    const r = karar.replik;
    const oyuncu = r.oyuncuId ? oyuncuBul(r.oyuncuId) : null;
    // Önceki konuşma kesilir (konusmaHakemi izin verdi)
    const eski = this.simdiki;
    if (eski && eski.tutamac) this.ses.spikerDurdur(eski.tutamac);
    try {
      if (this._sentezVar) window.speechSynthesis.cancel();
    } catch { /* yoksay */ }

    const sesAcik = !this.ayarlar.sessiz && this.ayarlar.sesSpiker > 0;
    const secim = this.paketler.kayitSec(r.anahtar, karar.oncelik);
    const dosya = secim ? secim.yol : null;
    const no = ++this.sayac;
    const simdi = performance.now() / 1000;
    // Kayıt süresi bilinmeden önce tahmini süre: Türkçe ortalama ~14 karakter/s
    const tahmin = Math.max(1.2, r.metin.length / 14);
    this.simdiki = { karar, tutamac: null, bitis: simdi + tahmin, no };
    this._altyazi(r, oyuncu, tahmin);

    if (sesAcik && dosya) {
      const hazir = this.ses.banka.hemen(dosya);
      if (hazir) return this._kayitCal(no, karar, hazir, secim.kazanc);
      // Yüklenmemiş: yüklenince hâlâ güncelse çal
      const t0 = performance.now();
      this.ses.banka.coz(dosya).then((b) => {
        if (!b || this.sayac !== no || (performance.now() - t0) / 1000 > GEC_KALDI) return;
        this._kayitCal(no, karar, b, secim.kazanc);
      });
      this._kaydet('kayit', karar, 'yükleniyor');
      return 'kayit';
    }
    if (sesAcik && this.ayarlar.tarayiciSesi && this._sentezVar) return this._konus(karar);
    this._kaydet('altyazi', karar);
    return 'altyazi';
  }

  _kayitCal(no, karar, buf, kazanc = 1) {
    const tutamac = this.ses.spikerCal(buf, kazanc, () => {
      if (this.simdiki && this.simdiki.no === no) {
        this.simdiki.bitis = 0;
        this.ses.kis(false);
      }
    });
    if (!tutamac) {
      this._kaydet('altyazi', karar, 'çalınamadı');
      return 'altyazi';
    }
    if (this.simdiki && this.simdiki.no === no) {
      this.simdiki.tutamac = tutamac;
      this.simdiki.bitis = performance.now() / 1000 + tutamac.sure;
    }
    this.ses.kis(true);
    this._kaydet('kayit', karar);
    return 'kayit';
  }

  _altyazi(r, oyuncu, sure) {
    if (this.ayarlar.altyazi === false) return;
    try {
      this.arayuz.altyazi(r.metin, oyuncu, sure + 0.6, !!r.rakip);
    } catch { /* arayüz hatası sesi durdurmaz */ }
  }

  /** İsteğe bağlı: tarayıcının Türkçe konuşma sentezi (Ayarlar > Ses > Tarayıcı sesi) */
  _konus(karar) {
    const r = karar.replik;
    try {
      const u = new SpeechSynthesisUtterance(r.okunus || r.metin);
      u.lang = 'tr-TR';
      if (this.turkceSes) u.voice = this.turkceSes;
      u.rate = 1.08;
      u.volume = Math.min(1, this.ayarlar.sesSpiker * this.ayarlar.sesAna);
      const no = this.sayac;
      u.onend = () => {
        if (this.simdiki && this.simdiki.no === no) this.simdiki.bitis = 0;
        this.ses.kis(false);
      };
      this.ses.kis(true);
      window.speechSynthesis.speak(u);
      this._kaydet('konusma', karar);
      return 'konusma';
    } catch {
      this._kaydet('altyazi', karar, 'sentez hatası');
      return 'altyazi';
    }
  }

  /**
   * Kadro ekranı "Anonsu dinle": oyuncunun imza cümlesi. Kayıt yoksa ya da ses kapalıysa
   * kullanıcıya doğru bilgi döner.
   * @returns {Promise<{durum: 'kayit'|'kayitYok'|'sesKapali'|'yuklenemedi', metin: string}>}
   */
  async onizle(replik) {
    if (!replik) return { durum: 'kayitYok', metin: '' };
    const karar = { replik, oncelik: 5, ardindan: false };
    await this.paketler.hazirla();
    // Önizleme cümlenin kendi duygu seviyesindeki çekimi çalar (öncelik 2: basket)
    const secim = this.paketler.kayitSec(replik.anahtar, 2);
    const dosya = secim ? secim.yol : null;
    if (!dosya) {
      this.sustur();
      this.simdiki = { karar, tutamac: null, bitis: 0, no: ++this.sayac };
      this._altyazi(replik, oyuncuBul(replik.oyuncuId), 2.5);
      this._kaydet('altyazi', karar, 'kayıt yok');
      return { durum: 'kayitYok', metin: replik.metin };
    }
    if (this.ayarlar.sessiz || this.ayarlar.sesSpiker <= 0) {
      this._altyazi(replik, oyuncuBul(replik.oyuncuId), 2.5);
      return { durum: 'sesKapali', metin: replik.metin };
    }
    const b = await this.ses.banka.coz(dosya);
    if (!b) {
      this._altyazi(replik, oyuncuBul(replik.oyuncuId), 2.5);
      return { durum: 'yuklenemedi', metin: replik.metin };
    }
    this.sustur();
    const no = ++this.sayac;
    this.simdiki = { karar, tutamac: null, bitis: performance.now() / 1000 + b.duration, no };
    this._altyazi(replik, oyuncuBul(replik.oyuncuId), b.duration);
    this._kayitCal(no, karar, b, secim.kazanc);
    return { durum: 'kayit', metin: replik.metin };
  }
}
