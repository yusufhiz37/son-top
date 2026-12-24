// Oyuncu yetenek puanları (PROMPT-07 §7). Saf mantık; DOM ve Three.js kullanmaz.
//
// Gerçek istatistik (kaynaktan okunan maç başı değerler) ile oyun puanı (bu dosyanın formülleriyle
// hesaplanan 0–99 değer) ayrı tutulur: oyuncu kaydında `istatistik` kaynaktan gelir, `yetenek` buradan.
// Hiçbir değer başka bir ticari oyundan alınmaz. Formüller notlar/prompt-07/OYUNCU-PUANLAMA.md'de.
//
// Yöntem:
//  1. Maç başı değerler 36 dakikaya ölçeklenir (dakikası 0 olan oyuncu için istatistik yok sayılır).
//  2. Yüzdeler, deneme sayısına göre pozisyon ortalamasına doğru küçültülür (az şut atan %100'lük
//     oyuncu 99 almaz): düzeltilmiş = (isabet + k·önsel) / (deneme + k).
//  3. Her ölçek doğrusal bir aralıkla 0–99'a çevrilir (dogrusal()).
//  4. Örneklem azsa (toplam dakika düşükse) değer pozisyon ve boy temelli tahmine doğru çekilir:
//     ağırlık w = dakika / (dakika + 300). İstatistiği olmayan oyuncu tamamen tahmindir (tahmini: true).
//  5. Fizik değerleri (hız, hızlanma, güç, çeviklik, sıçrama) ölçülmüş atletik test değildir: kaynaktaki
//     boy, kilo ve yaştan türetilen oyun değerleridir; blok/ribaund üretimiyle hafifçe düzeltilir.

import { POZ_SIRASI } from '../veri/pozisyonlar.js';

export const YETENEK_GRUPLARI = [
  ['hucum', 'Hücum', [['yakin', 'Yakın mesafe'], ['turnike', 'Turnike'], ['smac', 'Smaç'], ['ortaMesafe', 'Orta mesafe'], ['ucluk', 'Üçlük'], ['serbestAtis', 'Serbest atış']]],
  ['oyunKurma', 'Oyun kurma', [['pas', 'Pas'], ['topKontrolu', 'Top kontrolü'], ['topSurme', 'Top sürme'], ['oyunGorusu', 'Oyun görüşü']]],
  ['savunma', 'Savunma', [['cevreSavunma', 'Çevre savunması'], ['potaSavunma', 'Pota savunması'], ['topCalma', 'Top çalma'], ['blok', 'Blok'], ['hucumRibaund', 'Hücum ribaundu'], ['savunmaRibaund', 'Savunma ribaundu']]],
  ['fizik', 'Fizik', [['hiz', 'Hız'], ['hizlanma', 'Hızlanma'], ['guc', 'Güç'], ['ceviklik', 'Çeviklik'], ['sicrama', 'Sıçrama'], ['kondisyon', 'Kondisyon']]],
];
export const YETENEK_ANAHTARLARI = YETENEK_GRUPLARI.flatMap(([, , l]) => l.map(([k]) => k));
export const YETENEK_ADLARI = Object.fromEntries(YETENEK_GRUPLARI.flatMap(([, , l]) => l));

const kes = (v) => Math.max(0, Math.min(99, Math.round(v)));
/** x0 → y0, x1 → y1 arasında doğrusal; dışında sınırlanır */
export function dogrusal(x, x0, x1, y0, y1) {
  const t = Math.max(0, Math.min(1, (x - x0) / (x1 - x0)));
  return y0 + (y1 - y0) * t;
}

/** Pozisyon ortalamaları (yüzde önselleri ve tahmin tabanı) */
const ONSEL = {
  PG: { uc: 0.355, iki: 0.51, ft: 0.81 },
  SG: { uc: 0.36, iki: 0.51, ft: 0.8 },
  SF: { uc: 0.35, iki: 0.53, ft: 0.77 },
  PF: { uc: 0.335, iki: 0.56, ft: 0.73 },
  C: { uc: 0.3, iki: 0.6, ft: 0.68 },
};

/**
 * İstatistiği olmayan ya da az oynamış oyuncu için pozisyon ve boy temelli tahmin.
 * Değerler bilinçli olarak lig ortalamasının biraz altındadır (rotasyon dışı oyuncu varsayımı).
 */
export function tahminiYetenek(poz, boyCm, kiloKg, yas) {
  const b = boyCm ?? { PG: 188, SG: 196, SF: 201, PF: 206, C: 211 }[poz];
  const k = kiloKg ?? { PG: 86, SG: 93, SF: 100, PF: 107, C: 115 }[poz];
  const i = POZ_SIRASI.indexOf(poz); // 0 gard … 4 pivot
  const fiz = fizikDegerleri(b, k, yas);
  return {
    yakin: 52 + i * 4, turnike: 58 - i, smac: kes(dogrusal(b, 185, 213, 35, 72)), ortaMesafe: 55 - i * 2,
    ucluk: 58 - i * 6, serbestAtis: 70 - i * 3,
    pas: 62 - i * 5, topKontrolu: 64 - i * 5, topSurme: 64 - i * 6, oyunGorusu: 60 - i * 4,
    cevreSavunma: 58 - i * 3, potaSavunma: 40 + i * 6, topCalma: 54 - i * 3, blok: 32 + i * 9,
    hucumRibaund: 30 + i * 9, savunmaRibaund: 38 + i * 8,
    ...fiz,
  };
}

/** Boy (cm), kilo (kg) ve yaştan türetilen fizik oyun değerleri */
export function fizikDegerleri(boyCm, kiloKg, yas) {
  const b = boyCm;
  const k = kiloKg;
  const bmi = k / ((b / 100) ** 2);
  const yasCeza = yas == null ? 0 : Math.max(0, yas - 30) * 1.6 + Math.max(0, 21 - yas) * 0.5;
  return {
    hiz: kes(dogrusal(b, 180, 222, 92, 56) - Math.max(0, bmi - 25.5) * 2.2 - yasCeza),
    hizlanma: kes(dogrusal(b, 180, 222, 93, 55) - Math.max(0, bmi - 25.5) * 2 - yasCeza * 1.1),
    guc: kes(dogrusal(k, 80, 125, 42, 95)),
    ceviklik: kes(dogrusal(b, 180, 222, 90, 52) - Math.max(0, bmi - 26) * 1.8 - yasCeza * 0.8),
    sicrama: kes(dogrusal(b, 180, 222, 72, 66) + 8 - Math.max(0, bmi - 26) * 2 - yasCeza),
    kondisyon: kes(72 - yasCeza * 0.7),
  };
}

const duzelt = (isabet, deneme, onsel, k) => (isabet + k * onsel) / (deneme + k);

/**
 * Kaynak istatistiklerinden 22 yetenek değeri.
 * @param {object} o  oyuncu ham verisi: { poz, boyCm, kiloKg, yas, istatistik }
 * @returns {{ yetenek: object, tahmini: boolean, ornekDakika: number }}
 */
export function yetenekleriHesapla(o) {
  const taban = tahminiYetenek(o.poz, o.boyCm, o.kiloKg, o.yas);
  const s = o.istatistik;
  if (!s || !(s.mac > 0) || !(s.dakika > 0)) return { yetenek: taban, tahmini: true, ornekDakika: 0 };

  const dk = s.mac * s.dakika;
  const p36 = (v) => ((v ?? 0) * 36) / s.dakika;
  const on = ONSEL[o.poz] || ONSEL.SF;
  const ucD = (s.ucSayiDeneme ?? 0) * s.mac;
  const ucI = (s.ucSayiYuzde ?? on.uc) * ucD;
  const uc = duzelt(ucI, ucD, on.uc, 60);
  const ftD = (s.serbestDeneme ?? 0) * s.mac;
  const ft = duzelt((s.serbestYuzde ?? on.ft) * ftD, ftD, on.ft, 40);
  // İki sayılık deneme: (saha denemesi − üçlük) yaklaşık; kaynakta iki sayılık yüzde varsa o kullanılır
  const iki = s.ikiSayiYuzde ?? s.sahaYuzde ?? on.iki;
  const ikiD = Math.max(1, (p36(s.sayi) - 3 * p36(s.ucSayiDeneme) * uc - p36(s.serbestDeneme) * ft) / 2 / Math.max(0.35, iki)) * (dk / 36);
  const ikiDz = duzelt(iki * ikiD, ikiD, on.iki, 50);
  const uc36 = p36(s.ucSayiDeneme);
  const ast = p36(s.asist);
  const tov = p36(s.topKaybi);
  const stl = p36(s.topCalma);
  const blk = p36(s.blok);
  const orb = p36(s.hucumRibaund ?? (s.ribaund != null ? s.ribaund * 0.25 : null));
  const drb = p36(s.savunmaRibaund ?? (s.ribaund != null ? s.ribaund * 0.75 : null));
  const pts = p36(s.sayi);
  const b = o.boyCm ?? 200;

  const ucluk = dogrusal(uc, 0.27, 0.42, 30, 94) + dogrusal(uc36, 0, 9, -10, 5);
  const serbest = dogrusal(ft, 0.5, 0.92, 30, 96);
  const yakin = dogrusal(ikiDz, 0.44, 0.68, 42, 94) + dogrusal(pts, 8, 30, -4, 5);
  const skor = dogrusal(pts, 6, 32, -6, 8);
  const pasD = dogrusal(ast, 0.5, 10, 35, 96);
  const aTo = ast / Math.max(0.6, tov);
  const istat = {
    yakin,
    turnike: 0.55 * yakin + 0.45 * dogrusal(pts, 6, 30, 45, 92),
    smac: 0.5 * dogrusal(b, 185, 215, 38, 88) + 0.3 * dogrusal(ikiDz, 0.48, 0.7, 40, 92) + 0.2 * dogrusal(blk + orb, 0.3, 6, 40, 90),
    ortaMesafe: 0.45 * serbest + 0.35 * ucluk + 0.2 * yakin + skor,
    ucluk,
    serbestAtis: serbest,
    pas: pasD,
    topKontrolu: 0.55 * dogrusal(aTo, 0.8, 4, 40, 94) + 0.45 * dogrusal(ast, 0.5, 9, 45, 90),
    topSurme: 0.5 * dogrusal(ast, 0.5, 9, 42, 92) + 0.3 * dogrusal(pts, 6, 30, 45, 90) + 0.2 * dogrusal(b, 222, 180, 40, 92),
    oyunGorusu: 0.7 * pasD + 0.3 * dogrusal(aTo, 0.8, 4, 40, 94),
    cevreSavunma: 0.5 * dogrusal(stl, 0.4, 2.2, 42, 92) + 0.5 * dogrusal(b, 180, 222, 70, 52) + dogrusal(s.dakika, 10, 34, -6, 6),
    potaSavunma: 0.6 * dogrusal(blk, 0, 3, 35, 96) + 0.4 * dogrusal(b, 185, 220, 35, 90),
    topCalma: dogrusal(stl, 0.3, 2.3, 38, 95),
    blok: dogrusal(blk, 0, 3.2, 28, 97),
    hucumRibaund: dogrusal(orb, 0.2, 4.6, 28, 96),
    savunmaRibaund: dogrusal(drb, 1.5, 10.5, 30, 96),
  };
  const fiz = fizikDegerleri(b, o.kiloKg ?? 100, o.yas);
  // Fizik: üretimle hafif düzeltme (blok + hücum ribaundu sıçramayı, dakika kondisyonu işaret eder)
  fiz.sicrama = kes(fiz.sicrama + dogrusal(blk + orb * 0.5, 0.2, 4.5, -6, 10));
  fiz.kondisyon = kes(0.5 * fiz.kondisyon + 0.5 * dogrusal(s.dakika, 8, 36, 50, 95));

  const w = dk / (dk + 300);
  const yetenek = {};
  for (const k of YETENEK_ANAHTARLARI) {
    if (k in istat) yetenek[k] = kes(w * istat[k] + (1 - w) * taban[k]);
    else yetenek[k] = fiz[k];
  }
  return { yetenek, tahmini: dk < 60, ornekDakika: Math.round(dk) };
}

/**
 * Pozisyona göre ağırlıklar (her satır toplamı 1). Oyun kurucuda pas ve top kontrolü, pivotta pota
 * savunması ve ribaund ağır basar.
 */
export const GENEL_AGIRLIK = {
  PG: { pas: 0.13, oyunGorusu: 0.1, topKontrolu: 0.1, topSurme: 0.08, ucluk: 0.12, ortaMesafe: 0.07, turnike: 0.08, serbestAtis: 0.03, cevreSavunma: 0.09, topCalma: 0.05, hiz: 0.08, hizlanma: 0.04, kondisyon: 0.03 },
  SG: { ucluk: 0.16, ortaMesafe: 0.1, turnike: 0.09, yakin: 0.05, serbestAtis: 0.04, topSurme: 0.07, pas: 0.06, topKontrolu: 0.05, cevreSavunma: 0.12, topCalma: 0.06, hiz: 0.08, ceviklik: 0.06, kondisyon: 0.06 },
  SF: { ucluk: 0.11, ortaMesafe: 0.09, turnike: 0.09, yakin: 0.08, smac: 0.04, pas: 0.06, topSurme: 0.05, cevreSavunma: 0.11, potaSavunma: 0.05, topCalma: 0.04, savunmaRibaund: 0.07, hiz: 0.07, sicrama: 0.05, guc: 0.04, kondisyon: 0.05 },
  PF: { yakin: 0.13, ortaMesafe: 0.07, ucluk: 0.07, smac: 0.06, turnike: 0.05, potaSavunma: 0.11, blok: 0.07, cevreSavunma: 0.05, savunmaRibaund: 0.1, hucumRibaund: 0.07, guc: 0.08, sicrama: 0.06, pas: 0.04, kondisyon: 0.04 },
  C: { yakin: 0.14, smac: 0.06, potaSavunma: 0.15, blok: 0.11, savunmaRibaund: 0.13, hucumRibaund: 0.09, guc: 0.1, sicrama: 0.05, pas: 0.04, ortaMesafe: 0.03, serbestAtis: 0.02, kondisyon: 0.04, ceviklik: 0.04 },
};

/**
 * Kutu skoru üretimi (maç başı, isabet verimiyle):
 *   ÜRETİM = sayı × verim + ribaund + 1,4·asist + 1,8·çalma + 1,6·blok − 1,2·top kaybı
 *   verim = sınırla(gerçek şut yüzdesi / 0,57, 0,8, 1,15)   (gerçek şut % = sayı / (2·(saha den.) + 0,88·serbest den.))
 *   ÜRETİM PUANI = doğrusal(ÜRETİM, 4 → 45, 48 → 99)
 * Saha denemesi kaynakta yoksa sayı ve yüzdeden geri hesaplanır; verim hesaplanamazsa 1.
 */
export function uretimPuani(s) {
  if (!s || !(s.mac > 0) || !(s.dakika > 0)) return null;
  const n = (v) => v ?? 0;
  // sayı = 2·saha isabeti + üçlük isabeti + serbest isabet → saha isabeti, saha denemesi = isabet / yüzde
  const fga = s.sahaYuzde > 0 ? (n(s.sayi) - n(s.serbestDeneme) * n(s.serbestYuzde) - n(s.ucSayiDeneme) * n(s.ucSayiYuzde)) / 2 / s.sahaYuzde : null;
  const den = fga != null ? 2 * (fga + 0.44 * n(s.serbestDeneme)) : 0;
  const ts = den > 0 ? n(s.sayi) / den : null;
  const verim = ts == null ? 1 : Math.max(0.8, Math.min(1.15, ts / 0.57));
  const u = n(s.sayi) * verim + n(s.ribaund) + 1.4 * n(s.asist) + 1.8 * n(s.topCalma) + 1.6 * n(s.blok) - 1.2 * n(s.topKaybi);
  return dogrusal(u, 4, 48, 45, 99);
}

/**
 * Genel güç: beceri puanı ile kutu skoru üretiminin karışımı, 40–99.
 *   BECERİ = 40 + (Σ wᵢ·yᵢ − 45) × 1,35      (wᵢ: pozisyon ağırlıkları, GENEL_AGIRLIK)
 *   ÜRETİM PUANI örneklemle küçültülür: w = toplam dakika / (toplam dakika + 300); azsa beceriye yaklaşır
 *   GENEL = sınırla( 0,45·BECERİ + 0,55·ÜRETİM' + dakikaEki , 40, 99 ),  dakikaEki = doğrusal(dakika, 8 → −3, 36 → +3)
 * İstatistik yoksa GENEL = BECERİ (tahmini).
 */
export function genelGucHesapla(yetenek, poz, istatistik = null) {
  const a = GENEL_AGIRLIK[poz] || GENEL_AGIRLIK.SF;
  let t = 0;
  for (const [k, w] of Object.entries(a)) t += w * yetenek[k];
  const beceri = 40 + (t - 45) * 1.35;
  const up = uretimPuani(istatistik);
  if (up == null) return Math.max(40, Math.min(99, Math.round(beceri)));
  const dk = istatistik.mac * istatistik.dakika;
  const w = dk / (dk + 300);
  const uretim = w * up + (1 - w) * beceri;
  const ek = dogrusal(istatistik.dakika, 8, 36, -3, 3);
  return Math.max(40, Math.min(99, Math.round(0.45 * beceri + 0.55 * uretim + ek)));
}

/** Hücum ve savunma puanları (kart ve takım gücü için) */
// Hücum ve savunma puanı, beceri ortalamasının genel güçle aynı ölçeğe taşınmış hâlidir:
// ham ortalama lig ortasında ~56, genel güç ~63 olduğu için 42 + (ham − 44) × 1,45 ile yayılır.
const olcekle = (ham) => kes(42 + (ham - 44) * 1.45);
export function hucumPuani(y) {
  return olcekle((y.yakin + y.turnike + y.ortaMesafe + y.ucluk * 1.3 + y.pas * 0.8 + y.topKontrolu * 0.6 + y.oyunGorusu * 0.5) / 6.2);
}
export function savunmaPuani(y) {
  return olcekle((y.cevreSavunma * 1.1 + y.potaSavunma * 1.1 + y.topCalma * 0.8 + y.blok * 0.8 + y.savunmaRibaund * 0.8 + y.hucumRibaund * 0.4) / 5);
}

/** Güçlü ve zayıf yönler (en yüksek ve en düşük üç beceri; fizik hariç) */
export function gucluZayif(y) {
  const l = YETENEK_ANAHTARLARI.filter((k) => !['hiz', 'hizlanma', 'guc', 'ceviklik', 'sicrama', 'kondisyon'].includes(k))
    .map((k) => [k, y[k]]).sort((a, b) => b[1] - a[1]);
  return { guclu: l.slice(0, 3).map(([k]) => YETENEK_ADLARI[k]), zayif: l.slice(-3).reverse().map(([k]) => YETENEK_ADLARI[k]) };
}

/**
 * Oyun motoruna aktarım: maç simülasyonunun kullandığı on nitelik + ek ayrıntılar.
 * Ek ayrıntılar (calma, blok, hRib, sRib, hizlanma, turnike, smac, kondisyon) yalnız bu kayıtlarda bulunur;
 * Beşini Seç ve Son 8 Saniye'nin on kurgusal oyuncusunda yoktur, motor o zaman eski formülü kullanır.
 */
export function motorNitelikleri(y, boyCm) {
  const b = boyCm ?? 200;
  return {
    hiz: kes(0.65 * y.hiz + 0.35 * y.hizlanma),
    uzak: y.ucluk,
    orta: y.ortaMesafe,
    yakin: kes(0.6 * y.yakin + 0.4 * y.turnike),
    atletizm: kes(0.5 * y.sicrama + 0.3 * y.smac + 0.2 * y.guc),
    pas: kes(0.6 * y.pas + 0.4 * y.oyunGorusu),
    savunma: kes(0.5 * y.cevreSavunma + 0.5 * y.potaSavunma),
    erisim: kes(0.7 * dogrusal(b, 183, 221, 35, 98) + 0.3 * y.blok),
    ribaund: kes(0.5 * y.hucumRibaund + 0.5 * y.savunmaRibaund),
    top: kes(0.5 * y.topKontrolu + 0.5 * y.topSurme),
    // ek ayrıntılar
    calma: y.topCalma,
    blok: y.blok,
    hRib: y.hucumRibaund,
    sRib: y.savunmaRibaund,
    hizlanma: y.hizlanma,
    turnike: y.turnike,
    smac: y.smac,
    cevre: y.cevreSavunma,
    kondisyon: y.kondisyon,
  };
}
