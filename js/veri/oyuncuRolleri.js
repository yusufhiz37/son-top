// Oyun rolleri (PROMPT-07 §5). Rol kaynaktan okunmaz: oyun puanlarından ve dakikadan türetilir.
// Saf veri; DOM ve Three.js kullanmaz.

export const ROLLER = {
  oyunKurucu: 'Oyun kurucu',
  sutor: 'Şutör',
  ucVeD: '3 ve D',
  skorer: 'Skorer',
  potaKoruyucu: 'Pota koruyucu',
  ribaundcu: 'Ribaundçu',
  postOyuncusu: 'Post oyuncusu',
  savunmaci: 'Çevre savunmacısı',
  cokYonlu: 'Çok yönlü',
  rotasyon: 'Rotasyon oyuncusu',
  gelisim: 'Gelişim oyuncusu',
};

/**
 * Sıra önemlidir: ilk uyan kural rolü verir. Eşikler lig dağılımına göredir (istatistiği olan oyuncularda
 * bir becerinin %75'lik dilimi ~60–65, %90'lık dilimi ~67–74; OYUNCU-PUANLAMA.md).
 * @param {object} y yetenekler · @param {string} poz · @param {number|null} dakika maç başı · @param {boolean} tahmini
 */
export function rolBelirle(y, poz, dakika, tahmini) {
  if (tahmini || dakika == null || dakika < 6) return 'gelisim';
  const guard = poz === 'PG' || poz === 'SG';
  const uzun = poz === 'PF' || poz === 'C';
  if (guard && y.pas >= 68 && y.oyunGorusu >= 66) return 'oyunKurucu';
  if (uzun && y.blok >= 66 && y.potaSavunma >= 64) return 'potaKoruyucu';
  if (y.turnike >= 65 && y.yakin >= 66 && y.ucluk >= 62 && y.pas >= 64) return 'cokYonlu';
  if (!guard && y.pas >= 66 && y.yakin >= 64) return 'cokYonlu';
  if (y.turnike >= 66 && dakika >= 26) return 'skorer';
  if (y.ucluk >= 66 && y.cevreSavunma >= 63) return 'ucVeD';
  if (y.ucluk >= 69) return 'sutor';
  if (uzun && y.savunmaRibaund >= 72) return 'ribaundcu';
  if (uzun && y.yakin >= 67) return 'postOyuncusu';
  if (y.cevreSavunma >= 64 && y.topCalma >= 64) return 'savunmaci';
  if (guard && y.pas >= 62) return 'oyunKurucu';
  if (uzun && (y.savunmaRibaund >= 62 || y.blok >= 56)) return 'ribaundcu';
  if (y.ucluk >= 62) return 'sutor';
  return 'rotasyon';
}
