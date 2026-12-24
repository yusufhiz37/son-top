// Spiker yönetmeni: maç olaylarından "ne zaman, ne söylenir" kararını verir. Saf mantık; ses çalmaz.
// Öncelik: 5 maç sonucu > 4 son saniye basketi > 3 kritik an > 2 normal basket > 1 genel yorum.
// PROMPT-09: dört heyecan seviyesi (normal, heyecanlı, kritik, kazandıran) ve basket düzeyinde alt sıra
// (smaç/blok > üçlük, top çalma, hızlı hücum > normal). Iskada ve her pasta/ribaundda konuşulmaz.
// Spiker sürekli konuşmaz: düşük öncelikli cümleler arasında bekleme süresi vardır.
// Kuyruk yoktur: söylenemeyen cümle atılır. Tek istisna "ardından" kararıdır (sonuç cümlesi
// basket cümlesinin bitmesini en çok birkaç saniye bekler, yoksa onu keser).
import { MAC_ANONSLARI, GENEL_BASKET_ANONSLARI, oyuncuBul, oyuncuReplikleri } from '../veri/kadro.js';
import { anonsSec } from './anonsSecici.js';

export const ONCELIK = { sonuc: 5, sonSaniye: 4, kritik: 3, basket: 2, genel: 1 };

/**
 * PROMPT-09: aynı öncelik içindeki sıra (basket düzeyi): smaç/blok > üçlük/top çalma/hızlı hücum > normal basket.
 * Tam sıra: kazandıran (5/4) > kritik (3) > smaç/blok > üçlük > normal > genel yorum.
 */
export const ALT_SIRA = { normal: 0, heyecan: 1, guclu: 2 };

/** Heyecan seviyesi: 1 normal, 2 heyecanlı, 3 kritik, 4 kazandıran (kadro.js HEYECAN_SEVIYELERI) */
export const SEVIYE = { normal: 1, heyecanli: 2, kritik: 3, kazandiran: 4 };

// Aynı öncelikteki iki cümle arasında en az bu kadar saniye (oyun zamanı) geçer.
const BEKLEME = { 1: 9, 2: 2.6, 3: 0, 4: 0, 5: 0 };
/** Top kazanıldıktan sonra bu kadar saniye içinde potaya yakın basket “hızlı hücum” sayılır */
const HIZLI_HUCUM_SN = 5;

export class Anlatim {
  /** @param {{ rng?: () => number }} [secenek] */
  constructor({ rng = Math.random } = {}) {
    this.rng = rng;
    this.sifirla();
  }

  /** Yeni maç: bütün sayaçlar ve tekrar geçmişi temizlenir */
  sifirla() {
    this.basketSayisi = new Map();   // oyuncu → bu maçtaki basket sayısı
    this.sonAnahtarlar = new Map();  // oyuncu → son iki replik anahtarı
    this.sonDurumAnahtari = new Map(); // durum → son kullanılan anahtar
    this.sonBasketTakim = null;
    this.toplamBasket = 0;
    this.sonKonusma = -1e9;          // oyun zamanı
    this.sonDurumYorumu = -1e9;
    this.son30 = false;
    this.son10 = false;
    this.sonHucum = false;
    this.son8Basladi = false;
    this.topKazanma = [-1e9, -1e9]; // takım → son top kazanma (çalma, pas kesme, savunma ribaundu) zamanı
    this.sonKararlar = [];           // testler ve tanı için son kararlar
  }

  _karar(replik, oncelik, zaman, ek = {}) {
    if (!replik) return null;
    const seviye = ek.seviye || (oncelik >= ONCELIK.sonSaniye ? SEVIYE.kazandiran : oncelik === ONCELIK.kritik ? SEVIYE.kritik : SEVIYE.normal);
    const k = { replik, oncelik, alt: ek.alt || 0, seviye, ardindan: !!ek.ardindan, zaman };
    this.sonKonusma = zaman;
    this.sonKararlar.push({ anahtar: replik.anahtar, oncelik, alt: k.alt, seviye, zaman });
    if (this.sonKararlar.length > 40) this.sonKararlar.shift();
    return k;
  }

  _beklemede(oncelik, zaman) {
    return zaman - this.sonKonusma < (BEKLEME[oncelik] ?? 0);
  }

  /** Maç anlatımı cümlesi: aynı durumda bir öncekini tekrar etmez */
  macCumlesi(durum) {
    const d = MAC_ANONSLARI[durum];
    if (!d) return null;
    const son = this.sonDurumAnahtari.get(durum);
    const adaylar = d.metinler.map((metin, i) => ({ anahtar: `mac-${durum}-${i + 1}`, metin }))
      .filter((a, _, t) => t.length === 1 || a.anahtar !== son);
    const a = adaylar[Math.floor(this.rng() * adaylar.length) % adaylar.length];
    this.sonDurumAnahtari.set(durum, a.anahtar);
    return { anahtar: a.anahtar, metin: a.metin, okunus: a.metin, tur: durum, kosul: null, oyuncuId: null };
  }

  /** Ad geçmeyen genel basket cümlesi (kaydı olmayan oyuncular; anahtar: genel-<değer>-<sıra>) */
  genelBasketCumlesi(deger) {
    const l = GENEL_BASKET_ANONSLARI[deger];
    if (!l) return null;
    const durum = `genel${deger}`;
    const son = this.sonDurumAnahtari.get(durum);
    const adaylar = l.map((metin, i) => ({ anahtar: `genel-${deger}-${i + 1}`, metin })).filter((a, _, t) => t.length === 1 || a.anahtar !== son);
    const a = adaylar[Math.floor(this.rng() * adaylar.length) % adaylar.length];
    this.sonDurumAnahtari.set(durum, a.anahtar);
    return { anahtar: a.anahtar, metin: a.metin, okunus: a.metin, tur: 'genel', kosul: null, oyuncuId: null };
  }

  /** Kritik an: Son 8 Saniye, uzatma ya da son 30 saniyede fark 5 ve altı */
  kritikMi(mac) {
    if (mac.mod === 'son8' || mac.evre === 'uzatma') return true;
    const [a, b] = mac.skor;
    return mac.oyunSaati !== null && mac.oyunSaati <= 30 && Math.abs(a - b) <= 5;
  }

  /**
   * Maç olayı → karar ya da null.
   * @returns {{replik: object, oncelik: number, ardindan: boolean, zaman: number} | null}
   */
  olay(o, mac) {
    const z = mac.zaman;
    switch (o.tur) {
      case 'basladi':
        if (mac.mod === 'son8') {
          this.son8Basladi = true;
          return this._karar(this.macCumlesi('son8Basla'), ONCELIK.kritik, z);
        }
        return this._karar(this.macCumlesi('basla'), ONCELIK.genel, z);
      case 'basket': return this._basket(o, mac, z);
      case 'blok': {
        if (this.kritikMi(mac)) return this._karar(this.macCumlesi('kritikBlok'), ONCELIK.kritik, z);
        // PROMPT-09: blok heyecanlı andır (smaçla aynı sırada); her blok anlatılmaz
        if (this._beklemede(ONCELIK.basket, z) || this.rng() < 0.35) return null;
        return this._karar(this.macCumlesi(this.rng() < 0.75 ? 'blokHeyecan' : 'blok'), ONCELIK.basket, z, { alt: ALT_SIRA.guclu, seviye: SEVIYE.heyecanli });
      }
      case 'topKaybi': {
        // Top çalma / pas arası: kazanan takım için hızlı hücum penceresi açılır; arada bir anlatılır
        if (o.neden !== 'calma' && o.neden !== 'pasKesme') return null;
        const kazanan = 1 - o.takim;
        this.topKazanma[kazanan] = z;
        if (mac.mod !== 'tam' || this._beklemede(ONCELIK.basket, z) || this.rng() < 0.4) return null;
        return this._karar(this.macCumlesi('calma'), ONCELIK.basket, z, { alt: ALT_SIRA.heyecan, seviye: SEVIYE.heyecanli });
      }
      case 'ribaund':
        if (o.cesit === 'savunma' && o.takim !== undefined) this.topKazanma[o.takim] = z;
        // Son 8 Saniye'de hücum ribaundu oyunu bitirmez: "hâlâ şans var"
        if (o.cesit === 'hucum' && o.takim === 0 && (mac.mod === 'son8' || (mac.oyunSaati !== null && mac.oyunSaati <= 10)) && mac.durum !== 'bitti') {
          return this._karar(this.macCumlesi('hucumRibaundu'), ONCELIK.kritik, z);
        }
        return null;
      case 'sonSutHavada': return this._karar(this.macCumlesi('sonSutHavada'), ONCELIK.kritik, z);
      case 'uzatma': return this._karar(this.macCumlesi('uzatma'), ONCELIK.sonuc, z, { ardindan: true });
      case 'macSonu': {
        let durum;
        if (o.kazanan === 0) {
          const son = mac.sonBasket;
          const sonAn = o.neden === 'ucluk' || o.neden === 'uzatmaSayisi' || (son && son.sut && son.sut.sonSut && son.takim === 0);
          durum = sonAn ? 'galibiyetSon' : 'galibiyet';
        } else {
          durum = 'maglubiyet';
        }
        const seviye = durum === 'galibiyetSon' ? SEVIYE.kazandiran : durum === 'galibiyet' ? SEVIYE.heyecanli : SEVIYE.normal;
        return this._karar(this.macCumlesi(durum), ONCELIK.sonuc, z, { ardindan: true, seviye });
      }
      case 'hucumSuresiIhlali':
        if (this._beklemede(ONCELIK.genel, z)) return null;
        return this._karar(this.macCumlesi('hucumSuresi'), ONCELIK.genel, z);
      case 'hucumDegisti': {
        // Tam maçın son hücumu (oyun saati hücum saatinden kısa) ve skor yakın
        if (mac.mod !== 'tam' || this.sonHucum || mac.evre !== 'normal' || mac.oyunSaati === null) return null;
        const [a, b] = mac.skor;
        if (mac.oyunSaati > 12 || mac.oyunSaati < 1.5 || Math.abs(a - b) > 3) return null;
        this.sonHucum = true;
        return this._karar(this.macCumlesi('sonHucum'), ONCELIK.kritik, z);
      }
      default: return null;
    }
  }

  /** Her kare çağrılır: saat eşikleri (son 30 ve son 10 saniye). Nesne üretmez; karar yoksa null. */
  guncelle(mac) {
    if (mac.mod !== 'tam' || mac.evre !== 'normal' || mac.durum !== 'oyun' || mac.oyunSaati === null) return null;
    const t = mac.oyunSaati;
    if (!this.son30 && t <= 30 && t > 25) {
      this.son30 = true;
      return this._karar(this.macCumlesi('son30'), ONCELIK.kritik, mac.zaman);
    }
    if (!this.son10 && t <= 10 && t > 7) {
      this.son10 = true;
      this.son30 = true;
      return this._karar(this.macCumlesi('son10'), ONCELIK.kritik, mac.zaman);
    }
    return null;
  }

  _basket(o, mac, z) {
    const kritik = this.kritikMi(mac);
    const s = o.sut || {};
    const sonSaniye = !!s.sonSut || mac.mod === 'son8';
    const once = this.basketSayisi.get(o.oyuncu) || 0;
    const cevap = this.sonBasketTakim !== null && this.sonBasketTakim !== o.takim;
    const ilk = this.toplamBasket === 0 && mac.mod === 'tam';
    // Sayaçlar karar sonrası güncellenir: "onceki" bu basketten ÖNCEKİLERİ sayar
    this.basketSayisi.set(o.oyuncu, once + 1);
    this.sonBasketTakim = o.takim;
    this.toplamBasket++;

    const oncelik = sonSaniye ? ONCELIK.sonSaniye : kritik ? ONCELIK.kritik : ONCELIK.basket;
    if (oncelik === ONCELIK.basket && this._beklemede(ONCELIK.basket, z)) return null;

    // PROMPT-09 heyecan sistemi (yalnız tam maç; Son 8 Saniye anlatımı değişmez)
    if (mac.mod === 'tam') {
      const [a, b] = o.skor || mac.skor;
      const onde = o.takim === 0 ? a > b : b > a;
      const biz = o.takim === 0;
      // Kazandıran: süre biterken atılıp takımı öne geçiren sayı ya da uzatmayı bitiren sayı
      if ((s.sonSut && onde) || mac.evre === 'uzatma') {
        const r = this.macCumlesi(biz ? 'kazandiran' : 'kazandiranRakip');
        if (r) r.rakip = !biz;
        return this._karar(r, ONCELIK.sonSaniye, z, { seviye: SEVIYE.kazandiran });
      }
      // Kritik: son 30 saniye ve yakın skor ya da uzatma — eşitlik ve liderlik değişimi önce
      if (kritik && !sonSaniye) {
        const onceki = biz ? [a - o.deger, b] : [a, b - o.deger];
        let durum = null;
        if (a === b) durum = 'kritikEsitlik';
        else if (onceki[0] === onceki[1] || Math.sign(a - b) !== Math.sign(onceki[0] - onceki[1])) durum = a > b ? 'kritikOneBiz' : 'kritikOneRakip';
        if (durum) {
          const r = this.macCumlesi(durum);
          if (r) r.rakip = !biz;
          return this._karar(r, ONCELIK.kritik, z, { alt: ALT_SIRA.guclu, seviye: SEVIYE.kritik });
        }
        // Skor el değiştirmedi: kritik üçlük ya da smaç, oyuncunun kritik cümlesi yoksa kısa heyecan cümlesiyle
        const hareket = s.tur === 'smac' ? 'smac' : o.deger === 3 ? 'ucluk' : null;
        if (hareket) {
          const son = this.sonAnahtarlar.get(o.oyuncu) || [];
          let r = this.rng() < 0.5 ? anonsSec(o, son, { onceki: once, kritik, cevap }, this.rng) : null;
          if (r) {
            son.push(r.anahtar);
            if (son.length > 2) son.shift();
            this.sonAnahtarlar.set(o.oyuncu, son);
          } else {
            r = this.macCumlesi(hareket);
          }
          if (r) r.rakip = !biz;
          return this._karar(r, ONCELIK.kritik, z, { alt: ALT_SIRA.guclu, seviye: SEVIYE.kritik });
        }
      }
      // Heyecanlı: smaç, üçlük, hızlı hücum. Oyuncunun kendi uygun cümlesi varsa çoğunlukla o söylenir.
      if (!kritik && !sonSaniye) {
        const smac = s.tur === 'smac';
        const hizli = z - this.topKazanma[o.takim] <= HIZLI_HUCUM_SN && o.deger === 2 && (s.tur === 'turnike' || smac || (s.mesafe ?? 9) < 3);
        const durum = smac ? 'smac' : o.deger === 3 ? 'ucluk' : hizli ? 'hizliHucum' : null;
        if (durum) {
          const alt = smac ? ALT_SIRA.guclu : ALT_SIRA.heyecan;
          this.topKazanma[o.takim] = -1e9;
          const son = this.sonAnahtarlar.get(o.oyuncu) || [];
          // Oyuncunun adı geçen, harekete uygun cümlesi (anonsSec türü denetler) çoğunlukla öne çıkar; arada bir
          // ya da kaydı yoksa kısa heyecan cümlesi
          let replik = durum !== 'hizliHucum' && this.rng() < 0.65 ? anonsSec(o, son, { onceki: once, kritik, cevap }, this.rng) : null;
          if (replik) {
            son.push(replik.anahtar);
            if (son.length > 2) son.shift();
            this.sonAnahtarlar.set(o.oyuncu, son);
          } else {
            replik = this.macCumlesi(durum);
          }
          if (replik) replik.rakip = !biz;
          return this._karar(replik, ONCELIK.basket, z, { alt, seviye: SEVIYE.heyecanli });
        }
      }
    }

    // Skor durumu yorumu (eşitlik, liderlik değişimi, ilk sayı) arada bir oyuncu cümlesinin yerine geçer
    if (oncelik === ONCELIK.basket && z - this.sonDurumYorumu > 15) {
      const [a, b] = o.skor;
      const onceki = o.takim === 0 ? [a - o.deger, b] : [a, b - o.deger];
      let durum = null;
      if (a === b) durum = 'esitlik';
      else if (Math.sign(a - b) !== Math.sign(onceki[0] - onceki[1]) && onceki[0] !== onceki[1]) durum = a > b ? 'oneGectikBiz' : 'oneGectiRakip';
      else if (ilk) durum = 'ilkBasket';
      if (durum && this.rng() < 0.55) {
        this.sonDurumYorumu = z;
        return this._karar(this.macCumlesi(durum), ONCELIK.basket, z);
      }
    }

    const son = this.sonAnahtarlar.get(o.oyuncu) || [];
    let replik = anonsSec(o, son, { onceki: once, kritik, cevap }, this.rng);
    // PROMPT-07: oyuncunun kendi kaydı yoksa (takım kadrosundaki yeni oyuncu) ad geçmeyen genel cümle.
    // Başka bir oyuncunun cümlesine asla düşülmez.
    if (!replik) {
      const oy = oyuncuBul(o.oyuncu);
      if (!oy || oyuncuReplikleri(oy).length) return null;
      replik = this.genelBasketCumlesi(o.deger);
      if (!replik) return null;
    }
    replik.rakip = o.takim === 1;
    son.push(replik.anahtar);
    if (son.length > 2) son.shift();
    this.sonAnahtarlar.set(o.oyuncu, son);
    return this._karar(replik, oncelik, z);
  }
}

/**
 * Konuşma hakemi: yeni karar, o an söylenen cümleyi kesebilir mi? (spiker.js kullanır; saf işlev)
 * @returns {'kes'|'ardindan'|'atla'|'baslat'}
 */
export function konusmaHakemi(simdiki, yeni) {
  if (!simdiki) return 'baslat';
  if (yeni.ardindan && simdiki.oncelik >= ONCELIK.basket) return 'ardindan';
  if (yeni.oncelik > simdiki.oncelik) return 'kes';
  if (yeni.oncelik === simdiki.oncelik) {
    // PROMPT-09: aynı öncelikte alt sıra (smaç/blok > üçlük/çalma/hızlı hücum > normal)
    const a = yeni.alt || 0;
    const b = simdiki.alt || 0;
    if (a > b) return 'kes';
    if (a < b) return 'atla';
    // Aynı sırada yeni basket eskisini keser (daha güncel bilgi); diğerleri atlanır
    if (yeni.replik.oyuncuId && yeni.oncelik >= ONCELIK.basket) return 'kes';
  }
  return 'atla';
}
