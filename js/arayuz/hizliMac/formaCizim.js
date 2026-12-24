// 2B forma çizimi (PROMPT-07 §9): 3B vitrin yoksa forma seçimi bu SVG'lerle önizlenir; forma kartlarında da
// küçük hâli kullanılır. Forma nesnesi takimRenkleri.js'ten gelir: { zemin, vurgu, ikinci, desen, numara }.
// Desenler SON TOP'a özgüdür; resmî forma grafiği, sponsor ya da logo çizilmez. DOM kullanmaz (dizge üretir).

let sayac = 0;
const xml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Atlet biçimi (viewBox 0 0 120 150): önde yaka daha derin
const GOVDE_ON = 'M34 6 L48 6 Q60 30 72 6 L86 6 Q89 31 104 42 L102 142 Q60 148 18 142 L16 42 Q31 31 34 6 Z';
const GOVDE_ARKA = 'M34 6 L48 6 Q60 15 72 6 L86 6 Q89 31 104 42 L102 142 Q60 148 18 142 L16 42 Q31 31 34 6 Z';
const YAKA_ON = 'M48 6 Q60 30 72 6';
const YAKA_ARKA = 'M48 6 Q60 15 72 6';
const KOL_OYUGU = 'M86 6 Q89 31 104 42 M34 6 Q31 31 16 42';

function desenCiz(desen, f) {
  const v = f.vurgu;
  const i = f.ikinci || v;
  switch (desen) {
    case 'cizgili': {
      let s = '';
      for (let x = 10; x <= 110; x += 7) s += `<rect x="${x}" y="0" width="1.7" height="150" fill="${v}" opacity="0.55"/>`;
      return s;
    }
    case 'yanBant':
      return `<rect x="0" y="0" width="27" height="150" fill="${v}"/><rect x="93" y="0" width="27" height="150" fill="${v}"/>`
        + `<rect x="27" y="0" width="2.5" height="150" fill="${i}"/><rect x="90.5" y="0" width="2.5" height="150" fill="${i}"/>`;
    case 'gogusBant':
      return `<rect x="0" y="44" width="120" height="16" fill="${v}"/><rect x="0" y="61.5" width="120" height="2.5" fill="${i}"/>`;
    case 'capraz':
      return `<polygon points="10,30 30,18 112,124 106,146" fill="${v}"/><polygon points="6,42 10,34 104,148 96,150" fill="${i}" opacity="0.9"/>`;
    case 'omuz':
      return `<path d="M0 0 H120 V36 Q60 26 0 36 Z" fill="${v}"/><path d="M0 36 Q60 26 120 36 V39 Q60 29 0 39 Z" fill="${i}"/>`;
    case 'duz':
    default:
      return `<rect x="14" y="40" width="5" height="110" fill="${v}"/><rect x="101" y="40" width="5" height="110" fill="${v}"/>`;
  }
}

/**
 * Forma SVG'si.
 * @param {object} forma { zemin, vurgu, ikinci, desen, numara, ad }
 * @param {{ yon?: 'on'|'arka', numara?: string|null, soyad?: string, kisaltma?: string, etiket?: string, sinif?: string }} [s]
 *   etiket verilirse role="img" ve aria-label; verilmezse süs (aria-hidden)
 */
export function formaSvg(forma, s = {}) {
  const { yon = 'on', numara = '', soyad = '', kisaltma = '', etiket = '', sinif = 'forma-2b' } = s;
  const id = `fc-${++sayac}`;
  const govde = yon === 'arka' ? GOVDE_ARKA : GOVDE_ON;
  const no = numara == null ? '' : String(numara);
  const bantli = forma.desen === 'gogusBant';
  const yaziKenar = forma.vurgu && forma.vurgu !== forma.numara ? forma.vurgu : forma.zemin;
  let yazi = '';
  if (yon === 'arka') {
    const ad = String(soyad || '').toLocaleUpperCase('en-US');
    const fs = Math.max(8, Math.min(15, 150 / Math.max(1, ad.length)));
    // Uzun soyadlar (ör. çizgili çift soyad) sırt genişliğini aşmasın: tahmini genişlik 60 birimi geçerse sıkıştırılır
    const sigmaz = ad.length * (fs * 0.45 + 0.6) > 60 ? ' textLength="60" lengthAdjust="spacingAndGlyphs" letter-spacing="0"' : ' letter-spacing="0.6"';
    yazi += ad ? `<text x="60" y="${bantli ? 56 : 40}" text-anchor="middle" font-size="${fs.toFixed(1)}"${sigmaz} fill="${bantli ? forma.zemin : forma.numara}">${xml(ad)}</text>` : '';
    yazi += no ? `<text x="60" y="${bantli ? 112 : 106}" text-anchor="middle" font-size="${no.length > 1 ? 50 : 54}" fill="${forma.numara}" stroke="${yaziKenar}" stroke-width="1.6" paint-order="stroke">${xml(no)}</text>` : '';
  } else {
    yazi += kisaltma ? `<text x="60" y="${bantli ? 57 : 52}" text-anchor="middle" font-size="13" letter-spacing="1.5" fill="${bantli ? forma.zemin : forma.numara}">${xml(kisaltma)}</text>` : '';
    yazi += no ? `<text x="60" y="${bantli ? 108 : 102}" text-anchor="middle" font-size="${no.length > 1 ? 40 : 44}" fill="${forma.numara}" stroke="${yaziKenar}" stroke-width="1.4" paint-order="stroke">${xml(no)}</text>` : '';
  }
  const erisim = etiket ? `role="img" aria-label="${xml(etiket)}"` : 'aria-hidden="true" focusable="false"';
  return `<svg class="${xml(sinif)}" viewBox="0 0 120 150" ${erisim} data-desen="${xml(forma.desen)}" data-yon="${yon}">`
    + `<defs><clipPath id="${id}"><path d="${govde}"/></clipPath></defs>`
    + `<path d="${govde}" fill="${forma.zemin}"/>`
    + `<g clip-path="url(#${id})">${desenCiz(forma.desen, forma)}</g>`
    + `<path d="${govde}" fill="none" stroke="rgba(8,19,33,0.55)" stroke-width="1.2"/>`
    + `<path d="${yon === 'arka' ? YAKA_ARKA : YAKA_ON}" fill="none" stroke="${forma.vurgu}" stroke-width="4" stroke-linecap="round"/>`
    + `<path d="${KOL_OYUGU}" fill="none" stroke="${forma.vurgu}" stroke-width="3.2" stroke-linecap="round"/>`
    + `<g font-family="'Barlow Condensed','Arial Narrow',sans-serif" font-weight="800">${yazi}</g>`
    + '</svg>';
}
