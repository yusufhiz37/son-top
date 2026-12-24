// Kara: tek parça yükseklik ağı (köşe renkli, MeshLambert). Izgara saha, falez ve fener burnu çevresinde sık,
// uzakta seyrektir. Deniz tarafındaki köşeler kıyı çizgisine çekilir: kara kenarı falezin üst kenarıyla buluşur.
// Renkler: yaz sonu çayırı (yeşil ile kuru altın karışımı), orman altı koyu, dik yamaçta toprak, kıyıda kaya.
import * as THREE from 'three';
import { KIYI, KIYI_RENK } from '../yerlesim.js';
import { araziY, fbm, guverteMesafe, kiyiBilgi, yumusak } from './ortak.js';

const G = KIYI.guverte;
const F = KIYI.fener;

function eksen(parcalar) {
  const l = [];
  for (const [a, b, adim] of parcalar) {
    const n = Math.max(1, Math.ceil((b - a) / adim - 1e-6));
    for (let i = 0; i < n; i++) l.push(a + ((b - a) * i) / n);
  }
  l.push(parcalar[parcalar.length - 1][1]);
  return l;
}

// Güverte kenarları ızgara çizgisine denk gelir (güverte altındaki çukur dışarı taşmaz)
const XS = eksen([
  [-1250, -300, 70], [-300, -90, 15], [-90, G.x0, 6], [G.x0, G.x1, 11], [G.x1, 40, 3], [40, F.x - 40, 6],
  [F.x - 40, F.x + 40, 4], [F.x + 40, 220, 10], [220, 420, 28], [420, 1100, 70],
]);
const ZS = eksen([
  [-1250, -500, 55], [-500, F.z - 70, 24], [F.z - 70, F.z + 40, 4.5], [F.z + 40, -42, 14], [-42, G.z0, 5],
  [G.z0, G.z1, 9.5], [G.z1, 62, 6], [62, 160, 14], [160, 700, 50], [700, 1150, 90],
]);

/** Çayır rengi: yaz akşamında yeşil ile kuru altın arası */
const R = {
  cimen: new THREE.Color(KIYI_RENK.cimen),
  kuru: new THREE.Color('#8E8656'),
  orman: new THREE.Color('#3D4A30'),
  toprak: new THREE.Color('#7E6A55'),
  kaya: new THREE.Color('#82786C'),
  cakil: new THREE.Color('#A79E8E'),
};
const _r = new THREE.Color();

/**
 * @param {(x:number, z:number) => number} ormanYogunlugu 0..1 (ağaç dağılımıyla aynı)
 * @returns {{ mesh: THREE.Mesh, yukseklik: (x:number, z:number) => number, ucgen: number }}
 */
export function araziKur(ormanYogunlugu) {
  const nx = XS.length;
  const nz = ZS.length;
  const N = nx * nz;
  const pos = new Float32Array(N * 3);
  const kara = new Uint8Array(N);
  const yuk = new Float32Array(N); // ağaç yerleşimi için ızgara yüksekliği (çekilmemiş)
  const uzak = new Float32Array(N);
  const kb = {};
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      let x = XS[i];
      let z = ZS[j];
      kiyiBilgi(x, z, kb);
      let y;
      if (kb.d >= -1e-6) {
        kara[k] = 1;
        y = araziY(x, z, kb.d);
      } else {
        // Deniz tarafı: kıyı çizgisine çekilir (falezin üst kenarı)
        x = kb.px;
        z = kb.pz;
        y = araziY(x, z, 0);
      }
      yuk[k] = y;
      uzak[k] = kb.d;
      pos[k * 3] = x;
      pos[k * 3 + 1] = y;
      pos[k * 3 + 2] = z;
    }
  }
  const idx = [];
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      if (kara[a] + kara[b] + kara[c] + kara[d] === 0) continue;
      if (kara[a] + kara[c] + kara[b] > 0) idx.push(a, c, b);
      if (kara[b] + kara[c] + kara[d] > 0) idx.push(b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // Köşe renkleri
  const nor = geo.attributes.normal;
  const renk = new Float32Array(N * 3);
  for (let k = 0; k < N; k++) {
    const x = pos[k * 3];
    const z = pos[k * 3 + 2];
    const d = Math.max(0, uzak[k]);
    // Yaz sonu: çayır büyük ölçüde kurumuş, yeşil lekeler yer yer
    _r.copy(R.cimen).lerp(R.kuru, 0.3 + 0.55 * yumusak(0.3, 0.7, fbm(x / 45 + 2, z / 45 - 3, 3)));
    _r.lerp(R.orman, 0.75 * ormanYogunlugu(x, z));
    const egim = 1 - nor.getY(k);
    _r.lerp(R.toprak, yumusak(0.12, 0.35, egim));
    _r.lerp(R.kaya, yumusak(0.3, 0.6, egim) * 0.8);
    // Kıyı kenarı: ince toprak-kaya şeridi
    _r.lerp(R.kaya, (1 - yumusak(0.5, 4, d)) * 0.7);
    // Güverte çevresi: çakıllı patika şeridi
    const del = guverteMesafe(x, z);
    if (del >= 0) _r.lerp(R.cakil, (1 - yumusak(0.6, 2.2, del)) * 0.85);
    // Fener tepesi: kısa, rüzgârla yıpranmış çimen
    const rf = Math.hypot(x - F.x, z - F.z);
    _r.lerp(R.kuru, (1 - yumusak(10, 40, rf)) * 0.35);
    // Ton titreşimi (çayır lekeleri)
    const t = 0.78 + 0.2 * fbm(x / 9, z / 9, 2);
    renk[k * 3] = _r.r * t;
    renk[k * 3 + 1] = _r.g * t;
    renk[k * 3 + 2] = _r.b * t;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(renk, 3));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'kiyiArazi';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.matrixAutoUpdate = false;

  /** Ağdaki yükseklik (üçgen içinde ara değer): ağaç ve ev tabanı arazinin çizilen yüzeyine oturur */
  function yukseklik(x, z) {
    let i = ikili(XS, x);
    let j = ikili(ZS, z);
    const fx = (x - XS[i]) / (XS[i + 1] - XS[i]);
    const fz = (z - ZS[j]) / (ZS[j + 1] - ZS[j]);
    const a = yuk[j * nx + i];
    const b = yuk[j * nx + i + 1];
    const c = yuk[(j + 1) * nx + i];
    const d = yuk[(j + 1) * nx + i + 1];
    if (fx + fz <= 1) return a + (b - a) * fx + (c - a) * fz;
    return d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }
  return { mesh, yukseklik, ucgen: idx.length / 3 };
}

function ikili(dizi, v) {
  let lo = 0;
  let hi = dizi.length - 2;
  if (v <= dizi[0]) return 0;
  if (v >= dizi[hi + 1]) return hi;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (dizi[m] <= v) lo = m;
    else hi = m - 1;
  }
  return lo;
}
