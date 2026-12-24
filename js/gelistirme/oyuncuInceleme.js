// Geliştirme ekranı: ?debug=players
// Sporcu modellerini yakından incelemek için: 360° döndürme, yakınlaştırma, karakter ve animasyon
// seçimi, forma değiştirme, yavaş çekim, iskelet ve tel kafes görünümü, eski modelle karşılaştırma,
// performans bilgisi. Oyun döngüsü main.js'te kalır; bu modül yalnızca kare(dt) ile ilerler.
import * as THREE from 'three';
import { ModelOrtak, OyuncuModeli } from '../grafik/oyuncuModeli.js';
import { EskiModelOrtak, EskiOyuncuModeli } from '../grafik/eskiOyuncuModeli.js';
import { simGirdisi } from '../grafik/animasyon.js';
import { SPORCU_KIMLIKLERI, sporcuTipi } from '../grafik/sporcuTipleri.js';
import { KALITE } from '../grafik/kaliteProfili.js';
import { KEMIK, KOL, BACAK } from '../grafik/iskelet.js';
import { sahaDokusu, topDokusu, tuvalDokusu, RENK, ZEMIN } from '../grafik/dokular.js';
import { KLIPLER, KlipOynatici, KLIP_POTA, klipKutlamasi } from './klipler.js';
import { SAHA } from '../oyun/saha.js';
import { pozisyonBilgisi } from '../veri/kadro.js';

const sinirla = (v, a, b) => (v < a ? a : v > b ? b : v);

const POZ_ADI = { PG: 'Oyun kurucu', SG: 'Skorer gard', SF: 'Kısa forvet', PF: 'Uzun forvet', C: 'Pivot' };
const LOD_DETAY = [null, { detay: KALITE.orta.oyuncuDetay }, { detay: KALITE.orta.oyuncuUzakDetay }];
const GORUNUMLER = { on: 0, sag: Math.PI / 2, arka: Math.PI, sol: -Math.PI / 2 };

function karakterAdi(kimlik) {
  const t = sporcuTipi(kimlik);
  const no = pozisyonBilgisi(t.poz)?.no ?? '';
  return `${kimlik} · ${t.poz} ${no} · ${t.ad}`;
}
function el(etiket, ozellik = {}, ...cocuk) {
  const e = document.createElement(etiket);
  for (const [k, v] of Object.entries(ozellik)) {
    if (k === 'sinif') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v);
  }
  for (const c of cocuk) e.append(c);
  return e;
}

export class OyuncuInceleme {
  constructor(canvas) {
    this.canvas = canvas;
    this.secili = 'PG1';
    this.klipId = 'bekleme';
    this.forma = 'acik';
    this.lod = 0;
    this.donen = false;
    this.temaslar = false;
    this.olcum = { kayma: 0, kaymaN: 0, kaymaEnCok: 0, elTop: null };
    this._oncekiAyak = [new THREE.Vector3(), new THREE.Vector3()];
    this._ayakVar = [false, false];
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this.hiz = 1;
    this.durdu = false;
    this.adimIste = 0;
    this.iskeletGoster = false;
    this.telKafes = false;
    this.karsilastir = false;
    this.golgeler = true;
    this.gorunenler = [];
    this.modeller = new Map();
    this.eskiler = new Map();
    this.fps = 0;
    this.kareMs = 0;
    this.kamera = { aci: 0.7, yukseklik: 0.18, uzaklik: 3.3, hedef: new THREE.Vector3(0, 1.05, 0) };
    this.kameraHedef = { aci: 0.7, yukseklik: 0.18, uzaklik: 3.3, hedef: new THREE.Vector3(0, 1.05, 0) };
    this.isaretciler = new Map();
  }

  async hazirla() {
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    if (!renderer.getContext()) throw new Error('WebGL bağlamı açılamadı');
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer = renderer;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0D223B');
    this.scene = scene;
    this.cam = new THREE.PerspectiveCamera(35, 1, 0.05, 200);

    // Işıklar: akşam salonu (sıcak ana ışık, turkuaz kenar ışığı)
    scene.add(new THREE.HemisphereLight('#FFE9C8', '#1A2C44', 0.9));
    const ana = new THREE.DirectionalLight('#FFF1DA', 2.4);
    ana.position.set(3.5, 6, 2.5);
    ana.castShadow = true;
    ana.shadow.mapSize.set(2048, 2048);
    ana.shadow.camera.left = -7;
    ana.shadow.camera.right = 7;
    ana.shadow.camera.top = 4;
    ana.shadow.camera.bottom = -4;
    ana.shadow.camera.near = 1;
    ana.shadow.camera.far = 20;
    ana.shadow.bias = -0.0004;
    ana.shadow.normalBias = 0.02;
    scene.add(ana);
    this.anaIsik = ana;
    const kenar = new THREE.DirectionalLight(RENK.turkuaz, 0.9);
    kenar.position.set(-4, 3, -3);
    scene.add(kenar);
    const dolgu = new THREE.DirectionalLight('#FFB48A', 0.55);
    dolgu.position.set(-1, 2, 5);
    scene.add(dolgu);

    // Zemin: saha dokusu (orta yuvarlak oyuncunun altında)
    const doku = tuvalDokusu(sahaDokusu(40), { anizo: 8 });
    const zemin = new THREE.Mesh(
      new THREE.PlaneGeometry(ZEMIN.yariBoy * 2, ZEMIN.yariEn * 2),
      new THREE.MeshStandardMaterial({ map: doku, roughness: 0.55 }),
    );
    zemin.rotation.x = -Math.PI / 2;
    zemin.receiveShadow = true;
    scene.add(zemin);

    // Hedef pota (atış yönünü göstermek için): çember ve panya
    const cember = new THREE.Mesh(new THREE.TorusGeometry(SAHA.cemberR, 0.012, 8, 32), new THREE.MeshStandardMaterial({ color: RENK.turuncu, roughness: 0.4 }));
    cember.rotation.x = Math.PI / 2;
    cember.position.set(KLIP_POTA.x, KLIP_POTA.y, KLIP_POTA.z);
    scene.add(cember);
    const panya = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.05, 1.8), new THREE.MeshStandardMaterial({ color: '#cfe8f5', transparent: true, opacity: 0.25, roughness: 0.1 }));
    panya.position.set(KLIP_POTA.x + SAHA.cemberR + 0.15, KLIP_POTA.y + 0.4, 0);
    scene.add(panya);

    this.topGeo = new THREE.SphereGeometry(SAHA.topR, 28, 18);
    this.topMat = new THREE.MeshStandardMaterial({ map: topDokusu(), roughness: 0.62 });

    this.ortak = new ModelOrtak();
    this.eskiOrtak = new EskiModelOrtak();
    this.klip = new KlipOynatici(this.klipId);

    // Temas işaretleri: ayak tabanı (basıyorsa turkuaz) ve avuç–top (değiyorsa turkuaz, değmiyorsa turuncu)
    const isaretGeo = new THREE.SphereGeometry(0.022, 12, 8);
    const isaretMat = () => new THREE.MeshBasicMaterial({ color: RENK.turkuaz, depthTest: false, transparent: true, opacity: 0.9 });
    this.ayakIsaret = [0, 1].map(() => new THREE.Mesh(isaretGeo, isaretMat()));
    this.elIsaret = [0, 1].map(() => new THREE.Mesh(isaretGeo, isaretMat()));
    for (const m of [...this.ayakIsaret, ...this.elIsaret]) {
      m.renderOrder = 6;
      m.visible = false;
      scene.add(m);
    }

    this._panelKur();
    this._girdiKur();
    this.boyutla();
    window.addEventListener('resize', () => this.boyutla());
    this._gorunumKur();
  }

  // ------------------------------------------------------------ panel

  _panelKur() {
    const karakter = el('select', { id: 'inc-karakter', onchange: (e) => this.sec(e.target.value) },
      ...SPORCU_KIMLIKLERI.map((a) => el('option', { value: a }, karakterAdi(a))),
      el('option', { value: 'hepsi' }, 'Hepsi yan yana (10 sporcu)'));
    const klip = el('select', { id: 'inc-klip', onchange: (e) => this.animasyon(e.target.value) },
      ...KLIPLER.map((k) => el('option', { value: k.id }, k.ad)));
    this.formaDugme = {
      acik: el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => this.formaSec('acik') }, 'Açık forma'),
      koyu: el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => this.formaSec('koyu') }, 'Koyu forma'),
    };
    const hizEtiket = el('output', { id: 'inc-hiz-deger' }, '1,00×');
    const hiz = el('input', {
      id: 'inc-hiz', type: 'range', min: '0.05', max: '1', step: '0.05', value: '1',
      oninput: (e) => {
        this.hiz = Number(e.target.value);
        hizEtiket.textContent = `${this.hiz.toFixed(2).replace('.', ',')}×`;
      },
    });
    this._hizKaydir = hiz;
    this._hizEtiket = hizEtiket;
    const hizDugme = (h) => el('button', { type: 'button', onclick: () => this.hizSec(h) }, `${String(h).replace('.', ',')}×`);
    const lod = el('select', { id: 'inc-lod', onchange: (e) => this.lodSec(Number(e.target.value)) },
      el('option', { value: '0' }, 'LOD 0 · menü, portre, inceleme (tam)'),
      el('option', { value: '1' }, `LOD 1 · maçta yakın (Orta: ${KALITE.orta.oyuncuDetay})`),
      el('option', { value: '2' }, `LOD 2 · maçta uzak (Orta: ${KALITE.orta.oyuncuUzakDetay})`));
    this._lodSec = lod;
    const gorunum = (ad, aci) => el('button', { type: 'button', onclick: () => this.gorunumSec(aci) }, ad);
    this.donDugme = el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => this.dondur(!this.donen) }, '360° döndür');
    this.durDugme = el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => this.duraklat(!this.durdu) }, 'Duraklat');
    const kareDugme = el('button', { type: 'button', onclick: () => { this.duraklat(true); this.adimIste++; } }, 'Kare ilerlet');
    const secim = (id, ad, alan) => {
      const kutu = el('input', { type: 'checkbox', id, onchange: (e) => { this[alan] = e.target.checked; this._gorunumKur(); } });
      return el('label', { sinif: 'inc-secim', for: id }, kutu, ad);
    };
    const kamera = (ad, fn) => el('button', { type: 'button', onclick: fn }, ad);
    this.perf = el('dl', { sinif: 'inc-perf', 'aria-live': 'off' });
    this.bilgi = el('p', { sinif: 'inc-bilgi' });
    const panel = el('aside', { sinif: 'inc-panel', 'aria-label': 'Sporcu inceleme denetimleri' },
      el('h1', { sinif: 'inc-baslik' }, 'Sporcu inceleme'),
      el('p', { sinif: 'inc-not' }, 'Sürükle: döndür · Tekerlek ya da iki parmak: yakınlaştır · Çift tıkla: kamerayı sıfırla'),
      el('label', { for: 'inc-karakter' }, 'Karakter'), karakter,
      el('label', { for: 'inc-klip' }, 'Animasyon'), klip,
      el('div', { sinif: 'inc-sira', role: 'group', 'aria-label': 'Forma' }, this.formaDugme.acik, this.formaDugme.koyu),
      el('label', { for: 'inc-hiz' }, 'Hız (yavaş çekim) ', hizEtiket), hiz,
      el('div', { sinif: 'inc-sira', role: 'group', 'aria-label': 'Hız' }, hizDugme(0.25), hizDugme(0.5), hizDugme(1)),
      el('div', { sinif: 'inc-sira' }, this.durDugme, kareDugme),
      el('label', { for: 'inc-lod' }, 'Ayrıntı seviyesi'), lod,
      el('div', { sinif: 'inc-sira', role: 'group', 'aria-label': 'Bakış yönü' },
        gorunum('Ön', GORUNUMLER.on), gorunum('Sağ', GORUNUMLER.sag), gorunum('Arka', GORUNUMLER.arka), gorunum('Sol', GORUNUMLER.sol)),
      el('div', { sinif: 'inc-sira' }, this.donDugme),
      el('fieldset', {}, el('legend', {}, 'Görünüm'),
        secim('inc-iskelet', 'İskeleti göster', 'iskeletGoster'),
        secim('inc-temas', 'Ayak ve el–top temasları', 'temaslar'),
        secim('inc-tel', 'Tel kafes', 'telKafes'),
        secim('inc-karsilastir', 'Eski modelle karşılaştır', 'karsilastir'),
        (() => {
          const s = secim('inc-golge', 'Gölgeler', 'golgeler');
          s.querySelector('input').checked = true;
          return s;
        })()),
      el('div', { sinif: 'inc-sira', role: 'group', 'aria-label': 'Kamera' },
        kamera('Tüm boy', () => this.kameraOdak('tum')),
        kamera('Üst gövde', () => this.kameraOdak('ust')),
        kamera('Ayaklar', () => this.kameraOdak('ayak'))),
      this.bilgi,
      el('h2', { sinif: 'inc-alt-baslik' }, 'Performans'),
      this.perf,
      el('a', { href: './', sinif: 'inc-cikis' }, 'Oyuna dön'),
    );
    document.body.append(panel);
    this.panel = panel;
    this._karakterSec = karakter;
    this._klipSec = klip;
  }

  _girdiKur() {
    const c = this.canvas;
    const isaretciler = this.isaretciler;
    let sonMesafe = 0;
    c.style.touchAction = 'none';
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      isaretciler.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (isaretciler.size === 2) {
        const [a, b] = [...isaretciler.values()];
        sonMesafe = Math.hypot(a.x - b.x, a.y - b.y);
      }
    });
    c.addEventListener('pointermove', (e) => {
      const p = isaretciler.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (isaretciler.size === 1) {
        this.kameraHedef.aci -= dx * 0.008;
        this.kameraHedef.yukseklik = sinirla(this.kameraHedef.yukseklik + dy * 0.005, -0.35, 1.35);
      } else if (isaretciler.size === 2) {
        const [a, b] = [...isaretciler.values()];
        const m = Math.hypot(a.x - b.x, a.y - b.y);
        if (sonMesafe > 0) this._yakinlas(sonMesafe / m);
        sonMesafe = m;
      }
    });
    const birak = (e) => isaretciler.delete(e.pointerId);
    c.addEventListener('pointerup', birak);
    c.addEventListener('pointercancel', birak);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this._yakinlas(Math.exp(e.deltaY * 0.0012));
    }, { passive: false });
    c.addEventListener('dblclick', () => this.kameraOdak('tum'));
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'ArrowLeft') this.kameraHedef.aci += 0.15;
      else if (e.key === 'ArrowRight') this.kameraHedef.aci -= 0.15;
      else if (e.key === 'ArrowUp') this.kameraHedef.yukseklik = sinirla(this.kameraHedef.yukseklik + 0.1, -0.35, 1.35);
      else if (e.key === 'ArrowDown') this.kameraHedef.yukseklik = sinirla(this.kameraHedef.yukseklik - 0.1, -0.35, 1.35);
      else if (e.key === '+' || e.key === '=') this._yakinlas(0.85);
      else if (e.key === '-') this._yakinlas(1.18);
      else if (e.key === ' ') {
        e.preventDefault();
        this.duraklat(!this.durdu);
      } else return;
    });
  }

  _yakinlas(oran) {
    const enCok = this.secili === 'hepsi' ? 16 : 8;
    this.kameraHedef.uzaklik = sinirla(this.kameraHedef.uzaklik * oran, 0.45, enCok);
  }

  // ------------------------------------------------------------ seçimler

  sec(anahtar) {
    // Eski adlar (açık-PG gibi) ve sporcu kimlikleri (PG1) kabul edilir
    if (anahtar !== 'hepsi' && !SPORCU_KIMLIKLERI.includes(anahtar)) {
      const [stil, poz] = String(anahtar).split('-');
      if (poz && SPORCU_KIMLIKLERI.includes(`${poz}1`)) {
        anahtar = `${poz}1`;
        this.forma = stil === 'koyu' ? 'koyu' : 'acik';
      } else anahtar = 'PG1';
    }
    this.secili = anahtar;
    this._karakterSec.value = anahtar;
    this._gorunumKur();
    this.kameraOdak('tum');
  }

  animasyon(id) {
    this.klipId = id;
    this._klipSec.value = id;
    this.klip = new KlipOynatici(id);
    this._olcumSifirla();
    for (const g of this.gorunenler) {
      g.yeni.animator.ilk = true;
      g.yeni.animator.kutlamaZorla = klipKutlamasi(id);
    }
  }

  formaSec(stil) {
    this.forma = stil;
    for (const g of this.gorunenler) g.yeni.formaGiy(stil);
    this._formaDugmeleri();
  }

  hizSec(h) {
    this.hiz = h;
    this._hizKaydir.value = String(h);
    this._hizEtiket.textContent = `${h.toFixed(2).replace('.', ',')}×`;
  }

  lodSec(seviye) {
    this.lod = sinirla(seviye | 0, 0, 2);
    this._lodSec.value = String(this.lod);
    this._gorunumKur();
  }

  /** Bakış yönü: ön (0), sağ (π/2), arka (π), sol (−π/2) */
  gorunumSec(aci) {
    this.dondur(false);
    this.kameraHedef.aci = aci;
    this.kameraHedef.yukseklik = 0.08;
  }

  dondur(acik) {
    this.donen = acik;
    this.donDugme.setAttribute('aria-pressed', String(acik));
  }

  _olcumSifirla() {
    Object.assign(this.olcum, { kayma: 0, kaymaN: 0, kaymaEnCok: 0, elTop: null });
    this._ayakVar[0] = this._ayakVar[1] = false;
  }

  duraklat(durdu) {
    this.durdu = durdu;
    this.durDugme.textContent = durdu ? 'Devam et' : 'Duraklat';
    this.durDugme.setAttribute('aria-pressed', String(durdu));
  }

  kameraOdak(ad) {
    const boy = this.secili === 'hepsi' ? 2.05 : this._model(this.secili, this.lod).olcu.H;
    const k = this.kameraHedef;
    if (this.secili === 'hepsi') {
      // Önden; hedef biraz sola kayar ki sıra sol paneli boşaltıp ekranın açık kısmına otursun
      k.hedef.set(0, boy * 0.5, 1.4);
      k.uzaklik = 14;
      k.yukseklik = 0.1;
      k.aci = 0.12;
      return;
    }
    const zOrta = this.karsilastir ? 0 : 0;
    if (ad === 'ust') {
      k.hedef.set(0, boy * 0.78, zOrta);
      k.uzaklik = 1.35;
    } else if (ad === 'ayak') {
      k.hedef.set(0.05, boy * 0.12, zOrta);
      k.uzaklik = 1.15;
      k.yukseklik = 0.3;
    } else {
      k.hedef.set(0, boy * 0.5, zOrta);
      k.uzaklik = this.karsilastir ? 4.6 : 3.4;
      k.yukseklik = 0.16;
    }
  }

  _formaDugmeleri() {
    for (const [ad, d] of Object.entries(this.formaDugme)) d.setAttribute('aria-pressed', String(ad === this.forma));
  }

  _model(kimlik, lod = 0) {
    const anahtar = `${kimlik}|${lod}`;
    if (!this.modeller.has(anahtar)) {
      const m = new OyuncuModeli(kimlik, this.forma, this.ortak, LOD_DETAY[lod]);
      const top = new THREE.Mesh(this.topGeo, this.topMat);
      top.castShadow = true;
      this.modeller.set(anahtar, { model: m, top });
    }
    return this.modeller.get(anahtar).model;
  }

  _eski(kimlik) {
    if (!this.eskiler.has(kimlik)) {
      const m = new EskiOyuncuModeli(sporcuTipi(kimlik).poz, this.forma, this.eskiOrtak);
      const top = new THREE.Mesh(this.topGeo, this.topMat);
      this.eskiler.set(kimlik, { model: m, top });
    }
    return this.eskiler.get(kimlik);
  }

  /** Sahnedeki modelleri, iskelet yardımcılarını ve malzeme ayarlarını yeniden kurar */
  _gorunumKur() {
    for (const g of this.gorunenler) {
      this.scene.remove(g.yeni.kok, g.top);
      if (g.eski) this.scene.remove(g.eski.model.kok, g.eski.top);
      if (g.iskelet) {
        this.scene.remove(g.iskelet);
        g.iskelet.dispose();
      }
    }
    this.gorunenler = [];
    const hepsi = this.secili === 'hepsi';
    const kimlikler = hepsi ? SPORCU_KIMLIKLERI : [this.secili];
    const lod = hepsi ? 0 : this.lod;
    kimlikler.forEach((a, i) => {
      const yeni = this._model(a, lod);
      const kayit = this.modeller.get(`${a}|${lod}`);
      // Hepsi: tek sıra, soldan sağa PG1, PG2 … C2 (önden bakınca ekranın sağı −z)
      const ofset = hepsi
        ? new THREE.Vector3(0, 0, (4.5 - i) * 1.15)
        : new THREE.Vector3(0, 0, this.karsilastir ? 0.75 : 0);
      yeni.formaGiy(this.forma);
      yeni.golgeAc(this.golgeler);
      yeni.animator.ilk = true;
      yeni.animator.kutlamaZorla = klipKutlamasi(this.klipId);
      this.scene.add(yeni.kok, kayit.top);
      const g = { anahtar: a, yeni, top: kayit.top, ofset, eski: null, iskelet: null };
      if (this.karsilastir && !hepsi) {
        g.eski = this._eski(a);
        g.eski.model.formaGiy?.(this.forma);
        g.eskiOfset = new THREE.Vector3(0, 0, -0.75);
        g.eski.model.golgeAc(this.golgeler);
        this.scene.add(g.eski.model.kok, g.eski.top);
      }
      if (this.iskeletGoster) {
        const h = new THREE.SkeletonHelper(yeni.kok);
        h.material.depthTest = false;
        h.material.transparent = true;
        h.material.linewidth = 2;
        h.renderOrder = 5;
        this.scene.add(h);
        g.iskelet = h;
      }
      this.gorunenler.push(g);
    });
    // Tel kafes yalnızca yeni modelin malzemelerinde
    const malzemeler = new Set();
    for (const g of this.gorunenler) {
      for (const m of Object.values(g.yeni.parcalar)) {
        for (const mm of [].concat(m.material)) malzemeler.add(mm);
      }
    }
    for (const m of malzemeler) {
      m.wireframe = this.telKafes;
      m.needsUpdate = true;
    }
    this.anaIsik.castShadow = this.golgeler;
    this._olcumSifirla();
    this._formaDugmeleri();
    this._bilgiYaz();
  }

  _bilgiYaz() {
    if (this.secili === 'hepsi') {
      this.bilgi.textContent = 'Soldan sağa: PG1, PG2, SG1, SG2, SF1, SF2, PF1, PF2, C1, C2. Boy ve kol oranı pozisyondan; '
        + 'omuz, gövde, kas, ten, yüz, saç, sakal, ayakkabı ve aksesuar sporcu tasarımından gelir. Takım yalnızca formayı değiştirir.';
      return;
    }
    const m = this._model(this.secili, this.lod);
    const t = m.tip;
    const ak = [];
    if (t.aksesuar.kolluk) ak.push(`${t.aksesuar.kolluk} kolda kolluk`);
    if (t.aksesuar.bileklik.length) ak.push(`bileklik (${t.aksesuar.bileklik.join(', ')})`);
    if (t.aksesuar.dizlik) ak.push(t.aksesuar.dizlik === 'iki' ? 'iki dizlik' : `${t.aksesuar.dizlik} dizlik`);
    if (t.aksesuar.tayt) ak.push(t.aksesuar.tayt === 'iki' ? 'iki bacakta tayt' : `${t.aksesuar.tayt} bacakta tayt`);
    if (t.aksesuar.bant) ak.push('saç bandı');
    ak.push(`${t.aksesuar.corap} çorap`);
    this.bilgi.textContent = `${t.ad} · boy ${m.olcu.H.toFixed(2).replace('.', ',')} m · saç: ${t.sac} · sakal: ${t.sakal || 'yok'}`
      + ` · ayakkabı: ${t.ayakkabi.model} · ${ak.join(', ')}.` + (this.karsilastir ? ' Solda eski, sağda yeni model.' : '');
  }
  // ------------------------------------------------------------ kare

  boyutla() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.cam.aspect = w / Math.max(1, h);
    this.cam.updateProjectionMatrix();
  }

  kare(dt) {
    if (!this.renderer) return;
    const bas = performance.now();
    let simDt = this.durdu ? 0 : dt * this.hiz;
    if (this.adimIste > 0) {
      simDt = 1 / 60;
      this.adimIste--;
    }
    const k = this.klip;
    // Simülasyonu küçük adımlarla ilerlet (yavaş çekimde de kararlı)
    let kalan = simDt;
    let birakildi = null;
    while (kalan > 1e-6) {
      const a = Math.min(kalan, 1 / 120);
      k.ilerle(a);
      if (k.birakis) birakildi = k.birakis;
      kalan -= a;
    }
    for (const g of this.gorunenler) {
      const m = g.yeni;
      m.kok.position.set(g.ofset.x, k.o.y, g.ofset.z);
      m.kok.rotation.y = -k.o.yon;
      if (simDt > 0 || m.animator.ilk) {
        simGirdisi(m.girdi, k.o, k.mac, 0, 0, false);
        m.canlandir(simDt, m.girdi);
      }
      m.kok.updateMatrixWorld(true);
      if (m.topVar) {
        m.topDunya.copy(m.topYerel).applyMatrix4(m.kok.matrixWorld);
        g.top.position.copy(m.topDunya);
        g.top.visible = true;
      } else {
        g.top.position.set(k.top.x + g.ofset.x, k.top.y, k.top.z + g.ofset.z);
        g.top.visible = k.top.durum !== 'serbest' || this.klipId === 'yakalama' || this.klipId === 'ribaund';
      }
      if (g.eski) {
        const e = g.eski.model;
        if (simDt > 0) e.guncelle(simDt, k.o, { mac: k.mac, alfa: 1, hareketAzalt: false });
        e.kok.position.set(g.eskiOfset.x, k.o.y, g.eskiOfset.z);
        e.kok.updateMatrixWorld(true);
        if (e.topVar) g.eski.top.position.copy(e.topYerel).applyMatrix4(e.kok.matrixWorld);
        else g.eski.top.position.set(k.top.x, k.top.y, k.top.z + g.eskiOfset.z);
        g.eski.top.visible = e.topVar || g.top.visible;
      }
    }
    // Top elden çıktıysa seçili modelin bıraktığı yerden uçur
    if (birakildi && this.gorunenler.length) {
      const g = this.gorunenler[0];
      const p = g.yeni.topDunya;
      k.birakis = birakildi;
      k.topuUcur(p.x - g.ofset.x, p.y, p.z - g.ofset.z);
    }
    if (this.gorunenler.length) this._temasOlc(this.gorunenler[0], simDt);

    // Kamera: yumuşak yörünge (360° döndürmede sabit hızla döner)
    const c = this.kamera;
    const h = this.kameraHedef;
    if (this.donen) h.aci += dt * 0.7;
    const r = 1 - Math.exp(-dt * 10);
    c.aci += (h.aci - c.aci) * r;
    c.yukseklik += (h.yukseklik - c.yukseklik) * r;
    c.uzaklik += (h.uzaklik - c.uzaklik) * r;
    c.hedef.lerp(h.hedef, r);
    const yatay = Math.cos(c.yukseklik) * c.uzaklik;
    this.cam.position.set(c.hedef.x + Math.cos(c.aci) * yatay, c.hedef.y + Math.sin(c.yukseklik) * c.uzaklik, c.hedef.z + Math.sin(c.aci) * yatay);
    this.cam.lookAt(c.hedef);

    this.renderer.render(this.scene, this.cam);
    const sure = performance.now() - bas;
    this.kareMs += (sure - this.kareMs) * 0.1;
    if (dt > 0) this.fps += (1 / dt - this.fps) * 0.08;
    this._perfSayac = (this._perfSayac || 0) + dt;
    if (this._perfSayac > 0.25) {
      this._perfSayac = 0;
      this._perfYaz();
    }
  }

  /**
   * Ayak ve el–top temasları. Klip koşu bandındadır (sporcu yerinde, zemin −v hızla geriye akar):
   * basan ayağın kayması = ayağın dünya hızı + zemin hızı. El–top: avuç merkezinin top yüzeyine uzaklığı.
   */
  _temasOlc(g, simDt) {
    const m = g.yeni;
    const isk = m.iskelet;
    const H = m.olcu.H;
    const o = this.klip.o;
    const gorunur = this.temaslar;
    for (let i = 0; i < 2; i++) {
      const ayak = isk.kemikler[BACAK[i].ayak].getWorldPosition(this._v1);
      // Taban yüksekliği: ayak bileği − dinlenmedeki bilek yüksekliği
      const taban = ayak.y - m.olcu.ayakY;
      const basiyor = taban < 0.012 && o.y <= 0.001 && !m.animator.hop;
      const isaret = this.ayakIsaret[i];
      isaret.visible = gorunur;
      isaret.position.set(ayak.x, Math.max(0.01, taban + 0.01), ayak.z);
      isaret.material.color.set(basiyor ? RENK.turkuaz : '#5a6676');
      if (simDt > 0) {
        if (basiyor && this._ayakVar[i]) {
          const kx = (ayak.x - this._oncekiAyak[i].x) / simDt + o.vx;
          const kz = (ayak.z - this._oncekiAyak[i].z) / simDt + o.vz;
          const kayma = Math.hypot(kx, kz);
          const ol = this.olcum;
          ol.kayma += kayma;
          ol.kaymaN++;
          ol.kaymaEnCok = Math.max(ol.kaymaEnCok, kayma);
        }
        this._ayakVar[i] = basiyor;
        this._oncekiAyak[i].copy(ayak);
      }
    }
    let enYakin = null;
    for (let i = 0; i < 2; i++) {
      const bilek = isk.kemikler[KOL[i].el].getWorldPosition(this._v1);
      const parmak = isk.kemikler[KOL[i].parmak].getWorldPosition(this._v2);
      const avuc = this._v1.lerp(parmak, 0.55);
      const isaret = this.elIsaret[i];
      const topVar = g.top.visible;
      const d = topVar ? avuc.distanceTo(g.top.position) - SAHA.topR : Infinity;
      if (m.topVar && (enYakin === null || d < enYakin)) enYakin = d;
      isaret.visible = gorunur && topVar && d < 0.4;
      isaret.position.copy(avuc);
      isaret.material.color.set(d < 0.03 * H ? RENK.turkuaz : RENK.turuncu);
    }
    this.olcum.elTop = enYakin;
  }

  _perfYaz() {
    const info = this.renderer.info;
    const sec = this.secili === 'hepsi' ? null : this._model(this.secili, this.lod);
    const ol = this.olcum;
    const mm = (v) => `${Math.round(v * 1000).toLocaleString('tr-TR')} mm`;
    const satirlar = [
      ['Kare hızı', `${Math.round(this.fps)} fps`],
      ['Çizim süresi (CPU)', `${this.kareMs.toFixed(2).replace('.', ',')} ms`],
      ['Çizim çağrısı', String(info.render.calls)],
      ['Ekrandaki üçgen', info.render.triangles.toLocaleString('tr-TR')],
      ['Sahnedeki sporcu', String(this.gorunenler.length + (this.karsilastir && sec ? 1 : 0))],
    ];
    if (this.gorunenler.length) {
      const a = this.gorunenler[0].yeni.animator;
      satirlar.push(
        ['Animasyon durumu', a.durum],
        ['Ayak kayması (ort. / en çok)', ol.kaymaN ? `${(ol.kayma / ol.kaymaN).toFixed(3).replace('.', ',')} / ${ol.kaymaEnCok.toFixed(3).replace('.', ',')} m/sn` : '—'],
        ['Avuç–top yüzeyi', ol.elTop === null ? '—' : mm(Math.max(0, ol.elTop))],
      );
    }
    if (sec) {
      satirlar.push(
        ['Ayrıntı seviyesi', `LOD ${this.lod}`],
        ['Karakter köşesi', sec.sayilar.kose.toLocaleString('tr-TR')],
        ['Karakter üçgeni', sec.sayilar.ucgen.toLocaleString('tr-TR')],
        ['Kemik', String(sec.iskelet.kemikler.length)],
        ['Parça (çizim)', String(Object.keys(sec.parcalar).length)],
      );
    }
    satirlar.push(['Bellekteki geometri', String(info.memory.geometries)], ['Doku', String(info.memory.textures)]);
    this.perf.replaceChildren(...satirlar.flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)]));
  }

  /** Otomatik tarayıcı denetimleri için durum */
  durum() {
    const sec = this.secili === 'hepsi' ? null : this._model(this.secili, this.lod);
    const ol = this.olcum;
    return {
      secili: this.secili,
      klip: this.klipId,
      forma: this.forma,
      lod: this.lod,
      sporcu: this.gorunenler.length,
      cizim: this.renderer.info.render.calls,
      ucgen: this.renderer.info.render.triangles,
      kose: sec?.sayilar.kose ?? null,
      fps: Math.round(this.fps),
      topVar: sec?.topVar ?? null,
      animDurum: this.gorunenler[0]?.yeni.animator.durum ?? null,
      ayakKaymaOrt: ol.kaymaN ? ol.kayma / ol.kaymaN : null,
      ayakKaymaEnCok: ol.kaymaN ? ol.kaymaEnCok : null,
      elTop: ol.elTop,
    };
  }
}