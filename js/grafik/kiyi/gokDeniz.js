// Gün batımı göğü ve Karadeniz (PROMPT-11). İkisi de tek geçişli, hafif gölgelendiricidir:
// - Gök kubbesi kamerayla gider (sonsuz uzaklık), derinlik yazmaz, her şeyden önce çizilir. Renk geçişi, güneş diski,
//   hale ve iki katmanlı bulut tek doku okumasıyla yapılır; bulutlar çok yavaş kayar.
// - Deniz: düz bir düzlem; dalgalar yalnız normal dokusundan (üç ölçek, farklı yönlere kayar). Fresnel, göğün
//   yaklaşık yansıması (aynı gök işlevi, ikinci sahne çizimi yok), güneş parıltısı ve güneş yolu, uzakta sakinleşen
//   yüzey ve ufukta göğe karışma. Gerçek yansıma ya da ek ışık yok.
// Ortam haritası (PBR yansıması) aynı gök gölgelendiricisinden PMREM ile bir kez üretilir.
import * as THREE from 'three';
import { KIYI } from './yerlesim.js';

/** Seed'li basit üreteç (doku üretimi aynı kalsın diye) */
function tohumlu(s) {
  let x = s >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Döşenebilir değer gürültüsü (periyodik ızgara), [0,1]. Bir kez, dokular üretilirken kullanılır.
 */
function periyodikGurultu(boyut, hucre, tohum) {
  const r = tohumlu(tohum);
  const g = new Float32Array(hucre * hucre);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(boyut * boyut);
  for (let y = 0; y < boyut; y++) {
    const fy = (y / boyut) * hucre;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < boyut; x++) {
      const fx = (x / boyut) * hucre;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const a = g[(y0 % hucre) * hucre + (x0 % hucre)];
      const b = g[(y0 % hucre) * hucre + ((x0 + 1) % hucre)];
      const c = g[((y0 + 1) % hucre) * hucre + (x0 % hucre)];
      const d = g[((y0 + 1) % hucre) * hucre + ((x0 + 1) % hucre)];
      out[y * boyut + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
    }
  }
  return out;
}

/** Deniz normal dokusu: döşenebilir yükseklik alanından (birkaç oktav) RGB normal */
function denizNormalTuvali() {
  const N = 256;
  const h = new Float32Array(N * N);
  const oktavlar = [[8, 0.5, 11], [16, 0.28, 12], [32, 0.15, 13], [64, 0.07, 14]];
  for (const [hucre, agirlik, tohum] of oktavlar) {
    const g = periyodikGurultu(N, hucre, tohum);
    for (let i = 0; i < h.length; i++) h[i] += g[i] * agirlik;
  }
  // Rüzgâr yönünde hafif uzayan dalgacıklar: periyodik sinüsler (doku döşenebilir kalır)
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = (x / N) * Math.PI * 2;
      const v = (y / N) * Math.PI * 2;
      h[y * N + x] += Math.sin(u * 3 + v * 5) * 0.05 + Math.sin(u * 7 - v * 2) * 0.03;
    }
  }
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  const img = g.createImageData(N, N);
  const k = 5.5;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x - 1 + N) % N)]) * k;
      const dy = (h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x]) * k;
      const l = Math.hypot(dx, dy, 1);
      img.data[i * 4] = Math.round(((-dx / l) * 0.5 + 0.5) * 255);
      img.data[i * 4 + 1] = Math.round(((-dy / l) * 0.5 + 0.5) * 255);
      img.data[i * 4 + 2] = Math.round((1 / l) * 255);
      img.data[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/**
 * Bulut panoraması: x = yön (döşenebilir), y = yükseklik (alt kenar ufuk, üst kenar ~27°).
 * R: yoğunluk, G: kalınlık (alt yüz gölgesi için). Yatay uzamış, farklı boy ve biçimde kümeler; aynı şekil tekrarlanmaz.
 */
function bulutTuvali() {
  const W = 1024;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const r = tohumlu(4242);
  g.globalCompositeOperation = 'lighter';
  const leke = (x, y, rx, ry, a) => {
    for (const ox of [-W, 0, W]) {
      const gr = g.createRadialGradient(x + ox, y, 0, x + ox, y, rx);
      gr.addColorStop(0, `rgba(${Math.round(255 * a)}, ${Math.round(255 * a * 0.9)}, 0, 1)`);
      gr.addColorStop(0.55, `rgba(${Math.round(160 * a)}, ${Math.round(120 * a)}, 0, 1)`);
      gr.addColorStop(1, 'rgba(0,0,0,1)');
      g.save();
      g.translate(x + ox, y);
      g.scale(1, ry / rx);
      g.translate(-(x + ox), -y);
      g.fillStyle = gr;
      g.fillRect(x + ox - rx, y - rx, rx * 2, rx * 2);
      g.restore();
    }
  };
  // Alçak katman: ufka yakın, seyrek kümeler (bazı yönlerde boşluk: açık deniz ufku görünsün)
  for (let i = 0; i < 26; i++) {
    const x = r() * W;
    const kume = 0.35 + r() * 0.65;
    const n = 3 + Math.floor(r() * 5);
    for (let j = 0; j < n; j++) {
      leke(x + (r() - 0.5) * 120 * kume, H - 40 - r() * 70, 30 + r() * 70 * kume, 8 + r() * 14, 0.18 + r() * 0.22);
    }
  }
  // Yüksek ince katman: uzun, ince çizgiler
  for (let i = 0; i < 34; i++) {
    const x = r() * W;
    leke(x, 40 + r() * 110, 80 + r() * 160, 3 + r() * 6, 0.08 + r() * 0.12);
  }
  g.globalCompositeOperation = 'source-over';
  // Gürültüyle kırpılmış kenarlar: yoğunluğu ince ayrıntılı gürültüyle çarp
  const img = g.getImageData(0, 0, W, H);
  const n1 = periyodikGurultu(256, 16, 91);
  const n2 = periyodikGurultu(256, 48, 92);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const nx = (x * 256) / W;
      const ny = y;
      const k = n1[(ny & 255) * 256 + (Math.floor(nx) & 255)] * 0.7 + n2[(ny & 255) * 256 + (Math.floor(nx * 2) & 255)] * 0.5;
      const d = img.data[i] / 255;
      const yog = Math.max(0, Math.min(1, (d * (0.55 + k) - 0.12) * 1.9));
      img.data[i] = Math.round(yog * 255);
      img.data[i + 1] = Math.round(Math.min(1, (img.data[i + 1] / 255) * 1.4) * 255);
      img.data[i + 2] = 0;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

const GOK_GLSL = /* glsl */ `
uniform vec3 uGunes;
uniform vec3 uTepe;
uniform vec3 uOrta;
uniform vec3 uAlcak;
uniform vec3 uUfuk;
uniform vec3 uUfukSicak;
uniform vec3 uGunesRenk;
vec3 gokRenk(vec3 d) {
  float hp = max(d.y, 0.0);
  vec2 dh = normalize(d.xz + vec2(1e-5));
  vec2 sh = normalize(uGunes.xz);
  float yon = dot(dh, sh) * 0.5 + 0.5;
  vec3 c = mix(uUfuk, uAlcak, smoothstep(0.0, 0.12, hp));
  c = mix(c, uOrta, smoothstep(0.08, 0.36, hp));
  c = mix(c, uTepe, smoothstep(0.32, 0.9, hp));
  float sicak = pow(yon, 2.5) * (1.0 - smoothstep(0.0, 0.42, hp));
  c = mix(c, uUfukSicak, sicak * 0.9);
  float a = max(dot(d, uGunes), 0.0);
  c += uGunesRenk * (pow(a, 12.0) * 0.14 + pow(a, 90.0) * 0.4 + pow(a, 700.0) * 0.9);
  c = mix(c, uUfuk * 0.92, smoothstep(0.0, -0.06, d.y));
  return c;
}
`;

const GOK_VS = /* glsl */ `
varying vec3 vYon;
void main() {
  vYon = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // Uzak düzleme yapıştır: gök en son çizilir ve derinlik testiyle yalnız boş kalan piksellerde hesaplanır
  p.z = p.w * 0.99999;
  gl_Position = p;
}
`;

const GOK_FS = /* glsl */ `
${GOK_GLSL}
uniform sampler2D uBulut;
uniform float uBulutKay;
uniform vec3 uBulutIsik;
uniform vec3 uBulutGolge;
uniform float uBulutAcik;
varying vec3 vYon;
void main() {
  vec3 d = normalize(vYon);
  vec3 c = gokRenk(d);
  // Güneş diski: ufka yakın, yumuşak kenarlı
  float a = dot(d, uGunes);
  float disk = smoothstep(0.99990, 0.99994, a);
  c += vec3(1.0, 0.72, 0.42) * disk * 2.6;
  // Bulutlar: yön → doku x, yükseklik → doku y (0 ufuk, 1 ≈ 27°)
  if (uBulutAcik > 0.5 && d.y > -0.01) {
    float u = atan(d.x, -d.z) * 0.15915494 + 0.5 + uBulutKay;
    float v = clamp(d.y / 0.46, 0.0, 1.0);
    vec4 b = texture2D(uBulut, vec2(u, 1.0 - v));
    float yog = b.r * smoothstep(0.0, 0.05, d.y) * (1.0 - smoothstep(0.85, 1.0, v));
    vec2 dh = normalize(d.xz + vec2(1e-5));
    float yon = dot(dh, normalize(uGunes.xz)) * 0.5 + 0.5;
    float yakin = pow(max(a, 0.0), 6.0);
    // Güneşe bakan kenarlar altın, alt yüzler pembe-lila; ince bulut güneşe yakın parlar
    vec3 isik = mix(uBulutGolge, uBulutIsik, clamp(pow(yon, 3.0) * (1.0 - b.g * 0.5) + yakin, 0.0, 1.0));
    isik += uGunesRenk * yakin * (1.0 - yog) * 0.6;
    c = mix(c, isik, clamp(yog * 1.15, 0.0, 0.92));
  }
  gl_FragColor = vec4(c, 1.0);
}
`;

const DENIZ_VS = /* glsl */ `
varying vec3 vDunya;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vDunya = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const DENIZ_FS = /* glsl */ `
${GOK_GLSL}
uniform sampler2D uNormal;
uniform float uZaman;
uniform float uDetay;
uniform vec3 uDerin;
uniform vec3 uSig;
uniform float uUfukUzak;
varying vec3 vDunya;
void main() {
  vec3 V = cameraPosition - vDunya;
  float uzak = length(V);
  V /= uzak;
  vec2 p = vDunya.xz;
  float t = uZaman;
  vec2 n1 = texture2D(uNormal, p * 0.043 + vec2(t * 0.011, t * 0.007)).xy * 2.0 - 1.0;
  vec2 n2 = texture2D(uNormal, p * 0.117 + vec2(-t * 0.019, t * 0.012)).xy * 2.0 - 1.0;
  vec2 n3 = texture2D(uNormal, p * 0.0105 + vec2(t * 0.0035, -t * 0.0028)).xy * 2.0 - 1.0;
  float sakin = smoothstep(40.0, 700.0, uzak);
  // Eğimler küçük tutulur: yukarıdan bakan yayın kamerasında yansıma ufuk ile tepe arasında sıçrayıp
  // benekli görünmesin. Uzakta yüzey daha da sakinleşir.
  vec2 e = (n1 * 0.5 + n2 * 0.3 * (1.0 - sakin) + n3 * 0.35) * uDetay * mix(1.0, 0.45, sakin);
  // Yansıma ve Fresnel için sakin normal: yukarıdan bakılınca yansıma oranı ve yönü sıçramaz (benekli turuncu
  // lekeler oluşuyordu); dalga yapısı gövde renginde ve parıltıda kalır.
  vec3 nY = normalize(vec3(e.x * 0.4, 1.0, e.y * 0.4));
  float ndv = max(dot(nY, V), 0.0);
  float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  vec3 R = reflect(-V, nY);
  R.y = abs(R.y);
  // Dik bakışta yansıyan tepe göğü (mor-lacivert) kısılır; yakın su petrol tonunda kalsın
  vec3 yans = gokRenk(R) * mix(0.72, 0.35, smoothstep(0.25, 0.7, R.y));
  float bak = clamp(V.y, 0.0, 1.0);
  // Gövde: yukarıdan bakınca petrol-turkuaz, yatay bakışta koyu lacivert; dalga sırtları hafif açık
  float sirt = clamp(e.x * 1.6 + e.y * 0.9, -1.0, 1.0);
  vec3 govde = mix(uDerin, uSig, smoothstep(0.06, 0.55, bak) * 0.9 + sirt * 0.18 * (1.0 - sakin));
  vec3 c = mix(govde, yans, clamp(F, 0.0, 1.0) * 0.92);
  // Güneş parıltısı: dar yansıma + geniş parlaklık
  float s = max(dot(R, uGunes), 0.0);
  c += uGunesRenk * (pow(s, 380.0) * 2.5 + pow(s, 36.0) * 0.1) * smoothstep(40.0, 200.0, uzak);
  // Güneş yolu: bakış yönü güneşin yönüne yakın olan uzak yüzeyde, küçük dalgacık tepelerinde kıvılcımlar.
  // Yakın suda yoktur (gerçekte de güneş yansıması uzaktadır; yakında turuncu lekeler oluşturuyordu).
  vec2 bakYon = normalize(-V.xz + vec2(1e-5));
  float yol = pow(max(dot(bakYon, normalize(uGunes.xz)), 0.0), 70.0) * smoothstep(60.0, 260.0, uzak);
  float ince = texture2D(uNormal, p * 0.53 + vec2(t * 0.05, -t * 0.03)).x;
  float pir = smoothstep(0.62, 0.9, ince * 0.7 + (n1.y * 0.5 + 0.5) * 0.3);
  c += uGunesRenk * yol * (pir * 1.4 + 0.1);
  // Ufka doğru gök rengine karışma (atmosfer perspektifi)
  float ufuk = smoothstep(uUfukUzak * 0.45, uUfukUzak, uzak);
  c = mix(c, gokRenk(normalize(vec3(-V.x, 0.0, -V.z))), ufuk);
  gl_FragColor = vec4(c, 1.0);
}
`;

const renk = (h) => new THREE.Color(h);

/** Göğün ve denizin ortak renk ayarı (sRGB onaltılık; Color doğrusal çalışma uzayına çevirir) */
export const GOK_RENK = Object.freeze({
  tepe: '#1B2652',
  orta: '#47518C',
  alcak: '#C4836F',
  ufuk: '#EE9F5E',
  ufukSicak: '#FF963A',
  gunes: '#FFD29A',
  bulutIsik: '#FFB27A',
  bulutGolge: '#6A5679',
  derin: '#0B2633',
  sig: '#1D5A63',
});

export class GokDeniz {
  constructor({ profil } = {}) {
    this.profil = profil;
    this.zaman = 0;
    this.bulutKay = 0;
    const gunes = new THREE.Vector3(...KIYI.gunesYon).normalize();
    this.ortakU = {
      uGunes: { value: gunes },
      uTepe: { value: renk(GOK_RENK.tepe) },
      uOrta: { value: renk(GOK_RENK.orta) },
      uAlcak: { value: renk(GOK_RENK.alcak) },
      uUfuk: { value: renk(GOK_RENK.ufuk) },
      uUfukSicak: { value: renk(GOK_RENK.ufukSicak) },
      uGunesRenk: { value: renk(GOK_RENK.gunes).multiplyScalar(1.6) },
    };
    const bulut = new THREE.CanvasTexture(bulutTuvali());
    bulut.wrapS = THREE.RepeatWrapping;
    bulut.wrapT = THREE.ClampToEdgeWrapping;
    bulut.colorSpace = THREE.NoColorSpace;
    this.bulut = bulut;
    this.gokMat = new THREE.ShaderMaterial({
      uniforms: {
        ...this.ortakU,
        uBulut: { value: bulut },
        uBulutKay: { value: 0 },
        uBulutIsik: { value: renk(GOK_RENK.bulutIsik) },
        uBulutGolge: { value: renk(GOK_RENK.bulutGolge) },
        uBulutAcik: { value: 1 },
      },
      vertexShader: GOK_VS,
      fragmentShader: GOK_FS,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });
    const normal = new THREE.CanvasTexture(denizNormalTuvali());
    normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
    normal.colorSpace = THREE.NoColorSpace;
    normal.anisotropy = 4;
    this.normal = normal;
    this.denizMat = new THREE.ShaderMaterial({
      uniforms: {
        ...this.ortakU,
        uNormal: { value: normal },
        uZaman: { value: 0 },
        uDetay: { value: 0.3 },
        uDerin: { value: renk(GOK_RENK.derin) },
        uSig: { value: renk(GOK_RENK.sig) },
        uUfukUzak: { value: 1450 },
      },
      vertexShader: DENIZ_VS,
      fragmentShader: DENIZ_FS,
      fog: false,
    });
  }

  /** Gök kubbesi ve deniz düzlemini gruba ekler */
  kur(grup) {
    this.kubbe = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 16), this.gokMat);
    // PROMPT-11 performans: önce saha ve çevre, sonra deniz, en son gök çizilir. Böylece yayın kamerasında sahanın
    // arkasında kalan deniz ve gök pikselleri derinlik testinde elenir (Intel UHD'de ölçüldü: ~2,5 ms kazanç).
    this.kubbe.renderOrder = 20;
    this.kubbe.frustumCulled = false;
    this.kubbe.name = 'gokKubbesi';
    grup.add(this.kubbe);
    const geo = new THREE.PlaneGeometry(3400, 3400, 1, 1);
    geo.rotateX(-Math.PI / 2);
    this.deniz = new THREE.Mesh(geo, this.denizMat);
    this.deniz.position.y = KIYI.denizY;
    this.deniz.frustumCulled = false;
    this.deniz.renderOrder = 10;
    this.deniz.name = 'deniz';
    grup.add(this.deniz);
  }

  /** PBR ortam haritası: aynı gök gölgelendiricisinden (bulutsuz, yumuşak) */
  ortamUret(renderer) {
    const sahne = new THREE.Scene();
    const mat = this.gokMat.clone();
    mat.uniforms.uBulutAcik = { value: 0 };
    const kubbe = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mat);
    sahne.add(kubbe);
    // Alt yarı: deniz ve kıyı tonu (yansımalarda alttan gelen ışık)
    const alt = new THREE.Mesh(new THREE.CircleGeometry(49, 24), new THREE.MeshBasicMaterial({ color: '#2A3A44' }));
    alt.rotation.x = -Math.PI / 2;
    alt.position.y = -4;
    sahne.add(alt);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const hedef = pmrem.fromScene(sahne, 0.02, 0.1, 100);
    pmrem.dispose();
    kubbe.geometry.dispose();
    mat.dispose();
    alt.geometry.dispose();
    alt.material.dispose();
    return hedef.texture;
  }

  kaliteUygula(p) {
    this.profil = p;
    // Düşük kalitede deniz ayrıntısı biraz azalır (görünüm aynı kalır)
    this.denizMat.uniforms.uDetay.value = p.efekt === 'tam' ? 0.3 : 0.26;
  }

  guncelle(dt, { kamera, hareketAzalt }) {
    if (kamera) {
      this.kubbe.position.copy(kamera.position);
      this.deniz.position.x = Math.round(kamera.position.x / 50) * 50;
      this.deniz.position.z = Math.round(kamera.position.z / 50) * 50;
    }
    if (!hareketAzalt) {
      this.zaman += dt;
      if (this.zaman > 10000) this.zaman -= 10000;
      this.bulutKay = (this.bulutKay + dt * 0.0012) % 1;
    }
    this.denizMat.uniforms.uZaman.value = this.zaman;
    this.gokMat.uniforms.uBulutKay.value = this.bulutKay;
  }
}
