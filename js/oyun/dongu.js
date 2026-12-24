// Sabit adımlı simülasyon saati (PROMPT-06). main.js'teki tek requestAnimationFrame döngüsü bunu kullanır;
// Node testleri de aynı işlevle 30–144 kare/sn'de oyun hızının değişmediğini doğrular.
// Three.js ve DOM kullanmaz.
import { ADIM } from './mac.js';

/** Bir karede en fazla bu kadar adım (0,25 sn sınırı 30 adım eder; bu yalnız güvenlik sınırıdır) */
export const ADIM_UST = 40;
/** Kare süresi üst sınırı: sekme dönüşünde ya da uzun takılmada oyun ileri sıçramaz */
export const KARE_UST = 0.25;

/** rAF zaman damgaları arasındaki süreyi saniyeye çevirir ve sınırlar */
export function kareSuresi(simdi, onceki) {
  const dt = (simdi - onceki) / 1000;
  if (!(dt > 0)) return 0;
  return dt > KARE_UST ? KARE_UST : dt;
}

/**
 * Biriken süreyi sabit adımlarla tüketir.
 * @param {{birikim:number}} saat  yeniden kullanılan durum nesnesi
 * @param {number} dt  kare süresi (sn)
 * @param {() => boolean|void} adimFn  bir adım atar; false dönerse döngü durur (örn. maç değişti)
 * @returns {number} alfa: son iki adım arasındaki ara değer oranı (0–1)
 */
export function sabitAdimla(saat, dt, adimFn) {
  saat.birikim += dt;
  let n = 0;
  while (saat.birikim >= ADIM && n < ADIM_UST) {
    const devam = adimFn();
    saat.birikim -= ADIM;
    n++;
    if (devam === false) break;
  }
  return Math.min(1, saat.birikim / ADIM);
}
