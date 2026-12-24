// Sporcu iskeleti: 25 kemik (PROMPT-05: her elde parmak ve başparmak kemiği), hiyerarşi, dinlenme duruşu ve poz aktarımı.
// Model uzayı: +x ileri, +y yukarı, +z sağ. Dinlenme duruşunda bütün kemiklerin dönüşü birimdir;
// animasyon her kemiğin model uzayındaki konumunu (P) ve dönüşünü (Q) yazar, uygula() bunları
// ebeveyne göre yerel değerlere çevirip THREE.Bone nesnelerine aktarır.
import * as THREE from 'three';

export const KEMIK = {
  kalca: 0, bel: 1, gogus: 2, boyun: 3, bas: 4,
  kurekL: 5, kolL: 6, onkolL: 7, elL: 8,
  kurekR: 9, kolR: 10, onkolR: 11, elR: 12,
  uylukL: 13, baldirL: 14, ayakL: 15, parmakL: 16,
  uylukR: 17, baldirR: 18, ayakR: 19, parmakR: 20,
  elParmakL: 21, basParmakL: 22, elParmakR: 23, basParmakR: 24,
};
export const KEMIK_SAYISI = 25;
export const KEMIK_ADLARI = Object.keys(KEMIK);
export const EBEVEYN = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 15, 0, 17, 18, 19, 8, 8, 12, 12];

/** Yan dizinleri: 0 sol (−z), 1 sağ (+z) */
export const YAN = [-1, 1];
export const KOL = [
  { kurek: KEMIK.kurekL, kol: KEMIK.kolL, onkol: KEMIK.onkolL, el: KEMIK.elL, parmak: KEMIK.elParmakL, basParmak: KEMIK.basParmakL },
  { kurek: KEMIK.kurekR, kol: KEMIK.kolR, onkol: KEMIK.onkolR, el: KEMIK.elR, parmak: KEMIK.elParmakR, basParmak: KEMIK.basParmakR },
];
export const BACAK = [
  { uyluk: KEMIK.uylukL, baldir: KEMIK.baldirL, ayak: KEMIK.ayakL, parmak: KEMIK.parmakL },
  { uyluk: KEMIK.uylukR, baldir: KEMIK.baldirR, ayak: KEMIK.ayakR, parmak: KEMIK.parmakR },
];

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** Dinlenme duruşundaki el çerçevesi: parmak yönü F, avuç normali N (bacağa bakar), başparmak T */
export function elDinlenmeCercevesi(kolYon, i) {
  const s = YAN[i];
  const F = kolYon.clone().normalize();
  const N = v3(0, 0, -s).addScaledVector(F, s * F.z).normalize();
  const T = new THREE.Vector3().crossVectors(F, N).multiplyScalar(s).normalize();
  return { F, N, T };
}

/** El ölçüleri (boy oranı): parmak boğumu ve başparmak kökünün bilekten uzaklığı (F, N, T ekseninde) */
export const ELP = Object.freeze({ parmakF: 0.052, parmakN: 0.002, basF: 0.012, basN: 0.006, basT: 0.017 });

/** Ölçülerden dinlenme duruşu: eklem konumları ve uzuv yönleri */
export function dinlenmeDurusu(O) {
  const H = O.H;
  const p = new Array(KEMIK_SAYISI);
  p[KEMIK.kalca] = v3(0, O.kalcaY, 0);
  p[KEMIK.bel] = v3(-0.004 * H, O.belY, 0);
  p[KEMIK.gogus] = v3(-0.006 * H, O.gogusY, 0);
  p[KEMIK.boyun] = v3(-0.01 * H, O.boyunY, 0);
  p[KEMIK.bas] = v3(-0.004 * H, O.basY, 0);
  const kolYon = [];
  const elYon = [];
  for (let i = 0; i < 2; i++) {
    const s = YAN[i];
    const k = KOL[i];
    p[k.kurek] = v3(-0.002 * H, O.kurekY, s * 0.022 * H);
    p[k.kol] = v3(-0.012 * H, O.omuzY, s * O.omuzYari);
    const d = v3(0, -Math.cos(O.kolAci), s * Math.sin(O.kolAci));
    kolYon.push(d);
    p[k.onkol] = p[k.kol].clone().addScaledVector(d, O.pazu);
    p[k.el] = p[k.onkol].clone().addScaledVector(d, O.onkol);
    elYon.push(d.clone());
    // Parmak boğumu ve başparmak kökü: el geometrisindeki yerlerle aynı (insanGeometri.elEkle)
    const c = elDinlenmeCercevesi(d, i);
    p[k.parmak] = p[k.el].clone().addScaledVector(c.F, ELP.parmakF * H).addScaledVector(c.N, ELP.parmakN * H);
    p[k.basParmak] = p[k.el].clone().addScaledVector(c.F, ELP.basF * H).addScaledVector(c.N, ELP.basN * H)
      .addScaledVector(c.T, ELP.basT * H);
    const b = BACAK[i];
    p[b.uyluk] = v3(0, O.kalcaEklemY, s * O.kalcaYari);
    p[b.baldir] = v3(0, O.kalcaEklemY - O.uyluk, s * O.kalcaYari);
    p[b.ayak] = v3(0, O.ayakY, s * O.kalcaYari);
    p[b.parmak] = v3(O.tabanX, 0.018 * H, s * O.kalcaYari);
  }
  return { p, kolYon, elYon };
}

// ------------------------------------------------------------------ matematik

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();

/** v'nin n'ye dik bileşeni (normalize). Dik bileşen yoksa yedek kullanılır. */
export function dikBilesen(v, n, hedef, yedek) {
  hedef.copy(v).addScaledVector(n, -v.dot(n));
  if (hedef.lengthSq() < 1e-10) {
    hedef.copy(yedek).addScaledVector(n, -yedek.dot(n));
    if (hedef.lengthSq() < 1e-10) {
      // Yedek de paralelse n'ye dik herhangi bir eksen
      hedef.set(-n.y, n.x, 0);
      if (hedef.lengthSq() < 1e-10) hedef.set(0, -n.z, n.y);
    }
  }
  return hedef.normalize();
}

const YEDEK_UST = new THREE.Vector3(1, 0, 0);
const _x0 = new THREE.Vector3();
const _y0 = new THREE.Vector3();
const _z0 = new THREE.Vector3();
const _x1 = new THREE.Vector3();
const _y1 = new THREE.Vector3();
const _z1 = new THREE.Vector3();

/**
 * İki eksenli hizalama: (yon0, ust0) çiftini (yon, ust) çiftine taşıyan dönüş.
 * ust değerleri yöne dik olacak biçimde düzeltilir.
 */
export function bazDonusu(yon0, ust0, yon, ust, q) {
  _x0.copy(yon0).normalize();
  dikBilesen(ust0, _x0, _y0, YEDEK_UST);
  _z0.crossVectors(_x0, _y0);
  _m1.makeBasis(_x0, _y0, _z0);
  _x1.copy(yon).normalize();
  dikBilesen(ust, _x1, _y1, YEDEK_UST);
  _z1.crossVectors(_x1, _y1);
  _m2.makeBasis(_x1, _y1, _z1);
  _m2.multiply(_m1.transpose());
  return q.setFromRotationMatrix(_m2);
}

/**
 * İki kemikli ters kinematik. A kök, T hedef, l1 ve l2 kemik boyları, kutup eklemin çıkıntı yönü.
 * Eklem (B) ve uç (C) noktalarını yazar; ulaşılamayan hedefte uzuv düz uzanır.
 */
export function ikiKemik(A, T, l1, l2, kutup, B, C) {
  const d = _a.subVectors(T, A);
  let uz = d.length();
  if (uz < 1e-5) {
    d.set(0, -1, 0);
    uz = 1e-5;
  }
  const n = d.divideScalar(uz);
  const enAz = Math.abs(l1 - l2) + 1e-3;
  const enCok = l1 + l2 - 1e-4;
  const dist = Math.min(enCok, Math.max(enAz, uz));
  const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const p = _b.copy(kutup).addScaledVector(n, -kutup.dot(n));
  if (p.lengthSq() < 1e-8) p.set(1, 0, 0).addScaledVector(n, -n.x);
  p.normalize();
  B.copy(A).addScaledVector(n, l1 * cosA).addScaledVector(p, l1 * sinA);
  C.copy(T).sub(B).normalize().multiplyScalar(l2).add(B);
  return p;
}

// ------------------------------------------------------------------ iskelet

export class Iskelet {
  /** @param {object} O olcuHesapla çıktısı */
  constructor(O) {
    this.O = O;
    const d = dinlenmeDurusu(O);
    this.dinlenme = d.p;
    this.kolYon = d.kolYon;
    this.P = d.p.map((v) => v.clone());
    this.Q = d.p.map(() => new THREE.Quaternion());
    this.kemikler = d.p.map((v, i) => {
      const b = new THREE.Bone();
      b.name = KEMIK_ADLARI[i];
      return b;
    });
    for (let i = 0; i < KEMIK_SAYISI; i++) {
      const e = EBEVEYN[i];
      const b = this.kemikler[i];
      if (e < 0) b.position.copy(d.p[i]);
      else {
        b.position.subVectors(d.p[i], d.p[e]);
        this.kemikler[e].add(b);
      }
    }
    this.kok = this.kemikler[0];
    this._qe = new THREE.Quaternion();
    this._v = new THREE.Vector3();
  }

  /** Kemik iskeleti (Skeleton) yalnızca kök bir sahne nesnesine eklendikten sonra kurulmalı */
  skeletonKur() {
    this.kok.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.kemikler);
    return this.skeleton;
  }

  /** Dinlenme duruşuna döner */
  sifirla() {
    for (let i = 0; i < KEMIK_SAYISI; i++) {
      this.P[i].copy(this.dinlenme[i]);
      this.Q[i].identity();
    }
    this.uygula();
  }

  /** Model uzayındaki P ve Q değerlerini yerel kemik dönüşümlerine çevirir */
  uygula() {
    const P = this.P;
    const Q = this.Q;
    for (let i = 0; i < KEMIK_SAYISI; i++) {
      const b = this.kemikler[i];
      const e = EBEVEYN[i];
      if (e < 0) {
        b.position.copy(P[i]);
        b.quaternion.copy(Q[i]);
      } else {
        const qe = this._qe.copy(Q[e]).invert();
        b.quaternion.copy(qe).multiply(Q[i]);
        b.position.subVectors(P[i], P[e]).applyQuaternion(qe);
      }
    }
  }

  /** Ebeveynin dönüşüyle dinlenme ofsetini taşıyarak konum yazar (ileri kinematik) */
  ileri(i) {
    const e = EBEVEYN[i];
    this.P[i].subVectors(this.dinlenme[i], this.dinlenme[e]).applyQuaternion(this.Q[e]).add(this.P[e]);
    return this.P[i];
  }
}
