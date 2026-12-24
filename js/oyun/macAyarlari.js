// Hızlı Maç ayarları (PROMPT-07 §12). Saf veri ve mantık; DOM ve Three.js kullanmaz.
// Son 8 Saniye ve Beşini Seç bu tabloyu kullanmaz: onların kuralları mac.js içindeki MAC_SURESI / HUCUM_SURESI ile
// değişmeden kalır.

/**
 * Maç süreleri ve hücum saatleri. Hücum saati süreyle birlikte büyür: kısa maçta 24 saniyelik hücum maçı
 * birkaç hücuma indirir, uzun maçta gerçek kurala yaklaşılır.
 *   90 sn → 12 sn (≈ 7–8 hücum/takım) · 2 dk → 14 · 3 dk → 16 · 5 dk → 20 · 10 dk → 24 (gerçek kural)
 */
export const SURELER = Object.freeze([
  { saniye: 90, ad: '90 saniye', kisa: '1:30', hucum: 12 },
  { saniye: 120, ad: '2 dakika', kisa: '2:00', hucum: 14 },
  { saniye: 180, ad: '3 dakika', kisa: '3:00', hucum: 16 },
  { saniye: 300, ad: '5 dakika', kisa: '5:00', hucum: 20 },
  { saniye: 600, ad: '10 dakika', kisa: '10:00', hucum: 24 },
]);

export const VARSAYILAN_SURE = 120;

export function hucumSuresi(saniye) {
  return (SURELER.find((s) => s.saniye === saniye) || SURELER.find((s) => s.saniye === VARSAYILAN_SURE)).hucum;
}

/**
 * Zorluk yalnız rakip yapay zekânın kararlarını değiştirir (yapayZeka.js ZORLUK tablosu): tepki süresi,
 * savunma yerleşimi, pas seçimi, boş alan bulma, şut seçimi, yardım savunması. Fizik, isabet ve hız aynıdır;
 * yapay zekâ kullanıcının tuşlarını okumaz.
 */
export const ZORLUKLAR = Object.freeze([
  { kod: 'kolay', ad: 'Kolay', aciklama: 'Savunma geç tepki verir, yardıma az gelir; hücumda riskli pas ve zor şut daha sık.' },
  { kod: 'normal', ad: 'Normal', aciklama: 'Dengeli rakip. Beşini Seç ve Son 8 Saniye ile aynı yapay zekâ.' },
  { kod: 'zor', ad: 'Zor', aciklama: 'Daha hızlı tepki, sık yardım savunması, pas yollarını kapatır, iyi şut seçer.' },
  { kod: 'profesyonel', ad: 'Profesyonel', aciklama: 'En hızlı tepki ve yer değiştirme, en seçici şut ve pas; boş adamı arar.' },
]);

export const VARSAYILAN_ZORLUK = 'normal';

export function zorlukGecerli(kod) {
  return ZORLUKLAR.some((z) => z.kod === kod) ? kod : VARSAYILAN_ZORLUK;
}

export const KAMERALAR = Object.freeze([
  { kod: 'yayin', ad: 'Yayın' },
  { kod: 'takip', ad: 'Oyuncu takip' },
  { kod: 'genis', ad: 'Geniş taktik' },
]);
