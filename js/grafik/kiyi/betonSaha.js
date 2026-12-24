// Açık hava beton/akrilik basketbol sahası dokuları (PROMPT-11). Sahiplik: saha dokusu ajanı.
// Arayüz (arena.js kullanır; imzalar değişmez):
//   betonSahaDokusu(pikselMetre) → HTMLCanvasElement  (dokular.js sahaDokusu ile aynı boyut ve eşleme:
//     genişlik ZEMIN.yariBoy*2*ppm (x), yükseklik ZEMIN.yariEn*2*ppm (z), üst satır z = −ZEMIN.yariEn)
//   betonPuruzDokusu() → HTMLCanvasElement  (döşenebilir, gri tonlu yüzey greni; bumpMap/roughnessMap, tekrar ile)
//   guverteDokusu() → HTMLCanvasElement  (döşenebilir, saha dışındaki güverte betonu; renk saha kenarıyla uyumlu)
//
// Bakımlı ama kullanılan bir dış saha: açık sıcak gri beton, ince gren, kıl çatlakları, geniş ton lekeleri;
// beton üstüne akrilik boya (petrol mavisi boya alanı, soluk turkuaz iki sayı alanı, kırık beyaz çizgiler,
// az miktarda kiremit vurgusu). Boya ayrı katmanda çizilir, aşınma deseniyle delinir ve betonun üstüne
// hafif saydam bindirilir; böylece gren ve lekeler boyanın içinden görünür. Bütün rastgelelik tohumludur.
// Çizgi geometrisi dokular.js sahaDokusu ile birebir aynıdır (fizik ve sayı koordinatları değişmez).
import { SAHA } from '../../oyun/saha.js';
import { ZEMIN, RENK } from '../dokular.js';

const DAR_YAZI = "800 {b}px 'Barlow Condensed', 'Arial Narrow', sans-serif";

// Beton tabanı: sıcak gün batımı ışığı turuncuya iteceği için hafif nötr/serin tutulur
// (gökyüzünün mor dolgusu ve turuncu güneş birlikte pembeye çektiği için yeşil kanal biraz yüksek)
const BETON = Object.freeze({ r: 174, g: 176, b: 168 });
const BETON_CSS = `rgb(${BETON.r}, ${BETON.g}, ${BETON.b})`;
const PETROL = '#1F4B5C';
const PETROL_KOYU = '#173A47';
const TURKUAZ_SOLUK = '#5FA9A4';
const KIREMIT = '#C2643C';
const CIZGI = RENK.krem;

function tuval(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Tekrarlanabilir küçük rastgele üreteç (dokular.js ile aynı mulberry32)
function tohumlu(s) {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Yaklaşık normal dağılım (üç düzgün sayının toplamı), ortalama 0, sapma ≈ 1 */
function normal(r) {
  return (r() + r() + r() - 1.5) * 2;
}

const yumusak = (t) => t * t * (3 - 2 * t);

/**
 * Döşenebilir değer gürültüsü: n×n ızgara, kenarlar sarılır. Örnek u, v ∈ [0, 1).
 * Döşenebilir dokular (güverte, pürüz, aşınma) bununla piksel piksel üretilir.
 */
function dongulGurultu(n, r) {
  const iz = new Float32Array(n * n);
  for (let i = 0; i < iz.length; i++) iz[i] = r();
  return (u, v) => {
    const x = u * n;
    const y = v * n;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = yumusak(x - x0);
    const fy = yumusak(y - y0);
    const xa = ((x0 % n) + n) % n;
    const ya = ((y0 % n) + n) % n;
    const xb = (xa + 1) % n;
    const yb = (ya + 1) % n;
    const a = iz[ya * n + xa] + (iz[ya * n + xb] - iz[ya * n + xa]) * fx;
    const b = iz[yb * n + xa] + (iz[yb * n + xb] - iz[yb * n + xa]) * fx;
    return a + (b - a) * fy;
  };
}

// ---------------------------------------------------------------------------------------------
// Ortak küçük desenler (önbellekli; aynı sayfada bir kez üretilir)

let _gren = null;
/** 256 px döşenebilir renk greni: ortalama 128 gri, ince kum ve seyrek agrega benekleri */
function grenDeseni() {
  if (_gren) return _gren;
  const N = 256;
  const c = tuval(N, N);
  const g = c.getContext('2d');
  const veri = g.createImageData(N, N);
  const d = veri.data;
  const r = tohumlu(4111);
  const orta = dongulGurultu(32, tohumlu(4112));
  for (let y = 0, i = 0; y < N; y++) {
    for (let x = 0; x < N; x++, i += 4) {
      let v = 128 + (r() + r() - 1) * 26 + (orta(x / N, y / N) - 0.5) * 22;
      const k = r();
      if (k < 0.018) v -= 30 + r() * 34; // koyu agrega / gözenek
      else if (k > 0.988) v += 26 + r() * 26; // açık agrega
      v = v < 0 ? 0 : v > 255 ? 255 : v;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
  }
  g.putImageData(veri, 0, 0);
  _gren = c;
  return c;
}

let _asinma = null;
/** 256 px döşenebilir aşınma maskesi (yalnız alfa): kümeli dökülmeler ve tek tük benekler */
function asinmaDeseni() {
  if (_asinma) return _asinma;
  const N = 256;
  const c = tuval(N, N);
  const g = c.getContext('2d');
  const veri = g.createImageData(N, N);
  const d = veri.data;
  const r = tohumlu(5209);
  const kume = dongulGurultu(48, tohumlu(5210));
  const ince = dongulGurultu(128, tohumlu(5211));
  for (let y = 0, i = 0; y < N; y++) {
    for (let x = 0; x < N; x++, i += 4) {
      const u = x / N;
      const v = y / N;
      const k = kume(u, v) * 0.55 + ince(u, v) * 0.45;
      let a = (k - 0.6) * 5; // eşik: yalnız kümelerin tepesi dökülür
      a = a < 0 ? 0 : a > 1 ? 1 : a;
      a = a * 0.8 + (r() < 0.06 ? 0.5 + r() * 0.5 : r() * 0.14);
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = a > 1 ? 255 : a * 255;
    }
  }
  g.putImageData(veri, 0, 0);
  _asinma = c;
  return c;
}

/**
 * Döşenmeyen geniş ton lekeleri: küçük rastgele ızgara orta boy tuvalde bulanıklaştırılır,
 * sonra hedefe yumuşak büyütmeyle çizilir. Orta değer 128 gri (soft-light ile ortalamayı korur).
 */
function lekeKatmani(W, H, hucrePx, r) {
  const n = Math.ceil(W / hucrePx) + 3;
  const k = Math.ceil(H / hucrePx) + 3;
  const kucuk = tuval(n, k);
  const kg = kucuk.getContext('2d');
  const veri = kg.createImageData(n, k);
  for (let i = 0; i < veri.data.length; i += 4) {
    const v = 128 + (r() - 0.5) * 220;
    veri.data[i] = veri.data[i + 1] = veri.data[i + 2] = v;
    veri.data[i + 3] = 255;
  }
  kg.putImageData(veri, 0, 0);
  const A = 6;
  const orta = tuval(n * A, k * A);
  const og = orta.getContext('2d');
  og.fillStyle = 'rgb(128,128,128)';
  og.fillRect(0, 0, orta.width, orta.height);
  og.imageSmoothingEnabled = true;
  og.imageSmoothingQuality = 'high';
  og.filter = `blur(${A * 0.55}px)`;
  og.drawImage(kucuk, 0, 0, orta.width, orta.height);
  og.filter = 'none';
  return { tuval: orta, x: -1.5 * hucrePx, y: -1.5 * hucrePx, w: n * hucrePx, h: k * hucrePx };
}

function lekeBindir(g, leke, alfa) {
  g.save();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.globalCompositeOperation = 'soft-light';
  g.globalAlpha = alfa;
  g.drawImage(leke.tuval, leke.x, leke.y, leke.w, leke.h);
  g.restore();
}

function desenleDoldur(g, desen, W, H, islem, alfa) {
  g.save();
  g.globalCompositeOperation = islem;
  g.globalAlpha = alfa;
  g.fillStyle = g.createPattern(desen, 'repeat');
  g.fillRect(0, 0, W, H);
  g.restore();
}

/** Kıl çatlağı: küçük adımlarla kırılan, ara sıra dallanan ince yol (birimler piksel) */
function catlak(g, x, y, aci, uzunluk, adim, r, kalinlik, alfa, derinlik = 0) {
  g.beginPath();
  g.moveTo(x, y);
  const dallar = [];
  const ana = aci;
  for (let s = 0; s < uzunluk; s += adim) {
    // Kırık çizgi: ana yönün çevresinde küçük sapmalar, ara sıra keskin dönemeç
    aci = ana + (aci - ana) * 0.7 + (r() - 0.5) * 0.55 + (r() < 0.08 ? (r() - 0.5) * 1.6 : 0);
    x += Math.cos(aci) * adim;
    y += Math.sin(aci) * adim;
    g.lineTo(x, y);
    if (derinlik < 1 && r() < 0.05) dallar.push([x, y, aci + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 0.6), (uzunluk - s) * (0.25 + r() * 0.35)]);
  }
  g.strokeStyle = `rgba(62, 56, 50, ${alfa})`;
  g.lineWidth = kalinlik;
  g.stroke();
  for (const [dx, dy, da, du] of dallar) catlak(g, dx, dy, da, du, adim, r, kalinlik * 0.8, alfa * 0.8, derinlik + 1);
}

function harfAraligi(g, piksel) {
  if ('letterSpacing' in g) g.letterSpacing = `${piksel.toFixed(1)}px`;
}

// ---------------------------------------------------------------------------------------------

/**
 * Saha çizgileri: dokular.js sahaDokusu ile aynı geometri. Orta çizgi yalnız amblemin içinde kesilir.
 * g, px, pz, m: tuval ve dünya → piksel dönüşümleri.
 */
function sahaCizgileri(g, px, pz, m) {
  const cizgi = m(SAHA.cizgiGenisligi);
  const yarim = SAHA.cizgiGenisligi / 2;
  g.strokeStyle = CIZGI;
  g.lineWidth = cizgi;
  g.lineJoin = 'round';
  g.lineCap = 'butt';
  // Dış sınır (yan ve dip çizgiler)
  g.strokeRect(px(-SAHA.yariBoy + yarim), pz(-SAHA.yariEn + yarim), m(SAHA.yariBoy * 2 - SAHA.cizgiGenisligi), m(SAHA.yariEn * 2 - SAHA.cizgiGenisligi));
  // Orta çizgi (orta yuvarlağın içinde amblem var)
  const icR = SAHA.ortaYuvarlakR - SAHA.cizgiGenisligi;
  g.beginPath();
  g.moveTo(px(0), pz(-SAHA.yariEn));
  g.lineTo(px(0), pz(-icR));
  g.moveTo(px(0), pz(icR));
  g.lineTo(px(0), pz(SAHA.yariEn));
  g.stroke();
  // Orta yuvarlak
  g.beginPath();
  g.arc(px(0), pz(0), m(SAHA.ortaYuvarlakR - yarim), 0, Math.PI * 2);
  g.stroke();

  for (const s of [1, -1]) {
    const potaX = s * SAHA.potaX;
    const dip = s * SAHA.yariBoy;
    const R = SAHA.ucR - yarim;
    const koseZ = SAHA.koseZ - yarim;
    const koseX = potaX - s * Math.sqrt(R * R - koseZ * koseZ);
    // Köşe çizgileri ve üçlük yayı
    g.beginPath();
    g.moveTo(px(dip), pz(koseZ));
    g.lineTo(px(koseX), pz(koseZ));
    const a = Math.atan2(koseZ, koseX - potaX);
    const b = Math.atan2(-koseZ, koseX - potaX);
    g.arc(px(potaX), pz(0), m(R), a, b, s < 0);
    g.lineTo(px(dip), pz(-koseZ));
    g.stroke();
    // Boya alanı ve serbest atış yuvarlağı
    const serbest = s * (SAHA.yariBoy - 5.8);
    g.strokeRect(px(Math.min(dip, serbest)), pz(-SAHA.boyaYariEn), m(5.8), m(SAHA.boyaYariEn * 2));
    g.beginPath();
    g.arc(px(serbest), pz(0), m(SAHA.ortaYuvarlakR - yarim), 0, Math.PI * 2);
    g.stroke();
    // Hücum yapılamaz yarım dairesi
    g.beginPath();
    g.arc(px(potaX), pz(0), m(1.25), s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? -Math.PI / 2 : Math.PI / 2, false);
    g.stroke();
    // Boya alanı kenar işaretleri (dibe en yakını kiremit vurgulu)
    for (const d of [1.75, 2.6, 3.45]) {
      for (const k of [-1, 1]) {
        g.fillStyle = d === 1.75 ? KIREMIT : CIZGI;
        g.fillRect(px(dip - s * d) - cizgi / 2, pz(k * (SAHA.boyaYariEn + 0.1)) - m(0.1), cizgi, m(0.2));
      }
    }
  }
}

/** Boyalı alanlar: soluk turkuaz iki sayı alanları, petrol mavisi boya alanları ve orta yuvarlak */
function boyaliAlanlar(g, px, pz, m) {
  const yarim = SAHA.cizgiGenisligi / 2;
  for (const s of [1, -1]) {
    const potaX = s * SAHA.potaX;
    const dip = s * SAHA.yariBoy;
    const R = SAHA.ucR - yarim;
    const koseZ = SAHA.koseZ - yarim;
    const koseX = potaX - s * Math.sqrt(R * R - koseZ * koseZ);
    const a = Math.atan2(koseZ, koseX - potaX);
    const b = Math.atan2(-koseZ, koseX - potaX);
    g.beginPath();
    g.moveTo(px(dip), pz(koseZ));
    g.lineTo(px(koseX), pz(koseZ));
    g.arc(px(potaX), pz(0), m(R), a, b, s < 0);
    g.lineTo(px(dip), pz(-koseZ));
    g.closePath();
    g.globalAlpha = 0.5;
    g.fillStyle = TURKUAZ_SOLUK;
    g.fill();
    g.globalAlpha = 1;
    const serbest = s * (SAHA.yariBoy - 5.8);
    const xa = px(Math.min(dip, serbest));
    const xb = px(Math.max(dip, serbest));
    g.fillStyle = PETROL;
    g.fillRect(xa, pz(-SAHA.boyaYariEn), xb - xa, m(SAHA.boyaYariEn * 2));
  }
  g.fillStyle = PETROL;
  g.beginPath();
  g.arc(px(0), pz(0), m(SAHA.ortaYuvarlakR), 0, Math.PI * 2);
  g.fill();
}

/**
 * Özgün SON TOP amblemi: dalganın sırtında bir basketbol topu ve altında adı.
 * Gerçek bir logo, lig ya da marka işareti değildir. Birimler metre, merkez (0, 0).
 */
function amblem(g, px, pz, ppm) {
  g.save();
  g.translate(px(0), pz(0));
  g.scale(ppm, ppm);
  g.beginPath();
  g.arc(0, 0, SAHA.ortaYuvarlakR - SAHA.cizgiGenisligi - 0.12, 0, Math.PI * 2);
  g.clip();

  // Top
  const tx = 0.2;
  const ty = -0.2;
  const tr = 0.74;
  g.save();
  g.translate(tx, ty);
  g.rotate(-0.42);
  g.beginPath();
  g.arc(0, 0, tr, 0, Math.PI * 2);
  g.fillStyle = KIREMIT;
  g.fill();
  g.clip();
  g.strokeStyle = PETROL_KOYU;
  g.lineWidth = 0.055;
  g.beginPath();
  g.moveTo(-tr, 0);
  g.lineTo(tr, 0);
  g.moveTo(0, -tr);
  g.lineTo(0, tr);
  g.stroke();
  for (const k of [-1, 1]) {
    g.beginPath();
    g.arc(k * tr * 1.32, 0, tr * 0.98, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();

  // Dalga: topun altından kıvrılan sırt, köpük kırık beyaz
  g.beginPath();
  g.moveTo(-1.8, 0.62);
  g.bezierCurveTo(-1.25, 0.6, -0.98, 0.22, -0.9, -0.16);
  g.bezierCurveTo(-0.8, -0.62, -0.28, -0.82, 0.02, -0.5);
  g.bezierCurveTo(-0.22, -0.56, -0.46, -0.4, -0.42, -0.1);
  g.bezierCurveTo(-0.36, 0.3, 0.3, 0.5, 1.8, 0.42);
  g.lineTo(1.8, 1.8);
  g.lineTo(-1.8, 1.8);
  g.closePath();
  g.fillStyle = TURKUAZ_SOLUK;
  g.fill();
  // Köpük çizgisi sırt boyunca
  g.beginPath();
  g.moveTo(-1.8, 0.62);
  g.bezierCurveTo(-1.25, 0.6, -0.98, 0.22, -0.9, -0.16);
  g.bezierCurveTo(-0.8, -0.62, -0.28, -0.82, 0.02, -0.5);
  g.bezierCurveTo(-0.22, -0.56, -0.46, -0.4, -0.42, -0.1);
  g.bezierCurveTo(-0.36, 0.3, 0.3, 0.5, 1.8, 0.42);
  g.strokeStyle = CIZGI;
  g.lineWidth = 0.075;
  g.lineJoin = 'round';
  g.stroke();
  // Alttaki ikinci, ince dalga
  g.beginPath();
  g.moveTo(-1.8, 0.86);
  g.bezierCurveTo(-1.1, 0.7, -0.6, 1.0, 0, 0.84);
  g.bezierCurveTo(0.6, 0.7, 1.1, 0.98, 1.8, 0.8);
  g.strokeStyle = PETROL;
  g.lineWidth = 0.06;
  g.stroke();
  g.restore();

  // Ad: dalganın altında
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = DAR_YAZI.replace('{b}', String(Math.round(0.4 * ppm)));
  harfAraligi(g, 0.06 * ppm);
  g.fillStyle = PETROL_KOYU;
  g.fillText('SON TOP', px(0), pz(1.24));
  g.restore();
}

/** Saha dışı bantta sade yazılar: uzak tarafta KIYI ARENA / ŞİLE • İSTANBUL, yakın tarafta SON TOP */
function kenarYazilari(g, px, pz, m) {
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const satir = (metin, x, z, boy, renk, aralik) => {
    g.font = DAR_YAZI.replace('{b}', String(Math.round(m(boy))));
    harfAraligi(g, m(aralik));
    g.fillStyle = renk;
    g.fillText(metin, px(x), pz(z));
    return g.measureText(metin).width;
  };
  // Uzak taraf (kameradan görünen): başlık, altında küçük konum yazısı ve kiremit çizgiler
  const gen = satir('KIYI ARENA', 0, -SAHA.yariEn - 1.75, 0.82, PETROL, 0.12);
  satir('ŞİLE  •  İSTANBUL', 0, -SAHA.yariEn - 0.84, 0.42, '#2E6E6C', 0.1);
  g.fillStyle = KIREMIT;
  for (const k of [-1, 1]) {
    const x = px(0) + k * (gen / 2 + m(0.55));
    g.fillRect(k > 0 ? x : x - m(1.4), pz(-SAHA.yariEn - 1.75) - m(0.04), m(1.4), m(0.08));
  }
  // Yakın taraf
  const gen2 = satir('SON TOP', 0, SAHA.yariEn + 1.6, 0.82, PETROL, 0.12);
  satir('ŞİLE', 0, SAHA.yariEn + 2.45, 0.36, KIREMIT, 0.14);
  g.fillStyle = TURKUAZ_SOLUK;
  for (const k of [-1, 1]) {
    const x = px(0) + k * (gen2 / 2 + m(0.55));
    g.fillRect(k > 0 ? x : x - m(1.0), pz(SAHA.yariEn + 1.6) - m(0.035), m(1.0), m(0.07));
  }
  g.restore();
}

/** Oyuncuların en çok bastığı yerler: dünya x, z, yarıçap (m), yoğunluk 0–1 */
function asinmaBolgeleri() {
  const l = [];
  for (const s of [1, -1]) {
    l.push(
      [s * 12.1, 0, 2.6, 1.0], // boya alanı, pota altı
      [s * 10.0, 0, 1.6, 0.7], // serbest atış çizgisi
      [s * 5.9, 0, 1.6, 0.8], // yayın tepesi
      [s * 7.9, 4.2, 1.4, 0.55], // kanatlar
      [s * 7.9, -4.2, 1.4, 0.55],
      [s * 13.0, 5.6, 1.1, 0.5], // köşeler / dip çizgi
      [s * 13.0, -5.6, 1.1, 0.5],
      [s * 13.4, 2.6, 1.0, 0.45],
      [s * 13.4, -2.6, 1.0, 0.45],
    );
  }
  l.push([0, 0, 1.5, 0.35], [0, 4.5, 2.0, 0.3], [0, -4.5, 2.0, 0.3]);
  return l;
}

/**
 * Beton saha: dokular.js sahaDokusu ile aynı boyut ve eşleme.
 * pikselMetre: 30 (düşük), 44 (orta), 56 (yüksek/ultra).
 */
export function betonSahaDokusu(pikselMetre = 56) {
  const ppm = pikselMetre;
  const W = Math.round(ZEMIN.yariBoy * 2 * ppm);
  const H = Math.round(ZEMIN.yariEn * 2 * ppm);
  const c = tuval(W, H);
  const g = c.getContext('2d');
  const px = (x) => (x + ZEMIN.yariBoy) * ppm;
  const pz = (z) => (z + ZEMIN.yariEn) * ppm;
  const m = (v) => v * ppm;
  const r = tohumlu(1907);

  // 1. Beton tabanı ve geniş ton lekeleri (8 m, 2,5 m ve 0,7 m ölçekli)
  g.fillStyle = BETON_CSS;
  g.fillRect(0, 0, W, H);
  lekeBindir(g, lekeKatmani(W, H, m(7), r), 0.55);
  lekeBindir(g, lekeKatmani(W, H, m(2.4), r), 0.38);
  lekeBindir(g, lekeKatmani(W, H, m(0.7), r), 0.18);

  // Saha içi: cilalı akrilik kaplamanın hafif serin, bir ton koyu yüzeyi (kenarı boya ile örtülür)
  g.fillStyle = 'rgba(92, 104, 110, 0.1)';
  g.fillRect(px(-SAHA.yariBoy), pz(-SAHA.yariEn), m(SAHA.yariBoy * 2), m(SAHA.yariEn * 2));

  // Saha kenarında hafif toz: çizgilerin hemen dışında sıcak, açık bir bant (zemin kenarında sıfır)
  g.save();
  const tozBant = (x0, z0, x1, z1, gx0, gz0, gx1, gz1) => {
    const gr = g.createLinearGradient(px(gx0), pz(gz0), px(gx1), pz(gz1));
    gr.addColorStop(0, 'rgba(206, 192, 170, 0)');
    gr.addColorStop(0.25, 'rgba(206, 192, 170, 0.16)');
    gr.addColorStop(1, 'rgba(206, 192, 170, 0)');
    g.fillStyle = gr;
    g.fillRect(px(x0), pz(z0), px(x1) - px(x0), pz(z1) - pz(z0));
  };
  const D = 1.6;
  tozBant(-SAHA.yariBoy - D, -SAHA.yariEn - D, SAHA.yariBoy + D, -SAHA.yariEn, 0, -SAHA.yariEn, 0, -SAHA.yariEn - D);
  tozBant(-SAHA.yariBoy - D, SAHA.yariEn, SAHA.yariBoy + D, SAHA.yariEn + D, 0, SAHA.yariEn, 0, SAHA.yariEn + D);
  tozBant(-SAHA.yariBoy - D, -SAHA.yariEn, -SAHA.yariBoy, SAHA.yariEn, -SAHA.yariBoy, 0, -SAHA.yariBoy - D, 0);
  tozBant(SAHA.yariBoy, -SAHA.yariEn, SAHA.yariBoy + D, SAHA.yariEn, SAHA.yariBoy, 0, SAHA.yariBoy + D, 0);
  // Köşelerde rüzgârın biriktirdiği birkaç yumuşak toz lekesi
  for (let i = 0; i < 14; i++) {
    const sx = r() < 0.5 ? -1 : 1;
    const sz = r() < 0.5 ? -1 : 1;
    const x = sx * (SAHA.yariBoy + 0.2 + r() * 1.6);
    const z = sz * (SAHA.yariEn - 2 + r() * 3.6);
    const rr = m(0.5 + r() * 1.1);
    const gr = g.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), rr);
    gr.addColorStop(0, 'rgba(208, 194, 172, 0.12)');
    gr.addColorStop(1, 'rgba(208, 194, 172, 0)');
    g.fillStyle = gr;
    g.fillRect(px(x) - rr, pz(z) - rr, rr * 2, rr * 2);
  }
  g.restore();

  // 2. Boya katmanı: alanlar, çizgiler, amblem ve yazılar
  const boya = tuval(W, H);
  const bg = boya.getContext('2d');
  boyaliAlanlar(bg, px, pz, m);
  amblem(bg, px, pz, ppm);
  sahaCizgileri(bg, px, pz, m);
  kenarYazilari(bg, px, pz, m);

  // 3. Aşınma: genel ince dökülme + oyuncuların bastığı yerlerde daha belirgin
  const maske = tuval(W, H);
  const mg = maske.getContext('2d');
  mg.fillStyle = 'rgba(255,255,255,0.26)';
  mg.fillRect(0, 0, W, H);
  for (const [x, z, R, y] of asinmaBolgeleri()) {
    const rr = m(R);
    const gr = mg.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), rr);
    gr.addColorStop(0, `rgba(255,255,255,${0.42 * y})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    mg.fillStyle = gr;
    mg.fillRect(px(x) - rr, pz(z) - rr, rr * 2, rr * 2);
  }
  mg.globalCompositeOperation = 'destination-in';
  mg.fillStyle = mg.createPattern(asinmaDeseni(), 'repeat');
  mg.fillRect(0, 0, W, H);
  bg.globalCompositeOperation = 'destination-out';
  bg.drawImage(maske, 0, 0);
  // Bölgelerde boya hafifçe solar (yumuşak, desensiz)
  for (const [x, z, R, y] of asinmaBolgeleri()) {
    const rr = m(R * 1.2);
    const gr = bg.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), rr);
    gr.addColorStop(0, `rgba(0,0,0,${0.3 * y})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    bg.fillStyle = gr;
    bg.fillRect(px(x) - rr, pz(z) - rr, rr * 2, rr * 2);
  }
  bg.globalCompositeOperation = 'source-over';

  // Boya betona bindirilir: hafif saydam (beton içinden görünür). Kenar yumuşaklığı ayrıca bulanıklaştırılmaz
  // (tam boy bulanıklık ≈ 12 ms); gren ve aşınma kenarı zaten kırar.
  g.save();
  g.globalAlpha = 0.9;
  g.drawImage(boya, 0, 0);
  g.restore();

  // 4. Hava etkisi: lekeler boyanın üstünden de geçer, sonra bütün yüzeye gren
  lekeBindir(g, lekeKatmani(W, H, m(1.6), r), 0.12);
  desenleDoldur(g, grenDeseni(), W, H, 'overlay', 0.42);

  // 5. Ayakkabı izleri: oyun bölgelerinde kısa, koyu kauçuk yaylar ve birkaç açık sürtünme
  g.save();
  g.lineCap = 'round';
  for (const [x, z, R, y] of asinmaBolgeleri()) {
    const adet = Math.round(26 * y * R);
    for (let i = 0; i < adet; i++) {
      const cx = px(x + normal(r) * R * 0.5);
      const cz = pz(z + normal(r) * R * 0.5);
      const yr = m(0.15 + r() * 0.5);
      const a0 = r() * Math.PI * 2;
      const koyu = r() < 0.8;
      g.strokeStyle = koyu ? `rgba(40, 37, 35, ${0.05 + r() * 0.09})` : `rgba(250, 246, 236, ${0.05 + r() * 0.06})`;
      g.lineWidth = Math.max(1, m(0.03 + r() * 0.04));
      g.beginPath();
      g.arc(cx - Math.cos(a0) * yr, cz - Math.sin(a0) * yr, yr, a0, a0 + 0.12 + r() * 0.35, false);
      g.stroke();
    }
  }
  g.restore();

  // 6. Kıl çatlakları: çoğu saha dışı bantta, birkaçı sahada; boya ve çizgilerin içinden geçer
  const ince = Math.max(0.7, m(0.012));
  for (let i = 0; i < 22; i++) {
    let x;
    let z;
    if (i < 14) {
      // Bant: sahanın dışında rastgele
      do {
        x = (r() * 2 - 1) * (ZEMIN.yariBoy - 0.3);
        z = (r() * 2 - 1) * (ZEMIN.yariEn - 0.3);
      } while (Math.abs(x) < SAHA.yariBoy + 0.2 && Math.abs(z) < SAHA.yariEn + 0.2);
    } else {
      x = (r() * 2 - 1) * (SAHA.yariBoy - 1);
      z = (r() * 2 - 1) * (SAHA.yariEn - 1);
    }
    catlak(g, px(x), pz(z), r() * Math.PI * 2, m(0.8 + r() * (i < 14 ? 2.6 : 1.4)), m(0.1), r, ince, i < 14 ? 0.3 : 0.2);
  }

  // 7. Çok seyrek koyu lekeler (su izi / sakız değil, yalnız beton gözenek kümeleri)
  for (let i = 0; i < 40; i++) {
    const x = px((r() * 2 - 1) * ZEMIN.yariBoy);
    const z = pz((r() * 2 - 1) * ZEMIN.yariEn);
    const rr = m(0.05 + r() * 0.18);
    const gr = g.createRadialGradient(x, z, 0, x, z, rr);
    gr.addColorStop(0, `rgba(70, 64, 58, ${0.05 + r() * 0.06})`);
    gr.addColorStop(1, 'rgba(70, 64, 58, 0)');
    g.fillStyle = gr;
    g.fillRect(x - rr, z - rr, rr * 2, rr * 2);
  }
  return c;
}

/**
 * Döşenebilir yüzey greni (bumpMap): 512 px. Önerilen ölçek: bir döşeme ≈ 2,5 m
 * (saha düzlemi 35 × 21 m için repeat ≈ 14 × 8,4). Ortalama ≈ 128 gri.
 */
export function betonPuruzDokusu() {
  const N = 512;
  const r = tohumlu(733);
  const o1 = dongulGurultu(6, tohumlu(734)); // mala izleri / hafif dalgalanma
  const o2 = dongulGurultu(24, tohumlu(735));
  const o3 = dongulGurultu(96, tohumlu(736));
  const alan = new Float32Array(N * N);
  for (let y = 0, i = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++, i++) {
      const u = x / N;
      alan[i] = (o1(u, v) - 0.5) * 22 + (o2(u, v) - 0.5) * 26 + (o3(u, v) - 0.5) * 22 + (r() - 0.5) * 34;
    }
  }
  // Gözenekler ve agrega: küçük çukurlar (koyu) ve tümsekler (açık), kenarlardan sarılır
  for (let k = 0; k < 900; k++) {
    const cx = r() * N;
    const cy = r() * N;
    const rr = 0.8 + r() * r() * 3.2;
    const der = r() < 0.75 ? -(30 + r() * 40) : 18 + r() * 22;
    const s = Math.ceil(rr);
    for (let dy = -s; dy <= s; dy++) {
      for (let dx = -s; dx <= s; dx++) {
        const q = 1 - (dx * dx + dy * dy) / (rr * rr);
        if (q <= 0) continue;
        const xx = (((Math.floor(cx) + dx) % N) + N) % N;
        const yy = (((Math.floor(cy) + dy) % N) + N) % N;
        alan[yy * N + xx] += der * q;
      }
    }
  }
  // Sarılan 3×3 kutu bulanıklığı: piksel parıltısını azaltır, döşeme dikişi oluşmaz
  const c = tuval(N, N);
  const g = c.getContext('2d');
  const veri = g.createImageData(N, N);
  const d = veri.data;
  for (let y = 0, i = 0; y < N; y++) {
    const ya = ((y - 1 + N) % N) * N;
    const yb = y * N;
    const yc = ((y + 1) % N) * N;
    for (let x = 0; x < N; x++, i += 4) {
      const xa = (x - 1 + N) % N;
      const xc = (x + 1) % N;
      const t = alan[yb + x] * 4 + (alan[ya + x] + alan[yc + x] + alan[yb + xa] + alan[yb + xc]) * 1.5
        + (alan[ya + xa] + alan[ya + xc] + alan[yc + xa] + alan[yc + xc]) * 0.5;
      let v = 128 + t / 12;
      v = v < 0 ? 0 : v > 255 ? 255 : v;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
  }
  g.putImageData(veri, 0, 0);
  return c;
}

/**
 * Döşenebilir güverte betonu: 512 px = 6 × 6 m (≈ 85 px/m), içinde 3 m'lik 2 × 2 plak ve kesme derzleri.
 * Taban rengi, lekeler ve gren saha kenarındaki bantla aynıdır. Önerilen tekrar: güverte boyu / 6 m.
 */
export function guverteDokusu() {
  const N = 512;
  const c = tuval(N, N);
  const g = c.getContext('2d');
  const r = tohumlu(2603);
  const o1 = dongulGurultu(3, tohumlu(2604));
  const o2 = dongulGurultu(8, tohumlu(2605));
  const o3 = dongulGurultu(28, tohumlu(2606));
  // Her plağın kendi küçük ton farkı
  const plak = [0, 1, 2, 3].map(() => (r() - 0.5) * 0.045);
  const veri = g.createImageData(N, N);
  const d = veri.data;
  for (let y = 0, i = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++, i += 4) {
      const u = x / N;
      const t = 1 + (o1(u, v) - 0.5) * 0.1 + (o2(u, v) - 0.5) * 0.08 + (o3(u, v) - 0.5) * 0.04
        + plak[(y >= N / 2 ? 2 : 0) + (x >= N / 2 ? 1 : 0)];
      d[i] = BETON.r * t;
      d[i + 1] = BETON.g * t;
      d[i + 2] = BETON.b * (t * 0.98 + 0.02);
      d[i + 3] = 255;
    }
  }
  g.putImageData(veri, 0, 0);
  // Gren sahadakiyle aynı fiziksel boyutta olsun diye iki kat büyütülür (256 × 2 = 512, dikiş yok)
  g.save();
  g.globalCompositeOperation = 'overlay';
  g.globalAlpha = 0.42;
  const desen = g.createPattern(grenDeseni(), 'repeat');
  desen.setTransform(new DOMMatrix([2, 0, 0, 2, 0, 0]));
  g.fillStyle = desen;
  g.fillRect(0, 0, N, N);
  g.restore();

  // Kesme derzleri: 3 m arayla, koyu yarık ve bir yanında ince açık kenar
  g.fillStyle = 'rgba(70, 64, 58, 0.42)';
  for (const p of [0, N / 2]) {
    g.fillRect(p, 0, 2, N);
    g.fillRect(0, p, N, 2);
  }
  g.fillStyle = 'rgba(240, 234, 222, 0.14)';
  for (const p of [2, N / 2 + 2]) {
    g.fillRect(p, 0, 1, N);
    g.fillRect(0, p, N, 1);
  }
  // Derz boyunca hafif kir
  g.fillStyle = 'rgba(90, 82, 72, 0.06)';
  for (const p of [0, N / 2]) {
    g.fillRect(p - 3, 0, 8, N);
    g.fillRect(0, p - 3, N, 8);
  }

  // Birkaç kıl çatlağı; kenarı aşanlar karşı kenarda da çizilir (dikişsiz)
  const catlaklar = [];
  for (let i = 0; i < 2; i++) catlaklar.push([r() * N, r() * N, r() * Math.PI * 2, 40 + r() * 120, (r() * 1e9) >>> 0]);
  for (const [x, y, a, u, t] of catlaklar) {
    for (const ox of [-N, 0, N]) {
      for (const oy of [-N, 0, N]) {
        catlak(g, x + ox, y + oy, a, u, 6, tohumlu(t), 0.8, 0.16);
      }
    }
  }
  return c;
}
