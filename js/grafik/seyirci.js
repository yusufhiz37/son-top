// Tribün seyircileri: düşük poligonlu ama tanınabilir oturan insanlar (baş, boyun, omuz, gövde,
// kollar, bacaklar). Koltuklar bloklara ayrılır; her blokta yakın (saç tipi başına) ve uzak (tek)
// ayrıntılı InstancedMesh'ler vardır, ekran dışındaki bloklar çizilmez. Alkış, ayağa kalkma, el kaldırma, baş hareketi ve basket sonrası sevinç köşe
// gölgelendiricisinde hesaplanır: her seyircinin kendi evresi, eşiği ve gecikmesi vardır,
// hareketler eşzamanlı değildir. Seyirciler gölge düşürmez. Sayı donanım kalitesine göre değişir.
import * as THREE from 'three';
import { SEYIRCI_RENKLERI } from './dokular.js';

// Parça kimlikleri (köşe özniteliği aParca)
const P = { kalca: 0, govde: 1, kol: 2, bas: 3, uyluk: 4, baldir: 5 };
// Renk bölgeleri (aBolge)
const B = { ten: 0, gomlek: 1, pantolon: 2, sac: 3, ayakkabi: 4 };
/** Saç tipleri: 0 kısa, 1 uzun, 2 topuz, 3 şapka, 4 saçsız */
const SAC_TIPI = 5;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const YUKARI = new THREE.Vector3(0, 1, 0);

/** Parçaları tek indeksli geometride birleştirir; her parçaya parça, bölge ve saç tipi yazılır */
function birlestir(parcalar) {
  const pos = [];
  const nor = [];
  const idx = [];
  const parca = [];
  const bolge = [];
  const sac = [];
  for (const { geo, matris, p, b, s = -1 } of parcalar) {
    const g = geo;
    g.applyMatrix4(matris);
    const taban = pos.length / 3;
    const gp = g.attributes.position;
    const gn = g.attributes.normal;
    for (let i = 0; i < gp.count; i++) {
      pos.push(gp.getX(i), gp.getY(i), gp.getZ(i));
      nor.push(gn.getX(i), gn.getY(i), gn.getZ(i));
      parca.push(p);
      bolge.push(b);
      sac.push(s);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(taban + g.index.getX(i));
    else for (let i = 0; i < gp.count; i++) idx.push(taban + i);
    g.dispose();
  }
  const sonuc = new THREE.BufferGeometry();
  sonuc.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sonuc.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  sonuc.setAttribute('aParca', new THREE.Float32BufferAttribute(parca, 1));
  sonuc.setAttribute('aBolge', new THREE.Float32BufferAttribute(bolge, 1));
  sonuc.setAttribute('aSacTip', new THREE.Float32BufferAttribute(sac, 1));
  sonuc.setIndex(idx);
  return sonuc;
}

/** İki nokta arasında silindir (uzuv) */
function uzuv(a, b, r0, r1, seg = 5) {
  const geo = new THREE.CylinderGeometry(r1, r0, 1, seg, 1, true);
  const yon = _v.copy(b).sub(a);
  const boy = yon.length();
  _q.setFromUnitVectors(YUKARI, yon.normalize());
  const merkez = a.clone().add(b).multiplyScalar(0.5);
  return { geo, matris: new THREE.Matrix4().compose(merkez, _q.clone(), new THREE.Vector3(1, boy, 1)) };
}

function kutu(w, h, d, x, y, z) {
  return { geo: new THREE.BoxGeometry(w, h, d), matris: new THREE.Matrix4().makeTranslation(x, y, z) };
}

function kure(r, x, y, z, sx = 1, sy = 1, sz = 1, w = 7, h = 5, th0 = 0, thL = Math.PI) {
  return {
    geo: new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, th0, thL),
    matris: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)),
  };
}

/**
 * Oturan insan (yerel: +x öne bakış, y yukarı, oturak yüzeyi y = 0).
 * Kalça (0; 0,1), omuz (−0,04; 0,58; ±0,21), boyun (−0,03; 0,62), diz (0,42; 0,1).
 */
export function seyirciGeometrisi(sacTipi = -1, uzak = false) {
  const l = [];
  // sacTipi verildiyse yalnızca o saç tipinin parçaları eklenir (her tipe ayrı, daha hafif geometri).
  // Uzak ayrıntıda tek bir saç kabuğu herkes içindir (saçsızlarda saç rengi ten rengidir), eller çıkarılır,
  // uzuvlar daha az kenarlıdır: ~170 üçgen (yakın ayrıntı 250–350).
  const ekle = (o, p, b, s) => {
    if (uzak) {
      if (s !== undefined && s !== 0) {
        o.geo.dispose();
        return;
      }
      l.push({ ...o, p, b, s: -1 });
      return;
    }
    if (sacTipi >= 0 && s !== undefined && s !== sacTipi) {
      o.geo.dispose();
      return;
    }
    l.push({ ...o, p, b, s });
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const kenar = (n) => (uzak ? Math.max(3, n - 2) : n);
  // Kalça ve gövde
  ekle(kutu(0.3, 0.16, 0.36, -0.02, 0.1, 0), P.kalca, B.pantolon);
  const govde = new THREE.CylinderGeometry(0.17, 0.15, 0.42, uzak ? 5 : 7);
  ekle({ geo: govde, matris: new THREE.Matrix4().compose(V(-0.04, 0.38, 0), new THREE.Quaternion(), V(0.72, 1, 1.12)) }, P.govde, B.gomlek);
  ekle(uzuv(V(-0.04, 0.575, -0.2), V(-0.04, 0.575, 0.2), 0.075, 0.075, kenar(6)), P.govde, B.gomlek);
  // Boyun ve baş
  ekle(uzuv(V(-0.03, 0.58, 0), V(-0.025, 0.68, 0), 0.048, 0.045, kenar(5)), P.bas, B.ten);
  ekle(kure(0.102, -0.015, 0.76, 0, 1.02, 1.15, 0.9, uzak ? 6 : 7, uzak ? 4 : 5), P.bas, B.ten);
  // Saç tipleri (yalnızca seçilen tip görünür; diğerleri gölgelendiricide büzülür)
  ekle(kure(0.11, -0.025, 0.775, 0, 1.03, 1.12, 0.95, uzak ? 6 : 7, uzak ? 2 : 4, 0, Math.PI * 0.46), P.bas, B.sac, 0);
  ekle(kure(0.112, -0.025, 0.775, 0, 1.03, 1.12, 0.96, 7, 4, 0, Math.PI * 0.5), P.bas, B.sac, 1);
  ekle(kutu(0.07, 0.24, 0.2, -0.1, 0.66, 0), P.bas, B.sac, 1);
  ekle(kure(0.11, -0.025, 0.775, 0, 1.03, 1.12, 0.95, 7, 4, 0, Math.PI * 0.44), P.bas, B.sac, 2);
  ekle(kure(0.048, -0.11, 0.86, 0), P.bas, B.sac, 2);
  ekle(kure(0.116, -0.02, 0.79, 0, 1.03, 1.0, 0.98, 7, 4, 0, Math.PI * 0.42), P.bas, B.gomlek, 3);
  ekle(kutu(0.11, 0.018, 0.17, 0.1, 0.815, 0), P.bas, B.gomlek, 3);
  // Kollar: omuz → dirsek (kısa kollu gömlek) → el kucakta
  for (const s of [-1, 1]) {
    ekle(uzuv(V(-0.04, 0.58, s * 0.21), V(0.0, 0.34, s * 0.235), 0.052, 0.046, kenar(5)), P.kol, B.gomlek);
    ekle(uzuv(V(0.0, 0.34, s * 0.235), V(0.25, 0.28, s * 0.17), 0.04, 0.034, kenar(5)), P.kol, B.ten);
    if (!uzak) ekle(kutu(0.08, 0.035, 0.06, 0.285, 0.275, s * 0.16), P.kol, B.ten);
    // Bacaklar
    ekle(uzuv(V(0.0, 0.1, s * 0.1), V(0.42, 0.11, s * 0.11), 0.08, 0.065, kenar(5)), P.uyluk, B.pantolon);
    ekle(uzuv(V(0.42, 0.1, s * 0.11), V(0.44, -0.33, s * 0.11), 0.058, 0.045, kenar(5)), P.baldir, B.pantolon);
    ekle(kutu(0.2, 0.07, 0.09, 0.5, -0.35, s * 0.11), P.baldir, B.ayakkabi);
  }
  const g = birlestir(l);
  // Animasyon (ayağa kalkma, kol kaldırma) köşeleri ~1 m oynatır: sınır küresi buna göre büyütülür
  g.computeBoundingSphere();
  g.boundingSphere.radius += 1.1;
  g.boundingSphere.center.y += 0.4;
  return g;
}

const KOSE_GLSL = /* glsl */ `
uniform float uZaman;
uniform float uCosku;
uniform float uCoskuT;
attribute float aParca;
attribute float aBolge;
attribute float aSacTip;
attribute vec4 aVeri;   // x evre, y hareket tipi, z coşku eşiği, w oturuş eğimi
attribute vec4 aVeri2;  // x saç tipi, y tepki gecikmesi, z kişisel hız
attribute vec3 aTen;
attribute vec3 aGomlek;
attribute vec3 aPantolon;
attribute vec3 aSacRenk;
varying vec3 vSeyirciRenk;
mat3 seyRY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 seyRZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
`;

const DONUSUM_GLSL = /* glsl */ `
  vec3 tPos = position;
  vec3 objectNormal = normal;
  {
    float evre = aVeri.x;
    float tip = aVeri.y;
    float hiz = aVeri2.z;
    float yan = position.z < 0. ? -1. : 1.;
    // Coşku: eşiği aşan seyirci kendi gecikmesiyle tepki verir (hepsi aynı anda değil)
    float heyecan = smoothstep(aVeri.z, aVeri.z + 0.25, uCosku) * smoothstep(aVeri2.y, aVeri2.y + 0.35, uCoskuT);
    float ayaga = tip < 2.5 ? heyecan : 0.;
    // Arada bir kendiliğinden kısa alkış
    float bosAlkis = smoothstep(0.94, 0.99, sin(uZaman * 0.19 * hiz + evre * 3.1));
    float alkis = max(heyecan * ((tip < 0.5 || tip > 2.5) ? 1. : 0.), bosAlkis * 0.85);
    float kaldir = heyecan * ((tip > 0.5 && tip < 2.5) ? 1. : 0.);
    float vurus = 0.5 + 0.5 * sin(uZaman * 13. * hiz + evre);
    float tekEl = tip > 1.5 ? 1. : 0.;
    float kolKalk = alkis * 1.2 + kaldir * mix(2.65, yan > 0. ? 2.75 : 0.25, tekEl);
    float kolIc = yan * alkis * (0.26 + 0.16 * vurus) - yan * kaldir * 0.12 + kaldir * tekEl * (yan > 0. ? 0.3 * sin(uZaman * 7. + evre) : 0.);
    float basDon = 0.38 * sin(uZaman * 0.31 * hiz + evre * 2.) * (1. - heyecan) + 0.12 * sin(uZaman * 0.9 + evre) * heyecan;
    float basEg = 0.06 * sin(uZaman * 0.5 * hiz + evre) + alkis * 0.08 * vurus;
    float egim = aVeri.w + 0.035 * sin(uZaman * 0.55 * hiz + evre) - heyecan * 0.14;
    if (aSacTip > -0.5 && abs(aSacTip - aVeri2.x) > 0.5) tPos = vec3(-0.02, 0.76, 0.);
    if (aParca > 1.5 && aParca < 2.5) {
      vec3 pv = vec3(-0.04, 0.58, yan * 0.21);
      mat3 M = seyRY(kolIc) * seyRZ(kolKalk);
      tPos = pv + M * (tPos - pv);
      objectNormal = M * objectNormal;
    }
    if (aParca > 2.5 && aParca < 3.5) {
      vec3 pv = vec3(-0.03, 0.62, 0.);
      mat3 M = seyRY(basDon) * seyRZ(-basEg);
      tPos = pv + M * (tPos - pv);
      objectNormal = M * objectNormal;
    }
    if (aParca > 0.5 && aParca < 3.5) {
      vec3 pv = vec3(-0.02, 0.12, 0.);
      mat3 M = seyRZ(-egim);
      tPos = pv + M * (tPos - pv);
      objectNormal = M * objectNormal;
    }
    // Ayağa kalkış: uyluk aşağı döner, baldır dizi izler, beden yükselir
    vec3 kalca = vec3(0., 0.1, yan * 0.1);
    mat3 U = seyRZ(-1.5708 * ayaga);
    if (aParca > 3.5 && aParca < 4.5) {
      tPos = kalca + U * (tPos - kalca);
      objectNormal = U * objectNormal;
    }
    if (aParca > 4.5) {
      vec3 diz = vec3(0.42, 0.1, yan * 0.11);
      tPos += (kalca + U * (diz - kalca)) - diz;
    }
    tPos.y += ayaga * 0.74 + heyecan * 0.07 * max(0., sin(uZaman * 9. * hiz + evre));
    vSeyirciRenk = aBolge < 0.5 ? aTen : aBolge < 1.5 ? aGomlek : aBolge < 2.5 ? aPantolon : aBolge < 3.5 ? aSacRenk : vec3(0.13, 0.12, 0.12);
  }
`;

const ORNEK_OZNITELIK = ['aVeri', 'aVeri2', 'aTen', 'aGomlek', 'aPantolon', 'aSacRenk'];

// Paylaşılan geometriler: yakın ayrıntıda saç tipi başına bir, uzak ayrıntıda tek geometri
const _geometriler = new Map();
function geometri(anahtar, uret) {
  if (!_geometriler.has(anahtar)) _geometriler.set(anahtar, uret());
  return _geometriler.get(anahtar);
}

/** Basit doğrusal eşlik üreteci: her koltuğun özellikleri her kurulumda aynıdır */
function uretec(tohum) {
  let a = tohum;
  return () => {
    a = (a * 1103515245 + 12345) & 0x7fffffff;
    return a / 0x7fffffff;
  };
}

const TENLER = ['#F0C9A4', '#D9A37A', '#B9805A', '#8F5E3E', '#6B432B', '#4E3020'].map((c) => new THREE.Color(c));
const SACLAR = ['#1A1310', '#2E1E14', '#4B3222', '#7A5536', '#A88A63', '#6F6A66'].map((c) => new THREE.Color(c));
const PANTOLON = ['#1B2433', '#26324A', '#3A3F48', '#4A3B2E', '#2F4054', '#121820'].map((c) => new THREE.Color(c));
const GOMLEK = SEYIRCI_RENKLERI.map((c) => new THREE.Color(c));

function seyirciMalzemesi(uniforms) {
  const malz = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  malz.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = KOSE_GLSL + s.vertexShader
      .replace('#include <beginnormal_vertex>', DONUSUM_GLSL)
      .replace('#include <begin_vertex>', 'vec3 transformed = tPos;');
    s.fragmentShader = 'varying vec3 vSeyirciRenk;\n' + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vSeyirciRenk;');
  };
  malz.customProgramCacheKey = () => 'seyirci-v1';
  return malz;
}

/**
 * Tribün seyircileri. Koltuklar bloklara ayrılır (her tribün ≤ 8 m'lik parçalar). Her blokta:
 * - yakın ayrıntı: saç tipi başına bir InstancedMesh (5 çizim),
 * - uzak ayrıntı: tek InstancedMesh (1 çizim).
 * Kare başına blok kameraya uzaklığına göre birini gösterir; ekran dışındaki bloklar çizilmez
 * (sınır küresi animasyon payıyla büyütülmüş). Animasyon tamamen köşe gölgelendiricisindedir:
 * işlemci her karede yalnızca üç sayı (zaman, coşku, coşku süresi) yazar. Uzak blokların saati
 * daha seyrek ilerler (seyirciHz).
 */
export class Seyirciler {
  /**
   * @param {Array<{x:number,y:number,z:number,yon:number,blok:string}>} yerler Oturak noktaları
   * @param {object} profil kaliteProfili.KALITE[seviye]
   */
  constructor(yerler, profil) {
    this.yerler = yerler;
    this.mesh = new THREE.Group();
    this.mesh.name = 'seyirciler';
    this.uniforms = { uZaman: { value: 0 }, uCosku: { value: 0 }, uCoskuT: { value: 10 } };
    this.uzakUniforms = { uZaman: { value: 0 }, uCosku: { value: 0 }, uCoskuT: { value: 10 } };
    this.malzeme = seyirciMalzemesi(this.uniforms);
    this.uzakMalzeme = seyirciMalzemesi(this.uzakUniforms);
    this.uzakBirikim = 0;
    this.bloklar = [];
    this.kur(profil);
  }

  /** Kalite değişince koltuk doluluğu ve ayrıntı yeniden kurulur (geometriler paylaşılır, yeniden üretilmez) */
  kur(profil) {
    for (const b of this.bloklar) {
      for (const m of [...b.yakin, b.uzak]) {
        this.mesh.remove(m);
        // Ortak köşe tamponları başka bloklarda kullanılıyor: yalnızca bu bloka özel örnek öznitelikleri bırakılır
        const g = m.geometry;
        for (const ad of Object.keys(g.attributes)) if (!ORNEK_OZNITELIK.includes(ad)) g.deleteAttribute(ad);
        g.setIndex(null);
        g.dispose();
        m.dispose();
      }
    }
    this.bloklar = [];
    this.profil = profil;
    this.hz = profil.seyirciHz;
    this.yakinLod = profil.seyirciYakinLod;
    // Her koltuğun rastgele değerleri koltuğa bağlıdır: doluluk artınca eski seyirciler yerinde kalır
    const r = uretec(1234567);
    const koltuklar = this.yerler.map((y) => ({ y, dolu: r(), sacTip: Math.floor(r() * SAC_TIPI), t: [r(), r(), r(), r(), r(), r(), r(), r(), r(), r(), r(), r(), r(), r(), r(), r()] }));
    const secili = koltuklar.filter((k) => k.dolu < profil.seyirciDoluluk);
    const gruplar = new Map();
    for (const k of secili) {
      if (!gruplar.has(k.y.blok)) gruplar.set(k.y.blok, []);
      gruplar.get(k.y.blok).push(k);
    }
    let ucgenYakin = 0;
    let ucgenUzak = 0;
    for (const [ad, liste] of gruplar) {
      const blok = { ad, yakin: [], uzak: null, seviye: -1, merkez: new THREE.Vector3(), yaricap: 0 };
      for (let tip = 0; tip < SAC_TIPI; tip++) {
        const alt = liste.filter((k) => k.sacTip === tip);
        if (!alt.length) continue;
        const m = this._orneklemeKur(geometri(`yakin-${tip}`, () => seyirciGeometrisi(tip)), this.malzeme, alt, false);
        m.name = `seyirci-${ad}-${tip}`;
        blok.yakin.push(m);
        ucgenYakin += (m.geometry.index.count / 3) * alt.length;
      }
      blok.uzak = this._orneklemeKur(geometri('uzak', () => seyirciGeometrisi(-1, true)), this.uzakMalzeme, liste, true);
      blok.uzak.name = `seyirci-${ad}-uzak`;
      ucgenUzak += (blok.uzak.geometry.index.count / 3) * liste.length;
      blok.uzak.computeBoundingSphere();
      blok.merkez.copy(blok.uzak.boundingSphere.center);
      blok.yaricap = blok.uzak.boundingSphere.radius;
      for (const m of [...blok.yakin, blok.uzak]) {
        m.visible = false;
        this.mesh.add(m);
      }
      this.bloklar.push(blok);
    }
    this.sayi = secili.length;
    this.ucgen = { yakin: Math.round(ucgenYakin), uzak: Math.round(ucgenUzak) };
    this.lodSec(null);
  }

  _orneklemeKur(geoTemel, malz, liste, uzak) {
    // Geometri paylaşılır; örnek öznitelikleri bu bloka özeldir (geometrinin hafif bir kopyası)
    const geo = new THREE.BufferGeometry();
    for (const [ad, a] of Object.entries(geoTemel.attributes)) geo.setAttribute(ad, a);
    geo.setIndex(geoTemel.index);
    geo.boundingSphere = geoTemel.boundingSphere;
    const k = liste.length;
    const ozellik = (boyut) => new THREE.InstancedBufferAttribute(new Float32Array(k * boyut), boyut);
    const veri = ozellik(4);
    const veri2 = ozellik(4);
    const ten = ozellik(3);
    const gomlek = ozellik(3);
    const pantolon = ozellik(3);
    const sac = ozellik(3);
    geo.setAttribute('aVeri', veri);
    geo.setAttribute('aVeri2', veri2);
    geo.setAttribute('aTen', ten);
    geo.setAttribute('aGomlek', gomlek);
    geo.setAttribute('aPantolon', pantolon);
    geo.setAttribute('aSacRenk', sac);
    const mesh = new THREE.InstancedMesh(geo, malz, k);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = true;
    const renk = new THREE.Color();
    const yaz = (attr, i, c) => attr.setXYZ(i, c.r, c.g, c.b);
    const olcek = new THREE.Vector3();
    liste.forEach(({ y, sacTip, t }, i) => {
      const boy = 0.9 + t[0] * 0.18;
      const en = 0.92 + t[1] * 0.16;
      _v.set(y.x + (t[2] - 0.5) * 0.12, y.y, y.z + (t[3] - 0.5) * 0.1);
      _q.setFromAxisAngle(YUKARI, -y.yon + (t[4] - 0.5) * 0.4);
      _m.compose(_v, _q, olcek.set(en, boy, en));
      mesh.setMatrixAt(i, _m);
      // evre, hareket tipi (0 alkış, 1 iki el yukarı, 2 tek el sallar, 3 oturarak alkış), eşik, oturuş eğimi
      veri.setXYZW(i, t[5] * Math.PI * 2, Math.floor(t[6] * 4), 0.05 + t[7] * 0.55, -0.05 + t[8] * 0.2);
      veri2.setXYZW(i, sacTip, t[9] * 0.45, 0.8 + t[10] * 0.45, 0);
      const tenRengi = TENLER[Math.floor(t[11] * TENLER.length)];
      yaz(ten, i, tenRengi);
      renk.copy(GOMLEK[Math.floor(t[12] * GOMLEK.length)]).multiplyScalar(0.62 + t[13] * 0.3);
      yaz(gomlek, i, renk);
      yaz(pantolon, i, PANTOLON[Math.floor(t[14] * PANTOLON.length)]);
      // Uzak ayrıntıda tek saç kabuğu var: saçsızda ten, şapkalıda gömlek rengini alır
      const sacRengi = SACLAR[Math.floor(t[15] * SACLAR.length)];
      yaz(sac, i, uzak && sacTip === 4 ? tenRengi : uzak && sacTip === 3 ? renk : sacRengi);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    return mesh;
  }

  /**
   * Blok başına ayrıntı seçimi: yakın bloklar ayrıntılı, uzaklar sade. Görünmezlik (ekran dışı)
   * three.js'in sınır küresi testine bırakılır.
   * @param {THREE.Vector3|null} kamera
   */
  lodSec(kamera) {
    for (const b of this.bloklar) {
      let yeni = 1;
      if (kamera && this.yakinLod > 0) {
        const d = Math.max(0, kamera.distanceTo(b.merkez) - b.yaricap * 0.6);
        const sinir = this.yakinLod + (b.seviye === 0 ? 1.5 : -1.5);
        yeni = d < sinir ? 0 : 1;
      }
      if (yeni === b.seviye) continue;
      b.seviye = yeni;
      for (const m of b.yakin) m.visible = yeni === 0;
      b.uzak.visible = yeni === 1;
    }
  }

  /** Görünen blok ve çizim sayısı (ölçüm için) */
  durum() {
    let yakin = 0;
    let uzak = 0;
    for (const b of this.bloklar) (b.seviye === 0 ? yakin++ : uzak++);
    return { blok: this.bloklar.length, yakin, uzak, sayi: this.sayi, ucgen: this.ucgen };
  }

  /** @param {number} dt @param {number} cosku 0–1,4 @param {number} coskuT tepkiden beri geçen süre */
  guncelle(dt, cosku, coskuT, hareketAzalt) {
    const u = this.uniforms;
    const uz = this.uzakUniforms;
    if (hareketAzalt) {
      u.uCosku.value = 0;
      uz.uCosku.value = 0;
      return;
    }
    u.uZaman.value += dt;
    u.uCosku.value = cosku;
    u.uCoskuT.value = coskuT;
    // Uzak seyircinin saati daha seyrek ilerler; aradaki fark birikir, hareket hızı değişmez
    this.uzakBirikim += dt;
    if (this.uzakBirikim >= 1 / this.hz) {
      this.uzakBirikim = 0;
      uz.uZaman.value = u.uZaman.value;
      uz.uCosku.value = cosku;
      uz.uCoskuT.value = coskuT;
    }
  }
}

/** Kutu parçalarını tek geometride birleştirir (tribün basamakları için) */
export function kutulariBirlestir(kutular) {
  const l = kutular.map(({ sx, sy, sz, x, y, z }) => ({
    geo: new THREE.BoxGeometry(1, 1, 1),
    matris: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)),
    p: 0,
    b: 0,
  }));
  const g = birlestir(l);
  g.deleteAttribute('aParca');
  g.deleteAttribute('aBolge');
  g.deleteAttribute('aSacTip');
  return g;
}
