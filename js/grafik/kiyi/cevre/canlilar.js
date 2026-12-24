// Canlı ayrıntılar: martılar (gövde, kuyruk, iki parçalı kanat; kanat çırpma köşe gölgelendiricisinde),
// körfezde balıkçı tekneleri (biri yavaşça dolaşır, hepsi hafifçe sallanır) ve fenerin dönen soluk huzmesi.
// Her biri tek çizim çağrısı. Kare içinde nesne üretilmez: geçici değerler modül düzeyindedir.
// Hareket azaltılınca zaman durur (konumlar donar, huzme sabit kalır).
import * as THREE from 'three';
import { KIYI, KIYI_RENK } from '../yerlesim.js';
import { birlestir, kutu, matris, yumusak } from './ortak.js';

const DY = KIYI.denizY;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);

// ---------------------------------------------------------------- martılar

function martiGeo() {
  const v = [];
  const c = [];
  const k = [];
  const BEYAZ = [0.95, 0.92, 0.88];
  const tri = (a, b, d, ca, cb, cd, ka = 0, kb = 0, kd = 0) => {
    v.push(...a, ...b, ...d);
    c.push(...ca, ...cb, ...cd);
    k.push(ka, kb, kd);
  };
  // Gövde: iğ biçimi (burun, kuyruk, orta halka)
  const N = [0, 0.02, 0.33];
  const T = [0, 0.03, -0.3];
  const R = [0.065, 0, 0.05];
  const L = [-0.065, 0, 0.05];
  const U = [0, 0.07, 0.05];
  const D = [0, -0.06, 0.05];
  for (const [a, b] of [[R, U], [U, L], [L, D], [D, R]]) {
    tri(N, a, b, BEYAZ, BEYAZ, BEYAZ);
    tri(T, b, a, BEYAZ, BEYAZ, BEYAZ);
  }
  tri(T, [-0.1, 0.03, -0.42], [0.1, 0.03, -0.42], BEYAZ, BEYAZ, BEYAZ);
  // Kanatlar: iç parça açık gri, dış parça koyulaşır, uç siyah (gümüş martı)
  const IC = [0.8, 0.81, 0.82];
  const DIS = [0.6, 0.62, 0.64];
  const UC = [0.1, 0.1, 0.11];
  for (const s of [1, -1]) {
    const A = [s * 0.05, 0.03, 0.12];
    const B = [s * 0.05, 0.03, -0.08];
    const C = [s * 0.36, 0.05, 0.1];
    const Dd = [s * 0.36, 0.05, -0.07];
    const E = [s * 0.8, 0.02, -0.07];
    const Fp = [s * 0.6, 0.04, 0.05];
    tri(A, C, B, IC, IC, IC, 0, 0.36, 0);
    tri(B, C, Dd, IC, IC, IC, 0, 0.36, 0.36);
    tri(C, Fp, Dd, IC, DIS, IC, 0.36, 0.6, 0.36);
    tri(Fp, E, Dd, DIS, UC, IC, 0.6, 0.8, 0.36);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute('aKanat', new THREE.Float32BufferAttribute(k, 1));
  return g;
}

// [merkez x, merkez z, yarıçap, yükseklik (y), hız m/s, evre, yön]
const MARTI_YOL = [
  [14, -44, 24, 9, 6.0, 0.0, 1],
  [46, -28, 16, 14, 5.2, 1.3, -1],
  [-12, -72, 30, 21, 6.5, 2.6, 1],
  [66, -84, 22, 8, 5.6, 4.0, -1],
  [30, -112, 34, 27, 6.8, 5.1, 1],
  [88, -40, 15, 12, 5.0, 0.7, -1],
];

export class Martilar {
  constructor() {
    const geo = martiGeo();
    this.aci = new THREE.InstancedBufferAttribute(new Float32Array(MARTI_YOL.length), 1);
    this.aci.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAci', this.aci);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aKanat;\nattribute float aAci;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += aKanat * aAci + max(aKanat - 0.36, 0.0) * aAci * 0.7;');
    };
    mat.customProgramCacheKey = () => 'kiyiMarti';
    this.mesh = new THREE.InstancedMesh(geo, mat, MARTI_YOL.length);
    this.mesh.name = 'kiyiMartilar';
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ucgen = MARTI_YOL.length * 19;
  }

  guncelle(t) {
    const n = this.mesh.count;
    for (let i = 0; i < n; i++) {
      const [cx, cz, R, y, v, f, yon] = MARTI_YOL[i];
      const th = f + (yon * v * t) / R;
      const s = Math.sin(th);
      const c = Math.cos(th);
      _p.set(cx + R * c, y + 1.4 * Math.sin(th * 0.5 + f), cz + R * s);
      // Teğet yön (z ileri) ve dönüşün içine yatış
      const vx = -s * yon;
      const vz = c * yon;
      _e.set(0.04 * Math.cos(th * 0.5 + f), Math.atan2(vx, vz), -0.28 * yon);
      _q.setFromEuler(_e);
      this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
      // Süzülme ağırlıklı uçuş: arada kısa kanat çırpma dönemleri
      const cirp = yumusak(0.25, 0.7, 0.5 + 0.5 * Math.sin(t * 0.33 + f * 2.1));
      this.aci.array[i] = cirp * 0.3 * Math.sin(t * 7.2 + f * 3) + (1 - cirp) * 0.04;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.aci.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- tekneler

function tekneGeo() {
  // Tekne: kıç aynalı, sivri baş; borda beyaz, altı petrol mavisi, karina koyu; ahşap güverte, küçük kamara, direk
  const ist = [[-3.4, 1.0, 0.75, -0.3, 0.62], [-2.0, 1.18, 0.72, -0.45, 0.55], [0, 1.24, 0.72, -0.5, 0.45], [1.8, 1.0, 0.8, -0.45, 0.26], [3.0, 0.52, 0.95, -0.25, 0.08], [3.65, 0.02, 1.08, 0.2, 0.0]];
  const v = [];
  const c = [];
  const BEYAZ = [0.92, 0.9, 0.86];
  const MAVI = new THREE.Color(KIYI_RENK.petrol).toArray();
  const KARINA = [0.3, 0.14, 0.11];
  const AHSAP = [0.55, 0.42, 0.29];
  const quad = (a, b, cc, d, ca, cb, ccc, cd) => {
    v.push(...a, ...b, ...cc, ...b, ...d, ...cc);
    c.push(...ca, ...cb, ...ccc, ...cb, ...cd, ...ccc);
  };
  for (let i = 0; i < ist.length - 1; i++) {
    const [z0, w0, h0, k0, b0] = ist[i];
    const [z1, w1, h1, k1, b1] = ist[i + 1];
    for (const s of [1, -1]) {
      const g0 = [s * w0, h0, z0];
      const g1 = [s * w1, h1, z1];
      const s0 = [s * w0 * 0.92, 0.05, z0];
      const s1 = [s * w1 * 0.92, 0.05, z1];
      const a0 = [s * b0, k0 * 0.6, z0];
      const a1 = [s * b1, k1 * 0.6, z1];
      const o0 = [0, k0, z0];
      const o1 = [0, k1, z1];
      quad(g0, g1, s0, s1, BEYAZ, BEYAZ, MAVI, MAVI);
      quad(s0, s1, a0, a1, MAVI, MAVI, KARINA, KARINA);
      quad(a0, a1, o0, o1, KARINA, KARINA, KARINA, KARINA);
    }
    // Güverte (küpeştenin biraz altında)
    quad([-w0 * 0.94, h0 - 0.12, z0], [-w1 * 0.94, h1 - 0.12, z1], [w0 * 0.94, h0 - 0.12, z0], [w1 * 0.94, h1 - 0.12, z1], AHSAP, AHSAP, AHSAP, AHSAP);
  }
  // Kıç aynası
  const [z0, w0, h0, k0, b0] = ist[0];
  quad([-w0, h0, z0], [w0, h0, z0], [-b0, k0 * 0.6, z0], [b0, k0 * 0.6, z0], BEYAZ, BEYAZ, MAVI, MAVI);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const parca = [{ geo: g }];
  parca.push(kutu(1.6, 1.25, 1.5, 0, 1.25, -0.9, '#EEEAE2'));
  parca.push(kutu(1.64, 0.34, 1.54, 0, 1.55, -0.9, '#2A3238'));
  parca.push(kutu(1.85, 0.08, 1.75, 0, 1.92, -0.9, KIYI_RENK.petrol));
  parca.push(kutu(0.08, 3.4, 0.08, 0, 2.4, 1.0, '#D8D2C6'));
  parca.push({ geo: new THREE.BoxGeometry(0.05, 0.05, 1.7), matris: matris(0, 1.6, 0.2, 0, 0, 0), renk: '#D8D2C6' });
  parca.push({ geo: new THREE.TorusGeometry(0.22, 0.06, 4, 10), matris: matris(0.82, 1.15, -0.9, 0, Math.PI / 2, 0), renk: '#FF6B24' });
  // Kıçta küçük kasa ve ağ yığını
  parca.push(kutu(0.9, 0.3, 0.6, 0.2, 0.75, -2.7, '#6E5A45'));
  return birlestir(parca);
}

// [x, z, yön (radyan), evre]; ilki dolaşır (elips: merkez, yarıçaplar)
const TEKNE = [
  [78, -70, 0, 0.3],
  [112, -128, 2.2, 1.7],
  [50, -40, -0.9, 3.1],
  [-72, -96, 0.6, 4.4],
];
const DOLASMA = { cx: 78, cz: -72, rx: 34, rz: 50, hiz: 0.7 };

export class Tekneler {
  constructor() {
    // Çift yüz: aynalanmış borda parçalarının sarım yönü farklı (küçük ağ, maliyeti önemsiz)
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
    this.mesh = new THREE.InstancedMesh(tekneGeo(), mat, TEKNE.length);
    this.mesh.name = 'kiyiTekneler';
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ucgen = TEKNE.length * (this.mesh.geometry.index.count / 3);
  }

  guncelle(t) {
    const n = this.mesh.count;
    for (let i = 0; i < n; i++) {
      let [x, z, yon] = TEKNE[i];
      const f = TEKNE[i][3];
      if (i === 0) {
        const D = DOLASMA;
        const w = D.hiz / ((D.rx + D.rz) / 2);
        const th = t * w + f;
        x = D.cx + D.rx * Math.cos(th);
        z = D.cz + D.rz * Math.sin(th);
        yon = Math.atan2(-D.rx * Math.sin(th), D.rz * Math.cos(th));
      }
      _p.set(x, DY + 0.02 + 0.07 * Math.sin(t * 1.1 + f), z);
      _e.set(0.02 * Math.sin(t * 0.7 + f * 1.7), yon, 0.04 * Math.sin(t * 0.9 + f));
      _q.setFromEuler(_e);
      this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- fener huzmesi

const _yon = new THREE.Vector3();
/** Fenerin dönen iki soluk huzmesi ve parıltısı: 30 sn'de bir tur, iki huzme → 15 sn'de bir parlama (gerçek fener) */
export class FenerHuzmesi {
  constructor(merkez) {
    this.merkez = merkez;
    const uzun = 75;
    const parca = [];
    for (const s of [1, -1]) {
      const g = new THREE.ConeGeometry(3.2, uzun, 10, 1, true);
      g.translate(0, -uzun / 2, 0);
      g.rotateZ((s * Math.PI) / 2);
      g.rotateZ(s * 0.03); // hafifçe aşağı
      const p = g.attributes.position;
      const r = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const d = Math.min(1, Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) / uzun);
        const k = Math.pow(1 - d, 1.6);
        r[i * 3] = 1.0 * k;
        r[i * 3 + 1] = 0.9 * k;
        r[i * 3 + 2] = 0.72 * k;
      }
      g.setAttribute('color', new THREE.BufferAttribute(r, 3));
      parca.push({ geo: g });
    }
    this.huzme = new THREE.Mesh(birlestir(parca), new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, fog: false,
    }));
    this.huzme.name = 'kiyiFenerHuzme';
    this.huzme.position.copy(merkez);
    this.huzme.renderOrder = 2;
    // Parıltı: kameraya dönük disk, merkezi sıcak beyaz, kenarı siyah (toplamalı karışımda görünmez)
    const disk = new THREE.CircleGeometry(1, 20);
    const p = disk.attributes.position;
    const r = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = Math.pow(Math.max(0, 1 - Math.hypot(p.getX(i), p.getY(i))), 2);
      r[i * 3] = k;
      r[i * 3 + 1] = 0.92 * k;
      r[i * 3 + 2] = 0.76 * k;
    }
    disk.setAttribute('color', new THREE.BufferAttribute(r, 3));
    this.parilti = new THREE.Mesh(disk, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    this.parilti.name = 'kiyiFenerParilti';
    this.parilti.position.copy(merkez);
    this.parilti.scale.setScalar(4.2);
    this.parilti.renderOrder = 2;
    this.ucgen = this.huzme.geometry.index.count / 3 + 20;
  }

  guncelle(t, hareketAzalt, kamera) {
    const a = hareketAzalt ? 0.9 : (t * Math.PI * 2) / 30;
    this.huzme.rotation.y = a;
    if (kamera) {
      this.parilti.quaternion.copy(kamera.quaternion);
      // Huzme kameraya dönünce kısa parlama
      _yon.copy(kamera.position).sub(this.merkez);
      _yon.y = 0;
      _yon.normalize();
      const d = Math.abs(Math.cos(a) * _yon.x - Math.sin(a) * _yon.z);
      const parla = hareketAzalt ? 0 : yumusak(0.94, 1, d);
      this.parilti.material.opacity = 0.32 + 0.6 * parla;
    }
  }
}
