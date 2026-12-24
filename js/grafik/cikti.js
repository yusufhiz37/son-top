// Çıkış geçişi: sahne doğrusal renkte bir ara görüntüye (render target) çizilir, sonra tek bir tam ekran
// üçgeniyle tuvale aktarılır. Bu geçiş ton eşleme (ACES), sRGB dönüşümü ve isteğe bağlı FXAA yapar.
// Böylece çizim çözünürlüğü (render scale) ve MSAA örnek sayısı WebGL bağlamı yeniden kurulmadan
// kaliteye göre değişir. HTML arayüz bundan etkilenmez; yalnızca 3B sahne ölçeklenir.
import * as THREE from 'three';

const KOSE = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// FXAA: Timothy Lottes'in yaklaşımının sade, tek geçişli biçimi (beş örnekle kenar yönü, dört ek örnek).
// Kenar araması doğrusal renkten ucuz bir parlaklıkla yapılır; ton eşleme yalnız sonuca giren örneklere
// uygulanır (kenar olmayan pikselde bir, kenarda dört kez). Dokuz örneğin hepsini ton eşlemek Intel UHD'de
// ~6 ms tutuyordu.
const PARCA = /* glsl */ `
uniform sampler2D tKaynak;
uniform vec2 uPiksel;
uniform float uFxaa;
varying vec2 vUv;
vec3 oku(vec2 uv) { return texture2D(tKaynak, uv).rgb; }
vec3 ton(vec3 c) {
  #ifdef TONE_MAPPING
  c = toneMapping(c);
  #endif
  return clamp(c, 0.0, 1.0);
}
// Algısal parlaklığa yakın, ton eşlemesiz: l / (1 + l) sıkıştırması ve karekök
float parlak(vec3 c) { float l = dot(c, vec3(0.299, 0.587, 0.114)); return sqrt(l / (1.0 + l)); }
void main() {
  vec3 m = oku(vUv);
  vec3 renk;
  if (uFxaa > 0.5) {
    float lkb = parlak(oku(vUv + vec2(-1.0, 1.0) * uPiksel));
    float lkd = parlak(oku(vUv + vec2(1.0, 1.0) * uPiksel));
    float lgb = parlak(oku(vUv + vec2(-1.0, -1.0) * uPiksel));
    float lgd = parlak(oku(vUv + vec2(1.0, -1.0) * uPiksel));
    float lm = parlak(m);
    float enAz = min(lm, min(min(lkb, lkd), min(lgb, lgd)));
    float enCok = max(lm, max(max(lkb, lkd), max(lgb, lgd)));
    if (enCok - enAz > max(0.0312, enCok * 0.125)) {
      vec2 yon = vec2(-((lkb + lkd) - (lgb + lgd)), ((lkb + lgb) - (lkd + lgd)));
      float azalt = max((lkb + lkd + lgb + lgd) * 0.03125, 0.0078125);
      float enKucuk = 1.0 / (min(abs(yon.x), abs(yon.y)) + azalt);
      yon = clamp(yon * enKucuk, vec2(-8.0), vec2(8.0)) * uPiksel;
      vec3 a = 0.5 * (ton(oku(vUv + yon * (1.0 / 3.0 - 0.5))) + ton(oku(vUv + yon * (2.0 / 3.0 - 0.5))));
      vec3 b = a * 0.5 + 0.25 * (ton(oku(vUv - yon * 0.5)) + ton(oku(vUv + yon * 0.5)));
      // b'nin parlaklığı yerel aralığın dışına taşarsa yalnız yakın örnekler (a) kullanılır
      // (ton eşlenmiş rengin karekök parlaklığı, sıkıştırılmış doğrusal parlaklıkla yaklaşık aynı ölçekte)
      float lb = sqrt(dot(b, vec3(0.299, 0.587, 0.114)));
      renk = (lb < enAz || lb > enCok) ? a : b;
    } else {
      renk = ton(m);
    }
  } else {
    renk = ton(m);
  }
  gl_FragColor = vec4(renk, 1.0);
  #include <colorspace_fragment>
}`;
export class CiktiGecisi {
  /** @param {THREE.WebGLRenderer} renderer */
  constructor(renderer) {
    this.renderer = renderer;
    // Yarım kesirli ara görüntü (koyu tonlarda bantlaşma olmaz); desteklemeyen cihazda 8 bit
    const e = renderer.extensions;
    this.yariKesir = e.has('EXT_color_buffer_float') || e.has('EXT_color_buffer_half_float');
    this.olcek = 1;
    this.msaa = 0;
    this.fxaa = true;
    this.hedef = null;
    this.malzeme = new THREE.ShaderMaterial({
      uniforms: { tKaynak: { value: null }, uPiksel: { value: new THREE.Vector2() }, uFxaa: { value: 1 } },
      vertexShader: KOSE,
      fragmentShader: PARCA,
      depthTest: false,
      depthWrite: false,
      toneMapped: true,
    });
    const geo = new THREE.BufferGeometry();
    // Ekranı örten tek büyük üçgen
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.uclu = new THREE.Mesh(geo, this.malzeme);
    this.uclu.frustumCulled = false;
    this.sahne = new THREE.Scene();
    this.sahne.add(this.uclu);
    this.kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.boyut = new THREE.Vector2();
  }

  /** Çizim çözünürlüğü (tuval pikseline oran), MSAA örneği ve FXAA */
  ayarla({ olcek = this.olcek, msaa = this.msaa, fxaa = this.fxaa } = {}) {
    const degisti = olcek !== this.olcek || msaa !== this.msaa;
    this.olcek = olcek;
    this.msaa = msaa;
    this.fxaa = fxaa;
    if (degisti) this._kur();
  }

  _kur() {
    const r = this.renderer;
    r.getDrawingBufferSize(this.boyut);
    const w = Math.max(1, Math.round(this.boyut.x * this.olcek));
    const h = Math.max(1, Math.round(this.boyut.y * this.olcek));
    if (this.hedef && this.hedef.width === w && this.hedef.height === h && this.hedef.samples === Math.min(this.msaa, r.capabilities.maxSamples || 0)) return;
    this.hedef?.dispose();
    this.hedef = new THREE.WebGLRenderTarget(w, h, {
      type: this.yariKesir ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples: Math.min(this.msaa, r.capabilities.maxSamples || 0),
      depthBuffer: true,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    });
    this.malzeme.uniforms.uPiksel.value.set(1 / w, 1 / h);
  }

  /** Tuval boyutu değişince çağrılır */
  boyutla() {
    this._kur();
  }

  /** Bağlam yeniden kurulunca ara görüntü yeniden oluşturulur */
  yenile() {
    this.hedef?.dispose();
    this.hedef = null;
    this.portreHedef?.dispose();
    this.portreHedef = null;
    this.vitrinHedef?.dispose();
    this.vitrinHedef = null;
    this._kur();
  }

  /** Sahneyi ara görüntüye, sonra tuvale çizer */
  ciz(sahne, kamera) {
    if (!this.hedef) this._kur();
    this._aktar(sahne, kamera, this.hedef, this.fxaa);
  }

  /**
   * Kadro portresi: tuvalin sol alt köşesine w×h (CSS pikseli) bölge. Portre yakın plan olduğu için
   * kaliteden bağımsız 4 örnekli MSAA ile ayrı bir küçük ara görüntüye çizilir.
   */
  cizBolge(sahne, kamera, w, h, x = 0, y = 0, ad = 'portreHedef') {
    // x, y: bölgenin tuvaldeki sol alt köşesi (CSS pikseli). PROMPT-07 forma vitrini aynı yolu kullanır
    // (ad = 'vitrinHedef'): portre ve vitrin ara görüntüleri ayrıdır, boyut değişince birbirini yeniden kurdurmaz.
    const r = this.renderer;
    const pr = r.getPixelRatio();
    const pw = Math.max(1, Math.round(w * pr));
    const ph = Math.max(1, Math.round(h * pr));
    const t = this[ad];
    if (!t || t.width !== pw || t.height !== ph) {
      t?.dispose();
      this[ad] = new THREE.WebGLRenderTarget(pw, ph, {
        type: this.yariKesir ? THREE.HalfFloatType : THREE.UnsignedByteType,
        samples: Math.min(4, r.capabilities.maxSamples || 0),
        depthBuffer: true,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: false,
      });
    }
    r.getViewport(this._gorus ??= new THREE.Vector4());
    r.setViewport(x, y, w, h);
    r.setScissor(x, y, w, h);
    r.setScissorTest(true);
    this._aktar(sahne, kamera, this[ad], false);
    r.setScissorTest(false);
    r.setViewport(this._gorus);
  }

  /** Vitrin kapanınca ara görüntüsü bırakılır (bellek) */
  vitrinBirak() {
    this.vitrinHedef?.dispose();
    this.vitrinHedef = null;
  }

  _aktar(sahne, kamera, hedef, fxaa) {
    const r = this.renderer;
    r.setRenderTarget(hedef);
    r.render(sahne, kamera);
    r.setRenderTarget(null);
    const u = this.malzeme.uniforms;
    u.tKaynak.value = hedef.texture;
    u.uPiksel.value.set(1 / hedef.width, 1 / hedef.height);
    u.uFxaa.value = fxaa ? 1 : 0;
    r.render(this.sahne, this.kamera);
  }

  /** Bellek tahmini (bayt): yarım kesirli RGBA + derinlik, MSAA örnekleriyle */
  bellek() {
    if (!this.hedef) return 0;
    const n = this.hedef.width * this.hedef.height;
    return n * ((this.yariKesir ? 8 : 4) + 4) * Math.max(1, this.msaa) + (this.msaa ? n * 8 : 0);
  }

  dispose() {
    this.hedef?.dispose();
    this.portreHedef?.dispose();
    this.vitrinHedef?.dispose();
    this.malzeme.dispose();
    this.uclu.geometry.dispose();
  }
}
