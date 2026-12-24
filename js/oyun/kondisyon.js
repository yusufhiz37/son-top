// Kondisyon (PROMPT-08 §3). Saf mantık; DOM ve Three.js kullanmaz.
//
// Kondisyon 0–100 arasıdır. Sahadaki oyuncu koşu, depar, savunma baskısı, sıçrama, blok, smaç, top sürme ve
// sahada kalma süresiyle yorulur; yedek kulübesindeki oyuncu dinlenir. Tüketim, oyuncunun kondisyon becerisine
// ve maç süresine göre ölçeklenir: 90 saniyelik maçta kimse ilk 20 saniyede tükenmez, 10 dakikalık maçta
// dinlendirmeden oynatılan oyuncu belirgin biçimde düşer (oyuncu değişikliği gerçek bir karar olur).
// Yorgunluk etkileri kademelidir ve sınırlıdır: oyuncu hiçbir zaman kontrol edilemez hâle gelmez.

/** Kondisyon bölgeleri (HUD, değişiklik ekranı) */
export const KONDISYON_BOLGELERI = Object.freeze([
  Object.freeze({ alt: 80, ad: 'Dinç', sinif: 'dinc' }),
  Object.freeze({ alt: 60, ad: 'İyi', sinif: 'iyi' }),
  Object.freeze({ alt: 40, ad: 'Yorulmaya başladı', sinif: 'orta' }),
  Object.freeze({ alt: 20, ad: 'Yorgun', sinif: 'yorgun' }),
  Object.freeze({ alt: 0, ad: 'Çok yorgun', sinif: 'cokYorgun' }),
]);

export function kondisyonBolgesi(k) {
  for (const b of KONDISYON_BOLGELERI) if (k >= b.alt) return b;
  return KONDISYON_BOLGELERI[KONDISYON_BOLGELERI.length - 1];
}

/**
 * Ortalama tempoda bütün maçı dinlenmeden oynayan oyuncunun kaybettiği kondisyon (maç süresine göre).
 * 90 sn → 22, 120 sn → ~25, 180 sn → ~30, 300 sn → ~39, 600 sn → 52 (logaritmik ara değer).
 */
export function macKaybi(macSuresi) {
  const s = Math.max(60, macSuresi || 90);
  const k = Math.log(s / 90) / Math.log(600 / 90);
  return 22 + 30 * Math.max(0, Math.min(1.2, k));
}

/** Ortalama etkinlik (aşağıdaki etkinlik() değerinin tipik maç ortalaması; başsız denemelerle ölçüldü) */
export const ORTALAMA_ETKINLIK = 0.62;

/**
 * Saniyelik temel tüketim katsayısı: etkinlik × bu değer = saniyede kaybedilen kondisyon (beceri 50 iken).
 */
export function tuketimKatsayisi(macSuresi) {
  return macKaybi(macSuresi) / ((macSuresi || 90) * ORTALAMA_ETKINLIK);
}

/** Kondisyon becerisinin tüketime etkisi: 30 → ×1,14, 50 → ×1,0, 90 → ×0,72 */
export function dayanimKatsayisi(kondisyonBecerisi) {
  const b = kondisyonBecerisi ?? 60;
  return 1.35 - 0.007 * b;
}

/**
 * Anlık etkinlik (birimsiz): ayakta durma ve yürüme çok az, koşu orta, depar çok tüketir.
 * @param {number} hizOrani  hız / en yüksek yürüyüş-koşu hızı (0 … ~1,3)
 * @param {boolean} depar  kullanıcı ya da yapay zekâ depar atıyor
 * @param {boolean} baski  top sahibini yakından savunuyor
 * @param {boolean} surme  topu sürüyor
 */
export function etkinlik(hizOrani, depar, baski, surme) {
  const h = hizOrani > 1 ? 1 : hizOrani < 0 ? 0 : hizOrani;
  // Yürüme (h < 0,35) neredeyse bedava; koşu karesel artar
  let e = 0.05 + (h < 0.35 ? 0.15 * h : 0.0525 + 0.95 * (h - 0.35) * (0.6 + 0.4 * h));
  if (depar) e += 0.75;
  if (baski) e += 0.28;
  if (surme) e += 0.1;
  return e;
}

/** Tek seferlik eylem bedelleri ("ortalama etkinlikte kaç saniyelik tüketim") */
export const EYLEM_BEDELI = Object.freeze({
  ziplama: 1.6, // şut ya da blok sıçraması
  smac: 2.6,
  capraz: 1.2,
  calma: 0.9,
});

/**
 * Yedekte toparlanma (saniyede): ortalama tüketimin ~1,7 katı. Kondisyon düştükçe biraz daha hızlı
 * toparlanır (çok yorgun oyuncu kısa dinlenmeyle "iyi" bölgeye döner, ama 100'e hemen çıkmaz).
 */
export function toparlanmaHizi(macSuresi, kondisyon) {
  const temel = (macKaybi(macSuresi) / (macSuresi || 90)) * 1.7;
  return temel * (1 + 0.5 * Math.max(0, (70 - kondisyon) / 70));
}

/** Molada bir kez uygulanan toparlanma (sahadaki ve yedekteki herkese) */
export function molaToparlanmasi(macSuresi) {
  return Math.min(12, 3 + macKaybi(macSuresi) * 0.14);
}

/**
 * Yorgunluk (0 = etkisiz … 1 = en yorgun): 80'in üstünde etki yoktur, 0'da en yüksektir.
 * Etkiler bu değerle doğrusal ölçeklenir (YORGUNLUK_ETKISI).
 */
export function yorgunluk(kondisyon) {
  if (kondisyon >= 80) return 0;
  return Math.min(1, (80 - kondisyon) / 80);
}

/** En yorgun (kondisyon 0) hâldeki etkiler; arada doğrusal. Hiçbiri oyuncuyu kontrolsüz bırakmaz. */
export const YORGUNLUK_ETKISI = Object.freeze({
  hiz: 0.1, // en yüksek hız −%10
  depar: 0.08, // depar çarpanı ayrıca −%8
  ivme: 0.16, // hızlanma −%16
  sut: 0.2, // şut sapması +%20
  tepki: 0.45, // savunma algı gecikmesi +%45
  ziplama: 0.15, // sıçrama yüksekliği −%15
  top: 0.25, // top kontrolü (çalınma direnci) −%25
});

/** Maç süresine göre mola hakkı (takım başına): 90 sn ve 2 dk 1, 3 ve 5 dk 2, 10 dk 3 */
export function molaHakki(macSuresi) {
  const s = macSuresi || 90;
  if (s <= 150) return 1;
  if (s <= 450) return 2;
  return 3;
}
