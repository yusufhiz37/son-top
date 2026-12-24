// Takım renkleri, özgün forma tasarımları ve forma renk çakışması (PROMPT-07 §4, §9).
// Saf mantık: DOM ve Three.js kullanmaz. Renkler takımın renk AİLESİNİ temsil eden tonlardır;
// resmî forma grafikleri, sponsor ve logo kopyalanmaz. Desenler SON TOP'a özgüdür.

const KIRIK_BEYAZ = '#F4F1E8';
const LACIVERT = '#081321';

// ------------------------------------------------------------------ renk hesapları

export function hexRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function dogrusal(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/** WCAG göreli parlaklık (0–1) */
export function parlaklik(hex) {
  const [r, g, b] = hexRgb(hex).map(dogrusal);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG karşıtlık oranı (1–21) */
export function karsitlik(a, b) {
  const la = parlaklik(a);
  const lb = parlaklik(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** sRGB → CIELAB (D65) */
export function lab(hex) {
  const [r, g, b] = hexRgb(hex).map(dogrusal);
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  let y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  let z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = f(x);
  y = f(y);
  z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** CIE76 renk farkı (ΔE). ~2 fark edilmez, 25+ ilk bakışta ayrılır. */
export function renkFarki(a, b) {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** İki rengin karışımı (o = 0 → a, 1 → b) */
export function karistir(a, b, o) {
  const x = hexRgb(a);
  const y = hexRgb(b);
  return rgbHex(x.map((v, i) => v + (y[i] - v) * o));
}

/** Zemine en okunur numara rengi: aday sırasıyla ilk 3:1 karşıtlığı geçen, yoksa en yüksek */
function okunurRenk(zemin, adaylar) {
  let en = adaylar[0];
  let enK = 0;
  for (const a of adaylar) {
    const k = karsitlik(zemin, a);
    if (k >= 3) return a;
    if (k > enK) {
      enK = k;
      en = a;
    }
  }
  return en;
}

// ------------------------------------------------------------------ 3B görünürlük (PROMPT-09 §12)

/**
 * Sahada kumaşın çizildiği zemin tonu sınırları (WCAG göreli parlaklık). Çok koyu zemin (ör. #141414) akşam
 * ışığında ve koyu boya alanında saf siyah okunuyordu; kırık beyaz zemin ana ışıkta beyaza patlıyordu.
 * Arayüz renkleri ve forma çakışma hesabı değişmez: yalnız 3B forma ve şort dokusu bu tonla boyanır.
 */
export const ZEMIN_SINIRI = { koyu: 0.032, acik: 0.76 };

/** 3B dokuda kullanılacak forma zemini: koyu zemin soğuk griye, kırık beyaz sıcak griye doğru az kaydırılır */
export function gorunurZemin(hex) {
  const L = parlaklik(hex);
  if (L < ZEMIN_SINIRI.koyu) {
    for (let o = 0.02; o <= 0.6; o += 0.02) {
      const c = karistir(hex, '#AEB6C2', o);
      if (parlaklik(c) >= ZEMIN_SINIRI.koyu) return c;
    }
  } else if (L > ZEMIN_SINIRI.acik) {
    for (let o = 0.02; o <= 0.6; o += 0.02) {
      const c = karistir(hex, '#B4AD9E', o);
      if (parlaklik(c) <= ZEMIN_SINIRI.acik) return c;
    }
  }
  return hex.toUpperCase();
}

// ------------------------------------------------------------------ formalar

/** Forma desenleri (SON TOP'a özgü; hiçbir takımın resmî formasını taklit etmez) */
export const FORMA_DESENLERI = {
  duz: 'Düz gövde, yan biye',
  cizgili: 'İnce dikey çizgiler',
  yanBant: 'Geniş yan bantlar',
  gogusBant: 'Göğüste yatay bant',
  capraz: 'Çapraz kuşak',
  omuz: 'Renkli omuz kırması',
};

export const FORMA_TURLERI = [
  ['ic', 'İç saha'],
  ['deplasman', 'Deplasman'],
  ['alternatif', 'Alternatif'],
];

/**
 * Takımın üç forması: renk ailesinden türetilir.
 *   iç saha: açık zemin, ana renk vurgu · deplasman: ana renk zemin · alternatif: üçüncü renk zemin
 * @param {object} takim  { renk: { ana, ikinci, ucuncu }, desenler: [ic, dep, alt] }
 */
export function formalariUret(takim) {
  const { ana, ikinci, ucuncu } = takim.renk;
  const [dIc, dDep, dAlt] = takim.desenler || ['cizgili', 'duz', 'yanBant'];
  const icZemin = karsitlik(ana, KIRIK_BEYAZ) < 1.6 ? karistir(KIRIK_BEYAZ, LACIVERT, 0.08) : KIRIK_BEYAZ;
  const icVurgu = karsitlik(icZemin, ana) >= 3 ? ana : okunurRenk(icZemin, [ikinci, ucuncu, LACIVERT]);
  const altZemin = renkFarki(ucuncu, ana) > 20 ? ucuncu : karistir(ana, '#000000', 0.45);
  const yap = (tur, ad, zemin, vurgu, ikinciR, desen) => ({
    tur, ad, zemin, vurgu, ikinci: ikinciR, desen,
    numara: okunurRenk(zemin, [vurgu, KIRIK_BEYAZ, LACIVERT, '#000000']),
    acik: parlaklik(zemin) > 0.45,
  });
  return {
    ic: yap('ic', 'İç saha', icZemin, icVurgu, ikinci, dIc),
    deplasman: yap('deplasman', 'Deplasman', ana, okunurRenk(ana, [ikinci, KIRIK_BEYAZ, LACIVERT]), ikinci, dDep),
    alternatif: yap('alternatif', 'Alternatif', altZemin, okunurRenk(altZemin, [ana, ikinci, KIRIK_BEYAZ, LACIVERT]), ana, dAlt),
  };
}

/**
 * Forma çakışması: zemin renkleri ilk bakışta ayrılmalı. Hem renk farkına (ΔE) hem parlaklık farkına
 * bakılır (renk körlüğünde parlaklık farkı ayırıcıdır).
 *   ΔE < 28 ya da (ΔE < 45 ve parlaklık oranı < 1,6) → çakışma
 * @returns {{ cakisma: boolean, fark: number, oran: number }}
 */
export function formaCakismasi(a, b) {
  const fark = renkFarki(a.zemin, b.zemin);
  const oran = karsitlik(a.zemin, b.zemin);
  return { cakisma: fark < 28 || (fark < 45 && oran < 1.6), fark: Math.round(fark), oran: Math.round(oran * 100) / 100 };
}

/**
 * Çakışma varsa rakip için en ayırt edici formayı önerir (kullanıcının formasına göre).
 * @returns {string} forma türü ('ic' | 'deplasman' | 'alternatif')
 */
export function formaOner(benimForma, rakipFormalar) {
  let en = 'ic';
  let enPuan = -Infinity;
  for (const [tur] of FORMA_TURLERI) {
    const f = rakipFormalar[tur];
    const c = formaCakismasi(benimForma, f);
    const puan = c.fark + 25 * Math.min(c.oran, 4) - (c.cakisma ? 1000 : 0);
    if (puan > enPuan) {
      enPuan = puan;
      en = tur;
    }
  }
  return en;
}

/** Varsayılan forma eşleşmesi: kullanıcı iç saha; rakip deplasman, çakışırsa en ayırt edici */
export function varsayilanFormalar(benimTakim, rakipTakim) {
  const benim = 'ic';
  let rakip = 'deplasman';
  if (formaCakismasi(benimTakim.formalar[benim], rakipTakim.formalar[rakip]).cakisma) rakip = formaOner(benimTakim.formalar[benim], rakipTakim.formalar);
  return { benim, rakip };
}
