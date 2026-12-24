// Kodla üretilen, iskelete bağlı (skinned) sporcu geometrisi. Dışarıdan model indirilmez.
// Uzuvlar kas profili tablolarından kesit kesit örülür (loft): omuzda deltoid, kolda pazu ve
// arka kol, dirsekte çıkıntı, ön kolda kas, uylukta ön ve iç kas, dizde kapak, baldırda kas.
// Her köşe en çok dört kemiğe ağırlıkla bağlanır; eklem çevresinde ağırlık yumuşak geçer.
// Yüzler stilize ve özgündür (PROMPT-02): kaş kemeri, göz çukuru, burun, dudak, elmacık, çene,
// kulak ve sakal tipe göre değişir; hiçbir gerçek kişinin yüzü örnek alınmamıştır.
import * as THREE from 'three';
import { KEMIK, KOL, BACAK, YAN, ELP, dinlenmeDurusu, elDinlenmeCercevesi } from './iskelet.js';
import { TEN_TONLARI } from './sporcuTipleri.js';

const sinirla = (v, a, b) => (v < a ? a : v > b ? b : v);
const yumusak = (a, b, x) => {
  const t = sinirla((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const karistir = (a, b, t) => a + (b - a) * t;
const isaretliUs = (c, us) => Math.sign(c) * Math.pow(Math.abs(c), us);

/** Tekrarlanabilir rastgele üreteç (saç bukleleri, kumaş kırışıkları) */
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

// ------------------------------------------------------------------ geometri yapıcı

class Yapici {
  constructor() {
    this.p = [];
    this.uv = [];
    this.si = [];
    this.sw = [];
    this.idx = [];
    this.dikis = [];
    this.gruplar = [];
    this.rk = [];
    /** Etkin köşe rengi (THREE.Color); yüz ayrıntısı ve ten tonlaması (dudak, sakal gölgesi) kullanır */
    this.renk = null;
    this.renkVar = false;
    /** Biçim hedefi (morph) farkları: göz kırpmada göz kapağı */
    this.morf = [];
    this.morfVar = false;
  }

  morfAyarla(i, dx, dy, dz) {
    this.morf[i * 3] = dx;
    this.morf[i * 3 + 1] = dy;
    this.morf[i * 3 + 2] = dz;
    this.morfVar = true;
  }

  get sayi() {
    return this.p.length / 3;
  }

  /** agirlik: [[kemik, ağırlık], ...] */
  nokta(v, u, w, agirlik) {
    this.p.push(v.x, v.y, v.z);
    this.morf.push(0, 0, 0);
    this.uv.push(u, w);
    const r = this.renk;
    this.rk.push(r ? r.r : 1, r ? r.g : 1, r ? r.b : 1);
    if (r) this.renkVar = true;
    const birlesik = new Map();
    for (const [k, a] of agirlik) if (a > 1e-4) birlesik.set(k, (birlesik.get(k) || 0) + a);
    const l = [...birlesik].sort((x, y) => y[1] - x[1]).slice(0, 4);
    const t = l.reduce((s, x) => s + x[1], 0) || 1;
    for (let k = 0; k < 4; k++) {
      this.si.push(l[k] ? l[k][0] : 0);
      this.sw.push(l[k] ? l[k][1] / t : 0);
    }
    return this.sayi - 1;
  }

  ucgen(a, b, c) {
    this.idx.push(a, b, c);
  }

  grup(malzeme) {
    const son = this.gruplar[this.gruplar.length - 1];
    if (son) son.sayi = this.idx.length - son.bas;
    this.gruplar.push({ bas: this.idx.length, sayi: 0, malzeme });
  }

  geometri() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    if (this.renkVar) g.setAttribute('color', new THREE.Float32BufferAttribute(this.rk, 3));
    if (this.morfVar) {
      g.morphAttributes.position = [new THREE.Float32BufferAttribute(this.morf, 3)];
      g.morphTargetsRelative = true;
    }
    g.setIndex(this.idx);
    g.computeVertexNormals();
    // Halka dikişlerinde normaller ortaklaşır: dikiş görünmez
    const n = g.attributes.normal;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    for (const [i, j] of this.dikis) {
      a.fromBufferAttribute(n, i);
      b.fromBufferAttribute(n, j);
      a.add(b).normalize();
      n.setXYZ(i, a.x, a.y, a.z);
      n.setXYZ(j, a.x, a.y, a.z);
    }
    if (this.gruplar.length) {
      const son = this.gruplar[this.gruplar.length - 1];
      son.sayi = this.idx.length - son.bas;
      for (const gr of this.gruplar) g.addGroup(gr.bas, gr.sayi, gr.malzeme);
    }
    g.computeBoundingSphere();
    return g;
  }
}

// Ayrıntı oranı (LOD): 1 menü, portre ve inceleme kalitesi; maçta kaliteye göre daha az.
// Kesit çevresi, halka aralığı ve kafa/elipsoid ızgaraları bununla ölçeklenir. İskelet ve ağırlıklar aynıdır.
let DETAY = 1;

/** Kesit çevresindeki köşe sayısı: küçük parçalar (parmak, kaş) olduğu gibi kalır */
function cevreSayisi(N) {
  if (DETAY >= 1 || N < 10) return N;
  return Math.max(6, 2 * Math.round((N * DETAY) / 2));
}

/** Izgara bölüm sayısı, alt sınırla */
function izgara(n, enAz) {
  if (DETAY >= 1) return n;
  return Math.max(enAz, Math.round(n * DETAY));
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _n = new THREE.Vector3();

/**
 * Kesitlerden yüzey örer. Her halka: m (merkez), t (ilerleme yönü), on (ön başvuru yönü),
 * sekil(phi) → [x, z] (ön ve yan eksende uzaklık), v (doku), w(phi, nokta) → ağırlıklar.
 * Yüzey normalleri dışa bakar (yan eksen b = on × t).
 */
function lofla(Y, halkalar, N, { basKapak = false, sonKapak = false, uKaydir = 0, uOlcek = 1, uYay = false } = {}) {
  N = cevreSayisi(N);
  const tabanlar = [];
  const noktalar = [];
  for (const h of halkalar) {
    const t = _n.copy(h.t).normalize();
    const a = _a.copy(h.on).addScaledVector(t, -h.on.dot(t)).normalize();
    const b = _b.crossVectors(a, t);
    const taban = Y.sayi;
    tabanlar.push(taban);
    const merkezToplam = new THREE.Vector3();
    noktalar.length = 0;
    for (let j = 0; j <= N; j++) {
      const phi = -2 * Math.PI * (j / N - 0.25);
      const [x, z] = h.sekil(phi);
      noktalar.push(new THREE.Vector3().copy(h.m).addScaledVector(a, x).addScaledVector(b, z));
    }
    // uYay: doku yatayı eşit açıyla değil yay uzunluğuyla dağılır (formada numara gerilmez).
    // Ön orta (j = N/4) u = 0,25'te kalır.
    let us = null;
    if (uYay) {
      us = [0];
      for (let j = 1; j <= N; j++) us.push(us[j - 1] + noktalar[j].distanceTo(noktalar[j - 1]));
      const top = us[N];
      const on = us[Math.round(N / 4)] / top;
      for (let j = 0; j <= N; j++) us[j] = us[j] / top - on + 0.25;
      h._cevre = top;
    }
    for (let j = 0; j <= N; j++) {
      const u = us ? us[j] : j / N;
      const phi = -2 * Math.PI * (j / N - 0.25);
      const p = noktalar[j];
      if (j < N) merkezToplam.add(p);
      Y.nokta(p, (u + uKaydir) * uOlcek, h.v, h.w(phi, p));
    }
    Y.dikis.push([taban, taban + N]);
    h._merkez = merkezToplam.divideScalar(N);
  }
  for (let i = 0; i < halkalar.length - 1; i++) {
    const r0 = tabanlar[i];
    const r1 = tabanlar[i + 1];
    for (let j = 0; j < N; j++) {
      Y.ucgen(r0 + j, r0 + j + 1, r1 + j);
      Y.ucgen(r0 + j + 1, r1 + j + 1, r1 + j);
    }
  }
  const kapak = (i, bas) => {
    const h = halkalar[i];
    const r = tabanlar[i];
    const c = Y.nokta(h._merkez, 0.5, h.v, h.w(0, h._merkez));
    for (let j = 0; j < N; j++) {
      if (bas) Y.ucgen(c, r + j + 1, r + j);
      else Y.ucgen(c, r + j, r + j + 1);
    }
  };
  if (basKapak) kapak(0, true);
  if (sonKapak) kapak(halkalar.length - 1, false);
}

/** Dört yönlü yarıçaplı, üs ile köşeliği ayarlanan kesit; tümsekler açıya göre büyütür */
function kesit(on, arka, artiB, eksiB, us = 2, tumsekler = null) {
  const e = 2 / us;
  return (phi) => {
    const c = Math.cos(phi);
    const s = Math.sin(phi);
    let x = (c >= 0 ? on : arka) * isaretliUs(c, e);
    let z = (s >= 0 ? artiB : eksiB) * isaretliUs(s, e);
    if (tumsekler) {
      let k = 1;
      for (const t of tumsekler) {
        let d = Math.atan2(Math.sin(phi - t.aci), Math.cos(phi - t.aci));
        k += t.mik * Math.exp(-(d / t.gen) * (d / t.gen));
      }
      x *= k;
      z *= k;
    }
    return [x, z];
  };
}

/** Bir dünya yönünün (a, b) düzlemindeki açısı */
function yonAcisi(yon, t, on) {
  const tt = new THREE.Vector3().copy(t).normalize();
  const a = new THREE.Vector3().copy(on).addScaledVector(tt, -on.dot(tt)).normalize();
  const b = new THREE.Vector3().crossVectors(a, tt);
  return Math.atan2(yon.dot(b), yon.dot(a));
}

/** Catmull-Rom ile tablo satırları arasında yumuşak değer */
function tabloDegeri(tablo, s, sutun) {
  const n = tablo.length;
  if (s <= tablo[0][0]) return tablo[0][sutun];
  if (s >= tablo[n - 1][0]) return tablo[n - 1][sutun];
  let i = 0;
  while (i < n - 2 && s > tablo[i + 1][0]) i++;
  const p0 = tablo[Math.max(0, i - 1)][sutun];
  const p1 = tablo[i][sutun];
  const p2 = tablo[i + 1][sutun];
  const p3 = tablo[Math.min(n - 1, i + 2)][sutun];
  const t = (s - tablo[i][0]) / (tablo[i + 1][0] - tablo[i][0]);
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function ornekle(bas, son, adim) {
  adim /= Math.max(0.5, DETAY);
  const l = [];
  const n = Math.max(1, Math.round((son - bas) / adim));
  for (let i = 0; i <= n; i++) l.push(bas + ((son - bas) * i) / n);
  return l;
}

// ------------------------------------------------------------------ beden ölçü profilleri

/** Gövde kesit tablosu: [y, merkezX, yarıGenişlik, önDerinlik, arkaDerinlik] (metre) */
function govdeTablosu(O) {
  const H = O.H;
  const kY = O.kalcaEklemY;
  const k = O.kutle;
  const S = O.omuzYari;
  const KY = O.kalcaYari;
  const B = O.belYari;
  const d = (x) => x * H * k;
  // PROMPT-05 (anatomi): kalça kemiği genişliği uyluk başlarını içine alır (ağ hizasında V yok),
  // bel → göğüs hafif V ile genişler (göbek şişkinliği yok, en geniş yer göğüs kafesi),
  // omuz kuşağı eklem hizasına kadar uzanır ve boyundan omza trapez eğimiyle iner. Kol başı
  // bu eğimin altından yuvarlak deltoidle çıkar; omuz başında yatay basamak kalmaz.
  const kalcaW = KY + 0.044 * H * (0.85 + 0.15 * k);
  return [
    [kY - 0.046 * H, 0, KY + 0.018 * H, d(0.042), d(0.05)],
    [kY - 0.022 * H, 0, kalcaW * 0.93, d(0.05), d(0.064)],
    [kY + 0.008 * H, 0.001 * H, kalcaW, d(0.053), d(0.066)],
    [kY + 0.04 * H, 0.003 * H, kalcaW * 0.985, d(0.053), d(0.058)],
    [kY + 0.072 * H, 0.004 * H, B * 1.02, d(0.051), d(0.052)],
    [kY + 0.1 * H, 0.005 * H, B, d(0.05), d(0.051)],
    [0.668 * H, 0.004 * H, karistir(B, S * 0.92, 0.3), d(0.051), d(0.054)],
    [0.705 * H, 0.003 * H, karistir(B, S * 0.92, 0.7), d(0.055), d(0.059)],
    [0.74 * H, 0.002 * H, S * 0.92, d(0.058), d(0.062)],
    [0.772 * H, 0, S * 0.93, d(0.056), d(0.062)],
    // QA (3. tur): omuz üstü yatay bir raf gibiydi, deltoid yanında köşe kalıyordu. Trapez boyundan
    // omza kesintisiz bir eğimle iner, omuz hizası deltoidin üstüne kadar dolgun kalır.
    [0.795 * H, -0.004 * H, S * 0.93, d(0.049), d(0.056)],
    [0.812 * H, -0.007 * H, S * 0.9, d(0.042), d(0.049)],
    [0.826 * H, -0.009 * H, S * 0.8, d(0.035), d(0.043)],
    [0.839 * H, -0.011 * H, karistir(0.056 * H * (0.9 + 0.1 * k), S * 0.8, 0.4), 0.031 * H, 0.04 * H],
    [0.852 * H, -0.011 * H, karistir(0.044 * H * (0.92 + 0.08 * k), S * 0.62, 0.25), 0.0298 * H, 0.036 * H],
    [0.867 * H, -0.009 * H, 0.037 * H, 0.028 * H, 0.031 * H],
    [0.89 * H, -0.004 * H, 0.034 * H, 0.028 * H, 0.03 * H],
    // Boyun kafatasının içine doğru daralarak sürer: çene açısı ile kulak arasında boynun üst
    // kenarı yatay bir basamak gibi görünmez (PROMPT-05)
    [0.908 * H, -0.002 * H, 0.03 * H, 0.025 * H, 0.027 * H],
    [0.93 * H, 0, 0.022 * H, 0.019 * H, 0.02 * H],
  ];
}

/** Gövde kesitinin köşeliği: göğüste hafif köşeli, omuz ve boyunda yuvarlak */
function govdeUssu(yOran) {
  // Göğüste hafif köşeli (geniş, düz ön); çapraz köşeler şişip iki ayrı tümsek gibi görünmesin diye en çok 2,15
  return karistir(2.15, 2.0, yumusak(0.775, 0.835, yOran));
}

function govdeTumsekleri(O, yOran) {
  const kas = O.kas;
  const l = [];
  // Göğüs kası (PROMPT-05): iki ayrı tümsek yerine göğüs kafesini saran tek, yassı plaka.
  // Alt kenar yumuşak iner (keskin alt çizgi göğsü öne fırlamış gösteriyordu).
  const gd = yOran - 0.752;
  const gogus = Math.exp(-((gd / (gd > 0 ? 0.05 : 0.034)) ** 2));
  if (gogus > 0.02) l.push({ aci: 0, gen: 1.1, mik: 0.015 * kas * gogus });
  const sirt = Math.exp(-(((yOran - 0.73) / 0.05) ** 2));
  if (sirt > 0.02) {
    l.push({ aci: 2.25, gen: 0.45, mik: 0.04 * kas * sirt }, { aci: -2.25, gen: 0.45, mik: 0.04 * kas * sirt });
  }
  const kurek = Math.exp(-(((yOran - 0.79) / 0.03) ** 2));
  if (kurek > 0.02) l.push({ aci: 2.7, gen: 0.3, mik: 0.03 * kurek }, { aci: -2.7, gen: 0.3, mik: 0.03 * kurek });
  const omurga = Math.exp(-(((yOran - 0.7) / 0.09) ** 2));
  if (omurga > 0.02) l.push({ aci: Math.PI, gen: 0.22, mik: -0.035 * omurga });
  const karin = Math.exp(-(((yOran - 0.64) / 0.04) ** 2));
  if (karin > 0.02) l.push({ aci: 0, gen: 0.45, mik: 0.009 * kas * karin });
  // Trapez: boyundan omza inen kas, arkada daha dolgun
  const trapez = Math.exp(-(((yOran - 0.828) / 0.012) ** 2));
  if (trapez > 0.02) l.push({ aci: 2.4, gen: 0.5, mik: 0.05 * kas * trapez }, { aci: -2.4, gen: 0.5, mik: 0.05 * kas * trapez });
  return l;
}

/** Gövde köşe ağırlıkları: kalça → bel → göğüs → boyun → baş; omuz yanları kürek kemiğine */
function govdeAgirligi(O, p) {
  const H = O.H;
  const y = p.y / H;
  const kY = O.kalcaEklemY / H;
  const w = [];
  const bel = yumusak(kY + 0.045, kY + 0.105, y);
  const gogus = yumusak(0.665, 0.72, y);
  const boyun = yumusak(0.828, 0.852, y);
  const bas = yumusak(0.868, 0.89, y);
  let govde = 1 - boyun;
  if (bas > 0) {
    w.push([KEMIK.bas, bas], [KEMIK.boyun, boyun - bas]);
  } else if (boyun > 0) {
    w.push([KEMIK.boyun, boyun]);
  }
  if (govde > 0) {
    // Omuz başında yanlar kolu kaldırırken kürek kemiğini izler
    const yanOran = Math.abs(p.z) / Math.max(0.05, O.omuzYari);
    const omuz = yumusak(0.6, 1.02, yanOran) * yumusak(0.745, 0.8, y) * (1 - boyun);
    if (omuz > 0) {
      w.push([p.z < 0 ? KEMIK.kurekL : KEMIK.kurekR, omuz * 0.65]);
      govde -= omuz * 0.65;
    }
    const alt = govde * (1 - bel);
    const orta = govde * bel * (1 - gogus);
    const ust = govde * bel * gogus;
    w.push([KEMIK.kalca, alt], [KEMIK.bel, orta], [KEMIK.gogus, ust]);
  }
  return w;
}

/** Kol kesit tablosu: [s, ön, arka, iç, dış] (s omuz ekleminden uzaklık, metre) */
function kolTablosu(O) {
  const H = O.H;
  const k = O.kutle;
  const kb = 0.88 + 0.22 * O.kas;
  const P = O.pazu;
  const L = O.pazu + O.onkol;
  const r = (x) => x * H * k;
  // PROMPT-05: deltoid gövdeye daha çok gömülür (iç yarıçap büyük), pazu önde, arka kol arkada
  // ayrı tepe yapar; dirsek darlığı ve ön kolun bileğe doğru incelmesi belirgin.
  return [
    // Kubbenin dış yanı üstte dar: omuz çizgisi trapez eğimini sürdürüp deltoidin üstünden
    // yuvarlakça iner (2. tur; önceden dış yarıçap tepeye kadar tamdı, omuz başı yatay raf gibiydi)
    [-0.032 * H, r(0.011), r(0.013), r(0.012), r(0.005)],
    [-0.024 * H, r(0.02), r(0.023), r(0.02), r(0.013)],
    [-0.012 * H, r(0.029), r(0.032), r(0.026), r(0.025) * kb],
    [0.002 * H, r(0.032), r(0.034), r(0.027), r(0.032) * kb],
    [0.022 * H, r(0.033), r(0.034), r(0.027), r(0.036) * kb],
    [0.045 * H, r(0.03) * kb, r(0.031) * kb, r(0.025), r(0.03)],
    [0.08 * H, r(0.03) * kb, r(0.032) * kb, r(0.024), r(0.026)],
    [0.118 * H, r(0.031) * kb, r(0.028), r(0.023), r(0.024)],
    [P - 0.032 * H, r(0.023), r(0.022), r(0.021), r(0.021)],
    [P, r(0.02), r(0.022), r(0.019), r(0.02)],
    [P + 0.035 * H, r(0.024), r(0.022), r(0.022), r(0.027) * kb],
    [P + 0.075 * H, r(0.02), r(0.019), r(0.018), r(0.02)],
    [L - 0.03 * H, r(0.0155), r(0.015), r(0.0125), r(0.013)],
    [L, 0.015 * H, 0.0145 * H, 0.011 * H, 0.011 * H],
    [L + 0.012 * H, 0.0145 * H, 0.014 * H, 0.0105 * H, 0.0105 * H],
  ];
}

/** Bacak kesit tablosu: [s, ön, arka, iç, dış] (s kalça ekleminden aşağı uzaklık) */
function bacakTablosu(O) {
  const H = O.H;
  const k = O.kutle;
  const kq = 0.9 + 0.2 * O.kas;
  const U = O.uyluk;
  const L = O.bacak;
  const r = (x) => x * H * k;
  return [
    [-0.075 * H, r(0.03), r(0.034), r(0.026), r(0.028)],
    [-0.03 * H, r(0.046), r(0.054), r(0.04), r(0.046)],
    [0, r(0.05), r(0.056), r(0.046), r(0.054)],
    [0.05 * H, r(0.05) * kq, r(0.047), r(0.045), r(0.05) * kq],
    [0.11 * H, r(0.046) * kq, r(0.043), r(0.042), r(0.045)],
    [0.17 * H, r(0.04), r(0.037), r(0.038), r(0.038)],
    [U - 0.045 * H, r(0.034), r(0.031), r(0.036) * kq, r(0.031)],
    [U, r(0.032), r(0.029), r(0.03), r(0.03)],
    [U + 0.035 * H, r(0.03), r(0.034), r(0.031), r(0.031)],
    [U + 0.075 * H, r(0.029), r(0.043) * kq, r(0.037) * kq, r(0.033)],
    [U + 0.12 * H, r(0.025), r(0.035), r(0.03), r(0.028)],
    [U + 0.17 * H, r(0.021), r(0.023), r(0.021), r(0.021)],
    [L - 0.03 * H, 0.0175 * H, 0.0175 * H, 0.0165 * H, 0.0165 * H],
    [L, 0.019 * H, 0.02 * H, 0.021 * H, 0.021 * H],
    [L + 0.02 * H, 0.022 * H, 0.024 * H, 0.02 * H, 0.02 * H],
  ];
}

/**
 * Kol halkalarının konumları (omuz ekleminden uzaklık). Omuz kubbesinde ve dirsekte sık: dirsek
 * bükülünce deri tek aralıkta katlanmaz. Kolluk da aynı konumları kullanır; deri kolluktan taşmaz.
 */
function kolOrnekleri(O) {
  const H = O.H;
  const P = O.pazu;
  const L = O.pazu + O.onkol;
  const a = P - 0.055 * H;
  const b = P + 0.055 * H;
  return [
    ...ornekle(-0.032 * H, 0.1 * H, 0.01 * H),
    ...ornekle(0.12 * H, a, 0.028 * H).filter((s) => s < a - 0.005 * H),
    ...ornekle(a, b, 0.012 * H),
    ...ornekle(b, L + 0.012 * H, 0.028 * H).filter((s) => s > b + 0.005 * H),
  ];
}

function kolAgirligi(O, i, s) {
  const H = O.H;
  const k = KOL[i];
  const L = O.pazu + O.onkol;
  if (s < 0.04 * H) {
    const t = yumusak(-0.045 * H, 0.04 * H, s);
    return [[k.kurek, 0.7 * (1 - t)], [k.kol, 0.3 + 0.7 * t]];
  }
  if (s < O.pazu + 0.03 * H) {
    const t = yumusak(O.pazu - 0.034 * H, O.pazu + 0.034 * H, s);
    return [[k.kol, 1 - t], [k.onkol, t]];
  }
  const t = yumusak(L - 0.012 * H, L + 0.01 * H, s);
  return [[k.onkol, 1 - t * 0.7], [k.el, t * 0.7]];
}

function bacakAgirligi(O, i, s) {
  const H = O.H;
  const b = BACAK[i];
  if (s < 0.05 * H) {
    const t = yumusak(-0.05 * H, 0.05 * H, s);
    return [[KEMIK.kalca, 1 - t], [b.uyluk, t]];
  }
  if (s < O.uyluk + 0.04 * H) {
    const t = yumusak(O.uyluk - 0.038 * H, O.uyluk + 0.038 * H, s);
    return [[b.uyluk, 1 - t], [b.baldir, t]];
  }
  const t = yumusak(O.bacak - 0.012 * H, O.bacak + 0.016 * H, s);
  return [[b.baldir, 1 - t], [b.ayak, t]];
}

// ------------------------------------------------------------------ kafa

/** Birim küre yönünden deforme edilmiş kafa yüzeyine (model uzayı) */
// PROMPT-05: kafa ölçeği 1,05 → 1,08 (boy / kafa ≈ 8,65 → 8,4; hedef 7,5–8,5 aralığı)
const KAFA_OLCEK = 1.08;
function kafaNoktasi(O, merkez, x, y, z, hedef, yuz = false) {
  const H = O.H * KAFA_OLCEK;
  const bb = O.basBoy;
  const cene = O.cene;
  const rf = 0.05 * H * bb;
  const rb = 0.057 * H * bb;
  const rs = 0.04 * H * (0.97 + 0.03 * cene) * (O.yuz.gen ?? 1);
  const rt = 0.056 * H;
  // QA (3. tur): ense düz ve boyun arkadan uzun görünüyordu; kafatası arkada biraz daha aşağı iner
  const rd = karistir(0.05 * H, 0.06 * H, yumusak(-0.55, 0.65, x));
  let X = x * (x > 0 ? rf : rb);
  let Y = y * (y > 0 ? rt : rd);
  let Z = z * rs;
  if (y < 0) {
    // Çene hattı: köşeli çene kemiği, aşağıda hafif daralır
    const j = yumusak(-0.2, -1, y);
    Z *= 1 - 0.17 * j * (1.15 - 0.15 * cene) * yumusak(-0.4, 0.6, x);
    if (x < 0) X *= 1 - 0.36 * yumusak(-0.15, -0.9, y) * yumusak(0, -0.85, x);
    // Yüzün alt yarısı geriye çekilir; çene ucu yuvarlak kalır (baş yukarı bakıyormuş gibi görünmesin)
    if (x > 0) X *= 1 - 0.14 * yumusak(-0.25, -1, y);
  }
  // Elmacık kemiği ve alın
  Z *= 1 + 0.04 * Math.exp(-(((y + 0.05) / 0.25) ** 2)) * yumusak(0, 0.6, x);
  if (x > 0.6) X *= 0.975 + 0.025 * (1 - yumusak(0.2, 0.8, Math.abs(z)));
  if (yuz) X += yuzKabartisi(x, y, z, O.yuz) * 0.05 * H;
  return hedef.set(merkez.x + X, merkez.y + Y, merkez.z + Z);
}

const _g = (a, w) => Math.exp(-((a / w) * (a / w)));

/**
 * Stilize yüz kabartısı (birim küre yönünde, öne doğru): kaş kemeri, göz çukurları, elmacık
 * kemikleri, dudaklar, dudak altı çukuru ve çene ucu. Burun ayrı bir parçadır (burunEkle).
 * Oranlar özgündür ve sporcu tipine göre değişir; gerçek bir kişinin yüzü örnek alınmamıştır.
 */
function yuzKabartisi(x, y, z, Y) {
  if (x < 0.3) return 0;
  const on = yumusak(0.4, 0.85, x);
  const az = Math.abs(z);
  let d = 0;
  // PROMPT-05: kaş kemeri ve göz çukuru yumuşatıldı (derin çukur gözü gölgede bırakıp yüzü
  // karanlık ve ifadesiz gösteriyordu); çene ucu sporcuya göre öne çıkar
  d += 0.06 * Y.kas * _g(y - 0.27, 0.075) * _g(az - 0.12, 0.42);
  d -= 0.055 * _g(y - 0.11, 0.09) * _g(az - 0.35, 0.15);
  d += 0.05 * Y.elmacik * _g(y + 0.06, 0.11) * _g(az - 0.53, 0.14);
  d += 0.075 * Y.dudak * _g(y + 0.375, 0.045) * _g(az, 0.2);
  d -= 0.045 * _g(y + 0.43, 0.022) * _g(az, 0.22);
  d += 0.08 * Y.dudak * _g(y + 0.485, 0.045) * _g(az, 0.17);
  d -= 0.028 * _g(y + 0.59, 0.04) * _g(az, 0.2);
  d += 0.075 * (Y.ceneUcu ?? 1) * _g(y + 0.76, 0.1) * _g(az, 0.24);
  // Burun kanatlarının iki yanı hafif çöker (nazolabial çizgi)
  d -= 0.022 * _g(y + 0.3, 0.12) * _g(az - 0.26, 0.06);
  return d * on;
}

function kafaMerkezi(O, d) {
  return d.p[KEMIK.bas].clone().add(new THREE.Vector3(0.006 * O.H, 0.057 * O.H, 0));
}

/** Yüz için sık, ense için seyrek enlem dağılımı: dudak ve göz çevresi yeterince köşe alır */
// PROMPT-05: enlemler eşit aralıklıyken halka aralığı (~0,07 birim) dudak kabartısından (0,045)
// genişti; dudaklar ızgaraya düşmüyordu. Yoğunluk ağız–göz bandında ~3 kat artırılır.
const _enlemTablo = new Map();
function kafaEnlemi(i, enlem) {
  let tablo = _enlemTablo.get(enlem);
  if (!tablo) {
    const N = 400;
    const yog = (th) => 1 + 2.2 * Math.exp(-(((th + 0.22) / 0.5) ** 2));
    const birikim = [0];
    for (let k = 1; k <= N; k++) {
      const th = -Math.PI / 2 + (Math.PI * (k - 0.5)) / N;
      birikim.push(birikim[k - 1] + yog(th));
    }
    const top = birikim[N];
    tablo = [];
    let k = 0;
    for (let n = 0; n <= enlem; n++) {
      const hedef = (top * n) / enlem;
      while (k < N && birikim[k + 1] < hedef) k++;
      const f = k >= N ? 1 : (hedef - birikim[k]) / Math.max(1e-9, birikim[k + 1] - birikim[k]);
      tablo.push(-Math.PI / 2 + (Math.PI * Math.min(N, k + f)) / N);
    }
    _enlemTablo.set(enlem, tablo);
  }
  return tablo[i];
}

/**
 * Ten tonlaması çarpanı (köşe rengi, 1 = ten rengi): dudaklarda sıcak ve hafif koyu, sakal
 * bölgesinde kıl rengine doğru gölge. Kirli sakal yalnızca bu gölgeyle çizilir (ayrı parça yoktur);
 * kısa sakal ve çene sakalında kabuğun kenarı bu gölgeye yumuşakça iner.
 */
function tenTonu(O, x, y, z, hedef) {
  hedef.setRGB(1, 1, 1);
  if (x < 0.25) return hedef;
  const on = yumusak(0.4, 0.85, x);
  const az = Math.abs(z);
  const dudak = Math.max(_g(y + 0.372, 0.04) * _g(az, 0.19), _g(y + 0.49, 0.042) * _g(az, 0.16)) * on;
  if (dudak > 0.01) hedef.lerp(_DUDAK, 0.85 * dudak);
  // Dudak arası çizgisi koyulaşır: ağız uzaktan da okunur
  const agiz = _g(y + 0.43, 0.016) * _g(az, 0.2) * on;
  if (agiz > 0.01) hedef.lerp(_AGIZ, 0.6 * agiz);
  if (O.sakal) {
    const m = sakalMaskesi(O.sakal === 'cene' ? 'cene' : 'kisa', x, y, z) * (O.sakal === 'kirli' ? 0.8 : 1);
    if (m > 0.01) hedef.lerp(_SAKAL_GOLGE, 0.7 * m);
  }
  return hedef;
}
const _DUDAK = new THREE.Color(0.84, 0.62, 0.6);
const _AGIZ = new THREE.Color(0.42, 0.3, 0.3);
const _tmpRenk = new THREE.Color();
const _SAKAL_GOLGE = new THREE.Color(0.5, 0.47, 0.47);
const _KULAK_IC = new THREE.Color(0.62, 0.5, 0.48);
const _BURUN_DELIK = new THREE.Color(0.3, 0.2, 0.19);

function kafaEkle(Y, O, d, enlem = izgara(40, 12), boylam = izgara(48, 14)) {
  const c = kafaMerkezi(O, d);
  const tabanlar = [];
  const v = new THREE.Vector3();
  const renk = new THREE.Color();
  for (let i = 0; i <= enlem; i++) {
    const th = kafaEnlemi(i, enlem);
    const taban = Y.sayi;
    tabanlar.push(taban);
    for (let j = 0; j <= boylam; j++) {
      const u = j / boylam;
      const phi = -2 * Math.PI * (u - 0.25);
      const cth = Math.max(0.02, Math.cos(th));
      const x = cth * Math.cos(phi);
      const y = Math.sin(th);
      const z = cth * Math.sin(phi);
      kafaNoktasi(O, c, x, y, z, v, true);
      Y.renk = tenTonu(O, x, y, z, renk);
      Y.nokta(v, u, i / enlem, [[KEMIK.bas, 1]]);
    }
    Y.dikis.push([taban, taban + boylam]);
  }
  Y.renk = null;
  for (let i = 0; i < enlem; i++) {
    for (let j = 0; j < boylam; j++) {
      const a = tabanlar[i] + j;
      const b = tabanlar[i + 1] + j;
      Y.ucgen(a, a + 1, b);
      Y.ucgen(a + 1, b + 1, b);
    }
  }
  // Kulaklar: kepçe, içte koyu kulak çukuru (konka), üstte kıvrık kenar ve alt memecik.
  // QA (3. tur): tek düz elips yapıştırılmış bir disk gibi görünüyordu.
  for (const s of YAN) {
    const H = O.H;
    const km = new THREE.Vector3(c.x - 0.006 * H, c.y - 0.006 * H, c.z + s * 0.0425 * H * (KAFA_OLCEK / 1.05));
    elipsoidEkle(Y, km, [0.0115 * H, 0.019 * H, 0.0055 * H], [[KEMIK.bas, 1]], 8, 12, -0.18 * s);
    // Kıvrık kenar (heliks): arka-üst kenarda ince şişkinlik
    elipsoidEkle(Y, new THREE.Vector3(km.x - 0.0045 * H, km.y + 0.004 * H, km.z + s * 0.0022 * H),
      [0.0062 * H, 0.0145 * H, 0.0042 * H], [[KEMIK.bas, 1]], 6, 10, -0.3 * s);
    // Memecik
    elipsoidEkle(Y, new THREE.Vector3(km.x + 0.0012 * H, km.y - 0.0135 * H, km.z + s * 0.0012 * H),
      [0.0055 * H, 0.0058 * H, 0.0042 * H], [[KEMIK.bas, 1]], 6, 8);
    // Konka: kulağın ön-ortasında koyu, sığ çukur (köşe rengiyle; dışa az taşar)
    Y.renk = _KULAK_IC;
    elipsoidEkle(Y, new THREE.Vector3(km.x + 0.0012 * H, km.y - 0.002 * H, km.z + s * 0.0031 * H),
      [0.0055 * H, 0.0082 * H, 0.0026 * H], [[KEMIK.bas, 1]], 6, 10, -0.18 * s);
    Y.renk = null;
  }
  burunEkle(Y, O, c);
  return c;
}

/** Yüz yüzeyinde (z = 0 düzleminde) verilen birim y yüksekliğindeki nokta */
function yuzOrtaNoktasi(O, c, y, hedef = new THREE.Vector3()) {
  const x = Math.sqrt(Math.max(0, 1 - y * y));
  return kafaNoktasi(O, c, x, y, 0, hedef, true);
}

/** Burun: kökten uca kesit kesit örülen köprü, yuvarlak uç ve iki küçük kanat */
function burunEkle(Y, O, c) {
  const H = O.H;
  const b = O.yuz.burun;
  const halkalar = [];
  const ust = 0.17;
  const uc = -0.2;
  const n = 7;
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const yy = ust + (uc - ust) * t;
    const yuzey = yuzOrtaNoktasi(O, c, yy);
    // PROMPT-05: ince köprü, uca doğru hafif genişleyen ama topuzlaşmayan burun
    const cik = (0.0025 + 0.0088 * Math.pow(t, 1.25)) * H * b;
    const gen = (0.0042 + 0.0012 * t + 0.0016 * yumusak(0.72, 1, t)) * H * (0.9 + 0.1 * b) * (O.yuz.burunGen ?? 1);
    halkalar.push({
      m: new THREE.Vector3(yuzey.x - 0.004 * H, yuzey.y, c.z), t: new THREE.Vector3(0.18, -1, 0), on: new THREE.Vector3(1, 0, 0),
      sekil: kesit(cik + 0.004 * H, 0.004 * H, gen, gen, 2),
      v: t, w: () => [[KEMIK.bas, 1]],
    });
  }
  // Uç altı: geriye kıvrılarak kapanır
  const son = halkalar[halkalar.length - 1];
  const cikSon = (0.0115 * H * b);
  const genSon = 0.0058 * H * (O.yuz.burunGen ?? 1);
  halkalar.push({
    m: son.m.clone().add(new THREE.Vector3(-0.0025 * H, -0.0055 * H, 0)), t: new THREE.Vector3(-0.3, -1, 0), on: new THREE.Vector3(1, 0, 0),
    sekil: kesit(cikSon * 0.6, 0.004 * H, genSon, genSon, 2), v: 1, w: () => [[KEMIK.bas, 1]],
  });
  lofla(Y, halkalar, 16, { sonKapak: true });
  // Kanatlar: yüze gömülü, burun ucunun arkasında küçük yuvarlak
  const kanatY = yuzOrtaNoktasi(O, c, uc + 0.035);
  for (const s of YAN) {
    elipsoidEkle(Y, new THREE.Vector3(kanatY.x - 0.0028 * H, kanatY.y - 0.001 * H, c.z + s * 0.0047 * H * (0.9 + 0.1 * (O.yuz.burunGen ?? 1))),
      [0.0042 * H, 0.0027 * H, 0.0026 * H], [[KEMIK.bas, 1]], 6, 8);
  }
  // Burun delikleri: uç altının kapağında iki koyu, yassı oval (QA 3. tur: burun deliksiz bir
  // kama gibi görünüyordu). Kapak düzlemine gömülü olduğundan yalnız alttan ve yakından okunur.
  const ucM = halkalar[halkalar.length - 1].m;
  Y.renk = _BURUN_DELIK;
  for (const s of YAN) {
    elipsoidEkle(Y, new THREE.Vector3(ucM.x + 0.0022 * H, ucM.y - 0.0002 * H, c.z + s * 0.0027 * H * (O.yuz.burunGen ?? 1)),
      [0.0024 * H, 0.0009 * H, 0.0014 * H], [[KEMIK.bas, 1]], 4, 8, 0.35 * s);
  }
  Y.renk = null;
}

// ------------------------------------------------------------------ yüz ayrıntısı (göz, kaş, sakal)

const GOZ_AK = new THREE.Color('#D6CCBC');
const KIRPIK = new THREE.Color('#1A120E');
const GOZ_BEBEK = new THREE.Color('#1E1510');

const GOZ_IRIS = [new THREE.Color('#4A2C1A'), new THREE.Color('#5E3D22'), new THREE.Color('#6A5A32'), new THREE.Color('#3B2A1E')];
const GOZ_PARLAMA = new THREE.Color('#FFFFFF');

/**
 * Gözler, göz kapakları, kaşlar ve sakal: köşe renkli ayrı parça.
 * PROMPT-05: göz akı büyük ve öne yakın, iris ve göz bebeği ayrı, küçük ışık parlaması; üst göz
 * kapağı ten renginde ve biçim hedefiyle (morph) kapanır: menüde ve yakın planda göz kırpılır.
 */
function yuzDetayiEkle(Y, O, d, tip) {
  const H = O.H;
  const c = kafaMerkezi(O, d);
  const sacRenk = new THREE.Color(tip.sacRenk);
  const tenRenk = new THREE.Color(TEN_TONLARI[tip.ten] ?? TEN_TONLARI[2]);
  const kapakRenk = tenRenk.clone().multiplyScalar(0.9);
  const iris = GOZ_IRIS[(tip.ten + (tip.id?.length ?? 0)) % GOZ_IRIS.length];
  const gozK = O.yuz.goz ?? 1;
  const v = new THREE.Vector3();
  const tam = DETAY >= 0.9;
  for (const s of YAN) {
    const gy = 0.1;
    const gz = s * 0.34;
    const gx = Math.sqrt(1 - gy * gy - gz * gz);
    kafaNoktasi(O, c, gx, gy, gz, v, true);
    const yonY = Math.atan2(gz, gx) * 0.75;
    // PROMPT-05 (2. tur): göz küresi daha küçük ve yüze daha gömülü; görünen kısım badem biçimli
    // dar bir açıklık. İris, bebek ve parlama tek bir disk üzerinde köşe rengidir (üst üste
    // elipsoidler z-çatışması yapıp irisi lekeli gösteriyordu).
    const ic = new THREE.Vector3(-0.0033 * H, 0, -s * 0.0006 * H);
    const merkez = v.clone().add(ic);
    const rG = [0.006 * H * gozK, 0.0046 * H * gozK, 0.0102 * H * gozK];
    Y.renk = GOZ_AK;
    elipsoidEkle(Y, merkez, rG, [[KEMIK.bas, 1]], 8, 12, yonY);
    irisEkle(Y, merkez, rG, yonY, iris, 0.0031 * H * gozK, -s, -s * 0.0009 * H * gozK);
    // Üst göz kapağı: açıkken gözün üst kısmını örten ten rengi kabuk, kenarında kirpik çizgisi;
    // biçim hedefinde aşağı iner ve gözü kapatır. Alt kapak sabittir.
    if (DETAY >= 0.45) {
      gozKapagiEkle(Y, merkez, rG, yonY, kapakRenk, tam);
      gozKapagiEkle(Y, merkez, rG, yonY, kapakRenk, false, true);
    }
    // Kaş: kaş kemerinin üstünde ince, dışa doğru hafif kavisli ve inen şerit
    Y.renk = sacRenk;
    const halkalar = [];
    for (let k = 0; k <= 5; k++) {
      const t = k / 5;
      const kz = s * (0.13 + 0.36 * t);
      const ky = 0.29 + 0.035 * Math.sin(t * Math.PI) - 0.045 * t;
      const kx = Math.sqrt(Math.max(0.05, 1 - ky * ky - kz * kz));
      kafaNoktasi(O, c, kx, ky, kz, v, true);
      const kal = (0.0021 - 0.001 * t) * H * (0.85 + 0.15 * O.yuz.kas);
      halkalar.push({
        // QA (3. tur): kaş kemerinin derisi şeridin içinden çıkıp kaşı parçalı gösteriyordu
        m: v.clone().add(new THREE.Vector3(0.0006 * H, 0, 0)), t: new THREE.Vector3(0, 0, s), on: new THREE.Vector3(1, 0.2, 0),
        sekil: kesit(kal * 0.6, kal * 0.4, kal, kal, 2), v: t, w: () => [[KEMIK.bas, 1]],
      });
    }
    lofla(Y, halkalar, 6, { basKapak: true, sonKapak: true });
  }
  Y.renk = null;
}

/** Göz kapağı: göz akının biraz dışında yarım kabuk; açık ve kapalı hâl arasında biçim hedefi */
function gozKapagiEkle(Y, m, [rx, ry, rz], yonY, renk, morfVar, alt = false) {
  const R = 4;
  const C = 10;
  const cy = Math.cos(yonY);
  const sy = Math.sin(yonY);
  const nok = (el, az, olcek) => {
    // el: yükseklik açısı (π/2 tepe), az: gözün önünden yana açı
    const ce = Math.cos(el);
    const x = ce * Math.cos(az) * rx * olcek;
    const z = ce * Math.sin(az) * rz * olcek;
    return new THREE.Vector3(m.x + x * cy - z * sy, m.y + Math.sin(el) * ry * olcek, m.z + x * sy + z * cy);
  };
  const kenar = new THREE.Color();
  const taban = Y.sayi;
  for (let i = 0; i <= R; i++) {
    const k = i / R;
    // Kapak kenarı koyulaşır (kirpik çizgisi): göz uzaktan da badem biçiminde okunur
    Y.renk = kenar.copy(renk).lerp(KIRPIK, alt ? 0.35 * k * k : 0.8 * k * k * k);
    for (let j = 0; j <= C; j++) {
      const az = -1.35 + (2.7 * j) / C;
      // Kenar ortada en açık, köşelerde kapanır (badem)
      const kose = 1 - Math.cos(az * 1.1) ** 2;
      const acik = alt
        ? nok(karistir(-1.45, -0.5 + 0.35 * kose, k), az, 1.12)
        : nok(karistir(1.45, 0.52 - 0.55 * kose, k), az, 1.14);
      const kapali = nok(karistir(1.45, -0.95, k), az, 1.14 + 0.03 * Math.sin(Math.PI * k));
      const n = Y.nokta(acik, j / C, k, [[KEMIK.bas, 1]]);
      if (morfVar) Y.morfAyarla(n, kapali.x - acik.x, kapali.y - acik.y, kapali.z - acik.z);
    }
  }
  for (let i = 0; i < R; i++) {
    for (let j = 0; j < C; j++) {
      const a = taban + i * (C + 1) + j;
      const b = a + C + 1;
      // Alt kapak ters yönde örülür: yüz yönü korunsun diye üçgen sırası çevrilir.
      // (PROMPT-05: üst kapak önceden arka yüzüyle dışa bakıyordu ve hiç çizilmiyordu.)
      if (alt) {
        Y.ucgen(a, b, a + 1);
        Y.ucgen(a + 1, b, b + 1);
      } else {
        Y.ucgen(a, a + 1, b);
        Y.ucgen(a + 1, b + 1, b);
      }
    }
  }
  Y.renk = null;
}

/**
 * İris diski: göz akının ön yüzeyini izleyen, ondan biraz dışarıdaki tek parça. Renk merkezden
 * dışa: bebek, iris (içte açık, dışta koyu), koyu limbus halkası; üst-yanda küçük ışık parlaması.
 * Dünyada daire olsun diye yarıçap göz akı eksenlerinden bağımsızdır.
 */
function irisEkle(Y, m, [rx, ry, rz], yonY, irisRenk, rI, parlamaYan, lzKaydir = 0) {
  const R = 5;
  const C = 16;
  const cy = Math.cos(yonY);
  const sy = Math.sin(yonY);
  const renk = new THREE.Color();
  const acik = irisRenk.clone().lerp(GOZ_PARLAMA, 0.12);
  const merkez = Y.sayi;
  const nokta = (ly, lz0) => {
    // QA (3. tur): göz küresi yüz eğimine göre dışa döndürülü; iris onun ön noktasında kalınca
    // bakış şaşı gibi dışa kayıyordu. Disk burna doğru kaydırılır: iki göz de ileri bakar.
    const lz = lz0 + lzKaydir;
    const q = 1 - (ly / ry) ** 2 - (lz / rz) ** 2;
    const lx = rx * Math.sqrt(Math.max(0, q)) + 0.00025 * (rx / 0.006);
    return new THREE.Vector3(m.x + lx * cy - lz * sy, m.y + ly, m.z + lx * sy + lz * cy);
  };
  // Parlama noktası: diskin üst-dış çeyreğinde
  const pY = 0.42 * rI;
  const pZ = parlamaYan * 0.3 * rI;
  const renkAl = (r, ly, lz) => {
    if (r < 0.4) renk.copy(GOZ_BEBEK);
    else if (r < 0.85) renk.copy(acik).lerp(irisRenk, (r - 0.4) / 0.45).lerp(GOZ_BEBEK, r < 0.48 ? 0.4 : 0);
    else renk.copy(irisRenk).lerp(GOZ_BEBEK, 0.55);
    const p = Math.hypot(ly - pY, lz - pZ) / (0.22 * rI);
    if (p < 1) renk.lerp(GOZ_PARLAMA, 0.85 * (1 - p * p));
    return renk;
  };
  Y.renk = renkAl(0, 0, 0);
  Y.nokta(nokta(0, 0), 0.5, 0.5, [[KEMIK.bas, 1]]);
  for (let i = 1; i <= R; i++) {
    const r = i / R;
    for (let j = 0; j < C; j++) {
      const a = (2 * Math.PI * j) / C;
      const ly = Math.sin(a) * r * rI;
      const lz = Math.cos(a) * r * rI;
      Y.renk = renkAl(r - 0.5 / R, ly, lz);
      Y.nokta(nokta(ly, lz), 0.5 + 0.5 * Math.cos(a) * r, 0.5 + 0.5 * Math.sin(a) * r, [[KEMIK.bas, 1]]);
    }
  }
  const halka = (i, j) => merkez + 1 + (i - 1) * C + (j % C);
  for (let j = 0; j < C; j++) Y.ucgen(merkez, halka(1, j + 1), halka(1, j));
  for (let i = 1; i < R; i++) {
    for (let j = 0; j < C; j++) {
      Y.ucgen(halka(i, j), halka(i, j + 1), halka(i + 1, j));
      Y.ucgen(halka(i, j + 1), halka(i + 1, j + 1), halka(i + 1, j));
    }
  }
  Y.renk = null;
}

/** Sakal maskesi (birim küre yönü): 'kisa' favoriden çene altına kısa sakal, 'cene' bıyık + çene sakalı */
function sakalMaskesi(tur, x, y, z) {
  const on = yumusak(0.35, 0.75, x);
  const az = Math.abs(z);
  // QA (3. tur): dolu sakal dudakları örtüyordu; iki dudak ve ağız köşeleri açık kalır
  const agizDisi = 1 - _g(y + 0.43, 0.1) * _g(az, 0.27) * on;
  if (tur === 'cene') {
    const biyik = _g(y + 0.315, 0.05) * yumusak(0.34, 0.16, az);
    const ceneUcu = yumusak(-0.5, -0.66, y) * yumusak(-0.98, -0.86, y) * yumusak(0.36, 0.16, az);
    const baglanti = yumusak(-0.33, -0.46, y) * yumusak(-0.64, -0.52, y) * _g(az - 0.24, 0.09);
    return yumusak(0.42, 0.72, x) * Math.max(biyik, ceneUcu, baglanti) * agizDisi;
  }
  // kisa: favoriden çene altına kadar kısa sakal; yanaklar ve dudaklar açık
  const yanakSiniri = karistir(0.1, -0.34, on);
  // Geçişler ızgara hücresinden geniş tutulur: sınır basamaklanmaz (PROMPT-05)
  const asagi = yumusak(yanakSiniri + 0.13, yanakSiniri - 0.13, y);
  const yan = yumusak(-0.5, -0.2, x);
  const burunDisi = 1 - yumusak(-0.33, -0.26, y) * _g(az, 0.32) * on;
  return asagi * yan * agizDisi * burunDisi;
}

/**
 * Sakal kabuğu (PROMPT-05): kalınlığı maskeyle birlikte sıfıra iner ve rengi kenarda tene karışır;
 * altındaki ten de sakal gölgesiyle tonlanır (tenTonu). Böylece sakal yüze yapışık görünür,
 * kenarında basamak ya da ayrı nesne izlenimi kalmaz.
 */
function sakalEkle(Y, O, c, renk, ten) {
  const H = O.H;
  // PROMPT-05: sakal kendi (kafadan sık) ızgarasıyla örülür ve maskenin bittiği yerden bir hücre
  // dışarı taşar; taşan kenar sıfır kalınlıkta ve altındaki tenin tam rengindedir (tenTonu × ten).
  // Böylece hücre hücre kesilen sınırda basamak ya da renk sıçraması kalmaz.
  // QA (3. tur): yakın planda hücre basamakları ve koyu, dudakları yutan kütle görünüyordu.
  // Izgara iki kat sık, kabuk daha ince; kıl rengi tene doğru biraz açılır ve köşe başına küçük
  // ton oynaması kıl dokusu verir (tek renk leke yerine).
  const enlem = izgara(104, 16);
  const boylam = izgara(132, 18);
  // Kirli sakal (QA 3. tur: yalnız ten gölgesiyle görünmüyordu): neredeyse kalınlıksız kabuk,
  // kıl rengi tene yarı yarıya karışır ve köşe başına güçlü ton oynaması noktalı uzama izlenimi verir
  const kirli = O.sakal === 'kirli';
  const kal = { kisa: 0.0024, cene: 0.0028, kirli: 0.0004 }[O.sakal] * H;
  const v = new THREE.Vector3();
  const r = new THREE.Color();
  const kil = renk.clone().lerp(ten, kirli ? 0.5 : 0.18);
  const oran = new THREE.Color(kil.r / Math.max(0.004, ten.r), kil.g / Math.max(0.004, ten.g), kil.b / Math.max(0.004, ten.b));
  const oranK = new THREE.Color();
  const maske = [];
  const yonler = [];
  for (let i = 0; i <= enlem; i++) {
    const th = kafaEnlemi(i, enlem);
    maske.push([]);
    yonler.push([]);
    for (let j = 0; j <= boylam; j++) {
      const phi = -2 * Math.PI * (j / boylam - 0.25);
      const ct = Math.max(0.02, Math.cos(th));
      const x = ct * Math.cos(phi);
      const y = Math.sin(th);
      const z = ct * Math.sin(phi);
      maske[i].push(y > 0.25 ? 0 : sakalMaskesi(O.sakal, x, y, z));
      yonler[i].push([x, y, z]);
    }
  }
  const hucreVar = (i, j) => i >= 0 && j >= 0 && i < enlem && j < boylam &&
    Math.max(maske[i][j], maske[i][j + 1], maske[i + 1][j], maske[i + 1][j + 1]) >= 0.02;
  const idx = maske.map((satir) => satir.map(() => -1));
  const noktaAl = (i, j) => {
    if (idx[i][j] >= 0) return idx[i][j];
    const [x, y, z] = yonler[i][j];
    const m = maske[i][j];
    kafaNoktasi(O, c, x, y, z, v, true);
    const yon = v.clone().sub(c).normalize();
    // Köşe rengi ten malzemesinin rengiyle çarpılır: kenarda tenTonu (alttaki kafayla aynı),
    // içeride kıl rengi / ten rengi oranı (sonuç tam kıl rengi)
    const dalga = 0.5 + 0.5 * Math.sin(i * 12.9898 + j * 78.233) * Math.cos(i * 4.1 - j * 7.7);
    const doku = kirli ? 0.75 + 0.5 * dalga : 0.8 + 0.4 * dalga;
    oranK.copy(oran).multiplyScalar(doku);
    Y.renk = tenTonu(O, x, y, z, r).lerp(oranK, yumusak(0.04, 0.6, m) * (kirli ? 0.85 : 1));
    idx[i][j] = Y.nokta(v.clone().addScaledVector(yon, 0.0004 * H + kal * yumusak(0, 0.75, m)), j / boylam, i / enlem, [[KEMIK.bas, 1]]);
    return idx[i][j];
  };
  for (let i = 0; i < enlem; i++) {
    for (let j = 0; j < boylam; j++) {
      if (!hucreVar(i, j)) continue;
      const a = noktaAl(i, j);
      const b = noktaAl(i, j + 1);
      const cc = noktaAl(i + 1, j);
      const dd = noktaAl(i + 1, j + 1);
      Y.ucgen(a, b, cc);
      Y.ucgen(b, dd, cc);
    }
  }
  Y.renk = null;
}

/** Küçük elipsoid (kulak, topuz) */
function elipsoidEkle(Y, m, [rx, ry, rz], agirlik, enlem = 8, boylam = 12, egimY = 0) {
  enlem = izgara(enlem, 4);
  boylam = izgara(boylam, 6);
  const tabanlar = [];
  const cy = Math.cos(egimY);
  const sy = Math.sin(egimY);
  for (let i = 0; i <= enlem; i++) {
    const th = -Math.PI / 2 + (Math.PI * i) / enlem;
    const taban = Y.sayi;
    tabanlar.push(taban);
    for (let j = 0; j <= boylam; j++) {
      const phi = -2 * Math.PI * (j / boylam - 0.25);
      const ct = Math.max(0.03, Math.cos(th));
      const x = ct * Math.cos(phi) * rx;
      const z = ct * Math.sin(phi) * rz;
      Y.nokta(new THREE.Vector3(m.x + x * cy - z * sy, m.y + Math.sin(th) * ry, m.z + x * sy + z * cy), j / boylam, i / enlem, agirlik);
    }
    Y.dikis.push([taban, taban + boylam]);
  }
  for (let i = 0; i < enlem; i++) {
    for (let j = 0; j < boylam; j++) {
      const a = tabanlar[i] + j;
      const b = tabanlar[i + 1] + j;
      Y.ucgen(a, a + 1, b);
      Y.ucgen(a + 1, b + 1, b);
    }
  }
}

// ------------------------------------------------------------------ el

/**
 * El (PROMPT-05): avuç ayası ve başparmak kası (tenar) belirgin; dört parmak farklı uzunlukta,
 * boğumda hafif kalın, uçta yuvarlak. Parmaklar boğum kemiğine, başparmak kendi kemiğine bağlıdır:
 * top tutulurken animasyon iki kemiği büker (kavrama). Uzak ayrıntıda (LOD 2) dört parmak tek
 * eldiven parçası olur; silüet aynı kalır.
 */
function elEkle(Y, O, d, i) {
  const H = O.H;
  const { F, N, T } = elDinlenmeCercevesi(d.kolYon[i], i);
  const W = d.p[KOL[i].el];
  const el = KOL[i].el;
  const onkol = KOL[i].onkol;
  const pk = KOL[i].parmak;
  const bk = KOL[i].basParmak;
  const nok = (f, n, t) => new THREE.Vector3().copy(W).addScaledVector(F, f).addScaledVector(N, n).addScaledVector(T, t);
  const ekonomik = DETAY < 0.45;
  // Avuç: bilekten boğumlara genişler; başparmak tarafında tenar kası (T yönünde tümsek)
  const avuc = [];
  // Tenar: başparmak tarafı (T) ile avuç içi (N) arasında
  const tenarAci = yonAcisi(T.clone().add(N).normalize(), F, T);
  const avucOlcu = [[-0.012, 0.0158, 0.0112, 0], [0.004, 0.0186, 0.0118, 0.35], [0.02, 0.0214, 0.0114, 0.5],
    [0.036, 0.0228, 0.0102, 0.2], [ELP.parmakF - 0.006, 0.0226, 0.0092, 0], [ELP.parmakF + 0.002, 0.0212, 0.0082, 0]];
  for (const [f, gen, kal, tenar] of avucOlcu) {
    avuc.push({
      m: nok(f * H, -0.001 * H, 0.0008 * H), t: F, on: T,
      sekil: kesit(gen * H, gen * H * 0.95, kal * H, kal * H * 0.85, 2.7, tenar ? [{ aci: tenarAci, gen: 0.6, mik: 0.12 * tenar }] : null),
      v: 0, w: () => (f < 0.004 ? [[el, 0.6], [onkol, 0.4]] : f > ELP.parmakF - 0.003 ? [[el, 0.6], [pk, 0.4]] : [[el, 1]]),
    });
  }
  lofla(Y, avuc, ekonomik ? 8 : 12, { sonKapak: ekonomik });
  // Dinlenme duruşunda parmaklar gevşek, hafif kıvrık (kavrama kemikle eklenir)
  const egri = [0.22, 0.34, 0.26];
  const parmakSeridi = (t0, boy, r0, kenar) => {
    const halkalar = [];
    let p = nok((ELP.parmakF - 0.004) * H, ELP.parmakN * H, t0 * H);
    let yon = F.clone();
    const parca = (boy * H) / 3;
    halkalar.push({ m: p.clone(), t: yon.clone(), on: T, sekil: kesit(r0 * 0.95, r0 * 0.9, kenar, kenar), v: 0, w: () => [[el, 0.5], [pk, 0.5]] });
    p = nok((ELP.parmakF + 0.003) * H, ELP.parmakN * H, t0 * H);
    halkalar.push({ m: p.clone(), t: yon.clone(), on: T, sekil: kesit(r0 * 1.05, r0, kenar * 1.05, kenar * 1.05), v: 0, w: () => [[pk, 1]] });
    for (let k = 0; k < 3; k++) {
      yon = yon.clone().multiplyScalar(Math.cos(egri[k])).addScaledVector(N, Math.sin(egri[k])).normalize();
      p = p.clone().addScaledVector(yon, parca * (k === 0 ? 0.9 : k === 1 ? 1 : 0.85));
      const r = r0 * (1 - 0.09 * (k + 1));
      halkalar.push({ m: p.clone(), t: yon.clone(), on: T, sekil: kesit(r, r * 0.95, kenar * (1 - 0.09 * (k + 1)), kenar * (1 - 0.09 * (k + 1))), v: 0, w: () => [[pk, 1]] });
    }
    // Yuvarlak uç
    const r = r0 * 0.55;
    halkalar.push({ m: p.clone().addScaledVector(yon, r0 * 0.5), t: yon.clone(), on: T, sekil: kesit(r, r, kenar * 0.55, kenar * 0.55), v: 0, w: () => [[pk, 1]] });
    return halkalar;
  };
  if (ekonomik) {
    // Eldiven: dört parmak tek parça (avuç genişliğinde, orta parmak boyunda)
    lofla(Y, parmakSeridi(0, 0.042, 0.019 * H, 0.0062 * H), 8, { sonKapak: true });
  } else {
    for (const [t0, boy, r0] of [[0.0158, 0.04, 0.0053], [0.0054, 0.045, 0.0056], [-0.0052, 0.042, 0.0054], [-0.0152, 0.034, 0.0047]]) {
      lofla(Y, parmakSeridi(t0, boy, r0 * H, r0 * H * 0.95), DETAY >= 0.9 ? 8 : 6, { sonKapak: true });
    }
  }
  // Başparmak: avucun yanından öne ve avuca doğru, iki boğumlu
  const bas = nok(ELP.basF * H, ELP.basN * H, ELP.basT * H);
  const byon = new THREE.Vector3().addScaledVector(F, 0.62).addScaledVector(T, 0.6).addScaledVector(N, 0.45).normalize();
  const bh = [];
  let bp = bas.clone().addScaledVector(byon, -0.006 * H);
  let by = byon.clone();
  for (let k = 0; k < 5; k++) {
    const r = 0.0068 * H * (1 - 0.07 * k) * (k === 4 ? 0.6 : 1);
    bh.push({ m: bp.clone(), t: by.clone(), on: N, sekil: kesit(r, r * 0.92, r * 0.95, r * 0.95), v: 0, w: () => (k === 0 ? [[el, 0.6], [bk, 0.4]] : [[bk, 1]]) });
    bp = bp.clone().addScaledVector(by, k === 3 ? 0.005 * H : 0.0115 * H);
    by = by.clone().addScaledVector(F, 0.22).addScaledVector(N, 0.14).normalize();
  }
  lofla(Y, bh, ekonomik ? 6 : 8, { sonKapak: true });
}

// ------------------------------------------------------------------ ten (gövde, kafa, uzuvlar)

function tenEkle(Y, O, d) {
  const H = O.H;
  const tablo = govdeTablosu(O);
  const yukari = new THREE.Vector3(0, 1, 0);
  const ileri = new THREE.Vector3(1, 0, 0);
  // Gövde ve boyun
  const ys = [];
  for (let i = 0; i < tablo.length - 1; i++) {
    const n = i < 13 ? 2 : 1;
    for (let k = 0; k < n; k++) ys.push(tablo[i][0] + ((tablo[i + 1][0] - tablo[i][0]) * k) / n);
  }
  ys.push(tablo[tablo.length - 1][0]);
  const govdeHalkalari = ys.map((y) => {
    const W = tabloDegeri(tablo, y, 2);
    const yOran = y / H;
    return {
      m: new THREE.Vector3(tabloDegeri(tablo, y, 1), y, 0), t: yukari, on: ileri,
      sekil: kesit(tabloDegeri(tablo, y, 3), tabloDegeri(tablo, y, 4), W, W, govdeUssu(yOran), govdeTumsekleri(O, yOran)),
      v: yOran, w: (phi, p) => govdeAgirligi(O, p),
    };
  });
  lofla(Y, govdeHalkalari, 24, { basKapak: true });
  kafaEkle(Y, O, d);
  // Kollar
  const kt = kolTablosu(O);
  for (let i = 0; i < 2; i++) {
    const J = d.p[KOL[i].kol];
    const t = d.kolYon[i];
    const ic = new THREE.Vector3(0, 0, -YAN[i]);
    const icAci = yonAcisi(ic, t, ileri);
    const icArti = Math.sin(icAci) > 0;
    const L = O.pazu + O.onkol;
    const sler = kolOrnekleri(O);
    const halkalar = sler.map((s) => {
      const on = tabloDegeri(kt, s, 1);
      const arka = tabloDegeri(kt, s, 2);
      const icR = tabloDegeri(kt, s, 3);
      const disR = tabloDegeri(kt, s, 4);
      // Eklemin üstündeki halkalar deltoid kubbesini kurar: çoğunlukla yukarı, biraz içe (trapez
      // eğiminin altına) kayar. Eskiden halkalar yataya yakın içe kaydığı için omuz başı gövdeden
      // çıkan yatay bir kiriş gibi görünüyordu.
      let m;
      if (s >= 0) m = J.clone().addScaledVector(t, s);
      else {
        const a = -s / (0.032 * H);
        m = J.clone().addScaledVector(t, s * (0.42 + 0.08 * a)).addScaledVector(ic, -s * (0.35 + 0.2 * a));
      }
      return {
        m, t, on: ileri,
        sekil: kesit(on, arka, icArti ? icR : disR, icArti ? disR : icR, 2),
        v: s / L, w: () => kolAgirligi(O, i, s),
      };
    });
    lofla(Y, halkalar, 16, { basKapak: true });
    elEkle(Y, O, d, i);
  }
  // Bacaklar
  const bt = bacakTablosu(O);
  const asagi = new THREE.Vector3(0, -1, 0);
  for (let i = 0; i < 2; i++) {
    const J = d.p[BACAK[i].uyluk];
    const ic = new THREE.Vector3(0, 0, -YAN[i]);
    const icArti = Math.sin(yonAcisi(ic, asagi, ileri)) > 0;
    // Diz çevresinde sık halka: bükülmede deri tek halka aralığında katlanıp çentik oluşturmaz
    const dz = O.uyluk;
    const sler = [
      ...ornekle(-0.075 * H, dz - 0.07 * H, 0.03 * H).filter((s) => s < dz - 0.07 * H - 0.005 * H),
      ...ornekle(dz - 0.07 * H, dz + 0.07 * H, 0.012 * H),
      ...ornekle(dz + 0.07 * H, O.bacak + 0.02 * H, 0.03 * H).filter((s) => s > dz + 0.07 * H + 0.005 * H),
    ];
    const halkalar = sler.map((s) => {
      const icR = tabloDegeri(bt, s, 3);
      const disR = tabloDegeri(bt, s, 4);
      return {
        m: J.clone().addScaledVector(asagi, s), t: asagi, on: ileri,
        sekil: kesit(tabloDegeri(bt, s, 1), tabloDegeri(bt, s, 2), icArti ? icR : disR, icArti ? disR : icR, 2),
        v: s / O.bacak, w: () => bacakAgirligi(O, i, s),
      };
    });
    lofla(Y, halkalar, 14);
  }
}

// ------------------------------------------------------------------ giysiler

/** Formanın dikey eşlemesi: doku v değeri bu sabit oranlarla boya bağlıdır (dokular.js ile ortak) */
export const FORMA_V = { alt: 0.565, ust: 0.848 };

/**
 * Atlet forma (PROMPT-05): göğüsten aşağı kumaş sarkar (göğüs altına yapışmaz), yanlarda hafif
 * kıvrım, doku yatayı yay uzunluğuyla eşlenir. Dönüş: göğüs hizasındaki çevre (numara oranı için).
 */
/**
 * Şortun bel bölümünün ham kesiti (paça başının kumaş payları dahil): yarı genişlik, ön ve arka
 * derinlik, merkez x. Forma eteği bunu örtecek kadar bol kesilir.
 */
function sortHamKesiti(O, tablo, bt, y) {
  const H = O.H;
  const kY = O.kalcaEklemY;
  const s = sinirla(kY - y, -0.075 * H, O.uyluk);
  const bacakPayi = 1 - yumusak(kY + 0.03 * H, kY + 0.085 * H, y);
  return {
    W: Math.max(tabloDegeri(tablo, y, 2), (O.kalcaYari + tabloDegeri(bt, s, 4)) * bacakPayi * 0.99) * 1.03 + 0.007 * H,
    onD: Math.max(tabloDegeri(tablo, y, 3), tabloDegeri(bt, s, 1) * bacakPayi * 0.95) * 1.02 + 0.006 * H,
    // Arkada kalça kası payı (PROMPT-05: kalçada deri lekeleri görünüyordu)
    arkaD: Math.max(tabloDegeri(tablo, y, 4), tabloDegeri(bt, s, 2) * bacakPayi * 0.95) * 0.985 + 0.0075 * H,
    x: tabloDegeri(tablo, y, 1),
  };
}

/**
 * Forma kesitinin tümseksiz ölçüleri (ön, arka derinlik, yarı genişlik). QA (3. tur): etek şeridi
 * şortun arkasından parça parça görünüyordu. Forma şortun üstüne salınır (içine sokulmaz); etek
 * hizasında şortun ham kesitini (paça payları dahil) bir kumaş kalınlığı payla örter.
 */
function formaOlcusu(O, tablo, y, bt = bacakTablosu(O)) {
  const H = O.H;
  const gY = 0.745 * H;
  const v = (y / H - FORMA_V.alt) / (FORMA_V.ust - FORMA_V.alt);
  // Bel hizasında hafif daralır: kumaş bandın üstünde göbek gibi taşmaz. Yukarıda rahat kesim.
  const ic = 1 - 0.035 * yumusak(O.kalcaEklemY + 0.16 * H, O.kalcaEklemY + 0.09 * H, y);
  const bol = (1 + 0.03 * (1 - yumusak(0, 0.35, v))) * ic;
  // Göğüs altı: kumaş göğüs hizasından bele doğru düz iner
  const sark = y < gY ? 1 - 0.13 * yumusak(gY, FORMA_V.alt * H + 0.04 * H, y) : 1;
  let onD = Math.max(tabloDegeri(tablo, y, 3), y < gY ? tabloDegeri(tablo, gY, 3) * sark : 0) * 1.05 * bol + 0.009 * H;
  let arkaD = tabloDegeri(tablo, y, 4) * 1.05 * bol + 0.009 * H;
  let W = Math.max(tabloDegeri(tablo, y, 2), y < gY ? tabloDegeri(tablo, gY, 2) * (0.93 + 0.07 * sark) * 0.98 : 0) * 1.06 * bol + 0.01 * H;
  const etek = yumusak(O.kalcaEklemY + 0.11 * H, FORMA_V.alt * H + 0.01 * H, y);
  if (etek > 0) {
    const s = sortHamKesiti(O, tablo, bt, Math.max(y, FORMA_V.alt * H));
    const pay = 0.005 * H;
    onD = karistir(onD, Math.max(onD, s.onD + 0.002 * H + pay), etek);
    arkaD = karistir(arkaD, Math.max(arkaD, s.arkaD * 1.04 + 0.006 * H + pay), etek);
    W = karistir(W, Math.max(W, s.W * 1.0 + pay), etek);
  }
  return { v, bol, onD, arkaD, W };
}
function formaEkle(Y, O) {
  const H = O.H;
  const tablo = govdeTablosu(O);
  const yukari = new THREE.Vector3(0, 1, 0);
  const ileri = new THREE.Vector3(1, 0, 0);
  const ys = ornekle(FORMA_V.alt * H, FORMA_V.ust * H, 0.016 * H);
  const gY = 0.745 * H;
  let cevre = 0;
  let enYakin = Infinity;
  const halkalar = ys.map((y) => {
    const yOran = y / H;
    const { v, onD, W, arkaD } = formaOlcusu(O, tablo, y);
    const tum = govdeTumsekleri(O, yOran).map((t) => ({ ...t, mik: t.mik * (t.mik > 0 ? (y < gY ? 0.25 : 0.5) : 0.15) }));
    // Yan dikişlerde koltuk altından bele inen yumuşak kumaş kıvrımları
    const kivrim = 0.006 * yumusak(0.25, 0.55, v) * (1 - yumusak(0.6, 0.85, v));
    if (kivrim > 0) {
      for (const a of [Math.PI / 2, -Math.PI / 2]) {
        tum.push({ aci: a + 0.32, gen: 0.07, mik: kivrim }, { aci: a - 0.32, gen: 0.07, mik: kivrim * 0.8 });
      }
    }
    const h = {
      m: new THREE.Vector3(tabloDegeri(tablo, y, 1), y, 0), t: yukari, on: ileri,
      sekil: kesit(onD, arkaD, W, W, 2.3, tum),
      v, w: (phi, p) => govdeAgirligi(O, p),
    };
    return h;
  });
  lofla(Y, halkalar, 36, { uYay: true });
  for (const h of halkalar) {
    const fark = Math.abs(h.m.y - 0.71 * H);
    if (fark < enYakin) {
      enYakin = fark;
      cevre = h._cevre;
    }
  }
  return { cevre };
}

/** Şort paçasının uyluk ekseninden yarıçapı (s: kalça ekleminden aşağı uzaklık) */
function pacaYaricapi(O, bt, s) {
  const deri = Math.max(tabloDegeri(bt, s, 1), tabloDegeri(bt, s, 4));
  return Math.max(deri * 1.1 + 0.007 * O.H, 0.05 * O.H * O.kutle);
}

function sortEkle(Y, O, d) {
  const H = O.H;
  const tablo = govdeTablosu(O);
  const yukari = new THREE.Vector3(0, 1, 0);
  const asagi = new THREE.Vector3(0, -1, 0);
  const ileri = new THREE.Vector3(1, 0, 0);
  const kY = O.kalcaEklemY;
  const ustY = kY + 0.088 * H;
  const bt = bacakTablosu(O);
  /** Kalça kesiti: ham kesit; forma eteği bunu örter (formaOlcusu) */
  const kalcaKesiti = (y) => sortHamKesiti(O, tablo, bt, y);
  // Doku dikeyi: bel bandı (v = 1) → ağ (v = 0,55) → paça ucu (v = 0)
  const agY = kY - 0.04 * H;
  const vUst = (y) => 0.55 + (0.45 * (y - agY)) / (ustY - agY);
  // Bel bölümü yalnızca forma eteğinin altına kadar iner; geçiş formanın içinde kalır
  const altY = kY + 0.018 * H;
  const pelvis = ornekle(altY, ustY, 0.014 * H).map((y) => {
    const c = kalcaKesiti(y);
    return {
      m: new THREE.Vector3(c.x, y, 0), t: yukari, on: ileri,
      sekil: kesit(c.onD, c.arkaD, c.W, c.W, 2.3),
      v: vUst(y), w: () => [[KEMIK.kalca, 1]],
    };
  });
  lofla(Y, pelvis, 28, { basKapak: true });
  // Paçalar (PROMPT-05): her paça üstte kalça kesitinin yarısı olarak başlar ve aşağıda uyluğu
  // saran boruya dönüşür. İki yarım ortada üst üste biner ve ön/arka orta dikişte buluşur: önden
  // tek düz panel görünür, ağda içe çökük üçgen ya da yastık gibi paça başı oluşmaz.
  const sU = -0.035 * H;
  const sG = 0.055 * H;
  const s1 = O.uyluk * 0.7;
  const sler = [...ornekle(sU, sG, 0.012 * H), ...ornekle(sG, s1, 0.024 * H).filter((s) => s > sG + 0.004 * H)];
  for (let i = 0; i < 2; i++) {
    const J = d.p[BACAK[i].uyluk];
    const yan = YAN[i];
    const ic = new THREE.Vector3(0, 0, -yan);
    const icArti = Math.sin(yonAcisi(ic, asagi, ileri)) > 0;
    const halkalar = sler.map((s) => {
      const y = kY - s;
      const q = yumusak(sU, sG, s);
      const k = sinirla((s - sG) / (s1 - sG), 0, 1);
      const c = kalcaKesiti(Math.max(y, agY));
      const yarim = c.W * 0.5;
      // Basketbol şortu: uyluğa yapışmaz, paça ucuna doğru hafifçe açılır
      const r = pacaYaricapi(O, bt, Math.max(0, s)) + 0.008 * H * yumusak(0.3, 1, k);
      const on = karistir(c.onD + 0.002 * H, r, q);
      const arka = karistir(c.arkaD * 1.04 + 0.006 * H, r * 1.07, q);
      const dis = karistir(yarim * 1.15, r, q);
      // İç yan geniş kalır: iki yarım ortada sığ bir dikişle buluşur (derin oluk olsaydı deri görünürdü).
      // İç yarıçap ağa kadar geç daralır ve kesit üstte köşeli kalır: arka ortada V aralığı açılmaz.
      // QA (3. tur): iki paça çok üst üste biniyordu (iç yarıçap 2,6 × yarım); kesişme çizgisi önde
      // çapraz bir kumaş kapağı gibi görünüyordu. Bindirme orta dikişi biraz geçecek kadar.
      const icR = karistir(yarim * 1.35, r * 0.95, q * q * q);
      return {
        m: new THREE.Vector3(karistir(c.x, J.x - 0.003 * H, q), y, karistir(yan * yarim * 0.85, J.z + yan * 0.004 * H, q)),
        t: asagi, on: ileri,
        // Kesit ağ hizasında en köşeli (V aralığını kapatır); üstte formanın içinde yuvarlak kalır
        sekil: kesit(on, arka, icArti ? icR : dis, icArti ? dis : icR, karistir(3.0, 2.05, q) + 0.4 * Math.sin(Math.PI * q)),
        // Ağırlıklar alttaki derininkiyle aynı: kumaş ve uyluk birlikte bükülür, deri kumaştan taşmaz
        v: s < sG ? vUst(Math.max(y, agY)) * (1 - q) + 0.5 * q : 0.5 * (1 - k),
        w: () => bacakAgirligi(O, i, s),
      };
    });
    // Dış yan şerit hep u = 0'a gelsin
    const disAci = yonAcisi(new THREE.Vector3(0, 0, yan), asagi, ileri);
    const uDis = 0.25 - disAci / (2 * Math.PI);
    lofla(Y, halkalar, 22, { uKaydir: -uDis });
  }
}
function corapEkle(Y, O, d, tur) {
  const H = O.H;
  const bt = bacakTablosu(O);
  const asagi = new THREE.Vector3(0, -1, 0);
  const ileri = new THREE.Vector3(1, 0, 0);
  const boy = (tur === 'uzun' ? 0.17 : tur === 'orta' ? 0.12 : 0.075) * H;
  for (let i = 0; i < 2; i++) {
    const J = d.p[BACAK[i].uyluk];
    const s0 = O.bacak - boy;
    const s1 = O.bacak + 0.015 * H;
    const halkalar = ornekle(s0, s1, 0.022 * H).map((s) => {
      const k = (s - s0) / (s1 - s0);
      const ek = 0.0028 * H;
      return {
        m: J.clone().addScaledVector(asagi, s), t: asagi, on: ileri,
        sekil: kesit(tabloDegeri(bt, s, 1) + ek, tabloDegeri(bt, s, 2) + ek, Math.max(tabloDegeri(bt, s, 3), tabloDegeri(bt, s, 4)) + ek, Math.max(tabloDegeri(bt, s, 3), tabloDegeri(bt, s, 4)) + ek, 2), // iç/dış yanı bacağa göre ters düşer: büyüğü
        v: 1 - k, w: () => bacakAgirligi(O, i, s),
      };
    });
    lofla(Y, halkalar, 14);
  }
}

/** Basketbol ayakkabısı: bileği saran yüksek konç, kalın taban, bağcık bölgesi (dokuda) */
function ayakkabiEkle(Y, O, d) {
  const H = O.H;
  // [x (H), yarıGenişlik, üst yükseklik]
  const profil = [
    [-0.052, 0.016, 0.056], [-0.047, 0.024, 0.074], [-0.035, 0.028, 0.078], [-0.018, 0.029, 0.076],
    [0.0, 0.0295, 0.072], [0.022, 0.031, 0.06], [0.045, 0.032, 0.047], [0.068, 0.0315, 0.037],
    [0.088, 0.029, 0.031], [0.103, 0.024, 0.026], [0.113, 0.015, 0.021], [0.118, 0.006, 0.017],
  ];
  const tabanUst = 0.0135 * H;
  const ileri = new THREE.Vector3(1, 0, 0);
  const yukari = new THREE.Vector3(0, 1, 0);
  // Model (PROMPT-05): alçak, orta ve yüksek bilekli; konç arkada en çok farklıdır
  const konc = { alcak: 0.74, orta: 0.87, yuksek: 1 }[O.ayakkabiModel] ?? 0.87;
  const burunUc = O.ayakkabiModel === 'alcak' ? 0.97 : 1;
  for (const p of profil) {
    if (p[0] < 0.03) p[2] = karistir(p[2], 0.04 + (p[2] - 0.04) * konc, yumusak(0.03, -0.02, p[0]));
    if (p[0] > 0.09) p[2] *= burunUc;
  }
  for (let i = 0; i < 2; i++) {
    const b = BACAK[i];
    const z0 = d.p[b.ayak].z;
    const agirlik = (x) => {
      const t = yumusak(0.055 * H, 0.09 * H, x);
      return [[b.ayak, 1 - t], [b.parmak, t]];
    };
    const x0 = profil[0][0] * H;
    const x1 = profil[profil.length - 1][0] * H;
    Y.grup(0);
    const ust = profil.map(([xh, g, h]) => {
      const x = xh * H;
      const yari = (h * H - tabanUst) / 2;
      return {
        m: new THREE.Vector3(x, tabanUst + yari, z0), t: ileri, on: yukari,
        sekil: kesit(yari, yari * 0.92, g * H, g * H, 2.7),
        v: (x - x0) / (x1 - x0), w: () => agirlik(x),
      };
    });
    lofla(Y, ust, 18, { basKapak: true, sonKapak: true });
    // Ara taban (açık renk): yere basan ince ve düz katman; burun ucu hafif kalkık
    Y.grup(1);
    const kalkik = (xh) => yumusak(0.085, 0.118, xh) * 0.006 * H;
    const taban = profil.map(([xh, g]) => {
      const x = xh * H;
      const kal = (xh < 0.02 ? 0.0115 : 0.0095) * H - kalkik(xh) * 0.4;
      const gen = g * H + 0.0018 * H;
      return {
        m: new THREE.Vector3(x + (xh < -0.04 ? -0.0015 * H : xh > 0.1 ? 0.0015 * H : 0), 0.0028 * H + kal / 2 + kalkik(xh), z0), t: ileri, on: yukari,
        sekil: kesit(kal / 2, kal / 2, gen, gen, 5),
        v: (x - x0) / (x1 - x0), w: () => agirlik(x),
      };
    });
    lofla(Y, taban, 18, { basKapak: true, sonKapak: true });
    // Dış taban (koyu, kauçuk): zemine değen ince katman
    Y.grup(2);
    const dis = profil.map(([xh, g]) => {
      const x = xh * H;
      const gen = g * H + 0.0012 * H;
      return {
        m: new THREE.Vector3(x + (xh < -0.04 ? -0.0015 * H : xh > 0.1 ? 0.0015 * H : 0), 0.0016 * H + kalkik(xh), z0), t: ileri, on: yukari,
        sekil: kesit(0.0016 * H, 0.0016 * H, gen, gen, 5),
        v: (x - x0) / (x1 - x0), w: () => agirlik(x),
      };
    });
    lofla(Y, dis, 18, { basKapak: true, sonKapak: true });
  }
}

// ------------------------------------------------------------------ saç ve aksesuar

/**
 * Saç çizgisi: alında yüksek, kulak çevresinde açık, ensede alçak (birim küre yönü).
 * Orta uzun saçta ense ve yanlar daha aşağı iner (kulak üstünü örter).
 */
function sacCizgisi(x, z, stil = '') {
  let y = karistir(-0.42, 0.56, yumusak(-0.55, 0.85, x)) + 0.32 * Math.exp(-(((x + 0.05) / 0.32) ** 2)) * z * z
    + 0.14 * yumusak(0.4, 0.9, x) * z * z;
  if (stil === 'ortaUzun') y -= 0.24 * yumusak(0.2, -0.5, x) + 0.06 * Math.exp(-(((x + 0.15) / 0.3) ** 2));
  return y;
}

/** Kafa yüzeyinden saç kalınlığı (m). y yukarı, x ileri, z yan (birim küre yönü) */
function sacKalinligi(stil, x, y, z, H) {
  switch (stil) {
    case 'cokKisa': return 0.0018 * H;
    case 'kisaDalgali': return 0.0042 * H + 0.0035 * H * yumusak(0.1, 0.8, y)
      + 0.0012 * H * Math.sin(16 * x + 5 * z) * yumusak(0.2, 0.7, y);
    case 'kivircik': {
      // QA (3. tur): kıvırcık saç düz bir başlık gibiydi. Yoğun ızgarada belirgin, yuvarlak
      // bukle tümsekleri (mutlak sinüs: tepe yuvarlak, aralar dar oluk)
      const b1 = Math.abs(Math.sin(17 * x + 2.1) * Math.sin(15 * z + 0.7) * Math.sin(13 * y + 0.3));
      const b2 = Math.abs(Math.sin(29 * x - 1.3) * Math.sin(27 * z + 2.2));
      return 0.008 * H + 0.011 * H * yumusak(-0.1, 0.85, y) + 0.0055 * H * (0.65 * b1 + 0.35 * b2) * yumusak(-0.4, 0.2, y);
    }
    // Orta uzun: yanlarda ve arkada kulak hizasının altına iner, uçlara doğru kalın kalır
    case 'ortaUzun': return 0.005 * H + 0.006 * H * yumusak(0.0, 0.8, y) + 0.004 * H * yumusak(0.1, -0.5, x)
      + 0.0012 * H * Math.abs(Math.sin(24 * z + 11 * y + 3 * x));
    case 'yanKisaHacim': return 0.0016 * H + 0.013 * H * yumusak(0.42, 0.75, y) * yumusak(-0.75, -0.2, x)
      + 0.001 * H * Math.sin(20 * x) * yumusak(0.5, 0.8, y);
    default: return 0.004 * H;
  }
}

function sacEkle(Y, O, d, stil) {
  if (stil === 'sacsiz') return;
  const H = O.H;
  const c = kafaMerkezi(O, d);
  const boylam = izgara(stil === 'kivircik' ? 76 : 40, 14);
  const enlem = izgara(stil === 'kivircik' ? 26 : 14, 6);
  const v = new THREE.Vector3();
  const tabanlar = [];
  // Her boylam için saç çizgisine kadar inen ızgara
  const sinir = [];
  for (let j = 0; j <= boylam; j++) {
    const phi = -2 * Math.PI * (j / boylam - 0.25);
    let th = Math.PI / 2;
    for (; th > -Math.PI / 2; th -= 0.01) {
      const ct = Math.cos(th);
      if (Math.sin(th) < sacCizgisi(ct * Math.cos(phi), ct * Math.sin(phi), stil)) break;
    }
    sinir.push(th);
  }
  for (let i = 0; i <= enlem; i++) {
    const taban = Y.sayi;
    tabanlar.push(taban);
    for (let j = 0; j <= boylam; j++) {
      const phi = -2 * Math.PI * (j / boylam - 0.25);
      const th = Math.PI / 2 - (Math.PI / 2 - sinir[j]) * (i / enlem);
      const ct = Math.max(0.015, Math.cos(th));
      const x = ct * Math.cos(phi);
      const y = Math.sin(th);
      const z = ct * Math.sin(phi);
      kafaNoktasi(O, c, x, y, z, v);
      // Kenarda saç kafa derisine iner; orta uzun saçın uçları kalın kalır (kesik uç)
      const kenar = stil === 'ortaUzun' ? karistir(yumusak(1, 0.65, i / enlem), 1, yumusak(0.3, -0.5, x)) : yumusak(1, 0.65, i / enlem);
      const kal = sacKalinligi(stil, x, y, z, H) * (0.1 + 0.9 * kenar) + 0.0009 * H;
      const yon = v.clone().sub(c).normalize();
      Y.nokta(v.clone().addScaledVector(yon, kal), j / boylam, i / enlem, [[KEMIK.bas, 1]]);
    }
    Y.dikis.push([taban, taban + boylam]);
  }
  for (let i = 0; i < enlem; i++) {
    for (let j = 0; j < boylam; j++) {
      const a = tabanlar[i] + j;
      const b = tabanlar[i + 1] + j;
      Y.ucgen(a, b, a + 1);
      Y.ucgen(a + 1, b, b + 1);
    }
  }
}

/** Saç bandı: alnın üstünü saran şerit */
function bantEkle(Y, O, d) {
  const H = O.H;
  const c = kafaMerkezi(O, d);
  const boylam = 28;
  const v = new THREE.Vector3();
  const tabanlar = [];
  for (const [k, th0, ek] of [[0, 0.44, 0.0022], [1, 0.52, 0.003], [2, 0.62, 0.0022]]) {
    const taban = Y.sayi;
    tabanlar.push(taban);
    for (let j = 0; j <= boylam; j++) {
      const phi = -2 * Math.PI * (j / boylam - 0.25);
      const arka = Math.cos(phi) < 0 ? -Math.cos(phi) : 0;
      const th = th0 - 0.12 * arka;
      const ct = Math.cos(th);
      kafaNoktasi(O, c, ct * Math.cos(phi), Math.sin(th), ct * Math.sin(phi), v);
      const yon = v.clone().sub(c).normalize();
      Y.nokta(v.clone().addScaledVector(yon, ek * H + 0.0028 * H), j / boylam, k / 2, [[KEMIK.bas, 1]]);
    }
    Y.dikis.push([taban, taban + boylam]);
  }
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < boylam; j++) {
      const a = tabanlar[i] + j;
      const b = tabanlar[i + 1] + j;
      Y.ucgen(a, a + 1, b);
      Y.ucgen(a + 1, b + 1, b);
    }
  }
}

function kolSarmaEkle(Y, O, d, i, s0, s1, ek) {
  const H = O.H;
  const kt = kolTablosu(O);
  const J = d.p[KOL[i].kol];
  const t = d.kolYon[i];
  const ileri = new THREE.Vector3(1, 0, 0);
  const icArti = Math.sin(yonAcisi(new THREE.Vector3(0, 0, -YAN[i]), t, ileri)) > 0;
  // Derinin halka konumları (aynı sıklık) ve iki uç
  const sler = [s0, ...kolOrnekleri(O).filter((s) => s > s0 + 0.004 * H && s < s1 - 0.004 * H), s1];
  const halkalar = sler.map((s) => {
    const icR = tabloDegeri(kt, s, 3) + ek;
    const disR = tabloDegeri(kt, s, 4) + ek;
    return {
      m: J.clone().addScaledVector(t, s), t, on: ileri,
      sekil: kesit(tabloDegeri(kt, s, 1) + ek, tabloDegeri(kt, s, 2) + ek, icArti ? icR : disR, icArti ? disR : icR, 2),
      v: (s - s0) / (s1 - s0), w: () => kolAgirligi(O, i, s),
    };
  });
  lofla(Y, halkalar, 14);
}

function dizlikEkle(Y, O, d, i) {
  const H = O.H;
  const bt = bacakTablosu(O);
  const J = d.p[BACAK[i].uyluk];
  const asagi = new THREE.Vector3(0, -1, 0);
  const ileri = new THREE.Vector3(1, 0, 0);
  const s0 = O.uyluk - 0.07 * H;
  const s1 = O.uyluk + 0.065 * H;
  // Halkalar deri ile aynı sıklıkta örnekelenir: diz bükülünce dizlik deriyle birlikte kıvrılır, deri dışarı taşmaz
  const ek = 0.011 * H;
  const halkalar = ornekle(s0, s1, 0.011 * H).map((s) => ({
    m: J.clone().addScaledVector(asagi, s), t: asagi, on: ileri,
    sekil: kesit(tabloDegeri(bt, s, 1) + ek, tabloDegeri(bt, s, 2) + ek, Math.max(tabloDegeri(bt, s, 3), tabloDegeri(bt, s, 4)) + ek, Math.max(tabloDegeri(bt, s, 3), tabloDegeri(bt, s, 4)) + ek, 2), // iç/dış yanı bacağa göre ters düşer: büyüğü
    v: (s - s0) / (s1 - s0), w: () => bacakAgirligi(O, i, s),
  }));
  lofla(Y, halkalar, 14);
}

/** Kompresyon taytı: şortun içinden dizin altına kadar, deriyle aynı sıklıkta (diz bükülünce taşmaz) */
function taytEkle(Y, O, d, i) {
  const H = O.H;
  const bt = bacakTablosu(O);
  const J = d.p[BACAK[i].uyluk];
  const asagi = new THREE.Vector3(0, -1, 0);
  const ileri = new THREE.Vector3(1, 0, 0);
  const s0 = O.uyluk * 0.3;
  const s1 = O.uyluk + 0.085 * H;
  // Diz kapağı tümseği taytın kesitinde yoktur; diz hizasında pay artar (QA 3. tur: bükülü dizde
  // deri taytın içinden görünüyordu)
  const halkalar = ornekle(s0, s1, 0.012 * H).map((s) => {
    const diz = _g((s - O.uyluk) / H, 0.035);
    const ek = 0.0026 * H + 0.0065 * H * diz;
    return {
      m: J.clone().addScaledVector(asagi, s), t: asagi, on: ileri,
      // İç/dış yarıçap yanı bacağa göre ters düşer (sağ ve sol bacakta kesitin + yanı farklı):
      // iki yana da büyüğü verilir, deri hiçbir yanda taşmaz
      sekil: kesit(tabloDegeri(bt, s, 1) + ek + 0.004 * H * diz, tabloDegeri(bt, s, 2) + ek,
        Math.max(tabloDegeri(bt, s, 3), tabloDegeri(bt, s, 4)) + ek, Math.max(tabloDegeri(bt, s, 3), tabloDegeri(bt, s, 4)) + ek, 2),
      v: (s - s0) / (s1 - s0), w: () => bacakAgirligi(O, i, s),
    };
  });
  lofla(Y, halkalar, 18);
}

function aksesuarEkle(Y, O, d, a) {
  const H = O.H;
  const L = O.pazu + O.onkol;
  const yanlar = { sol: 0, sag: 1 };
  if (a.tayt === 'iki') {
    taytEkle(Y, O, d, 0);
    taytEkle(Y, O, d, 1);
  } else if (a.tayt) taytEkle(Y, O, d, yanlar[a.tayt]);
  if (a.kolluk) kolSarmaEkle(Y, O, d, yanlar[a.kolluk], 0.045 * H, L - 0.014 * H, 0.0022 * H);
  for (const y of a.bileklik || []) kolSarmaEkle(Y, O, d, yanlar[y], L - 0.05 * H, L - 0.012 * H, 0.0055 * H);
  if (a.dizlik === 'iki') {
    dizlikEkle(Y, O, d, 0);
    dizlikEkle(Y, O, d, 1);
  } else if (a.dizlik) dizlikEkle(Y, O, d, yanlar[a.dizlik]);
  if (a.bant) bantEkle(Y, O, d);
}

// ------------------------------------------------------------------ dışa açık

/**
 * Bir sporcunun bütün parça geometrileri (hepsi aynı iskelete bağlı).
 * @returns {{ ten, forma, sort, corap, ayakkabi, sac, yuz, aksesuar|null }}
 */
export function sporcuGeometrisi(O, tip, detay = 1) {
  const onceki = DETAY;
  DETAY = Math.max(0.25, Math.min(1, detay));
  try {
    return sporcuGeometrisiUret(O, tip);
  } finally {
    DETAY = onceki;
  }
}

function sporcuGeometrisiUret(O, tip) {
  const d = dinlenmeDurusu(O);
  const yap = (fn) => {
    const Y = new Yapici();
    fn(Y);
    return Y.sayi ? Y.geometri() : null;
  };
  // Kol yönlerini iskeletle paylaş (el çerçevesi)
  d.kolYon = d.kolYon.map((v) => v.clone());
  const a = tip.aksesuar;
  let formaBilgi = null;
  const parcalar = {
    ten: yap((Y) => {
      tenEkle(Y, O, d);
      // Sakal ten parçasındadır: aynı malzeme (parlaklık, ışıma) sayesinde kenarı tenden ayrılmaz
      if (O.sakal === 'kisa' || O.sakal === 'cene' || O.sakal === 'kirli') {
        sakalEkle(Y, O, kafaMerkezi(O, d), new THREE.Color(tip.sacRenk), new THREE.Color(TEN_TONLARI[tip.ten] ?? TEN_TONLARI[2]));
      }
    }),
    forma: yap((Y) => { formaBilgi = formaEkle(Y, O); }),
    sort: yap((Y) => sortEkle(Y, O, d)),
    corap: yap((Y) => corapEkle(Y, O, d, a.corap)),
    ayakkabi: yap((Y) => ayakkabiEkle(Y, O, d)),
    sac: yap((Y) => sacEkle(Y, O, d, tip.sac)),
    yuz: yap((Y) => yuzDetayiEkle(Y, O, d, tip)),
    aksesuar: (a.kolluk || (a.bileklik && a.bileklik.length) || a.dizlik || a.bant || a.tayt) ? yap((Y) => aksesuarEkle(Y, O, d, a)) : null,
  };
  // Forma dokusunun yatay/dikey metre oranı: numara ve soyadı bu oranla düzeltilerek çizilir
  if (parcalar.forma && formaBilgi?.cevre) {
    parcalar.forma.userData.dikeyYatay = ((FORMA_V.ust - FORMA_V.alt) * O.H) / formaBilgi.cevre;
  }
  return parcalar;
}

/** Geometri istatistiği: köşe ve üçgen sayısı */
export function geometriSayilari(parcalar) {
  let kose = 0;
  let ucgen = 0;
  for (const g of Object.values(parcalar)) {
    if (!g) continue;
    kose += g.attributes.position.count;
    ucgen += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
  }
  return { kose, ucgen };
}
