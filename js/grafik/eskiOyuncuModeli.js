// ESKİ MODEL (yalnızca ?debug=players karşılaştırması için tutulur; oyunda kullanılmaz).
// Yüz detayı olmayan, stilize ve özgün sporcu modeli.
// Gövde ölçüleri pozisyona (GOVDE), forma deseni takıma göre değişir.
// Bacaklar ve kollar iki kemikli ters kinematikle sürülür: ayaklar yere basar,
// dizler bükülür, top sürerken top el ile zemin arasında gidip gelir.
import * as THREE from 'three';
import { GOVDE } from '../veri/kadro.js';
import { ZAMANLAMA } from '../oyun/sut.js';
import { SAHA } from '../oyun/saha.js';
import { formaDokusu, RENK } from './dokular.js';

const ASAGI = new THREE.Vector3(0, -1, 0);
const YUKARI = new THREE.Vector3(0, 1, 0);
const TEN = '#A9784F';
const AYAK_Y = 0.085;

function mat(renk, ek = {}) {
  return new THREE.MeshStandardMaterial({ color: renk, roughness: 0.7, metalness: 0, ...ek });
}

/** Paylaşılan geometri ve malzemeler (aynı pozisyondaki iki oyuncu aynı geometriyi kullanır) */
export class EskiModelOrtak {
  constructor() {
    this.geo = new Map();
    this.ten = mat(TEN, { roughness: 0.6 });
    this.formalar = new Map();
    this.takim = {
      acik: { sort: mat('#F1E2BE'), ayakkabi: mat(RENK.turkuaz, { roughness: 0.5 }), kenar: mat(RENK.lacivert) },
      koyu: { sort: mat('#0F2440'), ayakkabi: mat(RENK.turuncu, { roughness: 0.5 }), kenar: mat(RENK.turuncu) },
    };
  }

  _al(anahtar, uret) {
    if (!this.geo.has(anahtar)) this.geo.set(anahtar, uret());
    return this.geo.get(anahtar);
  }

  /** Ucu orijinde, −y yönünde uzanan kapsül */
  kapsul(r, l) {
    return this._al(`k${r.toFixed(3)}-${l.toFixed(3)}`, () => {
      const g = new THREE.CapsuleGeometry(r, l, 4, 10);
      g.translate(0, -l / 2, 0);
      return g;
    });
  }

  kure(r) {
    return this._al(`s${r.toFixed(3)}`, () => new THREE.SphereGeometry(r, 14, 10));
  }

  forma(poz, takim) {
    const k = `${poz}-${takim}`;
    if (!this.formalar.has(k)) {
      this.formalar.set(k, new THREE.MeshStandardMaterial({ map: formaDokusu(poz, takim), roughness: 0.75 }));
    }
    return this.formalar.get(k);
  }

  govde(poz, olcu) {
    return this._al(`g-${poz}`, () => {
      const { govdeBoy: T, omuzYari: sw, k } = olcu;
      const profil = [
        [0.15 * k, 0], [0.148 * k, 0.14], [0.142 * k, 0.28], [0.15 * k, 0.42],
        [0.17 * k + (sw - 0.2) * 0.4, 0.56], [sw * 0.78, 0.7], [sw * 0.9, 0.84], [sw * 0.6, 1],
      ].map(([r, y]) => new THREE.Vector2(r, y * T));
      const g = new THREE.LatheGeometry(profil, 20);
      g.scale(0.64, 1, 1);
      return g;
    });
  }

  sort(poz, olcu) {
    return this._al(`sort-${poz}`, () => {
      const g = new THREE.CylinderGeometry(0.165 * olcu.k, 0.215 * olcu.k, 0.34, 16);
      g.translate(0, -0.12, 0);
      g.scale(0.82, 1, 1);
      return g;
    });
  }

  ayakkabi() {
    return this._al('ayakkabi', () => {
      const g = new THREE.CapsuleGeometry(0.052, 0.17, 3, 8);
      g.rotateZ(Math.PI / 2);
      g.scale(1, 0.85, 1.05);
      g.translate(0.045, -0.03, 0);
      return g;
    });
  }
}

function olcuHesapla(poz) {
  const g = GOVDE[poz];
  const b = g.boy;
  const uyluk = 0.245 * b;
  const baldir = 0.235 * b;
  return {
    b,
    k: g.kalinlik,
    uyluk,
    baldir,
    kalcaY: AYAK_Y + uyluk + baldir,
    govdeBoy: 0.3 * b,
    basR: 0.062 * b,
    boyun: 0.04 * b,
    omuzYari: g.omuz * 0.47,
    kalcaYari: 0.1 * g.kalinlik * (b / 2),
    pazu: 0.185 * b * g.kol,
    onkol: 0.165 * b * g.kol,
    uylukR: 0.085 * g.kalinlik,
    baldirR: 0.06 * g.kalinlik,
    pazuR: 0.05 * g.kalinlik,
    onkolR: 0.042 * g.kalinlik,
    elR: 0.048,
  };
}

const gecici = {
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
  c: new THREE.Vector3(),
  d: new THREE.Vector3(),
  p: new THREE.Vector3(),
  q: new THREE.Quaternion(),
};

/**
 * İki kemikli ters kinematik. A kök, T hedef, l1 ve l2 kemik boyları, kutup eklemin bükülme yönü.
 * Eklem (B) ve uç (C) noktalarını yazar.
 */
function ikiKemik(A, T, l1, l2, kutup, B, C) {
  const d = gecici.a.subVectors(T, A);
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
  const p = gecici.b.copy(kutup).addScaledVector(n, -kutup.dot(n));
  if (p.lengthSq() < 1e-8) p.set(1, 0, 0);
  p.normalize();
  B.copy(A).addScaledVector(n, l1 * cosA).addScaledVector(p, l1 * sinA);
  C.copy(T).sub(B).normalize().multiplyScalar(l2).add(B);
}

function uzuvYerlestir(mesh, A, B) {
  mesh.position.copy(A);
  const d = gecici.c.subVectors(B, A);
  const l = d.length();
  if (l > 1e-6) mesh.quaternion.setFromUnitVectors(ASAGI, d.divideScalar(l));
}

const yumusat = (hiz, dt) => 1 - Math.exp(-hiz * dt);
const sinirla = (v, a, b) => (v < a ? a : v > b ? b : v);

export class EskiOyuncuModeli {
  /**
   * @param {string} poz
   * @param {'acik'|'koyu'} takimStili
   * @param {ModelOrtak} ortak
   */
  constructor(poz, takimStili, ortak) {
    this.poz = poz;
    this.olcu = olcuHesapla(poz);
    const O = this.olcu;
    const st = ortak.takim[takimStili];
    this.kok = new THREE.Group();
    const m = (geo, malz) => {
      const mesh = new THREE.Mesh(geo, malz);
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      this.kok.add(mesh);
      return mesh;
    };
    this.govde = m(ortak.govde(poz, O), ortak.forma(poz, takimStili));
    this.sort = m(ortak.sort(poz, O), st.sort);
    this.boyun = m(ortak.kapsul(0.052 * O.k, O.boyun), ortak.ten);
    this.bas = m(ortak.kure(O.basR), ortak.ten);
    this.bas.scale.set(0.92, 1.12, 0.86);
    this.uyluk = [m(ortak.kapsul(O.uylukR, O.uyluk), ortak.ten), m(ortak.kapsul(O.uylukR, O.uyluk), ortak.ten)];
    this.baldir = [m(ortak.kapsul(O.baldirR, O.baldir), ortak.ten), m(ortak.kapsul(O.baldirR, O.baldir), ortak.ten)];
    this.ayak = [m(ortak.ayakkabi(), st.ayakkabi), m(ortak.ayakkabi(), st.ayakkabi)];
    this.pazu = [m(ortak.kapsul(O.pazuR, O.pazu), ortak.ten), m(ortak.kapsul(O.pazuR, O.pazu), ortak.ten)];
    this.onkol = [m(ortak.kapsul(O.onkolR, O.onkol), ortak.ten), m(ortak.kapsul(O.onkolR, O.onkol), ortak.ten)];
    this.el = [m(ortak.kure(O.elR), ortak.ten), m(ortak.kure(O.elR), ortak.ten)];
    // Bileklikler takım rengi (kol ağzı gibi küçük bir vurgu)
    this.bileklik = [m(ortak.kapsul(O.onkolR + 0.008, 0.05), st.kenar), m(ortak.kapsul(O.onkolR + 0.008, 0.05), st.kenar)];

    // Durum
    this.kalca = new THREE.Vector3(0, O.kalcaY, 0);
    this.cokme = 0.04;
    this.egim = 0.06;
    this.eller = [new THREE.Vector3(0.1, O.kalcaY, -0.3), new THREE.Vector3(0.1, O.kalcaY, 0.3)];
    this.topYerel = new THREE.Vector3(0.3, 1, 0.25);
    this.topDunya = new THREE.Vector3();
    this.topVar = false;
    this.oncekiY = 0;
    this.inis = 0;
    this.t = Math.random() * 10;
    this._eklem = [new THREE.Vector3(), new THREE.Vector3()];
    this._uc = [new THREE.Vector3(), new THREE.Vector3()];
  }

  golgeAc(acik) {
    this.kok.traverse((o) => {
      if (o.isMesh) o.castShadow = acik;
    });
  }

  /**
   * @param {number} dt
   * @param {object} o Simülasyon oyuncusu
   * @param {object} c Bağlam: { mac, alfa, hareketAzalt }
   */
  guncelle(dt, o, c) {
    const O = this.olcu;
    const mac = c.mac;
    const top = mac.top;
    this.t += dt;
    const x = o.onX + (o.x - o.onX) * c.alfa;
    const z = o.onZ + (o.z - o.onZ) * c.alfa;
    this.kok.position.set(x, o.y, z);
    this.kok.rotation.y = -o.yon;

    const cs = Math.cos(o.yon);
    const sn = Math.sin(o.yon);
    const v = Math.hypot(o.vx, o.vz);
    const lvx = o.vx * cs + o.vz * sn;
    const lvz = -o.vx * sn + o.vz * cs;
    const w = sinirla(v / 1.1, 0, 1);
    const kosu = sinirla((v - 3.2) / 2, 0, 1);
    const yonX = v > 0.05 ? lvx / v : 1;
    const yonZ = v > 0.05 ? lvz / v : 0;
    const C = 1.0 + 0.36 * v;
    const faz = ((o.adim / C) % 1 + 1) % 1;

    const e = o.eylem;
    const sut = e && e.tur === 'sut' ? e : null;
    const Z = sut ? ZAMANLAMA[sut.sutTuru] : null;
    const havada = o.y > 0.02;
    if (this.oncekiY > 0.05 && !havada) this.inis = 0.22;
    this.oncekiY = o.y;
    if (this.inis > 0) this.inis = Math.max(0, this.inis - dt);

    const sahip = top.sahip === o;
    const hucumda = mac.hucumTakimi === o.takim;
    const adam = o.bakis && o.bakis.takim !== undefined && o.bakis.takim !== o.takim ? o.bakis : null;
    const savunma = !hucumda && adam && Math.hypot(adam.x - o.x, adam.z - o.z) < 2.6 && mac.durum === 'oyun';
    const tutuyor = sahip && (o.inbound || mac.durum !== 'oyun' || (e && (e.tur === 'yakala' || (e.tur === 'pas' && e.t < 0.12))));
    const kutlama = o.kutlama > 0 && !havada;

    // --- Gövde yüksekliği ve eğim
    let cokme = 0.04 + 0.05 * w;
    let egim = 0.05 + 0.1 * kosu;
    if (savunma && !havada) {
      cokme += 0.15;
      egim += 0.2;
    }
    if (sahip && !sut && !tutuyor) {
      cokme += 0.05;
      egim += 0.08;
    }
    if (tutuyor) cokme += 0.06;
    if (sut && !sut.zipladi) {
      const k = sinirla(sut.t / Z.toplanma, 0, 1);
      cokme += 0.06 + 0.1 * k;
      egim += 0.06;
    }
    if (this.inis > 0) cokme += 0.16 * (this.inis / 0.22);
    this.cokme += (cokme - this.cokme) * yumusat(12, dt);
    this.egim += (egim - this.egim) * yumusat(10, dt);
    const sallanma = c.hareketAzalt ? 0 : 0.008 * Math.sin(this.t * 2.1) * (1 - w);
    const zipla = 0.028 * w * Math.abs(Math.sin(2 * Math.PI * faz));
    this.kalca.set(-0.02 + sallanma, O.kalcaY - 0.02 - this.cokme - zipla, 0);

    // --- Ayaklar: yürüme döngüsü (basan ayak dünyada sabit kalır)
    const ayaklar = [new THREE.Vector3(), new THREE.Vector3()];
    const genis = savunma ? 0.3 : 0.06 + O.kalcaYari;
    const kaldir = (0.07 + 0.05 * kosu) * w;
    for (let i = 0; i < 2; i++) {
      const yan = i === 0 ? -1 : 1;
      const p = (faz + i * 0.5) % 1;
      let d;
      let h = 0;
      if (p < 0.5) {
        d = C / 4 - (p / 0.5) * (C / 2);
      } else {
        const q = (p - 0.5) / 0.5;
        d = -C / 4 + q * (C / 2);
        h = kaldir * Math.sin(Math.PI * q);
      }
      ayaklar[i].set(0.02 + yonX * d * w, AYAK_Y + h, yan * genis + yonZ * d * w);
      if (savunma && i === 0) ayaklar[i].x += 0.12;
    }
    if (havada) {
      const turnike = sut && sut.sutTuru === 'turnike';
      ayaklar[0].set(turnike ? 0.24 : -0.02, turnike ? this.kalca.y - 0.42 : AYAK_Y + 0.1, -O.kalcaYari - 0.03);
      ayaklar[1].set(-0.1, AYAK_Y + 0.05, O.kalcaYari + 0.03);
    }

    // --- Gövde
    const govdeYon = gecici.d.set(Math.sin(this.egim), Math.cos(this.egim), 0);
    this.govde.position.copy(this.kalca);
    this.govde.quaternion.setFromUnitVectors(YUKARI, govdeYon);
    this.sort.position.copy(this.kalca);
    this.sort.quaternion.copy(this.govde.quaternion);
    const omuzMerkez = new THREE.Vector3().copy(this.kalca).addScaledVector(govdeYon, O.govdeBoy * 0.93);
    const boyunTaban = new THREE.Vector3().copy(this.kalca).addScaledVector(govdeYon, O.govdeBoy);
    this.boyun.position.copy(boyunTaban).addScaledVector(govdeYon, O.boyun + 0.03);
    this.boyun.quaternion.copy(this.govde.quaternion);
    this.bas.position.copy(boyunTaban).addScaledVector(govdeYon, O.boyun + O.basR * 1.05);
    this.bas.quaternion.copy(this.govde.quaternion);
    const omuzlar = [
      new THREE.Vector3(0, 0, -O.omuzYari).applyQuaternion(this.govde.quaternion).add(omuzMerkez),
      new THREE.Vector3(0, 0, O.omuzYari).applyQuaternion(this.govde.quaternion).add(omuzMerkez),
    ];

    // --- Eller ve top
    const kolBoy = O.pazu + O.onkol;
    const hedefEl = [new THREE.Vector3(), new THREE.Vector3()];
    let topHedef = null;
    const belY = this.kalca.y + 0.02;
    if (sahip && sut) {
      // Şut hazırlığı: top göğüsten alnın üstüne çıkar (bırakma noktası maçtaki el noktasıyla aynı)
      const kHaz = sinirla(sut.t / (Z.toplanma + 0.24), 0, 1);
      const yumus = kHaz * kHaz * (3 - 2 * kHaz);
      const bas = gecici.p.set(0.3, belY + 0.36, 0.04);
      let son;
      if (sut.sutTuru === 'sut') son = new THREE.Vector3(0.18, O.b + 0.36, 0);
      else if (sut.sutTuru === 'turnike') son = new THREE.Vector3(0.32, O.b + 0.42, 0.08);
      else son = new THREE.Vector3(0.38, O.b + 0.5, 0);
      topHedef = new THREE.Vector3().lerpVectors(bas, son, yumus);
      hedefEl[1].copy(topHedef).add(gecici.a.set(-0.06, -0.08, 0.07));
      if (sut.sutTuru === 'turnike') hedefEl[0].set(0.15, O.b + 0.1, -O.omuzYari - 0.12);
      else hedefEl[0].copy(topHedef).add(gecici.a.set(-0.01, -0.01, -0.13));
    } else if (sut && sut.birakildi) {
      // Bırakış sonrası takip: bilek kırılır, kol uzanır
      if (sut.sutTuru === 'smac') {
        hedefEl[0].set(0.42, O.b + 0.42, -0.14);
        hedefEl[1].set(0.42, O.b + 0.42, 0.14);
      } else {
        hedefEl[1].set(0.34, O.b + 0.44, 0.08);
        hedefEl[0].set(0.2, O.b + 0.22, -0.18);
      }
    } else if (tutuyor) {
      const pasK = e && e.tur === 'pas' ? sinirla(e.t / 0.12, 0, 1) : 0;
      topHedef = new THREE.Vector3(0.32 + 0.25 * pasK, belY + 0.3 + 0.12 * pasK, 0.02);
      hedefEl[0].copy(topHedef).add(gecici.a.set(-0.04, 0, -0.13));
      hedefEl[1].copy(topHedef).add(gecici.a.set(-0.04, 0, 0.13));
    } else if (sahip) {
      // Top sürme: faz 0 elde, 0,5 zeminde
      const p = o.surmeFazi || 0;
      const cosp = Math.abs(Math.cos(Math.PI * p));
      const elY = belY - 0.04;
      const ileri = 0.36 + 0.12 * w;
      topHedef = new THREE.Vector3(ileri, SAHA.topR + (elY - SAHA.topR) * cosp, 0.27);
      const temas = Math.pow(cosp, 4);
      hedefEl[1].set(ileri - 0.02, elY + 0.1 + (topHedef.y + 0.12 - elY - 0.1) * temas, 0.27);
      hedefEl[0].set(0.32, omuzlar[0].y - 0.42, -O.omuzYari - 0.1);
    } else if (o.eylem && o.eylem.tur === 'blok' || (havada && !sut)) {
      hedefEl[0].set(0.14, O.b + 0.55, -0.2);
      hedefEl[1].set(0.14, O.b + 0.55, 0.2);
    } else if (kutlama && !c.hareketAzalt) {
      const pompa = 0.07 * Math.sin(this.t * 10);
      hedefEl[0].set(0.05, O.b + 0.12 + pompa, -0.3);
      hedefEl[1].set(0.05, O.b + 0.12 - pompa, 0.3);
    } else if (top.durum === 'pas' && top.pas && top.pas.alan === o) {
      hedefEl[0].set(0.36, 1.22, -0.13);
      hedefEl[1].set(0.36, 1.22, 0.13);
    } else if (savunma) {
      const sutVar = adam.eylem && adam.eylem.tur === 'sut';
      hedefEl[0].set(0.22, omuzlar[0].y - 0.36, -O.omuzYari - 0.4);
      hedefEl[1].set(0.22, omuzlar[1].y - 0.36, O.omuzYari + 0.4);
      if (sutVar) hedefEl[1].set(0.3, O.b + 0.45, 0.12);
    } else {
      const salla = 0.32 * w * Math.sin(2 * Math.PI * faz);
      const yukari = 0.2 * kosu;
      hedefEl[0].set(omuzlar[0].x + salla, omuzlar[0].y - kolBoy * 0.9 + yukari, omuzlar[0].z - 0.06);
      hedefEl[1].set(omuzlar[1].x - salla, omuzlar[1].y - kolBoy * 0.9 + yukari, omuzlar[1].z + 0.06);
    }
    const elHizi = sahip && !sut ? 30 : 16;
    for (let i = 0; i < 2; i++) this.eller[i].lerp(hedefEl[i], yumusat(elHizi, dt));
    if (topHedef) {
      if (!this.topVar) this.topYerel.copy(topHedef);
      // Top sürmede top doğrudan fazı izler; tutuşta yumuşak geçer
      if (sahip && !sut && !tutuyor) this.topYerel.copy(topHedef);
      else this.topYerel.lerp(topHedef, yumusat(22, dt));
      this.topVar = true;
    } else {
      this.topVar = false;
    }

    // --- Ters kinematik ve uzuvların yerleşimi
    for (let i = 0; i < 2; i++) {
      const yan = i === 0 ? -1 : 1;
      // Bacak
      const kalcaEklem = gecici.p.set(0, -0.06, yan * O.kalcaYari).applyQuaternion(this.govde.quaternion).add(this.kalca);
      const kalca = new THREE.Vector3().copy(kalcaEklem);
      ikiKemik(kalca, ayaklar[i], O.uyluk, O.baldir, gecici.d.set(1, 0, yan * 0.15), this._eklem[0], this._uc[0]);
      uzuvYerlestir(this.uyluk[i], kalca, this._eklem[0]);
      uzuvYerlestir(this.baldir[i], this._eklem[0], this._uc[0]);
      this.ayak[i].position.copy(this._uc[0]);
      this.ayak[i].rotation.set(0, 0, havada ? -0.35 : 0);
      // Kol
      const omuz = omuzlar[i];
      ikiKemik(omuz, this.eller[i], O.pazu, O.onkol, gecici.d.set(-0.55, -0.25, yan), this._eklem[1], this._uc[1]);
      uzuvYerlestir(this.pazu[i], omuz, this._eklem[1]);
      uzuvYerlestir(this.onkol[i], this._eklem[1], this._uc[1]);
      this.bileklik[i].position.copy(this._eklem[1]).lerp(this._uc[1], 0.72);
      this.bileklik[i].quaternion.copy(this.onkol[i].quaternion);
      this.el[i].position.copy(this._uc[1]);
    }

    if (this.topVar) {
      this.kok.updateMatrixWorld(true);
      this.topDunya.copy(this.topYerel).applyMatrix4(this.kok.matrixWorld);
    }
  }
}
