// Takım amblemleri (PROMPT-07 §4, §8): bu oyuna özgü geometrik biçim + motif + harf kısaltması.
// Gerçek bir logoyu taklit etmez; hayvan, figür ya da resim çizilmez. Renkler takımın renk ailesinden gelir.
// DOM kullanmadan SVG dizgesi üretir (Node testlerinde çalışır); amblemEleman() tarayıcıda eleman döndürür.
import { takimAdi } from '../veri/takimlar.js';
import { markaKipi } from '../veri/marka.js';
import { karsitlik, karistir } from '../veri/takimRenkleri.js';

const KREM = '#F4F1E8';
const LACIVERT = '#081321';
let sayac = 0;

const xml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Dış biçimler (viewBox 0 0 100 100). metinY: harflerin taban çizgisi, boyut: harf boyu çarpanı */
const SEKILLER = {
  altigen: { yol: 'M50 4 L90 27 L90 73 L50 96 L10 73 L10 27 Z', metinY: 61, boyut: 1 },
  daire: { yol: 'M50 4 A46 46 0 1 1 49.99 4 Z', metinY: 61, boyut: 1 },
  kare: { yol: 'M20 6 H80 Q94 6 94 20 V80 Q94 94 80 94 H20 Q6 94 6 80 V20 Q6 6 20 6 Z', metinY: 61, boyut: 1.04 },
  elmas: { yol: 'M50 3 L97 50 L50 97 L3 50 Z', metinY: 59, boyut: 0.82 },
  kalkan: { yol: 'M12 8 H88 V46 Q88 78 50 96 Q12 78 12 46 Z', metinY: 57, boyut: 0.96 },
  sekizgen: { yol: 'M31 5 H69 L95 31 V69 L69 95 H31 L5 69 V31 Z', metinY: 61, boyut: 1 },
  eskenar: { yol: 'M50 5 L96 90 Q97 94 92 94 H8 Q3 94 4 90 Z', metinY: 81, boyut: 0.78 },
};

/** Motifler: biçimin içine kırpılarak çizilir (renk: ikinci renk) */
function motifCiz(motif, renk, ucuncu) {
  switch (motif) {
    case 'chevron':
      return `<path d="M-5 70 L50 92 L105 70 L105 84 L50 106 L-5 84 Z" fill="${renk}"/><path d="M-5 58 L50 80 L105 58 L105 63 L50 85 L-5 63 Z" fill="${ucuncu}" opacity="0.9"/>`;
    case 'halka':
      return `<circle cx="50" cy="50" r="38" fill="none" stroke="${renk}" stroke-width="5"/><circle cx="50" cy="50" r="31" fill="none" stroke="${ucuncu}" stroke-width="1.6" opacity="0.9"/>`;
    case 'yatay':
      return `<rect x="0" y="16" width="100" height="7" fill="${renk}"/><rect x="0" y="76" width="100" height="7" fill="${renk}"/><rect x="0" y="26" width="100" height="2.5" fill="${ucuncu}" opacity="0.9"/><rect x="0" y="71" width="100" height="2.5" fill="${ucuncu}" opacity="0.9"/>`;
    case 'capraz':
      return `<path d="M-10 78 L78 -10 L96 -10 L-10 96 Z" fill="${renk}" opacity="0.95"/><path d="M8 110 L110 8 L110 18 L18 110 Z" fill="${ucuncu}" opacity="0.85"/>`;
    case 'dalga':
      return `<path d="M-5 78 Q12 68 29 78 T63 78 T97 78 T131 78 V110 H-5 Z" fill="${renk}"/><path d="M-5 70 Q12 60 29 70 T63 70 T97 70 T131 70" fill="none" stroke="${ucuncu}" stroke-width="2.4" opacity="0.9"/>`;
    case 'nokta': {
      let s = '';
      for (let y = 14; y <= 90; y += 12) for (let x = 14 + ((y / 12) % 2) * 6; x <= 90; x += 12) {
        if (y > 30 && y < 70 && x > 18 && x < 82) continue; // harf alanı boş kalır
        s += `<circle cx="${x}" cy="${y}" r="2.6" fill="${renk}"/>`;
      }
      return s;
    }
    default:
      return '';
  }
}

/** Kurgusal adın baş harfleri (en çok üç harf): "San Antonio Kale" → "SAK" */
export function kurgusalKisaltma(takim) {
  const kelimeler = takim.kurgusal.tamAd.split(/\s+/).filter(Boolean);
  return kelimeler.map((k) => k[0]).join('').slice(0, 3).toLocaleUpperCase('tr-TR');
}

/** Zemine en okunur harf rengi: krem, lacivert ya da takımın ikinci rengi (4,5:1 aranır) */
function harfRengi(zemin, ikinci) {
  const adaylar = [KREM, LACIVERT, ikinci];
  let en = adaylar[0];
  let enK = 0;
  for (const a of adaylar) {
    const k = karsitlik(zemin, a);
    if (k > enK) {
      enK = k;
      en = a;
    }
  }
  return en;
}

/**
 * Takım amblemi (SVG dizgesi).
 * @param {object} takim takimlar.js kaydı
 * @param {{ boyut?: number, kurgusal?: boolean, dekoratif?: boolean, sinif?: string }} [secenek]
 *   boyut: piksel (genişlik = yükseklik; verilmezse CSS belirler) · kurgusal: harfler kurgusal addan (varsayılan marka kipine göre)
 *   dekoratif: true → ekran okuyucudan gizlenir (yanında takım adı yazıyorsa)
 */
export function amblemSvg(takim, secenek = {}) {
  if (!takim) return '';
  const { boyut = null, dekoratif = false, sinif = 'amblem' } = secenek;
  const kurgusal = secenek.kurgusal ?? markaKipi() === 'kurgusal';
  const sekil = SEKILLER[takim.amblem?.sekil] || SEKILLER.daire;
  const { ana, ikinci, ucuncu } = takim.renk;
  const id = `amb-${takim.kimlik}-${++sayac}`;
  const harf = kurgusal ? kurgusalKisaltma(takim) : takim.kisa;
  const harfR = harfRengi(ana, ikinci);
  // Motif ikinci renkle; ana renge çok yakınsa harf rengine doğru açılır
  const motifR = karsitlik(ana, ikinci) < 1.5 ? karistir(ikinci, harfR, 0.5) : ikinci;
  const ucuncuR = karsitlik(ana, ucuncu) < 1.3 ? karistir(ucuncu, harfR, 0.45) : ucuncu;
  const cerceve = karsitlik(ana, LACIVERT) < 1.6 ? karistir(ana, KREM, 0.55) : LACIVERT;
  const yazi = harf.length > 2 ? 30 : 36;
  const fs = Math.round(yazi * sekil.boyut * 10) / 10;
  const olcu = boyut ? ` width="${boyut}" height="${boyut}"` : '';
  const ad = xml(`${takimAdi(takim)} amblemi`);
  const erisim = dekoratif ? 'aria-hidden="true" focusable="false"' : `role="img" aria-label="${ad}"`;
  return `<svg class="${xml(sinif)}" viewBox="0 0 100 100"${olcu} ${erisim} data-sekil="${xml(takim.amblem?.sekil || 'daire')}" data-motif="${xml(takim.amblem?.motif || '')}">`
    + `<defs><clipPath id="${id}"><path d="${sekil.yol}"/></clipPath></defs>`
    + `<path d="${sekil.yol}" fill="${ana}"/>`
    + `<g clip-path="url(#${id})">${motifCiz(takim.amblem?.motif, motifR, ucuncuR)}</g>`
    + `<path d="${sekil.yol}" fill="none" stroke="${cerceve}" stroke-width="3.2" stroke-linejoin="round"/>`
    + `<text x="50" y="${sekil.metinY}" text-anchor="middle" font-family="'Barlow Condensed','Arial Narrow',sans-serif" font-weight="800" font-size="${fs}" letter-spacing="0.5" fill="${harfR}" stroke="${ana}" stroke-width="3" paint-order="stroke">${xml(harf)}</text>`
    + '</svg>';
}

/** Tarayıcıda SVG elemanı döndürür */
export function amblemEleman(takim, secenek = {}) {
  const t = document.createElement('template');
  t.innerHTML = amblemSvg(takim, secenek);
  return t.content.firstElementChild;
}
