// Pozisyonlar ve pozisyon uyumu (PROMPT-07). Saf veri; DOM ve Three.js kullanmaz.
// Saha yerleri (slot) PG → C sırasıyla 0–4'tür; oyuncunun kendi pozisyonundan ayrıdır.

export const POZ_SIRASI = ['PG', 'SG', 'SF', 'PF', 'C'];

export const POZ_ADLARI = {
  PG: 'Oyun kurucu',
  SG: 'Skorer gard',
  SF: 'Kısa forvet',
  PF: 'Uzun forvet',
  C: 'Pivot',
};

/**
 * Kaynaklar çoğu oyuncu için tek pozisyon verir. İkincil pozisyonlar ana pozisyondan ve boydan
 * türetilir (KADRO-KAYNAKLARI.md, "türetilmiş alanlar"); kaynak "G" / "F" gibi geniş bir grup
 * verdiyse grup içindeki iki pozisyon da kabul edilir.
 */
export function ikincilPozisyonlar(ana, boyCm = null) {
  const b = boyCm ?? 0;
  switch (ana) {
    case 'PG': return b >= 196 ? ['SG', 'SF'] : ['SG'];
    case 'SG': return b >= 201 ? ['SF', 'PG'] : b > 0 && b <= 191 ? ['PG'] : ['SF', 'PG'];
    case 'SF': return b >= 206 ? ['PF', 'SG'] : ['SG', 'PF'];
    case 'PF': return b >= 210 ? ['C', 'SF'] : ['SF', 'C'];
    case 'C': return b > 0 && b <= 206 ? ['PF'] : ['PF'];
    default: return [];
  }
}

/** Pozisyonlar arası uzaklık (PG–SG 1, PG–C 4) */
export function pozUzakligi(a, b) {
  return Math.abs(POZ_SIRASI.indexOf(a) - POZ_SIRASI.indexOf(b));
}

/**
 * Oyuncunun bir saha yerine uyumu (0–1) ve uyarı metni.
 *   ana pozisyon 1 · ikincil 0,93 · komşu 0,8 · iki uzak 0,62 · daha uzak 0,45
 */
export function pozisyonUyumu(oyuncu, slotPoz) {
  if (oyuncu.poz === slotPoz) return { uyum: 1, seviye: 'ana', uyari: null };
  if ((oyuncu.ikincil || []).includes(slotPoz)) return { uyum: 0.93, seviye: 'ikincil', uyari: null };
  const d = pozUzakligi(oyuncu.poz, slotPoz);
  if (d === 1) return { uyum: 0.8, seviye: 'komsu', uyari: `${oyuncu.poz} oyuncusu ${slotPoz} yerinde biraz zorlanır.` };
  if (d === 2) return { uyum: 0.62, seviye: 'uzak', uyari: `${oyuncu.poz} oyuncusu ${slotPoz} yerinde zorlanır: savunma eşleşmesi ve rol uyumu düşer.` };
  return { uyum: 0.45, seviye: 'cokUzak', uyari: `${oyuncu.poz} oyuncusu ${slotPoz} yerine hiç uygun değil.` };
}
