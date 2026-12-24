// Kıyı Arena — Şile (PROMPT-11): Karadeniz kıyısında, kayalık falezin üstündeki açık hava sokak basketbolu sahası.
// Gün batımı göğü ve gölgelendiricili deniz (kiyi/gokDeniz.js), kıyı çevresi ve fener (kiyi/cevre.js), beton saha
// dokuları (kiyi/betonSaha.js); bu dosya güverteyi, potaları, deniz korkuluğunu, pota arkası tel örgüleri, küçük
// tribünleri, takım banklarını, projektör direklerini, skor tabelasını ve ışıkları kurar.
// Arka plan nesneleri gölge düşürmez; gölge haritasına yalnız sporcu vekilleri çizilir (GOLGE_KATMANI).
// Yerleşim: deniz kuzeyde (−z) ve doğuda (+x); kara güneyde ve batıda (kiyi/yerlesim.js).
import * as THREE from 'three';
import { Seyirciler, kutulariBirlestir } from './seyirci.js';
import { GOLGE_KATMANI } from './oyuncuModeli.js';
import { SAHA } from '../oyun/saha.js';
import { RENK, ZEMIN, fileDokusu, isikLekesi, TabelaDokusu } from './dokular.js';
import { KIYI } from './kiyi/yerlesim.js';
import { GokDeniz } from './kiyi/gokDeniz.js';
import { KiyiCevre } from './kiyi/cevre.js';
import { betonSahaDokusu, betonPuruzDokusu, guverteDokusu } from './kiyi/betonSaha.js';

const YUKARI = new THREE.Vector3(0, 1, 0);
const FILE_BOY = 0.44;
const FILE_ALT_R = 0.13;
/** Pota arkası tel örgünün x'i (dip çizginin 4,6 m gerisi; sporcular buraya ulaşmaz) */
const ORGU_X = SAHA.yariBoy + 4.6;

function malzeme(renk, ek = {}) {
  return new THREE.MeshStandardMaterial({ color: renk, roughness: 0.7, metalness: 0, ...ek });
}

/** Tuvalden sRGB doku */
function tuvalDokusu(c, { tekrar = null, renkli = true, anizo = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (renkli) t.colorSpace = THREE.SRGBColorSpace;
  if (tekrar) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(tekrar[0], tekrar[1]);
  }
  t.anisotropy = anizo;
  return t;
}

/** Tel örgü (baklava desenli zincir tel) alfa dokusu */
function orguDokusu() {
  const N = 64;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  g.clearRect(0, 0, N, N);
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.lineWidth = 3.2;
  g.beginPath();
  g.moveTo(0, N / 2);
  g.lineTo(N / 2, 0);
  g.lineTo(N, N / 2);
  g.lineTo(N / 2, N);
  g.closePath();
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Animasyonlu file: çember altında daralan açık uçlu silindir */
class File {
  constructor(isaret, doku) {
    const geo = new THREE.CylinderGeometry(SAHA.cemberR + 0.005, FILE_ALT_R, FILE_BOY, 18, 6, true);
    geo.translate(0, -FILE_BOY / 2, 0);
    this.temel = geo.attributes.position.array.slice();
    this.geo = geo;
    const mat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF', map: doku, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.set(isaret * SAHA.potaX, SAHA.cemberY, 0);
    this.isaret = isaret;
    this.salinim = 0; // file sallanması (0..1)
    this.t = 0;
    this.itme = null; // topun file içindeki yeri
    this.dinlenik = true;
  }

  vur(guc = 1) {
    this.salinim = Math.min(1.2, this.salinim + guc);
    this.t = 0;
    this.dinlenik = false;
  }

  guncelle(dt, top, hareketAzalt) {
    // Top filenin içindeyse fileyi dışa doğru iter
    const cx = this.isaret * SAHA.potaX;
    let itme = null;
    if (top) {
      const derin = SAHA.cemberY - top.y;
      const r = Math.hypot(top.x - cx, top.z);
      if (derin > -0.1 && derin < FILE_BOY + 0.15 && r < 0.4) itme = { x: top.x - cx, z: top.z, y: -derin };
    }
    if (!itme && this.dinlenik) return;
    this.t += dt;
    this.salinim *= Math.exp(-dt * 2.6);
    const pos = this.geo.attributes.position;
    const a = pos.array;
    const T = this.temel;
    const dalga = hareketAzalt ? 0 : this.salinim;
    for (let i = 0; i < a.length; i += 3) {
      const x0 = T[i];
      const y0 = T[i + 1];
      const z0 = T[i + 2];
      const k = -y0 / FILE_BOY; // 0 üst, 1 alt
      let x = x0;
      let z = z0;
      let y = y0;
      // Sayıdan sonra file aşağı uzar, alt kısmı daralır ve sallanır
      const uzama = dalga * 0.16 * k;
      y -= uzama;
      const daral = 1 - dalga * 0.22 * k;
      x *= daral;
      z *= daral;
      x += Math.sin(this.t * 13) * 0.05 * dalga * k * k;
      z += Math.cos(this.t * 11) * 0.035 * dalga * k * k;
      if (itme) {
        const dy = y - itme.y;
        if (Math.abs(dy) < 0.2) {
          const r0 = Math.hypot(x, z) || 1;
          const genis = SAHA.topR + 0.035;
          const etki = (1 - Math.abs(dy) / 0.2);
          const hedefR = Math.max(r0, genis * etki + r0 * (1 - etki));
          x = (x / r0) * hedefR + itme.x * 0.25 * etki;
          z = (z / r0) * hedefR + itme.z * 0.25 * etki;
        }
      }
      a[i] = x;
      a[i + 1] = y;
      a[i + 2] = z;
    }
    pos.needsUpdate = true;
    if (!itme && this.salinim < 0.004) {
      a.set(T);
      pos.needsUpdate = true;
      this.dinlenik = true;
    }
  }
}

/**
 * Açık hava potası: zemine somunlu taban plakası, süngerle sarılı yuvarlak çelik direk, eğik kol, hafif saydam
 * panya, beyaz çerçeve ve hedef dikdörtgeni, turuncu çember ve file. Panya ve çember fizikteki yerlerindedir (SAHA).
 */
function potaKur(isaret, ortak) {
  const grup = new THREE.Group();
  const s = isaret;
  const camGen = SAHA.panyaYariEn * 2;
  const camBoy = SAHA.panyaUstY - SAHA.panyaAltY;
  const camOrtaY = (SAHA.panyaUstY + SAHA.panyaAltY) / 2;
  const camX = s * (SAHA.panyaX + SAHA.panyaKalinlik / 2);
  const cam = new THREE.Mesh(new THREE.BoxGeometry(SAHA.panyaKalinlik, camBoy, camGen), ortak.cam);
  cam.position.set(camX, camOrtaY, 0);
  cam.renderOrder = 2;
  grup.add(cam);
  // Beyaz çerçeve ve hedef dikdörtgeni (59 × 45 cm, çemberin hemen üstünde): tek birleşik geometri
  const on = s * (SAHA.panyaX - 0.003);
  const k = 0.05;
  const hy0 = SAHA.cemberY + 0.02;
  const hy1 = hy0 + 0.45;
  grup.add(new THREE.Mesh(kutulariBirlestir([
    { sx: 0.012, sy: k, sz: camGen, x: on, y: SAHA.panyaUstY - k / 2, z: 0 },
    { sx: 0.012, sy: k, sz: camGen, x: on, y: SAHA.panyaAltY + k / 2, z: 0 },
    { sx: 0.012, sy: camBoy, sz: k, x: on, y: camOrtaY, z: SAHA.panyaYariEn - k / 2 },
    { sx: 0.012, sy: camBoy, sz: k, x: on, y: camOrtaY, z: -SAHA.panyaYariEn + k / 2 },
    { sx: 0.012, sy: 0.04, sz: 0.59, x: on, y: hy1, z: 0 },
    { sx: 0.012, sy: 0.04, sz: 0.59, x: on, y: hy0, z: 0 },
    { sx: 0.012, sy: 0.45, sz: 0.04, x: on, y: (hy0 + hy1) / 2, z: 0.275 },
    { sx: 0.012, sy: 0.45, sz: 0.04, x: on, y: (hy0 + hy1) / 2, z: -0.275 },
  ]), ortak.cerceve));

  // Çember ve bağlantı
  const cember = new THREE.Mesh(new THREE.TorusGeometry(SAHA.cemberR + 0.009, 0.0125, 10, 40), ortak.cember);
  cember.rotation.x = Math.PI / 2;
  cember.position.set(s * SAHA.potaX, SAHA.cemberY, 0);
  grup.add(cember);

  // Çelik taşıyıcı: direk dip çizginin 1,25 m gerisinde; arka kasa, kol ve bağlantı aynı koyu çelik
  const direkX = s * (SAHA.yariBoy + 1.25);
  const arkaX = s * (SAHA.panyaX + SAHA.panyaKalinlik + 0.05);
  const kolY = camOrtaY + 0.05;
  grup.add(new THREE.Mesh(kutulariBirlestir([
    { sx: 0.16, sy: 0.03, sz: 0.12, x: s * (SAHA.potaX + SAHA.cemberR + 0.07), y: SAHA.cemberY - 0.01, z: 0 },
    // Panyanın arkasında tek dikey bağlantı plakası ve iki kol. (Önceki kare çerçeve camın ardından harf ya da
    // amblem gibi okunuyordu; görsel QA, PROMPT-11.)
    { sx: 0.04, sy: 0.62, sz: 0.16, x: arkaX, y: camOrtaY - 0.05, z: 0 },
    { sx: Math.abs(direkX - arkaX), sy: 0.12, sz: 0.12, x: (direkX + arkaX) / 2, y: kolY + 0.22, z: 0 },
    { sx: Math.abs(direkX - arkaX), sy: 0.1, sz: 0.1, x: (direkX + arkaX) / 2, y: kolY - 0.3, z: 0 },
    // Taban plakası ve somun bloğu
    { sx: 0.7, sy: 0.04, sz: 0.7, x: direkX, y: 0.02, z: 0 },
  ]), ortak.celik));
  const direk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, kolY + 0.4, 16), ortak.celik);
  direk.position.set(direkX, (kolY + 0.4) / 2, 0);
  grup.add(direk);
  // Koyu koruyucu sünger (direğin alt 1,9 m'si) ve turuncu şerit
  const sunger = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.9, 18), ortak.sunger);
  sunger.position.set(direkX, 0.95, 0);
  grup.add(sunger);
  const serit = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.08, 18), ortak.turuncuAksesuar);
  serit.position.set(direkX, 1.62, 0);
  grup.add(serit);

  const file = new File(s, ortak.fileDokusu);
  grup.add(file.mesh);
  grup.traverse((o) => {
    o.castShadow = false;
    o.receiveShadow = false;
  });
  return { grup, file };
}

/**
 * Basamaklı beton oturma terası (kıyı parklarındaki amfi basamaklar) ve ahşap oturak şeritleri; seyirci yerleri.
 * Basamaklar ve oturaklar ayrı birleşik geometride (iki çizim çağrısı).
 */
function tribunKur({ ad, merkez, yon, genislik, sira, yukseklik0, derinlik0 }, ortak, yerler) {
  const parcaSayisi = Math.ceil(genislik / 8);
  const grup = new THREE.Group();
  const yan = new THREE.Vector3(-yon.z, 0, yon.x);
  const enine = Math.abs(yon.x) > 0.5;
  const basamaklar = [];
  const oturaklar = [];
  for (let i = 0; i < sira; i++) {
    const ust = yukseklik0 + i * 0.42;
    const d = derinlik0 + i * 0.86;
    basamaklar.push({ sx: enine ? 0.86 : genislik, sy: ust, sz: enine ? genislik : 0.86, x: merkez.x + yon.x * d, y: ust / 2, z: merkez.z + yon.z * d });
    oturaklar.push({ sx: enine ? 0.4 : genislik - 0.3, sy: 0.05, sz: enine ? genislik - 0.3 : 0.4, x: merkez.x + yon.x * (d - 0.12), y: ust + 0.025, z: merkez.z + yon.z * (d - 0.12) });
    const adet = Math.floor(genislik / 0.62);
    for (let j = 0; j < adet; j++) {
      const t = (j + 0.5) / adet - 0.5;
      yerler.push({
        x: merkez.x + yon.x * (d + 0.05) + yan.x * t * genislik,
        y: ust,
        z: merkez.z + yon.z * (d + 0.05) + yan.z * t * genislik,
        yon: Math.atan2(-yon.z, -yon.x),
        blok: `${ad}-${Math.min(parcaSayisi - 1, Math.floor((t + 0.5) * parcaSayisi))}`,
      });
    }
  }
  grup.add(new THREE.Mesh(kutulariBirlestir(basamaklar), ortak.tribun));
  grup.add(new THREE.Mesh(kutulariBirlestir(oturaklar), ortak.ahsap));
  return grup;
}

/** Kutu listesinden köşe renkli tek geometri (bank, çanta, şişe gibi küçük donatılar tek çizimde) */
function renkliKutular(liste) {
  const g = kutulariBirlestir(liste);
  const n = g.attributes.position.count;
  const renkler = new Float32Array(n * 3);
  const c = new THREE.Color();
  // kutulariBirlestir her kutuya 24 köşe verir (BoxGeometry)
  for (let k = 0; k < liste.length; k++) {
    c.set(liste[k].renk || '#888888');
    for (let i = k * 24; i < (k + 1) * 24 && i < n; i++) {
      renkler[i * 3] = c.r;
      renkler[i * 3 + 1] = c.g;
      renkler[i * 3 + 2] = c.b;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(renkler, 3));
  return g;
}

export class Arena {
  /**
   * @param {object} p
   * @param {string} p.kalite Başlangıç kalite seviyesi (zemin dokusu çözünürlüğü ve basamak sayısı)
   * @param {object} p.profil kaliteProfili.KALITE[seviye]
   */
  constructor({ kalite, profil, renderer }) {
    this.sahne = new THREE.Group();
    this.kalite = kalite;
    this.profil = profil;
    this.efektler = { parilti: [] };
    this.renderer = renderer;
    this.potalar = [];
    this.kalabalikT = 0;
    this.kalabalikGuc = 0;
    this.t = 0;
  }

  kur(scene) {
    this.scene = scene;
    const kalite = this.kalite;
    const ortak = {
      cam: new THREE.MeshStandardMaterial({
        color: '#E4F0F2', transparent: true, opacity: 0.3, roughness: 0.08, metalness: 0.05, depthWrite: false,
      }),
      // Çerçeve ve hedef kutusu: güneş arkadan vurduğunda griye dönmesin diye hafif öz ışık (boya beyazı)
      cerceve: new THREE.MeshStandardMaterial({ color: '#F4F1E8', roughness: 0.45, emissive: '#F4F1E8', emissiveIntensity: 0.18 }),
      cember: malzeme(RENK.turuncu, { roughness: 0.35, metalness: 0.4 }),
      celik: malzeme('#2C3A44', { roughness: 0.45, metalness: 0.55 }),
      galvaniz: malzeme('#8E989C', { roughness: 0.42, metalness: 0.6 }),
      sunger: malzeme('#1D2A33', { roughness: 0.85 }),
      turuncuAksesuar: malzeme(RENK.turuncu, { roughness: 0.6 }),
      tribun: malzeme('#A9A194', { roughness: 0.92 }),
      ahsap: malzeme('#9A6B45', { roughness: 0.75 }),
      fileDokusu: fileDokusu(),
    };
    this.ortak = ortak;

    // Gök ve deniz: kubbe kamerayla gider; ortam haritası aynı gökten
    this.gokDeniz = new GokDeniz({ profil: this.profil });
    this.gokDeniz.kur(this.sahne);
    scene.background = null;
    this.ortamHaritasi = this.gokDeniz.ortamUret(this.renderer);
    scene.environment = this.ortamHaritasi;
    scene.environmentIntensity = 0.6;
    // Atmosfer perspektifi: uzak falez, tepe ve evler ufuktaki gün batımı pusuna karışır
    scene.fog = new THREE.Fog(KIYI.sis.renk, KIYI.sis.yakin, KIYI.sis.uzak);

    // Saha zemini: boyalı beton (çizgiler dokuda; fizik koordinatlarıyla birebir) ve ince gren kabartması
    const ppm = kalite === 'dusuk' ? 30 : kalite === 'orta' ? 44 : 56;
    const puruz = betonPuruzDokusu();
    const zeminDoku = tuvalDokusu(betonSahaDokusu(ppm), { anizo: Math.min(8, this.renderer.capabilities.getMaxAnisotropy()) });
    const grenDoku = tuvalDokusu(puruz, { tekrar: [ZEMIN.yariBoy * 2 / 2.4, ZEMIN.yariEn * 2 / 2.4], renkli: false });
    const zemin = new THREE.Mesh(
      new THREE.PlaneGeometry(ZEMIN.yariBoy * 2, ZEMIN.yariEn * 2),
      new THREE.MeshStandardMaterial({ map: zeminDoku, bumpMap: grenDoku, bumpScale: 0.6, roughness: 0.86, metalness: 0, envMapIntensity: 0.35 }),
    );
    zemin.rotation.x = -Math.PI / 2;
    zemin.receiveShadow = true;
    this.sahne.add(zemin);
    this.zemin = zemin;

    // Güverte: saha dışındaki beton (derz çizgili); sahanın 1 cm altında
    const G = KIYI.guverte;
    const gw = G.x1 - G.x0;
    const gd = G.z1 - G.z0;
    const guverteDoku = tuvalDokusu(guverteDokusu(), { tekrar: [gw / 6, gd / 6] });
    const guverteGren = tuvalDokusu(puruz, { tekrar: [gw / 2.4, gd / 2.4], renkli: false });
    const guverte = new THREE.Mesh(
      new THREE.PlaneGeometry(gw, gd),
      new THREE.MeshStandardMaterial({ map: guverteDoku, bumpMap: guverteGren, bumpScale: 0.6, roughness: 0.9, metalness: 0, envMapIntensity: 0.3 }),
    );
    guverte.rotation.x = -Math.PI / 2;
    guverte.position.set((G.x0 + G.x1) / 2, -0.012, (G.z0 + G.z1) / 2);
    guverte.receiveShadow = true;
    this.sahne.add(guverte);
    this.guverte = guverte;
    // Güvertenin deniz kenarı: alçak beton bordür ve yüzü (falezin üstü); güney ve batı kenarı toprağa iner
    this.sahne.add(new THREE.Mesh(kutulariBirlestir([
      { sx: gw + 0.3, sy: 0.32, sz: 0.32, x: (G.x0 + G.x1) / 2, y: 0.14, z: G.z0 - 0.02 },
      { sx: gw + 0.3, sy: 1.6, sz: 0.3, x: (G.x0 + G.x1) / 2, y: -0.8, z: G.z0 - 0.02 },
      { sx: 0.32, sy: 0.32, sz: gd, x: G.x1 + 0.02, y: 0.14, z: (G.z0 + G.z1) / 2 },
      { sx: 0.3, sy: 1.6, sz: gd, x: G.x1 + 0.02, y: -0.8, z: (G.z0 + G.z1) / 2 },
      { sx: 0.3, sy: 1.2, sz: gd, x: G.x0 - 0.02, y: -0.6, z: (G.z0 + G.z1) / 2 },
      { sx: gw, sy: 1.2, sz: 0.3, x: (G.x0 + G.x1) / 2, y: -0.6, z: G.z1 + 0.02 },
    ]), ortak.tribun));

    // Potalar
    for (const s of [1, -1]) {
      const p = potaKur(s, ortak);
      this.sahne.add(p.grup);
      this.potalar.push(p);
    }

    this._korkulukVeOrgu();

    // Tribünler: batı ucunda basamaklı teras (tel örgünün arkasında), güney kenarında alçak teras.
    // Doğu ucu ve kuzey kenarı açık: deniz manzarası kapanmaz.
    const yerler = [];
    const tribunler = new THREE.Group();
    const sira = kalite === 'dusuk' ? 4 : 5;
    tribunler.add(tribunKur({ ad: 'bati', merkez: { x: -(ORGU_X + 1.1), z: -0.6 }, yon: { x: -1, z: 0 }, genislik: 15, sira, yukseklik0: 0.42, derinlik0: 0.5 }, ortak, yerler));
    tribunler.add(tribunKur({ ad: 'guney', merkez: { x: -1.5, z: ZEMIN.yariEn + 1.8 }, yon: { x: 0, z: 1 }, genislik: 13, sira: 3, yukseklik0: 0.42, derinlik0: 0.5 }, ortak, yerler));
    this.sahne.add(tribunler);
    this._seyirciKur(yerler);

    this._banklarVeDonatilar();
    this._projektorler();

    // Skor tabelası: kuzeybatı köşesinde direk üstünde, sahaya dönük
    this.tabela = new TabelaDokusu();
    const tabelaGrup = new THREE.Group();
    const kasa = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.85, 0.24), malzeme('#121A22', { roughness: 0.6 }));
    tabelaGrup.add(kasa);
    const ekran = new THREE.Mesh(new THREE.PlaneGeometry(3.25, 1.6), new THREE.MeshBasicMaterial({ map: this.tabela.doku, toneMapped: false, fog: false }));
    ekran.position.z = 0.13;
    tabelaGrup.add(ekran);
    const ayak = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.4, 0.18), ortak.celik);
    ayak.position.set(0, -3.1, -0.1);
    tabelaGrup.add(ayak);
    tabelaGrup.position.set(-23.5, 5.2, -11.6);
    tabelaGrup.rotation.y = Math.atan2(23.5, 18.6);
    this.sahne.add(tabelaGrup);

    // Kıyı çevresi: falez, kayalar, fener burnu, çamlar, evler, yürüyüş yolu, tekneler, martılar
    this.cevre = new KiyiCevre({ profil: this.profil });
    this.cevre.kur(this.sahne);
    // Çevre sahadan sonra çizilir: güvertenin altındaki arazi ve yayın kamerasında sahanın arkasında kalan falez
    // pikselleri derinlik testinde elenir (deniz 10, gök 20)
    this.cevre.grup?.traverse((o) => { if (o.isMesh && !o.material?.transparent) o.renderOrder = 5; });

    this._isiklar(scene);
    this.sahne.traverse((o) => {
      if (o.isMesh && o !== zemin) o.castShadow = false;
    });
    scene.add(this.sahne);
  }

  /** Deniz tarafında ince çelik korkuluk (manzarayı kapatmaz) ve iki pota arkasında tel örgü */
  _korkulukVeOrgu() {
    const G = KIYI.guverte;
    const kutular = [];
    const Y0 = 0.3; // bordür üstü
    const dikme = (x, z) => kutular.push({ sx: 0.05, sy: 1.05, sz: 0.05, x, y: Y0 + 0.525, z });
    // Kuzey kenarı
    const zk = G.z0 + 0.02;
    for (let x = G.x0 + 0.3; x <= G.x1 - 0.2; x += 2.25) dikme(x, zk);
    for (const y of [1.05, 0.55]) kutular.push({ sx: G.x1 - G.x0 - 0.3, sy: 0.035, sz: 0.035, x: (G.x0 + G.x1) / 2, y: Y0 + y, z: zk });
    // Doğu kenarı
    const xd = G.x1 + 0.02;
    for (let z = G.z0 + 0.3; z <= G.z1 - 6; z += 2.25) dikme(xd, z);
    for (const y of [1.05, 0.55]) kutular.push({ sx: 0.035, sy: 0.035, sz: G.z1 - 6 - G.z0, x: xd, y: Y0 + y, z: (G.z0 + G.z1 - 6) / 2 });
    // Tel örgü çerçevesi: yalnız batı potasının arkasında (tribünü sahadan ayırır). Doğu ucu denize açıktır;
    // orada örgü ana menü kadrajında gökyüzünü bölüyordu.
    const ORGU_Y = 3.6;
    const ORGU_Z = 9.2;
    for (const s of [-1]) {
      for (let z = -ORGU_Z; z <= ORGU_Z + 0.01; z += ORGU_Z / 3) kutular.push({ sx: 0.06, sy: ORGU_Y, sz: 0.06, x: s * ORGU_X, y: ORGU_Y / 2, z });
      kutular.push({ sx: 0.05, sy: 0.05, sz: ORGU_Z * 2, x: s * ORGU_X, y: ORGU_Y, z: 0 });
      kutular.push({ sx: 0.05, sy: 0.05, sz: ORGU_Z * 2, x: s * ORGU_X, y: 0.08, z: 0 });
    }
    const metal = new THREE.Mesh(kutulariBirlestir(kutular), this.ortak.galvaniz);
    metal.name = 'korkuluk';
    this.sahne.add(metal);
    // Tel örgü yüzeyi: alfa testli baklava deseni (uzakta seyrekleşir, kamerayla top arasına girmez)
    const orgu = orguDokusu();
    orgu.repeat.set((ORGU_Z * 2) / 0.07, ORGU_Y / 0.07);
    const orguMat = new THREE.MeshStandardMaterial({
      color: '#9AA3A6', alphaMap: orgu, alphaTest: 0.35, transparent: false, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.5,
    });
    for (const s of [-1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(ORGU_Z * 2, ORGU_Y), orguMat);
      p.rotation.y = Math.PI / 2;
      p.position.set(s * ORGU_X, ORGU_Y / 2, 0);
      p.name = 'telOrgu';
      this.sahne.add(p);
    }
  }

  /** Takım bankları, su şişeleri, spor çantaları, yedek toplar ve küçük saha tabelası: tek çizim çağrısı */
  _banklarVeDonatilar() {
    const k = [];
    const zB = ZEMIN.yariEn - 0.55;
    for (const s of [-1, 1]) {
      const x0 = s * 6.2;
      // Bank: oturak, sırtlık ve ayaklar (koyu çelik ve ahşap)
      k.push({ sx: 4.2, sy: 0.06, sz: 0.42, x: x0, y: 0.46, z: zB, renk: '#8A6040' });
      k.push({ sx: 4.2, sy: 0.32, sz: 0.05, x: x0, y: 0.78, z: zB + 0.22, renk: '#8A6040' });
      for (const dx of [-1.9, 0, 1.9]) {
        k.push({ sx: 0.06, sy: 0.46, sz: 0.38, x: x0 + dx, y: 0.23, z: zB, renk: '#26313A' });
        k.push({ sx: 0.05, sy: 0.4, sz: 0.05, x: x0 + dx, y: 0.75, z: zB + 0.25, renk: '#26313A' });
      }
      // Su şişeleri ve çantalar bankın önünde ve altında
      for (let i = 0; i < 4; i++) k.push({ sx: 0.07, sy: 0.23, sz: 0.07, x: x0 - 1.6 + i * 0.95 + (i % 2) * 0.12, y: 0.115, z: zB - 0.36, renk: i % 2 ? '#4FB3C8' : '#E9EEF0' });
      k.push({ sx: 0.62, sy: 0.26, sz: 0.3, x: x0 + 1.1 * s, y: 0.13, z: zB + 0.05, renk: s > 0 ? '#2B3F52' : '#5A2F2A' });
      k.push({ sx: 0.5, sy: 0.24, sz: 0.28, x: x0 - 0.9 * s, y: 0.12, z: zB + 0.02, renk: '#3A3F45' });
    }
    // Yedek top sepeti (çelik kafes) ve üç top (topların kendisi aşağıda küre)
    k.push({ sx: 0.6, sy: 0.04, sz: 0.4, x: 0, y: 0.55, z: zB + 0.05, renk: '#26313A' });
    for (const [dx, dz] of [[-0.28, -0.18], [0.28, -0.18], [-0.28, 0.18], [0.28, 0.18]]) k.push({ sx: 0.035, sy: 0.55, sz: 0.035, x: dx, y: 0.275, z: zB + 0.05 + dz, renk: '#26313A' });
    // Masa ve sayı kartı (görevli masası)
    k.push({ sx: 1.4, sy: 0.05, sz: 0.6, x: 0, y: 0.74, z: zB + 0.9, renk: '#E3DCCF' });
    for (const dx of [-0.62, 0.62]) k.push({ sx: 0.05, sy: 0.74, sz: 0.05, x: dx, y: 0.37, z: zB + 0.9, renk: '#26313A' });
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 });
    const donati = new THREE.Mesh(renkliKutular(k), mat);
    donati.name = 'banklar';
    this.sahne.add(donati);
    // Yedek toplar: sepette üç top (top malzemesi gibi turuncu ve koyu)
    const topGeo = new THREE.SphereGeometry(SAHA.topR, 14, 10);
    const toplar = new THREE.InstancedMesh(topGeo, malzeme('#D86A2C', { roughness: 0.8 }), 4);
    const m = new THREE.Matrix4();
    [[-0.15, 0.68, -0.05], [0.14, 0.68, 0.06], [0.0, 0.85, 0.0], [-7.9, SAHA.topR, zB - 0.5]].forEach(([x, y, dz], i) => {
      toplar.setMatrixAt(i, m.makeTranslation(x, y, (i === 3 ? 0 : zB + 0.05) + dz));
    });
    toplar.name = 'yedekToplar';
    this.sahne.add(toplar);
  }

  /**
   * Projektör direkleri: yanmaya başlamış lamba yüzü ve hafif hale; gerçek ışık yok. Yerler kadraja göre seçildi:
   * kuzeydoğu köşesi boş (ana menüde gökyüzünü ortadan bölüyordu); güneydekiler yayın kamerasının gerisinde
   * (kameranın önüne girip sahayı kesmesin); kuzeybatıdaki batı tribününün yanında.
   */
  _projektorler() {
    const G = KIYI.guverte;
    const yerler = [[-(SAHA.yariBoy + 6.2), G.z0 + 1.1], [-(SAHA.yariBoy + 6.2), G.z1 - 2], [SAHA.yariBoy + 6.2, G.z1 - 2]];
    const H = 13.5;
    const direkGeo = new THREE.CylinderGeometry(0.11, 0.2, H, 10);
    direkGeo.translate(0, H / 2, 0);
    const direkler = new THREE.InstancedMesh(direkGeo, this.ortak.celik, yerler.length);
    const kafaKutular = [];
    const lambaKutular = [];
    const m = new THREE.Matrix4();
    const parilti = new THREE.SpriteMaterial({ map: isikLekesi('255, 232, 196'), color: '#FFE4BE', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55, fog: false });
    yerler.forEach(([x, z], i) => {
      direkler.setMatrixAt(i, m.makeTranslation(x, 0, z));
      // Kafa sahaya bakar: iki lamba kutusu, sahaya doğru hafif içeride
      const yon = Math.atan2(-x, -z);
      const ix = Math.sin(yon);
      const iz = Math.cos(yon);
      const yx = Math.cos(yon);
      const yz = -Math.sin(yon);
      kafaKutular.push({ sx: Math.abs(yx) * 2.2 + 0.12, sy: 0.12, sz: Math.abs(yz) * 2.2 + 0.12, x: x + ix * 0.25, y: H + 0.05, z: z + iz * 0.25 });
      for (const t of [-0.7, 0.7]) {
        const lx = x + ix * 0.45 + yx * t;
        const lz = z + iz * 0.45 + yz * t;
        kafaKutular.push({ sx: 0.7, sy: 0.55, sz: 0.7, x: lx, y: H + 0.3, z: lz });
        lambaKutular.push({ sx: 0.6, sy: 0.45, sz: 0.6, x: lx + ix * 0.07, y: H + 0.28, z: lz + iz * 0.07 });
        const p = new THREE.Sprite(parilti);
        p.position.set(lx + ix * 0.5, H + 0.25, lz + iz * 0.5);
        p.scale.set(2.6, 2.6, 1);
        this.efektler.parilti.push(p);
        this.sahne.add(p);
      }
    });
    direkler.name = 'projektorDirekleri';
    this.sahne.add(direkler);
    this.sahne.add(new THREE.Mesh(kutulariBirlestir(kafaKutular), this.ortak.celik));
    const lamba = new THREE.Mesh(kutulariBirlestir(lambaKutular), new THREE.MeshBasicMaterial({ color: '#FFF1D6', fog: false }));
    lamba.name = 'projektorLambalari';
    this.sahne.add(lamba);
  }

  _seyirciKur(yerler) {
    this.seyirci = new Seyirciler(yerler, this.profil);
    this.sahne.add(this.seyirci.mesh);
  }

  _isiklar(scene) {
    // Gök dolgusu: üstte serin akşam mavisi, altta beton ve güneşten sıcak geri yansıma
    const gok = new THREE.HemisphereLight('#A9B8D6', '#8F7B68', 1.0);
    scene.add(gok);
    this.gok = gok;
    // Güneş: kuzeybatıdan alçak, sıcak altın. Görünen disk daha alçaktadır; gölge ışığı biraz yüksek tutulur
    // ki gölgeler uzun ama sahayı kaplamayacak boyda olsun. Sporcular gölge düşürür.
    const ana = new THREE.DirectionalLight('#FFCB8E', 2.8);
    const gy = new THREE.Vector3(...KIYI.golgeYon).normalize();
    ana.position.copy(gy).multiplyScalar(30);
    ana.target.position.set(0, 0, 0);
    ana.castShadow = this.kalite !== 'dusuk';
    const boyut = this.profil.golge || 1024;
    ana.shadow.mapSize.set(boyut, boyut);
    const c = ana.shadow.camera;
    c.left = -17;
    c.right = 17;
    c.top = 11;
    c.bottom = -11;
    c.near = 1;
    c.far = 70;
    ana.shadow.bias = -0.0006;
    ana.shadow.normalBias = 0.02;
    ana.shadow.radius = 3;
    // Gölge geçişi yalnızca gölge katmanını çizer: sporcuların düşük ayrıntılı gölge vekilleri
    ana.shadow.camera.layers.set(GOLGE_KATMANI);
    scene.add(ana, ana.target);
    this.anaIsik = ana;
    // Kenar ışığı: güneşin karşısından (doğu) serin gök ışığı; sporcuların gölgede kalan yanını ayırır
    const kenar = new THREE.DirectionalLight('#9DB4DE', 0.7);
    kenar.position.set(-22, 10, 6);
    scene.add(kenar);
    // Kamera tarafından dolgu: yüzler karanlıkta kalmasın (tek ışık; beyaz forma patlamaz)
    const dolgu = new THREE.DirectionalLight('#E6DDD2', 1.0);
    dolgu.position.set(0, 5, 20);
    scene.add(dolgu);
    this.dolgu = dolgu;
    this.isikOfset = ana.position.clone().sub(ana.target.position);
  }

  /** Sayı ya da blok sonrası kısa tribün tepkisi (oyunu bölmez) */
  tribunTepkisi(guc = 1) {
    this.kalabalikGuc = Math.min(1.4, this.kalabalikGuc + guc);
    this.kalabalikT = 0;
  }

  golgeAc(acik) {
    this.anaIsik.castShadow = acik;
  }

  /** WebGL bağlamı geri gelince ortam haritası (GPU'da üretilen görüntü) yeniden üretilir */
  ortamYenile() {
    const eski = this.ortamHaritasi;
    this.ortamHaritasi = this.gokDeniz.ortamUret(this.renderer);
    eski?.dispose();
    this.kaliteUygula(this.profil);
    return this.ortamHaritasi;
  }

  /**
   * Kalite seviyesinin arena ayarları: gölge haritası, yansıma, dolgu ışığı, efektler, deniz, çevre ve seyirci.
   * Ortam haritası kapanınca PBR malzemeler kararmasın diye gök ışığı güçlenir.
   * @param {object} p kaliteProfili.KALITE[seviye]
   */
  kaliteUygula(p) {
    const onceki = this.profil;
    this.profil = p;
    const isik = this.anaIsik;
    isik.castShadow = p.golge > 0;
    if (p.golge > 0 && isik.shadow.mapSize.x !== p.golge) {
      isik.shadow.mapSize.set(p.golge, p.golge);
      isik.shadow.map?.dispose();
      isik.shadow.map = null;
    }
    this.scene.environment = p.yansima === 'tam' ? this.ortamHaritasi : null;
    const zeminEnv = p.yansima === 'zemin' ? this.ortamHaritasi : null;
    // Beton gren kabartması (bump) yalnız Yüksek ve Ultra'da: Orta'da Intel UHD'de ~1,2 ms tutuyordu; gren
    // dokunun kendisinde de çizili olduğu için uzaktan fark azdır
    const bumpAcik = p.yansima === 'tam';
    for (const z of [this.zemin, this.guverte]) {
      const zm = z.material;
      z.userData.bump ??= zm.bumpMap;
      const bump = bumpAcik ? z.userData.bump : null;
      if (zm.envMap !== zeminEnv || zm.bumpMap !== bump) {
        zm.envMap = zeminEnv;
        zm.bumpMap = bump;
        zm.needsUpdate = true;
      }
    }
    this.gok.intensity = p.yansima === 'tam' ? 1.0 : p.yansima === 'zemin' ? 1.25 : 1.45;
    this.dolgu.visible = p.isik === 'tam';
    const efekt = p.efekt === 'tam';
    for (const s of this.efektler.parilti) s.visible = efekt;
    this.gokDeniz.kaliteUygula(p);
    this.cevre?.kaliteUygula(p);
    if (this.seyirci) {
      if (onceki && onceki.seyirciDoluluk !== p.seyirciDoluluk) this.seyirci.kur(p);
      else {
        this.seyirci.hz = p.seyirciHz;
        this.seyirci.yakinLod = p.seyirciYakinLod;
      }
    }
  }

  /**
   * Gölge kamerasını gölge düşüren nesnelere sığdırır: aynı harita çözünürlüğü daha küçük alana düşer.
   * Merkez ve boyut texel ızgarasına oturtulur; kamera hareketinde gölge kenarı titremez.
   * @param {Array<{x:number,z:number}>} noktalar Gölge düşürenlerin yerleri (boyları 2,4 m kabul edilir)
   */
  golgeCercevesi(noktalar) {
    const isik = this.anaIsik;
    if (!isik.castShadow || !noktalar.length) return;
    const o = this.isikOfset;
    const f = (this._f ??= new THREE.Vector3()).copy(o).negate().normalize();
    const r = (this._r ??= new THREE.Vector3()).crossVectors(f, YUKARI).normalize();
    const u = (this._u ??= new THREE.Vector3()).crossVectors(r, f);
    let cx = 0;
    let cz = 0;
    for (const p of noktalar) {
      cx += p.x;
      cz += p.z;
    }
    cx /= noktalar.length;
    cz /= noktalar.length;
    let enX = 0;
    let enY = 0;
    for (const p of noktalar) {
      // Ayak (y = 0) ve baş üstü (y = 2,4) noktaları
      const dx = p.x - cx;
      const dz = p.z - cz;
      const ax = dx * r.x + dz * r.z;
      const ay = dx * u.x + dz * u.z;
      enX = Math.max(enX, Math.abs(ax), Math.abs(ax + 2.4 * r.y));
      enY = Math.max(enY, Math.abs(ay), Math.abs(ay + 2.4 * u.y));
    }
    // Pay ve 2 m'lik basamaklar: küçük hareketlerde izdüşüm matrisi değişmez
    const yx = Math.max(6, Math.ceil((enX + 1.6) / 2) * 2);
    const yy = Math.max(6, Math.ceil((enY + 1.6) / 2) * 2);
    const c = isik.shadow.camera;
    if (c.right !== yx || c.top !== yy) {
      c.left = -yx;
      c.right = yx;
      c.top = yy;
      c.bottom = -yy;
      c.updateProjectionMatrix();
    }
    // Merkezi texel ızgarasına oturt (ışık düzleminde r ve u yönlerinde)
    const texel = (2 * yx) / isik.shadow.mapSize.x;
    const texelY = (2 * yy) / isik.shadow.mapSize.y;
    const a = Math.round((cx * r.x + cz * r.z) / texel) * texel;
    const b = Math.round((cx * u.x + cz * u.z) / texelY) * texelY;
    // r ve u'nun yer düzlemindeki bileşenlerinden x, z'ye dön (u.y ≠ 0; yer düzleminde iki bilinmeyen)
    const det = r.x * u.z - r.z * u.x;
    const tx = (a * u.z - b * r.z) / det;
    const tz = (b * r.x - a * u.x) / det;
    isik.target.position.set(tx, 0, tz);
    isik.position.set(tx + o.x, o.y, tz + o.z);
  }

  guncelle(dt, { top, hareketAzalt, kamera = null }) {
    this.t += dt;
    if (kamera) this.seyirci?.lodSec(kamera.position);
    for (const p of this.potalar) p.file.guncelle(dt, top, hareketAzalt);
    this.gokDeniz.guncelle(dt, { kamera, hareketAzalt });
    this.cevre?.guncelle(dt, { t: this.t, hareketAzalt, kamera });
    if (this.kalabalikGuc > 0.001) {
      this.kalabalikT += dt;
      this.kalabalikGuc *= Math.exp(-dt * 0.9);
      if (this.kalabalikGuc <= 0.01) this.kalabalikGuc = 0;
    }
    this.seyirci?.guncelle(dt, this.kalabalikGuc, this.kalabalikT, hareketAzalt);
  }
}
