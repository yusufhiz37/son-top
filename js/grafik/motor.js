// 3B motor: Three.js sahnesi, arena, oyuncu modelleri, top ve kamera.
// main.js bu modülü dinamik import ile yükler; hata olursa oyun dışı ekranlar çalışmaya devam eder.
import * as THREE from 'three';
import { Arena } from './arena.js';
import { ModelOrtak, OyuncuModeli } from './oyuncuModeli.js';
import { oyuncuSporcusu } from './sporcuTipleri.js';
import { KameraYonetici } from './kamera.js';
import { MenuSahnesi } from './menuSahnesi.js';
import { topDokusu, golgeLekesi, RENK } from './dokular.js';
import { topAdimi, yeniTop, cemberdenGectiMi } from '../oyun/fizik.js';
import { sutCikisi } from '../oyun/sut.js';
import { SAHA } from '../oyun/saha.js';
import { KALITE, SEVIYELER, AdaptifKalite, baslangicSeviyesi } from './kaliteProfili.js';
import { CiktiGecisi } from './cikti.js';
import { isimBuyuk, oyuncuBul } from '../veri/kadro.js';

/** GPU adı (otomatik kalitenin başlangıç seviyesi için); tarayıcı gizlerse boş */
function gpuAdi(gl) {
  try {
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch {
    return '';
  }
}

function yaziTipleriniBekle(sure = 1800) {
  if (!document.fonts?.load) return Promise.resolve();
  const yukle = Promise.all([
    document.fonts.load("800 64px 'Barlow Condensed'"),
    document.fonts.load("800 64px 'Barlow Condensed'", 'ŞİĞÜÇÖ'),
  ]).catch(() => {});
  return Promise.race([yukle, new Promise((r) => setTimeout(r, sure))]);
}

/** Ana ekranın tabelası (her karede yeni nesne üretilmesin) */
const MENU_TABELA = Object.freeze({ ben: 48, rakip: 50, saat: '0:08.0', alt: 'SON HÜCUM' });

export class Motor {
  constructor(canvas, { ayarlar, hareketAzalt }) {
    this.canvas = canvas;
    this.ayarlar = ayarlar;
    this.hareketAzalt = hareketAzalt;
    this.ekran = 'giris';
    this.mac = null;
    this.modeller = new Map();
    this._oyuncuListe = [];
    this._modelListe = [];
    this.modelHavuzu = new Map();
    this.yavasKare = 0;
    this.kareSayaci = 0;
    this.sonCizim = 0;
    this.kayipDinleyici = null;
    this.olcum = { toplam: 0, sayi: 0, sure: 0 };
  }

  async hazirla() {
    await yaziTipleriniBekle();
    // Kenar yumuşatma bağlamda değil çıkış geçişinde (MSAA ara görüntü ya da FXAA): kaliteyle değişebilir
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    if (!renderer.getContext()) throw new Error('WebGL bağlamı açılamadı');
    this.gpu = gpuAdi(renderer.getContext());
    this.otoBaslangic = baslangicSeviyesi({
      gpu: this.gpu,
      kaba: !!window.matchMedia?.('(pointer: coarse)').matches,
      cekirdek: navigator.hardwareConcurrency || 4,
      bellek: navigator.deviceMemory || 4,
    });
    this.uygulananKaliteAyari = this.ayarlar.kalite;
    this._adaptifKur();
    const istenen = this._istenenKalite();
    this.kalite = istenen;
    this.kp = KALITE[istenen];
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // Çıkış geçişi de bir çizim: sayaçlar karenin başında elle sıfırlanır (ölçümde sahnenin değerleri görünür)
    renderer.info.autoReset = false;
    this.renderer = renderer;
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.kayip = true;
      this.kayipDinleyici?.();
    });
    // Bağlam geri gelince Three.js dokuları ve programları yeniden yükler; GPU'da üretilen
    // ortam haritası ile ara görüntüler yeniden kurulur
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.kayip = false;
      const env = this.arena.ortamYenile();
      if (this.portreSahne) this.portreSahne.environment = env;
      if (this.vitrin) this.vitrin.sahne.environment = env;
      this.cikti.yenile();
      this.renderer.shadowMap.needsUpdate = true;
      this.boyutla();
      this.geriDinleyici?.();
    });

    const scene = new THREE.Scene();
    this.scene = scene;
    this.kamera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 1600);
    this.kameraYonetici = new KameraYonetici(this.kamera);

    this.cikti = new CiktiGecisi(renderer);
    this.arena = new Arena({ kalite: istenen, profil: this.kp, renderer });
    this.arena.kur(scene);
    this.arena.kaliteUygula(this.kp);

    // Top ve gölge lekesi
    // PROMPT-09 §12: top, parke ve formalar üstünde ayrılsın diye kendi dokusuyla hafif öz ışık alır
    // (dikişler koyu kalır; gölgede ve koyu boya alanında da turuncu okunur). Bütün kalite seviyelerinde aynı.
    const topDoku = topDokusu();
    const topMat = new THREE.MeshStandardMaterial({
      map: topDoku, roughness: 0.62, metalness: 0, emissiveMap: topDoku, emissive: new THREE.Color('#FFFFFF'), emissiveIntensity: 0.22,
    });
    this.top = new THREE.Mesh(new THREE.SphereGeometry(SAHA.topR, 28, 18), topMat);
    this.top.castShadow = false;
    this.top.receiveShadow = false;
    scene.add(this.top);
    const golgeDoku = golgeLekesi();
    this.golgeGeo = new THREE.PlaneGeometry(1, 1);
    this.golgeGeo.rotateX(-Math.PI / 2);
    this.topGolge = new THREE.Mesh(this.golgeGeo, new THREE.MeshBasicMaterial({ color: '#000', map: golgeDoku, transparent: true, depthWrite: false, opacity: 0.5 }));
    this.topGolge.renderOrder = 1;
    scene.add(this.topGolge);
    this.oyuncuGolgeMat = new THREE.MeshBasicMaterial({ color: '#000', map: golgeDoku, transparent: true, depthWrite: false, opacity: 0.38 });
    this.topGorsel = new THREE.Vector3(0, 1, 0);
    this.topKaynak = new THREE.Vector3();
    this.topSapma = new THREE.Vector3();
    this.topKaynakVar = false;
    this._eksen = new THREE.Vector3();

    // Aktif oyuncu halkası, baş işareti ve pas oku
    const turkuaz = new THREE.MeshBasicMaterial({ color: RENK.turkuaz, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false });
    this.halka = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.54, 48), turkuaz);
    this.halka.rotation.x = -Math.PI / 2;
    this.halka.renderOrder = 1;
    scene.add(this.halka);
    const isaretGeo = new THREE.ConeGeometry(0.13, 0.24, 3);
    isaretGeo.rotateX(Math.PI);
    this.isaret = new THREE.Mesh(isaretGeo, new THREE.MeshBasicMaterial({ color: RENK.turkuaz, toneMapped: false }));
    scene.add(this.isaret);
    const okSekli = new THREE.Shape();
    okSekli.moveTo(0.22, 0);
    okSekli.lineTo(-0.1, 0.17);
    okSekli.lineTo(-0.02, 0);
    okSekli.lineTo(-0.1, -0.17);
    okSekli.closePath();
    const okGeo = new THREE.ShapeGeometry(okSekli);
    okGeo.rotateX(-Math.PI / 2);
    this.pasOku = new THREE.Mesh(okGeo, new THREE.MeshBasicMaterial({ color: RENK.krem, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    this.pasOku.renderOrder = 1;
    scene.add(this.pasOku);
    // Doğrudan pas numaraları (Q basılıyken arkadaşların üstünde 1–4); tuval dokusu bir kez çizilir
    this.pasNumaralari = [1, 2, 3, 4].map((n) => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = 'rgba(8, 19, 33, 0.88)';
      g.beginPath();
      g.arc(64, 64, 56, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 9;
      g.strokeStyle = RENK.turkuaz;
      g.stroke();
      g.fillStyle = RENK.krem;
      g.font = '800 78px "Barlow Condensed", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(n), 64, 68);
      const doku = new THREE.CanvasTexture(c);
      doku.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: doku, depthTest: false, depthWrite: false, toneMapped: false }));
      s.scale.set(0.62, 0.62, 1);
      s.renderOrder = 5;
      s.visible = false;
      scene.add(s);
      return s;
    });

    this.modelOrtak = new ModelOrtak();
    this.menuSahnesi = new MenuSahnesi({
      scene, ortak: this.modelOrtak, top: this.top, menuTop: null, fileVur: (i) => this.arena.potalar[i].file.vur(1),
    });

    // Dinamik gölge kapalıyken menü sporcularının altında temas lekesi (havada durmuş görünmesinler)
    this.menuLekeler = this.menuSahnesi.golgeNoktalari.map((p) => {
      const l = new THREE.Mesh(this.golgeGeo, this.oyuncuGolgeMat);
      l.renderOrder = 1;
      l.scale.set(0.95, 1, 0.95);
      l.position.set(p.x, 0.008, p.z);
      this.menuSahnesi.grup.add(l);
      return l;
    });

    // Ana ekran için çembere giden top döngüsü
    this.menuTop = { ...yeniTop() };
    this.menuSahnesi.menuTop = this.menuTop;
    this.menuT = 0;
    this._menuAt();

    this.kaliteAyarla(istenen);
    // Kayıtlı kamera seçimi ilk açılışta da uygulanır (yalnız ayar değişince değil)
    if (this.ayarlar && this.ayarlar.kamera) this.kameraYonetici.secimAyarla(this.ayarlar.kamera);
    window.addEventListener('resize', () => this.boyutla());
    window.visualViewport?.addEventListener('resize', () => this.boyutla());
    // Telefon döndürülünce bazı tarayıcılar resize olayını boyut oturmadan verir: bir kare sonra yeniden ölç
    window.addEventListener('orientationchange', () => requestAnimationFrame(() => this.boyutla()));
    screen.orientation?.addEventListener?.('change', () => requestAnimationFrame(() => this.boyutla()));
    this.ekranDegisti(this.ekran);
    renderer.compile(scene, this.kamera);
    this._ciz(0);
  }

  // ------------------------------------------------------------ ayarlar ve boyut

  /** Elle seçilen seviye ya da otomatik denetleyicinin o anki seviyesi */
  _istenenKalite() {
    const k = this.ayarlar.kalite;
    if (SEVIYELER.includes(k)) return k;
    return this.adaptif?.seviye ?? this.otoBaslangic;
  }

  /** Otomatik modda denetleyici kurulur; Ultra'ya yalnızca masaüstü ayrı GPU başlangıcıyla çıkılabilir */
  _adaptifKur() {
    this._bekleyenKalite = null;
    if (this.ayarlar.kalite !== 'otomatik') {
      this.adaptif = null;
      return;
    }
    this.adaptif = new AdaptifKalite({
      seviye: this.otoBaslangic,
      enUst: this.otoBaslangic === 'yuksek' ? 'ultra' : 'yuksek',
    });
  }

  _pikselOrani() {
    const dpr = window.devicePixelRatio || 1;
    return Math.min(dpr, this.kp.pikselTavan);
  }

  boyutla() {
    if (!this.renderer) return;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.genislik = w;
    this.yukseklik = h;
    this.renderer.setPixelRatio(this._pikselOrani());
    this.renderer.setSize(w, h, false);
    this.cikti?.boyutla();
    this.kamera.aspect = w / Math.max(1, h);
    this.kamera.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = true;
    this.cizimGerekli = true;
  }

  /**
   * Seviyeyi bütün sistemlere uygular: çözünürlük, MSAA/FXAA, gölge, yansıma, ışık, efekt, seyirci, sporcu LOD.
   * @param {string} kalite
   * @param {{ oyuncular?: boolean }} [s] oyuncular=false: maç sürerken sporcu geometrisi bir sonraki maça kalır
   *   (otomatik geçişte maçın ortasında takılma olmasın diye)
   */
  kaliteAyarla(kalite, { oyuncular = true } = {}) {
    this.kalite = kalite;
    const kp = KALITE[kalite];
    this.kp = kp;
    const golge = kp.golge > 0;
    this.arena.kaliteUygula(kp);
    this.menuSahnesi?.golgeAc(golge);
    for (const l of this.menuLekeler ?? []) l.visible = !golge;
    this.cikti.ayarla({ olcek: kp.cozunurluk, msaa: kp.msaa, fxaa: kp.fxaa });
    if (oyuncular && this.mac) this.macBagla(this.mac, { kameraSifirla: false });
    for (const m of this.modeller.values()) {
      m.golgeAc(golge);
      if (m.golge) m.golge.visible = !golge && m.kok.visible;
    }
    this.boyutla();
  }

  ayarlariUygula(ayarlar, hareketAzalt) {
    // Ayar nesnesi main.js ile ortak; değişikliği son uygulanan değerle karşılaştır
    this.ayarlar = ayarlar;
    this.hareketAzalt = hareketAzalt;
    if (this.renderer && ayarlar.kalite !== this.uygulananKaliteAyari) {
      this.uygulananKaliteAyari = ayarlar.kalite;
      this._adaptifKur();
      this.kaliteAyarla(this._istenenKalite());
    }
    if (hareketAzalt) this._menuDondur();
    // Maç kamerası seçeneği (yayin | takip | genis): maç sırasında da hemen, yumuşak geçişle uygulanır
    this.kameraYonetici.secimAyarla(ayarlar.kamera);
    this.cizimGerekli = true;
  }

  ekranDegisti(ad) {
    this.ekran = ad;
    // Hızlı Maç ekranları (takım, forma, kadro, ayarlar) sahneyi kadro ekranı gibi geniş açıdan arka planda gösterir
    const mod = ad === 'giris' ? 'menu' : ad === 'hizli' ? 'kadro' : ad;
    if (ad !== 'hizli') this.vitrinGizle();
    if (ad !== 'oyun') this.sunumBitir();
    if (ad !== 'oyun') this._bekleyenKaliteUygula({ oyuncular: true });
    if (this.kartModu) this.kameraYonetici.modAyarla('kart');
    else this.kameraYonetici.modAyarla(mod);
    const macGorunur = (ad === 'oyun' || ad === 'sonuc') && this.mac;
    for (const m of this.modeller.values()) {
      m.kok.visible = !!macGorunur;
      if (m.golge) m.golge.visible = !!macGorunur && this.kp.golge === 0;
    }
    this.menuSahnesi?.goster(ad === 'giris' && !this.kartModu);
    this.cizimGerekli = true;
  }

  kartModunuAc() {
    this.kartModu = true;
    this.kameraYonetici.modAyarla('kart');
    this._menuDondur(0.5);
  }

  // ------------------------------------------------------------ maç bağlantısı

  /**
   * @param {object} mac
   * @param {object} [s]
   * @param {boolean} [s.kameraSifirla]
   * @param {Array<{anahtar: string, forma: object}>|null} [s.formalar] Hızlı Maç: [takım0, takım1] formaları
   *   (js/veri/takimRenkleri.js). Verilmezse Beşini Seç / Son 8 Saniye'nin açık ve koyu formaları giyilir.
   */
  macBagla(mac, { kameraSifirla = true, formalar } = {}) {
    if (formalar !== undefined) this.macFormalari = formalar;
    else if (kameraSifirla) this.macFormalari = null;
    // Yeni maç: ertelenen kalite yükseltmesi modeller kurulmadan uygulanır, ısıtma yeni programları derler
    if (kameraSifirla) this._bekleyenKaliteUygula({ oyuncular: false });
    this.mac = mac;
    for (const m of this.modeller.values()) {
      m.kok.visible = false;
      if (m.golge) m.golge.visible = false;
    }
    this.modeller.clear();
    const kp = this.kp;
    const lod = { detay: kp.oyuncuDetay, uzakDetay: kp.oyuncuUzakDetay, uzaklik: kp.oyuncuLodUzaklik, golgeVekili: true };
    const kullanilan = new Set();
    for (const o of mac.oyuncular) {
      // Hızlı Maç: takımın seçilen forması, oyuncunun gerçek numarası ve soyadı (metin). Beden ve yüz özgün
      // sporcu tasarımından gelir (oyuncuSporcusu); gerçek kişiye göre seçilmez.
      const kf = this.macFormalari?.[o.takim];
      const stil = kf
        ? { anahtar: kf.anahtar, forma: kf.forma, numara: o.veri.numara ?? null, soyad: isimBuyuk(o.veri, o.veri.kisa || '') }
        : o.takim === 0 ? 'acik' : 'koyu';
      // Sporcu kimliği kadrodaki aday sırasından gelir: taraf değişince aynı sporcu öbür takımda
      // aynı beden ve yüzle, yalnızca o takımın formasıyla görünür (rövanşta da aynı kalır).
      const kimlik = oyuncuSporcusu(o.poz, o.id, o.takim);
      // Havuz seviyeye göre ayrılır: seviye değişince o seviyenin modelleri bir kez kurulur, sonra yeniden kullanılır
      // Aynı tasarım aynı maçta iki kez sahadaysa (ileride takım sistemi) ikinci oyuncu ayrı model alır
      let anahtar = `${kimlik}-${lod.detay}-${lod.uzakDetay}`;
      for (let k = 2; kullanilan.has(anahtar); k++) anahtar = `${kimlik}-${lod.detay}-${lod.uzakDetay}#${k}`;
      kullanilan.add(anahtar);
      let model = this.modelHavuzu.get(anahtar);
      if (model) model.formaGiy(stil);
      else {
        model = new OyuncuModeli(kimlik, stil, this.modelOrtak, lod);
        model.golge = new THREE.Mesh(this.golgeGeo, this.oyuncuGolgeMat);
        model.golge.renderOrder = 1;
        model.golge.scale.set(0.95, 1, 0.95);
        this.scene.add(model.golge);
        this.scene.add(model.kok);
        this.modelHavuzu.set(anahtar, model);
      }
      if (kameraSifirla) model.araDegerSifirla();
      const golge = kp.golge > 0;
      model.golgeAc(golge);
      model.kok.visible = this.ekran === 'oyun' || this.ekran === 'sonuc';
      model.golge.visible = !golge && model.kok.visible;
      this.modeller.set(o, model);
    }
    this._golgeNoktalari = [...this.modeller.values()].map((m) => m.kok.position);
    // Kare döngüsü için düz diziler (Map yineleyicisi kare başına nesne üretir)
    this._oyuncuListe = [...this.modeller.keys()];
    this._modelListe = [...this.modeller.values()];
    if (kameraSifirla) {
      this.topKaynakVar = false;
      this.kameraYonetici.ilk = true;
    }
    // PROMPT-07 §2 (PROMPT-06 açık bulgusu): ilk saniyelerdeki gölgelendirici takılması. Yalnız compileAsync
    // yetmiyor: Intel UHD + ANGLE/D3D11'de derleme "hazır" dedikten sonra ilk gerçek çizim yine ~1,4 sn sürdü
    // (ölçüm: PERFORMANS-RAPORU.md). Bu yüzden maç kurulurken sahne bir kez küçük bir ara görüntüye çizilir; ilk
    // çizim maliyeti tıklamanın hemen ardına (kurulum anına) taşınır, sunum ve maç akarken donma olmaz.
    this._isit();
  }

  /** Maç sporcularını (iki ayrıntı seti ve gölge vekiliyle) ekran dışı 64×64 hedefe bir kez çizer */
  _isit() {
    if (!this.renderer || this.kayip) return;
    const eski = [];
    const ac = (o) => {
      eski.push(o, o.visible);
      o.visible = true;
    };
    for (const m of this._modelListe) {
      ac(m.kok);
      for (const set of m.setler) for (const p of Object.values(set)) ac(p);
    }
    const r = this.renderer;
    const onceki = r.getRenderTarget();
    try {
      this._isitHedef ??= new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType });
      r.shadowMap.needsUpdate = true;
      r.setRenderTarget(this._isitHedef);
      r.render(this.scene, this.kamera);
    } catch {
      /* ısıtma isteğe bağlı: hata oyunu durdurmaz */
    } finally {
      r.setRenderTarget(onceki);
      for (let i = 0; i < eski.length; i += 2) eski[i].visible = eski[i + 1];
      r.shadowMap.needsUpdate = true;
      this.cizimGerekli = true;
    }
  }

  /**
   * PROMPT-08 oyuncu değişikliği: saha yerinin oyuncu nesnesi aynı kalır, model yuvası da aynı kalır (sahada hep
   * 10 model). Model yalnızca giren oyuncunun numarası ve soyadıyla yeniden giyinir; beden ve yüz saha yerinin
   * özgün sporcu tasarımından gelir (oyuncuSporcusu, macBagla ile aynı kural). Yeni renderer ya da model kurulmaz.
   */
  oyuncuGuncelle(o) {
    const model = o ? this.modeller.get(o) : null;
    const kf = this.macFormalari?.[o?.takim];
    if (!model || !kf) return;
    model.formaGiy({ anahtar: kf.anahtar, forma: kf.forma, numara: o.veri.numara ?? null, soyad: isimBuyuk(o.veri, o.veri.kisa || '') });
    this.cizimGerekli = true;
  }

  _formaOnHazirla(o) {
    const mac = this.mac;
    const kf = this.macFormalari?.[o.takim];
    if (!mac || !kf) return;
    const model = this.modeller.get(mac.takimlar[o.takim].oyuncular[o.slot]);
    const veri = mac.oyuncuKaynagi(o.giren);
    if (!model || !veri) return;
    try {
      const k = this.modelOrtak.kitGiysi(model.kimlik, { anahtar: kf.anahtar, forma: kf.forma, numara: veri.numara ?? null, soyad: isimBuyuk(veri, veri.kisa || '') });
      if (k.forma.map && this.renderer?.initTexture) this.renderer.initTexture(k.forma.map);
      // Sayaç geri bırakılır: malzeme önbellekte boşta bekler (sınır aşılırsa en eskisi atılır)
      this.modelOrtak.kitBirak(k.anahtarlar);
    } catch {
      /* ön hazırlık isteğe bağlı */
    }
  }

  macCoz() {
    this.mac = null;
    if (this._formaKuyrugu) this._formaKuyrugu.length = 0;
    for (const m of this.modeller.values()) {
      m.kok.visible = false;
      if (m.golge) m.golge.visible = false;
    }
    this.modeller.clear();
    this._oyuncuListe = [];
    this._modelListe = [];
  }

  /** Maç olayları: file, sayı, blok */
  olay(o) {
    // PROMPT-08: değişiklik istenince girenin forması (numara + soyad dokusu) önceden üretilir ve GPU'ya
    // yüklenir; değişiklik ölü topta uygulandığında takılma olmaz (istek çoğunlukla menüde, oyun dururken gelir)
    if (o.tur === 'degisiklikIstendi') (this._formaKuyrugu ??= []).push(o);
    if (!this.arena) return;
    if (o.tur === 'file') {
      const p = this.arena.potalar[o.isaret > 0 ? 0 : 1];
      p?.file.vur(0.9);
    } else if (o.tur === 'basket') {
      this.arena.tribunTepkisi(o.takim === 0 ? 1 : 0.45);
    } else if (o.tur === 'blok') {
      this.arena.tribunTepkisi(0.5);
    }
  }

  /** Dünya noktasının ekran konumu (piksel). Dönen nesne her çağrıda yeniden kullanılır: değeri hemen okuyun. */
  ekranKonumu(x, y, z) {
    const v = (this._ekranV ??= new THREE.Vector3()).set(x, y, z).project(this.kamera);
    const s = (this._ekranS ??= { x: 0, y: 0, onde: false });
    s.x = (v.x * 0.5 + 0.5) * this.genislik;
    s.y = (-v.y * 0.5 + 0.5) * this.yukseklik;
    s.onde = v.z < 1;
    return s;
  }

  modelBoyu(o) {
    const m = this.modeller.get(o);
    return m ? m.olcu.b : 2;
  }

  // ------------------------------------------------------------ ana ekran topu

  _menuAt() {
    // Kameraya yakın, potanın sol önünden yumuşak bir atış: top kadrajın içinde yükselip iner
    const bas = { x: 9.3, y: 2.3, z: 1.7 };
    const r = { gauss: () => 0 };
    const c = sutCikisi({ bas, isaret: 1, tur: 'sut', sigma: 0, rastgele: r, panyaIste: false });
    Object.assign(this.menuTop, { x: bas.x, y: bas.y, z: bas.z, vx: c.vx, vy: c.vy, vz: c.vz, fileIcinde: 0 });
    this.menuT = 0;
    this.menuDonuk = false;
  }

  _menuDondur(oran = 0.62) {
    // Hareket azaltılınca top uçuşun belli bir anında sabit durur
    this._menuAt();
    const sure = 0.9 * oran;
    for (let t = 0; t < sure; t += 1 / 240) topAdimi(this.menuTop, 1 / 240, null);
    this.menuDonuk = true;
  }

  _menuIlerlet(dt) {
    if (this.menuDonuk) {
      if (!this.hareketAzalt && !this.kartModu) this._menuAt();
      return;
    }
    if (this.hareketAzalt) {
      this._menuDondur();
      return;
    }
    const adim = 1 / 240;
    const n = Math.min(60, Math.round(dt / adim));
    for (let i = 0; i < n; i++) {
      const ox = this.menuTop.x;
      const oy = this.menuTop.y;
      const oz = this.menuTop.z;
      const olaylar = [];
      topAdimi(this.menuTop, adim, olaylar);
      if (cemberdenGectiMi(ox, oy, oz, this.menuTop, 1)) this.arena.potalar[0].file.vur(1);
    }
    this.menuT += dt;
    if (this.menuT > 3.1) this._menuAt();
  }

  // ------------------------------------------------------------ kare

  /**
   * @param {number} dt Gerçek geçen süre (sınırlı)
   * @param {object} d { alfa, kontrolEdilen, pasHedefi, saat }
   */
  kare(dt, d = {}) {
    if (!this.renderer || this.kayip) return;
    const ekran = this.ekran;
    const vitrin = ekran === 'hizli' && this.vitrin?.aktif;
    // Kadro ve Hızlı Maç ekranlarında sahne arka planda; daha seyrek çizilir. Forma vitrini açıkken iki
    // sporcu döndüğü için her kare çizilir (hareket azaltılınca vitrin durur, yalnız gerektiğinde çizilir).
    if (ekran === 'kadro' || (ekran === 'hizli' && (!vitrin || this.hareketAzalt)) || (ekran === 'giris' && this.hareketAzalt)) {
      this.sonCizim += dt;
      // Kadro ekranında sahne koyu perdenin arkasında: saniyede bir çizilir. Hareketi azaltılmış ana ekranda
      // hiçbir şey kıpırdamaz: yalnızca gerektiğinde (ekran, ayar, boyut, portre isteği) yeniden çizilir.
      const aralik = ekran === 'kadro' || (ekran === 'hizli' && !this.hareketAzalt) ? 1 : Infinity;
      if (this.sonCizim < aralik && !this.cizimGerekli) return;
      dt = Math.min(this.sonCizim, 0.25);
      this.sonCizim = 0;
    }
    if (vitrin) this._vitrinIlerlet(dt);
    // PROMPT-09: değişiklik ön hazırlığı kare başına en çok bir forma (dört istek tek karede ~180 ms takılıyordu)
    if (this._formaKuyrugu?.length) this._formaOnHazirla(this._formaKuyrugu.shift());
    this.cizimGerekli = false;
    this._pt = this.profil ? performance.now() : 0;

    const mac = this.mac;
    const macModu = (ekran === 'oyun' || ekran === 'sonuc') && mac;
    let topKonum;

    if (macModu) {
      // PROMPT-06: bağlam nesnesi ve Map yineleyicisi kare başına üretilmez (önceden her kare yeni nesne)
      const baglam = (this._baglam ??= { mac: null, alfa: 1, hareketAzalt: false });
      const alfa = d.alfa ?? 1;
      baglam.mac = mac;
      baglam.alfa = alfa;
      baglam.hareketAzalt = this.hareketAzalt;
      const OL = this._oyuncuListe;
      const ML = this._modelListe;
      for (let i = 0; i < ML.length; i++) {
        const m = ML[i];
        m.guncelle(dt, OL[i], baglam);
        if (m.golge && m.golge.visible) m.golge.position.set(m.kok.position.x, 0.008, m.kok.position.z);
      }
      this._pz('oyuncular');
      // Topun görünen yeri: elde ise modelin eli, havada ise fizik (iki adım arası ara değerli)
      const t = mac.top;
      const sahipModel = t.sahip ? this.modeller.get(t.sahip) : null;
      const kaynak = (this._kaynak ??= new THREE.Vector3());
      if (sahipModel && sahipModel.topVar) kaynak.copy(sahipModel.topDunya);
      else kaynak.set(t.onX + (t.x - t.onX) * alfa, t.onY + (t.y - t.onY) * alfa, t.onZ + (t.z - t.onZ) * alfa);
      if (this.topKaynakVar && kaynak.distanceTo(this.topKaynak) > 0.5) {
        // Kaynak sıçradı (oyuna sokma, el değişimi): görüntü kopmasın diye farkı yumuşat
        this.topSapma.copy(this.topGorsel).sub(kaynak);
      }
      this.topKaynak.copy(kaynak);
      this.topKaynakVar = true;
      this.topSapma.multiplyScalar(Math.exp(-dt * 12));
      this.topGorsel.copy(kaynak).add(this.topSapma);
      topKonum = this.topGorsel;
      // Uçarken geri dönüş
      if (!t.sahip) {
        const v = Math.hypot(t.vx, t.vz);
        if (v > 0.3) {
          this.top.rotateOnWorldAxis(this._eksen.set(-t.vz / v, 0, t.vx / v), -dt * Math.min(14, 3 + v * 1.2));
        }
      } else if (sahipModel) {
        this.top.rotation.y += dt * 2;
      }
      this._gostergeler(dt, d);
      // Skor tabelası
      const tb = (this._tabelaVeri ??= { ben: 0, rakip: 0, saat: '', alt: '' });
      tb.ben = mac.skor[0];
      tb.rakip = mac.skor[1];
      tb.saat = d.saat || '';
      tb.alt = d.evre || '';
      this.arena.tabela.ciz(tb);
    } else if (ekran === 'giris' && !this.kartModu && this.menuSahnesi) {
      // Ana menü: top süren ve şut atan sporcular (yalnızca bu ekranda güncellenir)
      topKonum = this.topGorsel.copy(this.menuSahnesi.guncelle(dt, this.hareketAzalt));
      if (!this.kp.golge) this.menuLekeler.forEach((l, i) => l.position.set(this.menuSahnesi.golgeNoktalari[i].x, 0.008, this.menuSahnesi.golgeNoktalari[i].z));
      this._pz('menuSahnesi');
      const v = Math.hypot(this.menuTop.vx, this.menuTop.vz);
      if (this.menuSahnesi.ucusta && v > 0.3 && !this.hareketAzalt) {
        this.top.rotateOnWorldAxis(this._eksen.set(-this.menuTop.vz / v, 0, this.menuTop.vx / v), -dt * 9);
      }
      this.halka.visible = false;
      this.isaret.visible = false;
      this.pasOku.visible = false;
      this._pasNoGizle();
      this.arena.tabela.ciz(MENU_TABELA);
    } else {
      this._menuIlerlet(dt);
      topKonum = this.topGorsel.set(this.menuTop.x, this.menuTop.y, this.menuTop.z);
      const v = Math.hypot(this.menuTop.vx, this.menuTop.vz);
      if (v > 0.3 && !this.menuDonuk) {
        this.top.rotateOnWorldAxis(this._eksen.set(-this.menuTop.vz / v, 0, this.menuTop.vx / v), -dt * 9);
      }
      this.halka.visible = false;
      this.isaret.visible = false;
      this.pasOku.visible = false;
      this._pasNoGizle();
      this.arena.tabela.ciz(MENU_TABELA);
    }
    this.top.position.copy(topKonum);
    this.top.visible = true;
    const h = Math.max(0, topKonum.y - SAHA.topR);
    const olcek = 0.34 + 0.06 * h;
    this.topGolge.scale.set(olcek, 1, olcek);
    this.topGolge.position.set(topKonum.x, 0.006, topKonum.z);
    this.topGolge.material.opacity = 0.55 * Math.max(0.12, 1 - h / 5.5);
    this.topGolge.visible = Math.abs(topKonum.x) < 17 && Math.abs(topKonum.z) < 10;

    this._pz('digerGuncelleme');
    this.arena.guncelle(dt, { top: macModu ? topKonum : this.menuTop, hareketAzalt: this.hareketAzalt, kamera: this.kamera });
    this._pz('arena');
    // Kamera: kontrol edilen oyuncu kadrajda tutulur, topun hızı kadar önden bakılır.
    // Girdi nesnesi bir kez üretilir, her kare yalnız alanları doldurulur (kamera.js kameraGirdisi).
    const kg = (this._kameraGirdi ??= {
      genislik: 1, yukseklik: 1, hareketAzalt: false,
      top: null, topHizX: 0, topHizZ: 0, topDurum: null,
      aktif: null, sutcu: null, potaX: null, hizliHucum: false,
    });
    kg.genislik = this.genislik;
    kg.yukseklik = this.yukseklik;
    kg.hareketAzalt = !!this.hareketAzalt;
    kg.aktif = null;
    kg.sutcu = null;
    if (macModu) {
      const am = d.kontrolEdilen ? this.modeller.get(d.kontrolEdilen) : null;
      if (am) kg.aktif = am.kok.position;
      const t = mac.top;
      const kaynak = t.sahip || t;
      kg.top = topKonum;
      kg.topHizX = kaynak.vx || 0;
      kg.topHizZ = kaynak.vz || 0;
      kg.topDurum = t.durum;
      if (t.durum === 'sut' && t.sut && t.sut.atan) {
        const sm = this.modeller.get(t.sut.atan);
        kg.sutcu = sm ? sm.kok.position : t.sut.atan;
      }
      kg.potaX = mac.takimIsareti(mac.hucumTakimi) * SAHA.potaX;
      const hh = mac.ai && mac.ai.hizliHucum;
      kg.hizliHucum = !!(hh && hh[mac.hucumTakimi]);
    } else {
      kg.top = null;
      kg.topHizX = 0;
      kg.topHizZ = 0;
      kg.topDurum = null;
      kg.potaX = null;
      kg.hizliHucum = false;
    }
    this.kameraYonetici.guncelle(dt, kg);
    this._pz('kamera');
    // Sporcu ayrıntısı kameraya uzaklığa göre; gölge kamerası gölge düşürenlere sığdırılır
    const kp = this.kamera.position;
    let noktalar = null;
    if (macModu) {
      for (const m of this.modeller.values()) m.lodSec(kp);
      noktalar = this._golgeNoktalari;
    } else if (ekran === 'giris' && !this.kartModu && this.menuSahnesi) {
      noktalar = this.menuSahnesi.golgeNoktalari;
    }
    if (noktalar) this.arena.golgeCercevesi(noktalar);
    // Gölge haritası yalnızca gölge düşürenler hareket ederken yeniden çizilir
    const sm = this.renderer.shadowMap;
    const hareketli = !!macModu || (ekran === 'giris' && !this.kartModu && !this.hareketAzalt);
    if (hareketli !== sm.autoUpdate) {
      sm.autoUpdate = hareketli;
      sm.needsUpdate = true;
    }
    this._ciz(dt);
    if (ekran === 'oyun' || (ekran === 'giris' && !this.hareketAzalt)) this._performansIzle(d.gercekDt ?? dt);
  }

  _gostergeler(dt, d) {
    const o = d.kontrolEdilen;
    const m = o ? this.modeller.get(o) : null;
    const goster = this.ekran === 'oyun' && m && this.mac.durum !== 'bitti';
    this.halka.visible = !!goster;
    this.isaret.visible = !!goster;
    // Gösterge salınımı kare süresinden ilerleyen kendi saatiyle (kare adımlı kayıtta da doğru hızda)
    this._gostergeSaati = (this._gostergeSaati || 0) + dt;
    if (goster) {
      const p = m.kok.position;
      this.halka.position.set(p.x, 0.014, p.z);
      const nabiz = this.hareketAzalt ? 1 : 1 + 0.05 * Math.sin((this._gostergeSaati * 1000) / 160);
      this.halka.scale.setScalar(nabiz);
      const sallan = this.hareketAzalt ? 0 : 0.05 * Math.sin((this._gostergeSaati * 1000) / 220);
      this.isaret.position.set(p.x, p.y + m.olcu.b + 0.42 + sallan, p.z);
      this.isaret.rotation.y += this.hareketAzalt ? 0 : dt * 1.5;
    }
    const h = d.pasHedefi;
    const hm = h ? this.modeller.get(h) : null;
    // QA-004: şut hazırlığı ya da bırakışı sırasında eski pas önerisi ekranda kalmaz
    const sutta = !!(o && o.eylem && o.eylem.tur === 'sut');
    this.pasOku.visible = !!(goster && hm && this.mac.top.sahip === o && !sutta);
    if (this.pasOku.visible) {
      const a = m.kok.position;
      const b = hm.kok.position;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l = Math.hypot(dx, dz) || 1;
      this.pasOku.position.set(b.x - (dx / l) * 0.85, 0.02, b.z - (dz / l) * 0.85);
      this.pasOku.rotation.y = -Math.atan2(dz, dx);
    }
    // Doğrudan pas numaraları: arkadaşın başının üstünde (kamera hep aynı yandan baktığı için okunur)
    const L = goster ? d.pasNumaralari : null;
    for (let i = 0; i < 4; i++) {
      const s = this.pasNumaralari[i];
      const a = L ? L[i] : null;
      const am = a ? this.modeller.get(a) : null;
      s.visible = !!am;
      if (am) {
        const p = am.kok.position;
        s.position.set(p.x, p.y + am.olcu.b + 0.62, p.z);
      }
    }
  }

  _pasNoGizle() {
    for (let i = 0; i < 4; i++) this.pasNumaralari[i].visible = false;
  }

  /** Otomatik kalite: gerçek kare süreleri denetleyiciye verilir, seviye değişirse uygulanır */
  _performansIzle(dt) {
    if (!this.adaptif || this._bekleyenKalite) return;
    const yeni = this.adaptif.kare(dt);
    if (!yeni || yeni === this.kalite) return;
    // PROMPT-07: yansıma ya da ışık sayısı değişince bütün malzemeler yeniden derlenir (Intel UHD'de ~0,8 sn tek
    // kare donma). Maç ekranında YÜKSELTME bir sonraki maç kurulumuna (ısıtmadan önce) ya da ekran değişimine
    // ertelenir; o sırada ölçüm durur, art arda iki seviye çıkılmaz. DÜŞÜRME hemen uygulanır: cihaz zorlanıyordur.
    // "Geri al" (yükseltilmiş seviye dikey eşitlemeyi sık kaçırıyor, ~52 kare/sn) da yumuşak bir düşüştür: maç içinde
    // derleme donması yerine maç sonuna ertelenir. Ağır yavaşlıkta ('düşür') hemen uygulanır.
    const yukselis = SEVIYELER.indexOf(yeni) > SEVIYELER.indexOf(this.kalite);
    if ((yukselis || this.adaptif.sonNeden === 'geri al') && this.ekran === 'oyun') {
      this._bekleyenKalite = yeni;
      return;
    }
    this.kaliteAyarla(yeni, { oyuncular: this.ekran !== 'oyun' });
  }

  /** Ertelenen otomatik yükseltmeyi uygular (maç kurulumunda ya da maç ekranından çıkınca) */
  _bekleyenKaliteUygula({ oyuncular }) {
    const k = this._bekleyenKalite;
    if (!k) return;
    this._bekleyenKalite = null;
    if (k !== this.kalite && this.ayarlar?.kalite === 'otomatik') this.kaliteAyarla(k, { oyuncular });
  }

  /** Profil açıksa son işaretten bu yana geçen süreyi bölüme yazar */
  _pz(ad) {
    const P = this.profil;
    if (!P) return;
    const t = performance.now();
    P.ekle(ad, t - this._pt);
    this._pt = t;
  }

  _ciz() {
    const P = this.profil;
    if (P) this._pt = performance.now();
    this.renderer.info.reset();
    this._portreIsle();
    this._pz('portre');
    if (P) {
      // Sahne matrisleri ayrı ölçülür, sonra çizim kendi güncellemesini atlar
      this.scene.updateMatrixWorld();
      this._pz('matris');
      this.scene.matrixWorldAutoUpdate = false;
    }
    this.cikti.ciz(this.scene, this.kamera);
    if (this.ekran === 'hizli' && this.vitrin?.aktif) this._vitrinCiz();
    if (P) {
      this.scene.matrixWorldAutoUpdate = true;
      this._pz('render');
      if (P.gpuSenkron) {
        const gl = this.renderer.getContext();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this._pikselTampon ??= new Uint8Array(4));
        this._pz('gpuBekleme');
      }
      P.ekle('cizimSayisi', this.renderer.info.render.calls);
      P.ekle('ucgen', this.renderer.info.render.triangles);
    }
  }

  // ------------------------------------------------------------ kadro portreleri

  /**
   * Kadro ve eşleşme ekranı için sporcu portresi. Yeni bir WebGL bağlamı açılmaz: aynı
   * renderer ana çizimden hemen önce tuvalin köşesine portreyi çizer, görüntü 2B tuvale
   * kopyalanır ve önbelleğe alınır (her portre bir kez çizilir). Ana çizim köşeyi hemen örter.
   * @param {'acik'|'koyu'} stil Takım biçimi (forma ve beden tipi)
   * @param {string} poz
   * @param {'sag'|'sol'} aci Portrenin baktığı yan
   * @returns {Promise<string|null>} PNG veri adresi
   */
  portreAl(stil, kimlik, aci = 'sag') {
    const anahtar = `${stil}-${kimlik}-${aci}`;
    this.portreler ??= new Map();
    const var_ = this.portreler.get(anahtar);
    if (var_) return var_.soz;
    let coz;
    const soz = new Promise((r) => (coz = r));
    this.portreler.set(anahtar, { soz });
    (this.portreKuyrugu ??= []).push({ anahtar, stil, kimlik, aci, coz });
    this.cizimGerekli = true;
    return soz;
  }

  _portreSahnesi() {
    if (this.portreSahne) return this.portreSahne;
    const s = this._studyoSahnesi();
    this.portreSahne = s;
    this.portreKamera = new THREE.PerspectiveCamera(24, 0.78, 0.1, 30);
    this.portreModeller = new Map();
    const topGeo = this.top.geometry;
    this.portreTop = new THREE.Mesh(topGeo, this.top.material);
    s.add(this.portreTop);
    return s;
  }

  /** Portre ve forma vitrini için stüdyo: koyu degrade arka plan, sıcak ana ışık, turuncu ve turkuaz kenar ışıkları */
  _studyoSahnesi() {
    const s = new THREE.Scene();
    s.environment = this.arena.ortamHaritasi;
    s.environmentIntensity = 0.45;
    // Arka plan: koyu lacivertten antrasite yumuşak geçiş, arkada sıcak bir ışık lekesi
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#1A2636');
    gr.addColorStop(0.65, '#0E1A2A');
    gr.addColorStop(1, '#081321');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 128);
    const doku = new THREE.CanvasTexture(c);
    doku.colorSpace = THREE.SRGBColorSpace;
    s.background = doku;
    s.add(new THREE.HemisphereLight('#7f9cc4', '#5a4634', 1.1));
    const ana = new THREE.DirectionalLight('#FFE3C4', 2.4);
    ana.position.set(3, 5, 4);
    const kenar = new THREE.DirectionalLight('#FF8E52', 1.6);
    kenar.position.set(-4, 3, -3);
    const kenar2 = new THREE.DirectionalLight('#5FE6D8', 0.9);
    kenar2.position.set(-3, 2.5, 4);
    s.add(ana, kenar, kenar2);
    return s;
  }

  // ------------------------------------------------------------ forma vitrini (PROMPT-07 §9)

  /**
   * Forma seçiminde iki özgün sporcu (en çok iki önizleme modeli), verilen ekran öğesinin dikdörtgenine
   * aynı renderer ile çizilir (yeni bağlam ya da sahne kopyası yok). Sporcular yavaşça döner: önü ve arkası
   * (numara, soyad) görünür. Hareket azaltılınca durur; vitrinCevir() ile arkası gösterilir.
   * @param {HTMLElement} el  şeffaf önizleme alanı
   * @param {{ benim: {forma, numara?, soyad?, takim}, rakip?: {forma, numara?, soyad?, takim} }} bilgi
   */
  vitrinGoster(el, bilgi) {
    if (!this.renderer || !el || !bilgi?.benim) return;
    let v = this.vitrin;
    if (!v) {
      const sahne = this._studyoSahnesi();
      sahne.environment = this.arena.ortamHaritasi;
      v = this.vitrin = {
        sahne,
        kamera: new THREE.PerspectiveCamera(26, 1, 0.1, 40),
        modeller: [null, null],
        aci: 0.5,
        aktif: false,
        el: null,
        kirli: true,
        x: 0, y: 0, w: 0, h: 0,
        girdi: null,
      };
      v.isaretle = () => {
        v.kirli = true;
        this.cizimGerekli = true;
      };
    }
    if (v.el !== el) {
      v.gozlem?.disconnect();
      v.el = el;
      if (window.ResizeObserver) {
        v.gozlem = new ResizeObserver(v.isaretle);
        v.gozlem.observe(el);
      }
    }
    if (!v.aktif) {
      window.addEventListener('resize', v.isaretle);
      document.addEventListener('scroll', v.isaretle, { capture: true, passive: true });
    }
    v.aktif = true;
    v.kirli = true;
    // Takım 0 birinci tasarımlar, takım 1 ikinci tasarımlar (maçtaki eşlemeyle aynı); kanat oyuncusu bedeni
    const kur = (i, b, kimlik) => {
      if (!b) {
        if (v.modeller[i]) v.modeller[i].kok.visible = false;
        return;
      }
      // Soyadı büyük harfi oyuncunun diline göre (Türkçe i → İ yalnız Türkçe adlarda; maçtakiyle aynı kural)
      const ov = b.oyuncu ? oyuncuBul(b.oyuncu) : null;
      const soyad = ov ? isimBuyuk(ov, b.soyad || '') : (b.soyad || '').toLocaleUpperCase('en-US');
      const spec = { anahtar: `${b.takim}-${b.forma.tur}`, forma: b.forma, numara: b.numara ?? null, soyad };
      let m = v.modeller[i];
      if (!m) {
        m = new OyuncuModeli(kimlik, spec, this.modelOrtak);
        m.golgeAc(false);
        v.sahne.add(m.kok);
        v.modeller[i] = m;
      } else m.formaGiy(spec);
      m.kok.visible = true;
    };
    kur(0, bilgi.benim, 'SF1');
    kur(1, bilgi.rakip, 'SF2');
    v.tek = !bilgi.rakip;
    v.girdi ??= { ...v.modeller[0].girdi, v: 0, lvx: 0, lvz: 0, adim: 0, y: 0, sahip: false, tutuyor: false, sut: null, pasT: null, blok: false,
      savunma: false, savunmaSut: false, kutlama: false, pasBekle: false, surmeFazi: 0, bakis: null, hareketAzalt: false };
    // İlk duruş oturur (bekleme animasyonu bir saniye ilerletilir)
    for (const m of v.modeller) if (m && m.kok.visible) for (let k = 0; k < 30; k++) m.canlandir(1 / 30, v.girdi);
    this.cizimGerekli = true;
  }

  /** Hareket azaltılmışken önden arkaya (ve geri) çevirir */
  vitrinCevir() {
    if (!this.vitrin) return;
    this.vitrin.aci += Math.PI;
    this.cizimGerekli = true;
  }

  vitrinGizle() {
    const v = this.vitrin;
    if (!v || !v.aktif) return;
    v.aktif = false;
    window.removeEventListener('resize', v.isaretle);
    document.removeEventListener('scroll', v.isaretle, { capture: true });
    v.gozlem?.disconnect();
    v.gozlem = null;
    v.el = null;
    // Vitrin modelleri gizli kalır ve güncellenmez; ara görüntü bırakılır
    for (const m of v.modeller) if (m) m.kok.visible = false;
    this.cikti.vitrinBirak();
    this.cizimGerekli = true;
  }

  _vitrinIlerlet(dt) {
    const v = this.vitrin;
    if (!this.hareketAzalt) v.aci += dt * 0.42;
    v.girdi.hareketAzalt = !!this.hareketAzalt;
    for (let i = 0; i < 2; i++) {
      const m = v.modeller[i];
      if (!m || !m.kok.visible) continue;
      m.kok.rotation.y = v.aci;
      if (!this.hareketAzalt) m.canlandir(dt, v.girdi);
    }
  }

  _vitrinCiz() {
    const v = this.vitrin;
    if (v.kirli) {
      v.kirli = false;
      const r = v.el.getBoundingClientRect();
      const c = this.canvas.getBoundingClientRect();
      v.w = Math.round(Math.min(r.right, c.right) - Math.max(r.left, c.left));
      v.h = Math.round(Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top));
      v.x = Math.round(Math.max(r.left, c.left) - c.left);
      v.y = Math.round(c.bottom - Math.min(r.bottom, c.bottom));
      // Kısmen görünürse kadraj tam öğeye göre kurulur, yalnız görünen kısım çizilir
      v.tamW = r.width;
      v.tamH = r.height;
    }
    if (v.w < 24 || v.h < 24) return;
    const ikili = !v.tek;
    const [a, b] = v.modeller;
    if (a) a.kok.position.set(ikili ? -0.62 : 0, 0, 0);
    if (b) b.kok.position.set(0.62, 0, 0);
    const k = v.kamera;
    const oran = v.tamW / Math.max(1, v.tamH);
    const yariDikey = Math.tan((k.fov * Math.PI) / 360);
    const H = Math.max(a?.olcu.b ?? 2, b?.olcu.b ?? 2);
    const genis = ikili ? 1.45 : 0.75;
    const uzak = Math.max((H * 0.6) / yariDikey, genis / (yariDikey * oran)) + 0.6;
    k.aspect = oran;
    k.position.set(0, H * 0.55, uzak);
    k.lookAt(0, H * 0.5, 0);
    // Görünen kısım tam öğenin bir parçasıysa görüş kaydırmayla kırpılır
    if (v.w !== Math.round(v.tamW) || v.h !== Math.round(v.tamH)) {
      k.setViewOffset(v.tamW, v.tamH, 0, 0, v.w, v.h);
    } else k.clearViewOffset();
    k.updateProjectionMatrix();
    this.cikti.cizBolge(v.sahne, k, v.w, v.h, v.x, v.y, 'vitrinHedef');
  }

  /** Vitrin durumu (test ve performans ölçümü) */
  vitrinDurumu() {
    const v = this.vitrin;
    return { aktif: !!v?.aktif, model: v ? v.modeller.filter((m) => m && m.kok.visible).length : 0, kitMalzemesi: this.modelOrtak.kitSayisi() };
  }

  // ------------------------------------------------------------ karşılaşma sunumu (PROMPT-07 §13)

  /** Sunum kamerası: sahanın üstünden geniş bir yayla yayın açısına iner. Hareket azaltılınca sabit geniş plan. */
  sunumBaslat(sure = 4) {
    this.kameraYonetici.sunumBaslat(sure);
    this.cizimGerekli = true;
  }

  sunumBitir() {
    if (!this.kameraYonetici?.sunumda) return;
    this.kameraYonetici.sunumBitir();
    this.cizimGerekli = true;
  }

  _portreIsle() {
    const is = this.portreKuyrugu?.shift();
    if (!is) return;
    try {
      const s = this._portreSahnesi();
      // Portre modeli sporcu başına bir tane; takım değişince yalnızca forma değişir
      let model = this.portreModeller.get(is.kimlik);
      if (!model) {
        model = new OyuncuModeli(is.kimlik, is.stil, this.modelOrtak);
        model.golgeAc(false);
        s.add(model.kok);
        this.portreModeller.set(is.kimlik, model);
      }
      model.formaGiy(is.stil);
      for (const m of this.portreModeller.values()) m.kok.visible = m === model;
      // Duruş: pivot, uzun forvet ve sol bakan oyun kurucu topu iki elle tutar; diğerleri kendi bekleme duruşunda
      const poz = model.poz;
      const tutar = poz === 'C' || poz === 'PF' || (poz === 'PG' && is.aci === 'sol');
      const girdi = { ...model.girdi, v: 0, lvx: 0, lvz: 0, adim: 0, y: 0, sahip: tutar, tutuyor: tutar, sut: null, pasT: null, blok: false,
        savunma: false, savunmaSut: false, kutlama: false, pasBekle: false, surmeFazi: 0, bakis: null, hareketAzalt: false };
      model.kok.position.set(0, 0, 0);
      model.kok.rotation.y = 0;
      for (let i = 0; i < 90; i++) model.canlandir(1 / 30, girdi);
      model.kok.updateMatrixWorld(true);
      this.portreTop.visible = tutar && model.topVar;
      if (this.portreTop.visible) this.portreTop.position.copy(model.topDunya);
      const H = model.olcu.b;
      const a = is.aci === 'sag' ? 0.5 : -0.5;
      const hedefY = H * 0.7;
      const uzak = H * 1.75;
      this.portreKamera.position.set(Math.cos(a) * uzak, hedefY + 0.12, -Math.sin(a) * uzak);
      this.portreKamera.lookAt(0.05, hedefY, 0);
      this.portreKamera.updateProjectionMatrix();
      const r = this.renderer;
      const pr = r.getPixelRatio();
      const boyut = r.getSize(new THREE.Vector2());
      const w = Math.min(280, Math.floor(boyut.x));
      const h = Math.min(Math.round(w / 0.78), Math.floor(boyut.y));
      this.portreKamera.aspect = w / h;
      this.portreKamera.updateProjectionMatrix();
      // Portre ayrı 4 örnekli ara görüntüden tuvalin köşesine aktarılır (bağlamın kendi AA'sı kapalı)
      this.cikti.cizBolge(s, this.portreKamera, w, h);
      const c = document.createElement('canvas');
      c.width = Math.round(w * pr);
      c.height = Math.round(h * pr);
      c.getContext('2d').drawImage(this.canvas, 0, this.canvas.height - c.height, c.width, c.height, 0, 0, c.width, c.height);
      is.coz(c.toDataURL('image/png'));
    } catch (e) {
      this.renderer.setScissorTest(false);
      is.coz(null);
    }
    if (this.portreKuyrugu.length) this.cizimGerekli = true;
  }

  /** Paylaşım kartı ve testler için anlık görüntü */
  goruntuAl() {
    this._ciz();
    return this.canvas.toDataURL('image/png');
  }
}
