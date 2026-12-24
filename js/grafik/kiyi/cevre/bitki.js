// Bitki örtüsü: Karadeniz karaçamı (konik), fıstık çamı (şemsiye) ve kıyı çalıları. Her tür tek InstancedMesh;
// örnekler tohumlu rastgele, orman yoğunluğu alanına ve en küçük aralığa göre dağılır (sıra dizilişi yok).
// Her örneğin dönüşü, boy/en oranı, hafif eğimi ve tonu farklıdır. Kalite düşünce örnek sayısı azalır
// (sıra karıştırılmış olduğu için seyrelme düzgün dağılır).
import * as THREE from 'three';
import { KIYI } from '../yerlesim.js';
import { birlestir, dikeyRenk, fbm, guverteMesafe, kiyiBilgi, matris, rastgele, yumusak } from './ortak.js';

const F = KIYI.fener;

/** Orman yoğunluğu 0..1 (arazinin orman altı rengi de bunu kullanır) */
export function ormanYogunlugu(x, z) {
  let y = yumusak(0.44, 0.64, fbm(x / 70 + 11, z / 70 - 4, 3));
  const del = guverteMesafe(x, z);
  y *= yumusak(6, 30, del);
  y *= 0.25 + 0.75 * yumusak(25, 70, Math.hypot(x - F.x, z - F.z));
  return y;
}

/** Karaçam: gövde ve beş düzensiz koni katı (birim boy) */
function camGeo() {
  const parca = [];
  const gov = new THREE.CylinderGeometry(0.016, 0.03, 0.52, 5, 1, true);
  dikeyRenk(gov, '#3E3027', '#6A5240', -0.26, 0.26);
  parca.push({ geo: gov, matris: matris(0, 0.26, 0) });
  const katlar = [[0.2, 0.34, 0.2], [0.36, 0.3, 0.16], [0.5, 0.28, 0.125], [0.63, 0.25, 0.09], [0.75, 0.25, 0.055]];
  katlar.forEach(([y, h, r], i) => {
    const g = new THREE.ConeGeometry(r, h, 6, 1);
    const p = g.attributes.position;
    // Taban halkası düzensiz: dönen örneklerde siluet değişir
    for (let k = 0; k < p.count; k++) {
      if (p.getY(k) < -h / 2 + 1e-4) {
        const a = Math.atan2(p.getZ(k), p.getX(k));
        const m = 0.82 + 0.36 * (0.5 + 0.5 * Math.sin(a * 3 + i * 1.9)) * (0.6 + 0.4 * Math.cos(a * 2 - i));
        p.setXYZ(k, p.getX(k) * m, p.getY(k) - 0.02 * Math.sin(a * 5 + i), p.getZ(k) * m);
      }
    }
    dikeyRenk(g, '#1F3023', i > 2 ? '#47643F' : '#3D5838', -h / 2, h / 2, 0.12, i);
    parca.push({ geo: g, matris: matris((i % 2 ? 0.012 : -0.01), y + h / 2, (i % 3 ? -0.01 : 0.012), 0, i * 0.9, 0) });
  });
  const geo = birlestir(parca, { normal: true });
  return geo;
}

/** Fıstık çamı: eğri çıplak gövde, iki dal, şemsiye taç (birim boy) */
function fistikGeo() {
  const parca = [];
  const g1 = new THREE.CylinderGeometry(0.026, 0.04, 0.56, 6, 1, true);
  dikeyRenk(g1, '#3D2F26', '#6B5444', -0.28, 0.28);
  parca.push({ geo: g1, matris: matris(0.02, 0.28, 0, 0, 0, -0.07) });
  const g2 = new THREE.CylinderGeometry(0.018, 0.026, 0.3, 5, 1, true);
  dikeyRenk(g2, '#5E4A3C', '#6B5444', -0.15, 0.15);
  parca.push({ geo: g2, matris: matris(0.01, 0.68, 0.01, 0.05, 0, 0.16) });
  const g3 = new THREE.CylinderGeometry(0.012, 0.018, 0.26, 5, 1, true);
  dikeyRenk(g3, '#5E4A3C', '#6B5444', -0.13, 0.13);
  parca.push({ geo: g3, matris: matris(0.07, 0.66, -0.02, -0.1, 0, -0.5) });
  // Şemsiye taç: farklı boy ve yükseklikte beş bulut kümesi (tek düz tabla değil)
  const taclar = [
    [0, 0.85, 0, 0.22, 0.1, 0.2], [0.15, 0.82, 0.08, 0.15, 0.085, 0.14], [-0.14, 0.83, -0.05, 0.16, 0.09, 0.15],
    [0.02, 0.91, -0.02, 0.14, 0.08, 0.13],
  ];
  taclar.forEach(([x, y, z, sx, sy, sz], i) => {
    const g = new THREE.SphereGeometry(1, 6, 4);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      // Alt yüz basık ve koyu, üst yüz kubbeli; kenar hafif dalgalı
      const a = Math.atan2(p.getZ(k), p.getX(k));
      const m = 1 + 0.12 * Math.sin(a * 3 + i * 2.3);
      p.setXYZ(k, p.getX(k) * m, p.getY(k) < -0.3 ? -0.3 - (p.getY(k) + 0.3) * 0.4 : p.getY(k), p.getZ(k) * m);
    }
    dikeyRenk(g, '#223020', '#57763F', -0.4, 0.95, 0.16, i + 5);
    parca.push({ geo: g, matris: matris(x, y, z, 0, i * 1.3, 0, sx, sy, sz) });
  });
  return birlestir(parca, { normal: true });
}

/** Çalı: basık, düzensiz küme */
function caliGeo() {
  const g = new THREE.SphereGeometry(1, 7, 4);
  const p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const a = Math.atan2(p.getZ(k), p.getX(k));
    const m = 0.85 + 0.2 * Math.sin(a * 3) + 0.1 * Math.cos(a * 5);
    p.setXYZ(k, p.getX(k) * m, Math.max(-0.25, p.getY(k)), p.getZ(k) * m);
  }
  dikeyRenk(g, '#28331F', '#5F6E40', -0.25, 1, 0.16, 9);
  g.computeVertexNormals();
  return birlestir([{ geo: g, matris: matris(0, 0.1, 0, 0, 0, 0, 0.5, 0.36, 0.5) }], { normal: true });
}

/**
 * Bölgeler: [x0, x1, z0, z1, adet, boyMin, boyMax, enAz aralık]
 */
const CAM_BOLGE = [
  [-115, -31, -26, 70, 55, 8, 15, 4.5],
  [-45, 75, 30, 150, 34, 9, 16, 5],
  [-750, -115, -70, 420, 50, 11, 18, 8],
  [60, 900, 300, 900, 25, 11, 18, 10],
  [F.x - 140, F.x + 300, -1050, F.z - 40, 40, 9, 15, 7],
];
const FISTIK_BOLGE = [
  [-90, -31, -22, 60, 22, 8, 12.5, 6],
  [-45, 75, 30, 130, 10, 9, 13, 7],
  [-500, -90, -60, 260, 18, 10, 14, 10],
  [F.x - 70, F.x + 120, F.z - 300, F.z - 18, 12, 7.5, 11, 8],
];
const CALI_BOLGE = [
  [KIYI.guverte.x1 + 0.6, 32, KIYI.guverte.z0 - 2, 26, 14, 0.7, 1.6, 1.6],
  [-70, -30.6, -18, 32, 40, 0.7, 2.0, 2.2],
  [-160, -60, -40, 40, 34, 0.8, 2.2, 3],
  [-40, 40, 26.5, 70, 28, 0.8, 2.0, 3],
  [F.x - 45, F.x + 45, F.z - 50, F.z + 35, 34, 0.6, 1.6, 2.5],
  [F.x - 120, F.x + 200, F.z - 600, F.z - 50, 30, 1.2, 2.6, 6],
];

/**
 * @returns {{ camlar: THREE.InstancedMesh, fistiklar: THREE.InstancedMesh, calilar: THREE.InstancedMesh, ucgen: number }}
 */
export function bitkiKur(yukseklik, evler) {
  const kb = {};
  const dolu = new Map(); // ızgara (4 m) → noktalar: türler arası en küçük aralık
  const yakinMi = (x, z, r) => {
    const gx = Math.floor(x / 4);
    const gz = Math.floor(z / 4);
    const n = Math.ceil(r / 4);
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j <= n; j++) {
        const l = dolu.get((gx + i) * 100003 + (gz + j));
        if (l) for (const p of l) if (Math.hypot(p[0] - x, p[1] - z) < Math.max(r, p[2])) return true;
      }
    }
    return false;
  };
  const isaretle = (x, z, r) => {
    const k = Math.floor(x / 4) * 100003 + Math.floor(z / 4);
    if (!dolu.has(k)) dolu.set(k, []);
    dolu.get(k).push([x, z, r]);
  };

  function dagit(bolgeler, tohum, { kiyiEnAz, guverteEnAz, fenerEnAz, ormanli, agac }) {
    const rnd = rastgele(tohum);
    const l = [];
    for (const [x0, x1, z0, z1, n, b0, b1, ara] of bolgeler) {
      let konan = 0;
      for (let deneme = 0; konan < n && deneme < n * 60; deneme++) {
        const x = x0 + rnd() * (x1 - x0);
        const z = z0 + rnd() * (z1 - z0);
        if (Math.hypot(x, z) > 1250) continue;
        if (guverteMesafe(x, z) < guverteEnAz) continue;
        if (Math.hypot(x - F.x, z - F.z) < fenerEnAz) continue;
        const d = kiyiBilgi(x, z, kb).d;
        if (d < kiyiEnAz) continue;
        if (ormanli && rnd() > 0.12 + 0.88 * ormanYogunlugu(x, z)) continue;
        if (evler.some((e) => Math.hypot(e.x - x, e.z - z) < e.r + (agac ? 1.5 : 0))) continue;
        if (yakinMi(x, z, ara)) continue;
        isaretle(x, z, ara * 0.7);
        const boy = b0 + (b1 - b0) * rnd();
        l.push({ x, z, boy, en: 0.82 + rnd() * 0.42, ry: rnd() * Math.PI * 2, ex: (rnd() - 0.5) * 0.09, ez: (rnd() - 0.5) * 0.09, ton: rnd(), ton2: rnd() });
        konan++;
      }
    }
    // Karıştır: kalite düşünce baştaki örnekler kalır, seyrelme her bölgede eşit olur
    for (let i = l.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [l[i], l[j]] = [l[j], l[i]];
    }
    return l;
  }

  // Elle: doğu şeridinde iki karaçam ve sahanın batısında bir fıstık çamı kümesi kadrajı çerçeveler
  const G = KIYI.guverte;
  const elleCam = [[G.x1 + 4.6, 12.5, 9.5], [G.x1 + 3.4, 21.5, 11.5]];
  const elleFistik = [[G.x0 - 7, -2, 11], [G.x0 - 12, 9, 12.5], [G.x0 - 6.5, 19, 10]];
  for (const [x, z] of [...elleCam, ...elleFistik]) isaretle(x, z, 4);

  const camL = dagit(CAM_BOLGE, 71, { kiyiEnAz: 5, guverteEnAz: 5, fenerEnAz: 22, ormanli: true, agac: true });
  const fisL = dagit(FISTIK_BOLGE, 72, { kiyiEnAz: 4, guverteEnAz: 5, fenerEnAz: 20, ormanli: false, agac: true });
  const calL = dagit(CALI_BOLGE, 73, { kiyiEnAz: 0.9, guverteEnAz: 0.6, fenerEnAz: 4.5, ormanli: false, agac: false });
  const elle = (x, z, boy, i) => ({ x, z, boy, en: 1, ry: i * 2.1, ex: 0.02 * (i % 2 ? 1 : -1), ez: 0.015, ton: 0.5, ton2: 0.5 });
  camL.unshift(...elleCam.map(([x, z, b], i) => elle(x, z, b, i)));
  fisL.unshift(...elleFistik.map(([x, z, b], i) => elle(x, z, b, i + 3)));

  const _c = new THREE.Color();
  // Rüzgârda hafif salınım (köşe gölgelendiricisinde, örnek konumundan evre; zaman cevre.js'ten, hareket
  // azaltılınca durur). Yerel birimde: tepe ~%1 oynar (12 m'lik çamda ~10 cm). Gövde dibi sabit.
  const ruzgar = { value: 0 };
  function salinimli(genlik) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    if (!genlik) return mat;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uRuzgar = ruzgar;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uRuzgar;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  float e = instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.07;
  float h = max(position.y - 0.3, 0.0);
  h *= h;
  transformed.x += h * ${genlik.toFixed(4)} * (sin(uRuzgar * 0.9 + e) + 0.4 * sin(uRuzgar * 2.1 + e * 1.7));
  transformed.z += h * ${(genlik * 0.6).toFixed(4)} * sin(uRuzgar * 0.7 + e * 1.3);
}
#endif`);
    };
    mat.customProgramCacheKey = () => 'kiyiSalinim' + genlik;
    return mat;
  }
  function ornekle(geo, liste, ad, renk, genlik = 0) {
    const m = new THREE.InstancedMesh(geo, salinimli(genlik), liste.length);
    m.name = ad;
    liste.forEach((o, i) => {
      const y = yukseklik(o.x, o.z) - 0.04 * o.boy;
      m.setMatrixAt(i, matris(o.x, y, o.z, o.ex, o.ry, o.ez, o.boy * o.en, o.boy, o.boy * o.en * (0.9 + 0.2 * o.ton2)));
      renk(_c, o);
      m.setColorAt(i, _c);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.castShadow = false;
    m.receiveShadow = false;
    m.userData.toplam = liste.length;
    return m;
  }
  const camlar = ornekle(camGeo(), camL, 'kiyiKaracam', (c, o) => c.setRGB(0.86 + 0.26 * o.ton, 0.9 + 0.2 * o.ton, 0.86 + 0.2 * o.ton2), 0.012);
  const fistiklar = ornekle(fistikGeo(), fisL, 'kiyiFistikCami', (c, o) => c.setRGB(0.9 + 0.22 * o.ton, 0.92 + 0.18 * o.ton, 0.85 + 0.2 * o.ton2), 0.01);
  const calilar = ornekle(caliGeo(), calL, 'kiyiCali', (c, o) => c.setRGB(0.8 + 0.35 * o.ton, 0.85 + 0.25 * o.ton, 0.8 + 0.2 * o.ton2));
  const ucgen = (m) => (m.geometry.index.count / 3) * m.count;
  return { camlar, fistiklar, calilar, ruzgar, ucgen: ucgen(camlar) + ucgen(fistiklar) + ucgen(calilar) };
}
