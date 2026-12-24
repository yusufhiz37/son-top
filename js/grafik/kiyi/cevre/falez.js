// Kayalık falez, kıyı kayaları ve köpük çizgisi.
// Falez: kıyı çizgisi boyunca katmanlı (tabakalı) kesit; her örnekte kesit noktaları gürültüyle kayar, sekiler
// (taşkın tabakalar) kırılarak devam eder. Kayalar: düzensiz çok yüzlüler, falez dibinde ve denizde.
// Hepsi tek köşe renkli MeshLambert (düz gölgeleme). Köpük: kayanın suya değdiği yerde ince, yavaş nefes alan şerit;
// doku yok, gürültü gölgelendiricide (hareket azaltılınca zaman durur).
import * as THREE from 'three';
import { KIYI, KIYI_RENK } from '../yerlesim.js';
import { KIYI_CIZGILERI, araziY, birlestir, fbm, karis, kiyiBilgi, kiyiOrnekle, konumKarma, matris, rastgele, yumusak } from './ortak.js';

const DY = KIYI.denizY;
const F = KIYI.fener;
// Kesit: [derinlik oranı, dışa taşma (m, 9,5 m'lik falez için)]; çift sıralar dik yüz, tek sıralar seki
const KESIT = [
  [0, 0], [0.04, 0.3], [0.14, 0.55], [0.22, 0.9], [0.27, 1.8], [0.44, 2.2], [0.5, 3.0], [0.68, 3.5], [0.74, 4.4],
  [0.9, 5.0], [1, 7.0],
];
const SEKI = new Set([4, 6, 8]);

const RENK = {
  ust: new THREE.Color('#6F6B4A'),
  toprak: new THREE.Color('#8A7560'),
  sicak: new THREE.Color('#8C7A66'),
  soguk: new THREE.Color(KIYI_RENK.kaya),
  seki: new THREE.Color('#9A8C78'),
  islak: new THREE.Color(KIYI_RENK.kayaKoyu),
  yosun: new THREE.Color('#2F3A33'),
};
const _r = new THREE.Color();

/** Saha merkezine uzaklığa göre örnek aralığı */
function adim(x, z) {
  const dc = Math.hypot(x, z);
  const df = Math.hypot(x - F.x, z - F.z);
  if (dc < 90) return 2.0;
  if (df < 80) return 2.8;
  if (dc < 260) return 6;
  if (dc < 600) return 15;
  return 24;
}

/**
 * @returns {{ kaya: THREE.Mesh, kopuk: THREE.Mesh, kopukZaman: { value: number }, ucgen: number }}
 */
export function falezKur() {
  const rnd = rastgele(1859); // fenerin yapım yılı
  const kp = []; // kaya köşeleri
  const kr = [];
  const ki = [];
  const fp = []; // köpük
  const fu = [];
  const fi = [];
  const kayalar = [];
  const kb = {};

  for (let c = 0; c < KIYI_CIZGILERI.length; c++) {
    const ornek = kiyiOrnekle(KIYI_CIZGILERI[c], adim, c * 20000);
    const K = KESIT.length;
    const taban = kp.length / 3;
    const kopukTaban = fp.length / 3;
    for (let i = 0; i < ornek.length; i++) {
      const o = ornek[i];
      const ust = araziY(o.x, o.z, 0);
      const alt = DY - 2.4;
      const H = ust - alt;
      const sc = 0.5 + (0.5 * H) / 9.5;
      const s = o.s;
      // Tabakaların genişliği uzun dalga boyunda değişir: sekiler kırılır, yer yer falez dikleşir
      const sekiG = 0.35 + 1.15 * fbm(s / 23 + c * 7, 3.3, 2);
      // Dikey yarık: yer yer kesitin tamamı içe çekilir (kaya blokları arasında oyuk)
      const yarik = 1 - 0.45 * yumusak(0.62, 0.8, fbm(s / 4.2 + c * 3, 8.1, 2));
      // Tabakalar uzun dalga boyunda eğilir (yatay şerit düzenini kırar)
      const egim = (fbm(s / 31 + 2, 5.5 + c, 2) - 0.5) * 0.22;
      // Dikey renk çizgileri (yağmur izi, mineral)
      const cizgi = 0.84 + 0.32 * fbm(s / 2.6 + c * 5, 1.9, 2);
      // İç etek: kenarın 1,5 m içinde, üst kenarın biraz altında. Arazi ağının kenarı kıyı çizgisini kirişlerle
      // izlediği için aradaki ince boşluk (gökyüzü sızması) bu etekle kapanır.
      kp.push(o.x - o.nx * 1.5, ust - 0.14, o.z - o.nz * 1.5);
      kr.push(RENK.ust.r * 0.8, RENK.ust.g * 0.8, RENK.ust.b * 0.8);
      let oncekiO = 0;
      let oncekiY = ust;
      let suO = null;
      for (let k = 0; k < K; k++) {
        const [f, t] = KESIT[k];
        const ic = k > 0 && k < K - 1;
        let yy = ust - H * Math.min(1, Math.max(0, f + (ic ? egim * f * (1 - f) * 2 + (fbm(s / 6 + k * 3.1, k * 1.7, 2) - 0.5) * 0.1 : 0)));
        let oo = 0;
        if (k > 0) {
          oo = t * sc * (k >= 4 ? sekiG : 1) * (k < K - 1 ? yarik : 1);
          oo += (fbm(s / 7.5 + k * 1.37, k * 2.1, 3) - 0.5) * 2.4 * sc;
          // Kırık kaya yüzü: örnekten örneğe küçük, düzensiz sıçrama
          if (ic) oo += (konumKarma(s, k, c, 3) - 0.5) * 0.8 * sc;
        }
        if (k === K - 1) yy = alt;
        oo = Math.max(oo, oncekiO + 0.1);
        yy = Math.min(yy, oncekiY - 0.05);
        if (suO === null && yy <= DY + 0.1) {
          const u = (oncekiY - (DY + 0.1)) / Math.max(1e-3, oncekiY - yy);
          suO = karis(oncekiO, oo, u);
        }
        kp.push(o.x + o.nx * oo, yy, o.z + o.nz * oo);
        // Renk: üst kenar çimen-toprak, yüzler sıcak/soğuk tabakalar, sekiler açık, su çizgisi altı ıslak ve yosunlu
        const tabaka = fbm(s / 40 + 11, yy * 0.45 + c, 2);
        if (k === 0) _r.copy(RENK.ust);
        else if (k === 1) _r.copy(RENK.toprak);
        else if (SEKI.has(k)) _r.copy(RENK.seki).lerp(RENK.soguk, 0.35 * (1 - sekiG / 1.5));
        else _r.copy(RENK.soguk).lerp(RENK.sicak, yumusak(0.3, 0.7, tabaka));
        const islak = 1 - yumusak(DY - 0.2, DY + 1.1, yy);
        _r.lerp(RENK.islak, islak * 0.85);
        _r.lerp(RENK.yosun, (1 - yumusak(DY - 1.6, DY - 0.2, yy)) * 0.6);
        const j = (0.88 + 0.24 * konumKarma(o.x, yy, o.z, k)) * (k > 1 ? cizgi : 1) * (k > 1 && yarik < 0.85 ? 0.8 : 1);
        kr.push(_r.r * j, _r.g * j, _r.b * j);
        oncekiO = oo;
        oncekiY = yy;
      }
      if (suO === null) suO = oncekiO;
      // Köpük şeridi: su çizgisinin hemen içinden dışa
      const disa = 2.2 + 2.2 * fbm(s / 11 + 4, 1.3, 2);
      fp.push(o.x + o.nx * (suO - 0.6), DY + 0.06, o.z + o.nz * (suO - 0.6));
      fp.push(o.x + o.nx * (suO + disa), DY + 0.06, o.z + o.nz * (suO + disa));
      fu.push(s / 7, 0, s / 7, 1);
      // Kayalar: dipte, sekilerde ve denizde; sahaya yakın kıyıda sık
      const dc = Math.hypot(o.x, o.z);
      const df = Math.hypot(o.x - F.x, o.z - F.z);
      const sik = dc < 90 ? 0.2 : df < 90 ? 0.18 : dc < 300 ? 0.08 : 0.02;
      if (rnd() < sik) {
        const r = (0.6 + rnd() * rnd() * 2.6) * Math.min(1.6, sc);
        const oo = suO + (rnd() - 0.3) * 2.2;
        kayalar.push({ x: o.x + o.nx * oo, y: DY + r * (0.05 + rnd() * 0.3), z: o.z + o.nz * oo, r, su: false });
      }
      if (rnd() < sik * 0.28) {
        // Sahanın dibinde denizdeki kayalar küçük (yayın kadrajında korkuluğun üstüne taşmaz)
        const r = (1.1 + rnd() * 2.6) * Math.min(1.4, sc) * (dc < 70 ? 0.55 : 1);
        const oo = suO + 4 + rnd() * 14;
        // Denizdeki kaya da deniz tarafında kalmalı (komşu kıyıya taşmasın)
        const x = o.x + o.nx * oo;
        const z = o.z + o.nz * oo;
        // Sahanın kuzeyindeki (yayın kamerasının üst bandı) deniz kayası yok: korkuluğun hemen ardında, skor bandının
        // altında koyu bir leke gibi görünüyordu (görsel QA, PROMPT-11). rnd() sırası değişmez.
        const ustBant = z < -8 && Math.abs(x) < 36 && dc < 60;
        if (!ustBant && kiyiBilgi(x, z, kb).d < -oo * 0.6) kayalar.push({ x, y: DY + r * (0.1 + rnd() * 0.25), z, r, su: true, saha: dc < 70 });
      }
      if (dc < 120 && rnd() < 0.12) {
        // Sekinin üstünde küçük döküntü
        const k = rnd() < 0.5 ? 4 : 6;
        const b = (taban + i * (K + 1) + 1 + k) * 3;
        const r = 0.25 + rnd() * 0.5;
        kayalar.push({ x: kp[b] + o.nx * 0.3, y: kp[b + 1] + r * 0.3, z: kp[b + 2] + o.nz * 0.3, r, su: false });
      }
    }
    for (let i = 0; i < ornek.length - 1; i++) {
      for (let k = 0; k < K; k++) {
        const a = taban + i * (K + 1) + k;
        const b = taban + (i + 1) * (K + 1) + k;
        ki.push(a, b, a + 1, b, b + 1, a + 1);
      }
      const a = kopukTaban + i * 2;
      fi.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
    }
  }

  // Düzensiz kayalar: ikosahedron, köşe konumuna bağlı ezilme (aynı köşe aynı yere gider, çatlak olmaz)
  const parcalar = [];
  for (const k of kayalar) {
    const yakin = k.r > 0.8 && (Math.hypot(k.x, k.z) < 120 || Math.hypot(k.x - F.x, k.z - F.z) < 60);
    const geo = new THREE.IcosahedronGeometry(1, yakin ? 1 : 0);
    const p = geo.attributes.position;
    const tohum = Math.floor(rnd() * 1000);
    for (let i = 0; i < p.count; i++) {
      const m = 0.72 + 0.5 * konumKarma(p.getX(i), p.getY(i), p.getZ(i), tohum);
      p.setXYZ(i, p.getX(i) * m, p.getY(i) * m * 0.92, p.getZ(i) * m);
    }
    const sx = k.r * (0.9 + rnd() * 0.6);
    const sz = k.r * (0.8 + rnd() * 0.5);
    const sy = k.r * (0.55 + rnd() * 0.35);
    geo.applyMatrix4(matris(k.x, k.y, k.z, (rnd() - 0.5) * 0.5, rnd() * 6.28, (rnd() - 0.5) * 0.5, sx, sy, sz));
    const renk = new Float32Array(p.count * 3);
    const ton = rnd();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      _r.copy(RENK.soguk).lerp(RENK.sicak, ton);
      _r.lerp(RENK.seki, yumusak(k.y, k.y + k.r * 0.8, y) * 0.35);
      _r.lerp(RENK.islak, (1 - yumusak(DY - 0.1, DY + 0.7, y)) * 0.85);
      const j = 0.85 + 0.3 * konumKarma(p.getX(i), y, p.getZ(i), tohum + 1);
      renk[i * 3] = _r.r * j;
      renk[i * 3 + 1] = _r.g * j;
      renk[i * 3 + 2] = _r.b * j;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(renk, 3));
    parcalar.push({ geo });
    // Denizdeki kayanın çevresinde köpük halkası
    if (k.su || k.y - k.r * 0.6 < DY) {
      // Sahanın dibindeki kayalarda halka ince ve soluk (yayın kadrajında korkuluğun ötesinde beyaz leke olmasın):
      // v 0,45'ten başlar, yoğun temas çizgisi ve gövde köpüğü çizilmez
      const ic = Math.max(sx, sz) * 0.85;
      const dis = ic + (k.saha ? 0.7 + k.r * 0.25 : 1.4 + k.r * 0.6);
      const v0 = k.saha ? 0.45 : 0;
      const n = 12;
      const t0 = fp.length / 3;
      for (let a = 0; a <= n; a++) {
        const aci = (a / n) * Math.PI * 2;
        const ca = Math.cos(aci);
        const sa = Math.sin(aci);
        fp.push(k.x + ca * ic, DY + 0.07, k.z + sa * ic, k.x + ca * dis, DY + 0.07, k.z + sa * dis);
        const u = (aci * dis) / 7 + tohum;
        fu.push(u, v0, u, 1);
      }
      for (let a = 0; a < n; a++) {
        const b = t0 + a * 2;
        fi.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
      }
    }
  }

  const falez = new THREE.BufferGeometry();
  falez.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3));
  falez.setAttribute('color', new THREE.Float32BufferAttribute(kr, 3));
  falez.setIndex(ki);
  parcalar.unshift({ geo: falez });
  const kayaGeo = birlestir(parcalar);
  const kaya = new THREE.Mesh(kayaGeo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  kaya.name = 'kiyiFalez';
  kaya.matrixAutoUpdate = false;

  const kopukGeo = new THREE.BufferGeometry();
  kopukGeo.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  kopukGeo.setAttribute('aKopuk', new THREE.Float32BufferAttribute(fu, 2));
  kopukGeo.setIndex(fi);
  kopukGeo.computeBoundingSphere();
  const kopukZaman = { value: 0 };
  const kopukMat = new THREE.MeshBasicMaterial({
    color: '#F1EEE6', transparent: true, opacity: 0.88, depthWrite: false, side: THREE.DoubleSide, fog: true,
  });
  kopukMat.onBeforeCompile = (sh) => {
    sh.uniforms.uKopukZaman = kopukZaman;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aKopuk;\nvarying vec2 vKopuk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKopuk = aKopuk;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vKopuk;
uniform float uKopukZaman;
float kKarma(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float kGurultu(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(kKarma(i), kKarma(i + vec2(1.0, 0.0)), u.x), mix(kKarma(i + vec2(0.0, 1.0)), kKarma(i + vec2(1.0, 1.0)), u.x), u.y);
}`)
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
{
  float v = vKopuk.y;
  float t = uKopukZaman;
  // Dalga nefesi: köpük yavaşça kayaya çekilir ve açılır; kıyı boyunca evre kayar
  float nefes = 0.5 + 0.5 * sin(t * 0.55 + vKopuk.x * 0.85);
  float sinir = 0.3 + 0.5 * nefes;
  float n = kGurultu(vec2(vKopuk.x * 5.0 + t * 0.05, v * 4.0 - t * 0.3)) * 0.6
          + kGurultu(vec2(vKopuk.x * 15.0 - t * 0.04, v * 11.0 + t * 0.12)) * 0.4;
  float govde = 1.0 - smoothstep(0.0, sinir, v);
  float a = smoothstep(0.42, 0.78, n * 0.85 + govde * 0.7) * (1.0 - smoothstep(sinir, sinir + 0.3, v));
  a = max(a, (1.0 - smoothstep(0.04, 0.16, v)) * 0.85);
  diffuseColor.a *= a;
}`);
  };
  kopukMat.customProgramCacheKey = () => 'kiyiKopuk';
  const kopuk = new THREE.Mesh(kopukGeo, kopukMat);
  kopuk.name = 'kiyiKopuk';
  kopuk.renderOrder = 1;
  kopuk.matrixAutoUpdate = false;
  return { kaya, kopuk, kopukZaman, ucgen: kayaGeo.index.count / 3 + fi.length / 3 };
}
