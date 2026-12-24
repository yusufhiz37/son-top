// Hızlı Maç seçimlerinin cihazda saklanması (PROMPT-07 §3, §10). Saf mantık: DOM ve Three.js kullanmaz.
// Depo dışarıdan verilir ({ getItem, setItem } — tarayıcıda localStorage, testte sahte depo). Depo yoksa ya da
// hata verirse (gizli sekme, kota) işlemler sessizce başarısız olur; okunan bozuk veri yok sayılır.
import { TAKIMLAR, takimBul } from '../veri/takimlar.js';
import { FORMA_TURLERI } from '../veri/takimRenkleri.js';
import { SURELER, VARSAYILAN_SURE, zorlukGecerli, KAMERALAR } from './macAyarlari.js';

export const ANAHTAR_SON_SECIM = 'sontop.hizliMac.sonSecim';
export const ANAHTAR_ILK_BES = 'sontop.hizliMac.ilkBes.';
const SURUM = 1;

const FORMA_KODLARI = FORMA_TURLERI.map(([k]) => k);

function oku(depo, anahtar) {
  try {
    const ham = depo?.getItem?.(anahtar);
    if (typeof ham !== 'string' || !ham) return null;
    return JSON.parse(ham);
  } catch {
    return null;
  }
}

function yaz(depo, anahtar, deger) {
  try {
    if (!depo?.setItem) return false;
    depo.setItem(anahtar, JSON.stringify(deger));
    return true;
  } catch {
    return false;
  }
}

const gecerliForma = (f) => (FORMA_KODLARI.includes(f) ? f : null);

/**
 * Son Hızlı Maç seçimini saklar (takımlar, formalar, süre, zorluk, kamera). İlk beşler takım başına ayrı saklanır.
 * @returns {boolean} yazıldı mı
 */
export function sonSecimiKaydet(depo, secim) {
  if (!secim || !takimBul(secim.benim?.takim) || !takimBul(secim.rakip?.takim)) return false;
  return yaz(depo, ANAHTAR_SON_SECIM, {
    surum: SURUM,
    benim: { takim: secim.benim.takim, forma: gecerliForma(secim.benim.forma) },
    rakip: { takim: secim.rakip.takim, forma: gecerliForma(secim.rakip.forma) },
    sure: secim.sure,
    zorluk: secim.zorluk,
    kamera: secim.kamera,
  });
}

/**
 * Son seçimi okur ve doğrular. Takım kimlikleri geçersizse, iki taraf aynı takımsa ya da veri bozuksa null.
 * Geçersiz forma null olur (çağıran varsayılan formayı kullanır); geçersiz süre ve zorluk varsayılana döner,
 * geçersiz kamera null olur (çağıran ayarlardaki kamerayı kullanır).
 */
export function sonSecimiYukle(depo) {
  const v = oku(depo, ANAHTAR_SON_SECIM);
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const b = v.benim;
  const r = v.rakip;
  if (!b || !r || typeof b.takim !== 'string' || typeof r.takim !== 'string') return null;
  if (!takimBul(b.takim) || !takimBul(r.takim) || b.takim === r.takim) return null;
  return {
    benim: { takim: b.takim, forma: gecerliForma(b.forma) },
    rakip: { takim: r.takim, forma: gecerliForma(r.forma) },
    sure: SURELER.some((s) => s.saniye === v.sure) ? v.sure : VARSAYILAN_SURE,
    zorluk: zorlukGecerli(v.zorluk),
    kamera: KAMERALAR.some((k) => k.kod === v.kamera) ? v.kamera : null,
  };
}

const besGecerli = (bes) => Array.isArray(bes) && bes.length === 5 && bes.every((id) => typeof id === 'string' && id) && new Set(bes).size === 5;

/** Takımın ilk beşini saklar (yalnız oyuncu kimlikleri, saha yeri sırasıyla PG → C) */
export function ilkBesKaydet(depo, takim, sahada) {
  if (!takimBul(takim) || !besGecerli(sahada)) return false;
  return yaz(depo, ANAHTAR_ILK_BES + takim, { surum: SURUM, sahada: [...sahada] });
}

/**
 * Saklanan ilk beşi okur. Beş farklı oyuncu değilse ya da biri artık kadroda yoksa (kadro güncellendi) null.
 * @param {string[]} tumKadro takımın güncel oyuncu kimlikleri
 */
export function ilkBesYukle(depo, takim, tumKadro) {
  if (!takimBul(takim) || !Array.isArray(tumKadro)) return null;
  const v = oku(depo, ANAHTAR_ILK_BES + takim);
  const bes = v?.sahada;
  if (!besGecerli(bes)) return null;
  const kume = new Set(tumKadro);
  return bes.every((id) => kume.has(id)) ? [...bes] : null;
}

/**
 * Rastgele takım kimliği.
 * @param {() => number} rastgele 0 ≤ x < 1
 * @param {string|null} haricKimlik seçilmeyecek takım (öteki tarafın takımı)
 * @param {'dogu'|'bati'|'hepsi'} [konferans]
 * @returns {string|null}
 */
export function rastgeleTakim(rastgele, haricKimlik = null, konferans = 'hepsi') {
  const havuz = TAKIMLAR.filter((t) => t.kimlik !== haricKimlik && (konferans === 'dogu' || konferans === 'bati' ? t.konferans === konferans : true));
  if (!havuz.length) return null;
  const x = Number(rastgele());
  const i = Math.min(havuz.length - 1, Math.max(0, Math.floor((Number.isFinite(x) ? x : 0) * havuz.length)));
  return havuz[i].kimlik;
}
