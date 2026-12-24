// Hızlı Maç arayüzünün ortak yardımcıları: kaçış, takım adı parçaları, sayı biçimi, çubuklar.
import { takimAdi, KONFERANSLAR, GRUPLAR } from '../../veri/takimlar.js';
import { markaKipi } from '../../veri/marka.js';
import { POZ_ADLARI } from '../../veri/pozisyonlar.js';
import { kurgusalKisaltma } from '../amblem.js';

/** HTML kaçışı (metin ve öznitelik için) */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Takım adını şehir ve kısa ad olarak böler (marka kipine uyar): "Golden State" + "Warriors" */
export function takimAdParcalari(t) {
  const uzun = takimAdi(t, true);
  const kisa = takimAdi(t, false);
  const sehir = uzun.endsWith(kisa) ? uzun.slice(0, uzun.length - kisa.length).trim() : t.sehir;
  return { uzun, kisa, sehir: sehir || t.sehir };
}

/** Formanın göğsündeki harfler: gerçek kipte kısa kod, kurgusal kipte kurgusal adın baş harfleri */
export function formaKisaltmasi(t) {
  return markaKipi() === 'kurgusal' ? kurgusalKisaltma(t) : t.kisa;
}

export const konferansAdi = (t) => KONFERANSLAR[t.konferans] || '';
export const grupAdi = (t) => GRUPLAR[t.grup] || '';
export const pozAdi = (p) => POZ_ADLARI[p] || p;

/** Türkçe ondalık: 12.5 → "12,5" */
export function ondalik(v, basamak = 1) {
  if (v == null || !Number.isFinite(Number(v))) return 'bilinmiyor';
  return Number(v).toLocaleString('tr-TR', { minimumFractionDigits: basamak, maximumFractionDigits: basamak });
}

/** Oran → yüzde: 0.452 → "%45,2" */
export function yuzde(v) {
  if (v == null || !Number.isFinite(Number(v))) return 'bilinmiyor';
  return `%${(Number(v) * 100).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
}

export const numaraMetni = (o) => (o?.numara == null || o.numara === '' ? '–' : String(o.numara));

/**
 * Takım adının dili (lang özniteliği): gerçek adlar İngilizcedir, büyük harfe çevrilince "WARRIORS" olur
 * ("WARRİORS" değil). Kurgusal kipte adlar Türkçe kurallarıyla yazılır.
 */
export const takimDili = () => (markaKipi() === 'kurgusal' ? 'tr' : 'en');

/** Oyuncu adının dili (lang özniteliği) */
export const dil = (o) => o?.dil || 'en';

/** 0–99 değer çubuğu (görünür sayıyla) */
export function cubuk(deger, { sinif = '', etiket = '' } = {}) {
  const v = Math.max(0, Math.min(99, Number(deger) || 0));
  return `<span class="hm-cubuk ${sinif}" style="--deger:${v}"${etiket ? ` aria-label="${esc(etiket)}: ${v}"` : ' aria-hidden="true"'}><span></span></span>`;
}

/** Ekran okuyucu duyurusu (aynı metin tekrar duyurulabilsin diye önce boşaltılır) */
export function duyur(el, metin) {
  if (!el) return;
  el.textContent = '';
  const yaz = () => (el.textContent = metin);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(yaz);
  else yaz();
}

/** Bir URL'nin alan adı (kaynak notları için): "https://www.nba.com/x" → "nba.com" */
export function alanAdi(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').replace(/^site\.api\./, '');
  } catch {
    return '';
  }
}

/** Dar ekran (adım adım düzen): ≤ 700 px genişlik ya da dikey tablet/telefon */
export const DAR_EKRAN = '(max-width: 700px), (orientation: portrait) and (max-width: 1100px)';
export function darEkranMi() {
  return typeof window !== 'undefined' && window.matchMedia?.(DAR_EKRAN).matches === true;
}
