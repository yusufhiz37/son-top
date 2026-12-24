// Kadro kartları için kodla çizilen özgün sporcu silüeti.
// Biçim pozisyona (GOVDE), desen takıma göre değişir. Yüz detayı yoktur.
import { GOVDE, pozisyonBilgisi } from '../veri/kadro.js';

let sayac = 0;
const TEN = '#B8835A';
const TEN_KOYU = '#9C6C49';

export const TAKIM_STILI = {
  acik: { zemin: '#F4F1E8', cizgi: '#24D6C7', vurgu: '#081321', sort: '#F3E4C0', ayakkabi: '#24D6C7' },
  koyu: { zemin: '#132C4A', cizgi: null, vurgu: '#FF6B24', sort: '#0E223B', ayakkabi: '#FF6B24' },
};

function desenCiz(desen, W, renk) {
  const x0 = 60 - W;
  const x1 = 60 + W;
  switch (desen) {
    case 'v':
      return `<polyline points="${60 - W * 0.62},46 60,60 ${60 + W * 0.62},46" fill="none" stroke="${renk}" stroke-width="5" stroke-linejoin="round"/>`;
    case 'yanSerit':
      return `<rect x="${x0 + 2}" y="36" width="6" height="70" fill="${renk}"/><rect x="${x1 - 8}" y="36" width="6" height="70" fill="${renk}"/>`;
    case 'kusak':
      return `<polygon points="${x0},40 ${x0 + 10},36 ${x1},92 ${x1 - 6},104" fill="${renk}"/>`;
    case 'omuz':
      return `<rect x="${x0}" y="34" width="${W * 2}" height="11" fill="${renk}"/>`;
    case 'bant':
      return `<rect x="${x0}" y="64" width="${W * 2}" height="9" fill="${renk}"/>`;
    default:
      return '';
  }
}

/**
 * @param {string} poz Pozisyon kodu
 * @param {'acik'|'koyu'} takim
 * @param {{ etiket?: string }} [secenek]
 */
export function sporcuSvg(poz, takim = 'acik', secenek = {}) {
  const g = GOVDE[poz];
  const st = TAKIM_STILI[takim];
  const no = pozisyonBilgisi(poz)?.no ?? '';
  const id = `forma-${++sayac}`;
  const s = g.boy / 2.12;
  const W = 19 + (g.omuz - 0.44) * 120;
  const bel = W * 0.74 * g.kalinlik;
  const kol = g.kol;

  const cizgiler = st.cizgi
    ? Array.from({ length: 14 }, (_, i) => `<rect x="${60 - W - 4 + i * 6}" y="30" width="1.8" height="80" fill="${st.cizgi}" opacity="0.85"/>`).join('')
    : '';
  const govde = `M${60 - W},44 Q${60 - W},37 ${60 - W + 7},36 L${60 - 8},35 Q60,45 ${60 + 8},35 L${60 + W - 7},36 Q${60 + W},37 ${60 + W},44 L${60 + bel},101 L${60 - bel},101 Z`;
  const kolYol = (yon) => {
    const omuzX = 60 + yon * (W + 1);
    const dirsekX = 60 + yon * (W + 5);
    const elX = 60 + yon * (W + 6);
    return `<polyline points="${omuzX},43 ${dirsekX},${42 + 36 * kol} ${elX},${42 + 68 * kol}" fill="none" stroke="${yon < 0 ? TEN_KOYU : TEN}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${elX}" cy="${44 + 68 * kol}" r="5.2" fill="${yon < 0 ? TEN_KOYU : TEN}"/>`;
  };
  const bacak = (yon) => {
    const ust = 60 + yon * bel * 0.5;
    return `<polyline points="${ust},124 ${ust + yon * 1.5},164 ${ust},200" fill="none" stroke="${yon < 0 ? TEN_KOYU : TEN}" stroke-width="10.5" stroke-linecap="round"/>
      <rect x="${ust - 5.5}" y="186" width="11" height="12" rx="2" fill="#F4F1E8"/>
      <rect x="${ust - 7 + yon * 2}" y="198" width="15" height="9" rx="4" fill="${st.ayakkabi}"/>`;
  };
  const etiket = secenek.etiket ? `<title>${secenek.etiket}</title>` : '';

  return `<svg class="sporcu-svg" viewBox="0 0 120 214" role="img" aria-hidden="${secenek.etiket ? 'false' : 'true'}" focusable="false">${etiket}
  <defs><clipPath id="${id}"><path d="${govde}"/></clipPath>
    <radialGradient id="${id}-bas" cx="0.38" cy="0.32" r="0.75"><stop offset="0" stop-color="#D49C70"/><stop offset="1" stop-color="${TEN}"/></radialGradient></defs>
  <ellipse cx="60" cy="209" rx="${W + 8}" ry="4" fill="#000" opacity="0.28"/>
  <g transform="translate(60 209) scale(${s.toFixed(3)}) translate(-60 -209)">
    ${bacak(-1)}${bacak(1)}
    <path d="M${60 - bel - 2},98 L${60 + bel + 2},98 L${60 + bel + 5},130 L62,130 L60,121 L58,130 L${60 - bel - 5},130 Z" fill="${st.sort}" stroke="${st.vurgu}" stroke-width="1.4"/>
    ${kolYol(-1)}${kolYol(1)}
    <rect x="55" y="27" width="10" height="11" rx="3" fill="${TEN_KOYU}"/>
    <path d="${govde}" fill="${st.zemin}"/>
    <g clip-path="url(#${id})">${cizgiler}${desenCiz(g.desen, W, st.vurgu)}</g>
    <path d="${govde}" fill="none" stroke="${st.vurgu}" stroke-width="1.6"/>
    <text x="60" y="${g.desen === 'bant' ? 93 : 86}" text-anchor="middle" font-family="'Barlow Condensed', 'Arial Narrow', sans-serif" font-weight="800" font-size="21" fill="${st.vurgu}">${no}</text>
    <circle cx="60" cy="18" r="11.5" fill="url(#${id}-bas)"/>
  </g></svg>`;
}
