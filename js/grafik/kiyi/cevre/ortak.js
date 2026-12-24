// Şile kıyısı çevresi: ortak yardımcılar (tohumlu rastgele, değer gürültüsü, geometri birleştirme), kıyı çizgileri
// ve arazi yüksekliği. Yalnız kurulumda kullanılır; kare içinde çağrılmaz. Falezin üst kenarı, arazinin kenarı ve
// ağaçların yeri aynı fonksiyonlardan gelir: dikiş, havada duran ya da gömülen nesne olmaz.
import * as THREE from 'three';
import { KIYI } from '../yerlesim.js';

/** Tohumlu rastgele (mulberry32): aynı tohum her açılışta aynı çevreyi verir */
export function rastgele(tohum) {
  let a = tohum >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function karma(i, j) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 2B değer gürültüsü, 0..1 */
export function gurultu(x, z) {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const fx = x - i;
  const fz = z - j;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = karma(i, j);
  const b = karma(i + 1, j);
  const c = karma(i, j + 1);
  const d = karma(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Katmanlı gürültü, yaklaşık 0..1 */
export function fbm(x, z, oktav = 3) {
  let t = 0;
  let g = 0.5;
  let top = 0;
  let f = 1;
  for (let o = 0; o < oktav; o++) {
    t += gurultu(x * f + o * 17.3, z * f - o * 9.1) * g;
    top += g;
    g *= 0.5;
    f *= 2.03;
  }
  return t / top;
}

export const yumusak = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const karis = (a, b, t) => a + (b - a) * t;

/** Konuma bağlı karma (aynı köşe konumu aynı değeri verir: kayalarda çatlak oluşmaz) */
export function konumKarma(x, y, z, tohum = 0) {
  return karma(Math.round(x * 1000) + tohum * 7919, Math.round(y * 1000) * 31 + Math.round(z * 1000));
}

// ------------------------------------------------------------ kıyı çizgileri

const F = KIYI.fener;
// Ana kıyı: yerleşimdeki uçurum çizgisi iki yana uzatılır. Batıda alçak falezli kıyı; doğuda körfezin güney
// kıyısı doğuya açılır (güneşin altında ufuk açık kalır). Yön kuralı: çizgi boyunca yürürken deniz hep soldadır.
const BATI = [[-1250, 30], [-900, -18], [-640, -34], [-470, -54], [-360, -46]];
const DOGU = [[96, 236], [150, 282], [260, 322], [430, 352], [700, 380], [1100, 420]];

// Fener burnu: KIYI.fener'de biten, kuzey-kuzeydoğuya (kameradan bakış yönünde, burnun arkasına) uzanan dar bir
// yarımada. Ana menü kadrajında burnun omurgası fenerin arkasında kalır, güneşin altındaki ufuk denizdir.
const BURUN_YON = [0.2, -0.98];
const BURUN_DIK = [0.98, 0.2]; // doğuya bakan dik
function burunCizgisi() {
  const [ux, uz] = BURUN_YON;
  const [ex, ez] = BURUN_DIK;
  const p = (t, w) => [F.x + ux * t + ex * w, F.z + uz * t + ez * w];
  // [t, doğu yarı genişliği, batı yarı genişliği]
  const kesit = [[1000, 210, 190], [700, 150, 140], [430, 95, 90], [250, 62, 58], [130, 44, 40], [55, 34, 31], [12, 29, 27]];
  const l = [];
  for (const [t, we] of kesit) l.push(p(t, we));
  // Uç: fenerin güneybatısında kayalık burun
  l.push(p(-12, 20), p(-21, 4), p(-17, -14), p(-4, -27));
  for (let i = kesit.length - 1; i >= 0; i--) l.push(p(kesit[i][0], -kesit[i][2]));
  l.push(l[0]); // kuzey ucu kapanır (ötesi deniz)
  return l;
}
export const KIYI_CIZGILERI = Object.freeze([
  Object.freeze([...BATI, ...KIYI.ucurum, ...DOGU]),
  Object.freeze(burunCizgisi()),
]);

const SEG = [];
for (let c = 0; c < KIYI_CIZGILERI.length; c++) {
  const L = KIYI_CIZGILERI[c];
  let s = c * 20000;
  for (let i = 0; i < L.length - 1; i++) {
    const [ax, az] = L[i];
    const [bx, bz] = L[i + 1];
    const uz = Math.hypot(bx - ax, bz - az);
    SEG.push({ c, ax, az, ux: (bx - ax) / uz, uz: (bz - az) / uz, l: uz, s });
    s += uz;
  }
}

/**
 * Kıyıya göre konum: d işaretli uzaklık (+ kara, − deniz), (px, pz) en yakın kıyı noktası,
 * (nx, nz) denize bakan birim normal, s çizgi boyunca yay uzunluğu (gürültü için).
 */
export function kiyiBilgi(x, z, o = {}) {
  let en = Infinity;
  let ei = 0;
  let et = 0;
  for (let i = 0; i < SEG.length; i++) {
    const g = SEG[i];
    let t = (x - g.ax) * g.ux + (z - g.az) * g.uz;
    if (t < 0) t = 0;
    else if (t > g.l) t = g.l;
    const dx = x - (g.ax + g.ux * t);
    const dz = z - (g.az + g.uz * t);
    const d2 = dx * dx + dz * dz;
    if (d2 < en) {
      en = d2;
      ei = i;
      et = t;
    }
  }
  const g = SEG[ei];
  let nx = g.uz;
  let nz = -g.ux;
  // Köşede (uç noktaya en yakın) iki parçanın ortalama normali işareti doğru verir
  const onceki = SEG[ei - 1];
  const sonraki = SEG[ei + 1];
  const k = et <= 1e-6 && onceki && onceki.c === g.c ? onceki : et >= g.l - 1e-6 && sonraki && sonraki.c === g.c ? sonraki : null;
  if (k) {
    nx += k.uz;
    nz -= k.ux;
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
  }
  o.px = g.ax + g.ux * et;
  o.pz = g.az + g.uz * et;
  const denizde = (x - o.px) * nx + (z - o.pz) * nz > 0;
  o.d = (denizde ? -1 : 1) * Math.sqrt(en);
  o.nx = nx;
  o.nz = nz;
  o.s = g.s + et;
  return o;
}

/** Bir kıyı çizgisini yay uzunluğuna göre örnekler: adim(x, z) yerel aralık (m) */
export function kiyiOrnekle(cizgi, adim, ilkS = 0) {
  const birikim = [0];
  for (let i = 1; i < cizgi.length; i++) {
    birikim.push(birikim[i - 1] + Math.hypot(cizgi[i][0] - cizgi[i - 1][0], cizgi[i][1] - cizgi[i - 1][1]));
  }
  const toplam = birikim[birikim.length - 1];
  const l = [];
  let i = 0;
  for (let s = 0; ; ) {
    while (i < cizgi.length - 2 && s > birikim[i + 1]) i++;
    const uz = birikim[i + 1] - birikim[i];
    const t = uz > 0 ? (s - birikim[i]) / uz : 0;
    const x = cizgi[i][0] + (cizgi[i + 1][0] - cizgi[i][0]) * t;
    const z = cizgi[i][1] + (cizgi[i + 1][1] - cizgi[i][1]) * t;
    l.push({ x, z, s: ilkS + s });
    if (s >= toplam) break;
    s = Math.min(toplam, s + adim(x, z));
  }
  // Teğet ve deniz normali (komşulardan, köşelerde yumuşak)
  for (let k = 0; k < l.length; k++) {
    const a = l[Math.max(0, k - 2)];
    const b = l[Math.min(l.length - 1, k + 2)];
    let tx = b.x - a.x;
    let tz = b.z - a.z;
    const u = Math.hypot(tx, tz) || 1;
    tx /= u;
    tz /= u;
    l[k].nx = tz;
    l[k].nz = -tx;
  }
  return l;
}

// ------------------------------------------------------------ arazi yüksekliği

const G = KIYI.guverte;
/** Güverte dikdörtgeninin dışındaki uzaklık (içeride negatif) */
export function guverteMesafe(x, z) {
  const dx = Math.max(G.x0 - x, 0, x - G.x1);
  const dz = Math.max(G.z0 - z, 0, z - G.z1);
  if (dx > 0 || dz > 0) return Math.hypot(dx, dz);
  return -Math.min(x - G.x0, G.x1 - x, z - G.z0, G.z1 - z);
}

/** Fener burnu omurgası boyunca uzaklık (t) ve omurgaya dik uzaklık: burun alçalarak uzaklaşır */
function burunT(x, z) {
  return (x - F.x) * BURUN_YON[0] + (z - F.z) * BURUN_YON[1];
}

/**
 * Kara yüksekliği (y). d: kıyıya uzaklık (kara tarafı, ≥ 0). Saha çevresinde güverte kotunda düz bir yayla,
 * içerilere doğru tepeler; fener burnu KIYI.fener.tepeY'ye yükselen kayalık bir tepedir.
 */
export function araziY(x, z, d) {
  const del = guverteMesafe(x, z);
  if (del < 0) return -0.35; // güvertenin altı (görünmez)
  const yakin = 1 - yumusak(45, 140, Math.hypot(x + 2, z - 6));
  let kenar = (1.0 + 5.0 * fbm(x / 140 + 3.1, z / 140 - 1.7, 2)) * (1 - yakin);
  const r2 = (x - F.x) * (x - F.x) + (z - F.z) * (z - F.z);
  const r = Math.sqrt(r2);
  const dd = Math.max(0, d);
  let genlik = 16 + 46 * fbm(x / 320 - 7, z / 320 + 2, 2);
  // Burun: fener tepesi kayalık bir yükselti, omurga kuzeye doğru alçalır (uzakta pusa karışır)
  const bt = burunT(x, z);
  if (z < -120 && x > 0) {
    // Kıyı kenarı fenerin çevresinde ~13 m'lik falez; üstte fenere doğru kubbeleşen bir tepe
    const b = Math.exp(-r2 / (2 * 34 * 34));
    const kubbe = Math.exp(-r2 / (2 * 15 * 15));
    kenar = karis(kenar * 0.7, 5.5, b) + (F.tepeY - 5.5) * kubbe + 4 * (1 - b) * yumusak(60, 400, bt);
    genlik *= 0.45;
  }
  let y = kenar + yumusak(10, 260, dd) * genlik * (0.45 + 0.9 * fbm(x / 120, z / 120, 3));
  y += 1.6 * yumusak(0, 16, dd) * (fbm(x / 26 + 5, z / 26, 2) - 0.45);
  // Fener: düzlenmiş tepe
  if (r < 15) y = karis(F.tepeY, y, yumusak(7, 15, r));
  // Saha çevresi düz (güverte kenarı kotunda), uzaklaştıkça doğal araziye karışır
  return karis(-0.06, y, yumusak(3, 34, del));
}

// ------------------------------------------------------------ geometri

const _c = new THREE.Color();
/**
 * Parçaları tek geometride birleştirir. parca: { geo, renk?, matris?, koyuAlt?: [y0, y1, k] }.
 * renk verilmezse geometrinin kendi 'color' özniteliği kullanılır. koyuAlt: dünya y0'ın altında renk k ile
 * çarpılır, y1'e doğru 1'e döner (sahte ortam gölgesi). normal: normalleri taşı (düz gölgelemede gerekmez).
 */
export function birlestir(parcalar, { normal = false } = {}) {
  let kose = 0;
  let indis = 0;
  for (const p of parcalar) {
    if (p.matris) p.geo.applyMatrix4(p.matris);
    kose += p.geo.attributes.position.count;
    indis += p.geo.index ? p.geo.index.count : p.geo.attributes.position.count;
  }
  const pos = new Float32Array(kose * 3);
  const renk = new Float32Array(kose * 3);
  const nor = normal ? new Float32Array(kose * 3) : null;
  const idx = kose > 65535 ? new Uint32Array(indis) : new Uint16Array(indis);
  let k = 0;
  let n = 0;
  for (const p of parcalar) {
    const g = p.geo;
    const gp = g.attributes.position;
    const gc = g.attributes.color;
    const c = gp.count;
    const sabit = p.renk !== undefined && p.renk !== null;
    if (sabit) _c.set(p.renk);
    for (let i = 0; i < c; i++) {
      pos[(k + i) * 3] = gp.getX(i);
      pos[(k + i) * 3 + 1] = gp.getY(i);
      pos[(k + i) * 3 + 2] = gp.getZ(i);
      let r = 1;
      let gg = 1;
      let b = 1;
      if (sabit) {
        r = _c.r;
        gg = _c.g;
        b = _c.b;
      } else if (gc) {
        r = gc.getX(i);
        gg = gc.getY(i);
        b = gc.getZ(i);
      }
      if (p.koyuAlt) {
        const [y0, y1, kk] = p.koyuAlt;
        const f = karis(kk, 1, yumusak(y0, y1, gp.getY(i)));
        r *= f;
        gg *= f;
        b *= f;
      }
      renk[(k + i) * 3] = r;
      renk[(k + i) * 3 + 1] = gg;
      renk[(k + i) * 3 + 2] = b;
    }
    if (nor && g.attributes.normal) {
      const gn = g.attributes.normal;
      for (let i = 0; i < c; i++) {
        nor[(k + i) * 3] = gn.getX(i);
        nor[(k + i) * 3 + 1] = gn.getY(i);
        nor[(k + i) * 3 + 2] = gn.getZ(i);
      }
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[n++] = g.index.getX(i) + k;
    else for (let i = 0; i < c; i++) idx[n++] = i + k;
    k += c;
    g.dispose();
  }
  const s = new THREE.BufferGeometry();
  s.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  s.setAttribute('color', new THREE.BufferAttribute(renk, 3));
  if (nor) s.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  s.setIndex(new THREE.BufferAttribute(idx, 1));
  s.computeBoundingSphere();
  return s;
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
/** Konum, dönüş (Euler, radyan) ve ölçekten yeni bir matris (yalnız kurulumda) */
export function matris(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _q.setFromEuler(_e.set(rx, ry, rz));
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

/** Kutu parçası (birleştirme için) */
export function kutu(w, h, d, x, y, z, renk, ry = 0, ek = {}) {
  return { geo: new THREE.BoxGeometry(w, h, d), matris: matris(x, y, z, 0, ry, 0), renk, ...ek };
}

/** Geometrinin köşelerine yerel y'ye göre iki renk arasında geçiş yazar (y0 → y1); titresim: konuma bağlı ton farkı */
export function dikeyRenk(geo, alt, ust, y0, y1, titresim = 0, tohum = 1) {
  const p = geo.attributes.position;
  const a = new THREE.Color(alt);
  const b = new THREE.Color(ust);
  const r = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = yumusak(y0, y1, p.getY(i));
    const j = titresim ? 1 + (konumKarma(p.getX(i), p.getY(i), p.getZ(i), tohum) - 0.5) * titresim : 1;
    r[i * 3] = karis(a.r, b.r, t) * j;
    r[i * 3 + 1] = karis(a.g, b.g, t) * j;
    r[i * 3 + 2] = karis(a.b, b.b, t) * j;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(r, 3));
  return geo;
}
