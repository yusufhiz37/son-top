// Takım adı kipi (PROMPT-07 §4): ders gereksinimleri için tek ayar.
//   'gercek'   → NBA takım adları (metin olarak; logo, resmi forma ve lisanslı görsel kullanılmaz)
//   'kurgusal' → markasız, kurgusal takım adları (şehir + özgün lakap)
// Adres çubuğunda ?marka=kurgusal ya da ?marka=gercek bu ayarı yalnız o oturum için ezer.
export const MARKA_KIPI = 'gercek';

export function markaKipi() {
  try {
    const p = new URLSearchParams(globalThis.location?.search || '').get('marka');
    if (p === 'kurgusal' || p === 'gercek') return p;
  } catch {
    /* Node: location yok */
  }
  return MARKA_KIPI;
}
