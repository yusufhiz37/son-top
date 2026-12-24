// İskeletli (skinned) özgün sporcu modeli. Geometri kodla üretilir (insanGeometri.js),
// 25 kemikli iskelet (iskelet.js) oyun durumundan beslenen animasyonla (animasyon.js) sürülür.
// PROMPT-05: görünüm sporcu kimliğinden (on özgün, kurgusal tasarım; sporcuTipleri.js) gelir,
// forma takımdan. Takım değişince yalnızca forma, şort, çorap, ayakkabı ve aksesuar rengi değişir.
import * as THREE from 'three';
import { Iskelet } from './iskelet.js';
import { Animator, bosGirdi, simGirdisi } from './animasyon.js';
import { sporcuGeometrisi, geometriSayilari } from './insanGeometri.js';
import { sporcuTipi, sporcuAdayi, olcuHesapla, TEN_TONLARI } from './sporcuTipleri.js';
import { isimBuyuk } from '../veri/kadro.js';
import {
  sporFormaTuvali, sortTuvali, ayakkabiTuvali, corapTuvali, kumasKabartisi, tuvalDokusu, RENK,
} from './dokular.js';

/**
 * Gölge katmanı: ana ışığın gölge kamerası yalnızca bu katmandaki nesneleri çizer.
 * Maç sporcularının ayrıntılı parçaları ana çizimde, düşük ayrıntılı tek parça gölge vekilleri
 * yalnızca gölge haritasında görünür. Menü ve inceleme modelleri her iki katmanda da bulunur.
 */
export const GOLGE_KATMANI = 2;
/** Gölge vekilinin ayrıntı oranı */
const GOLGE_DETAY = 0.3;

/** Aynı iskelete bağlı parçaları tek geometride birleştirir (konum, kemik indisi ve ağırlığı yeter) */
function birlestir(geometriler) {
  const l = geometriler.filter(Boolean);
  let kose = 0;
  let indis = 0;
  for (const g of l) {
    kose += g.attributes.position.count;
    indis += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(kose * 3);
  const ki = new Uint16Array(kose * 4);
  const ka = new Float32Array(kose * 4);
  const idx = kose > 65535 ? new Uint32Array(indis) : new Uint16Array(indis);
  let k = 0;
  let n = 0;
  for (const g of l) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, k * 3);
    ki.set(g.attributes.skinIndex.array, k * 4);
    ka.set(g.attributes.skinWeight.array, k * 4);
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[n++] = g.index.getX(i) + k;
    else for (let i = 0; i < c; i++) idx[n++] = i + k;
    k += c;
  }
  const s = new THREE.BufferGeometry();
  s.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  s.setAttribute('skinIndex', new THREE.BufferAttribute(ki, 4));
  s.setAttribute('skinWeight', new THREE.BufferAttribute(ka, 4));
  s.setIndex(new THREE.BufferAttribute(idx, 1));
  s.computeBoundingSphere();
  return s;
}

/** Paylaşılan geometri ve malzemeler: aynı sporcu ve takım tek kez üretilir */
export class ModelOrtak {
  constructor() {
    this.geo = new Map();
    this.malz = new Map();
    this._kabarti = null;
    /** Hızlı Maç formaları (sayaçlı; kitGiysi / kitBirak) */
    this.kitler = new Map();
    this._bosSira = 0;
  }

  _al(harita, anahtar, uret) {
    if (!harita.has(anahtar)) harita.set(anahtar, uret());
    return harita.get(anahtar);
  }

  /** Sporcunun ölçüleri ve parça geometrileri; detay < 1 maç için düşük ayrıntı (LOD) */
  sporcu(kimlik, detay = 1) {
    return this._al(this.geo, `${kimlik}-${detay}`, () => {
      const tip = sporcuTipi(kimlik);
      const olcu = olcuHesapla(tip.poz, tip);
      const parcalar = sporcuGeometrisi(olcu, tip, detay);
      return { tip, olcu, parcalar, sayilar: geometriSayilari(parcalar) };
    });
  }

  kabarti() {
    if (!this._kabarti) {
      this._kabarti = tuvalDokusu(kumasKabartisi(), { renkUzayi: false, tekrar: true, anizo: 2 });
      this._kabarti.repeat.set(26, 18);
    }
    return this._kabarti;
  }

  /** Gölge vekili: bütün parçalar tek geometride, yalnızca gölge haritasına çizilir */
  golgeVekili(kimlik) {
    return this._al(this.geo, `golge-${kimlik}`, () => birlestir(Object.values(this.sporcu(kimlik, GOLGE_DETAY).parcalar)));
  }

  golgeMalzemesi() {
    return this._al(this.malz, 'golge', () => new THREE.MeshBasicMaterial({ color: '#000' }));
  }

  /**
   * Ten: köşe rengi dudak ve sakal gölgesini taşır. Hafif ten renginde öz ışık (emissive) deri
   * altı saçılmayı taklit eder: yüz ve kollar gölgede kömür gibi kararmaz; sahne ışığı değişmez.
   */
  ten(i) {
    return this._al(this.malz, `ten-${i}`, () => {
      const renk = new THREE.Color(TEN_TONLARI[i]);
      const m = new THREE.MeshStandardMaterial({
        color: renk, roughness: 0.62, metalness: 0, vertexColors: true,
        emissive: renk.clone().multiplyScalar(0.16),
      });
      // PROMPT-05: öz ışık da köşe rengiyle çarpılır. Sakal ve dudak köşe renginde taşındığı için
      // aksi hâlde açık tende koyu sakal ten rengi ışımayla soluk görünüyordu.
      m.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n\ttotalEmissiveRadiance *= vColor.rgb;\n#endif');
      };
      m.customProgramCacheKey = () => 'ten-isima-kose';
      return m;
    });
  }

  /** Göz, göz kapağı, kaş ve sakal: renk köşede taşınır; kabuklar tene yakın olduğu için derinlik kaydırması */
  yuz() {
    return this._al(this.malz, 'yuz', () => new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.6, metalness: 0, emissive: new THREE.Color('#1A1512'),
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
  }

  sac(renk) {
    return this._al(this.malz, `sac-${renk}`, () => new THREE.MeshStandardMaterial({ color: renk, roughness: 0.86, metalness: 0 }));
  }

  /** Sporcuya ve takıma bağlı giysi malzemeleri: forma dokusu soyadı ve gövde oranıyla sporcuya özel */
  giysi(kimlik, takim) {
    return this._al(this.malz, `giysi-${kimlik}-${takim}`, () => {
      const tip = sporcuTipi(kimlik);
      const aday = sporcuAdayi(kimlik);
      const dikeyYatay = this.sporcu(kimlik, 1).parcalar.forma?.userData.dikeyYatay ?? 0.56;
      const forma = new THREE.MeshStandardMaterial({
        map: tuvalDokusu(sporFormaTuvali(tip.poz, takim, { soyad: aday ? isimBuyuk(aday, aday.kisa) : '', dikeyYatay }), { anizo: 8 }),
        alphaTest: 0.5, roughness: 0.86, metalness: 0, bumpMap: this.kabarti(), bumpScale: 0.6,
      });
      const desen = tip.ayakkabi?.desen ?? 0;
      const ortak = this._al(this.malz, `takim-${takim}`, () => {
        const sortDoku = tuvalDokusu(sortTuvali(takim), { tekrar: true });
        return {
          sort: new THREE.MeshStandardMaterial({ map: sortDoku, roughness: 0.82, metalness: 0, bumpMap: this.kabarti(), bumpScale: 0.4 }),
          corap: new THREE.MeshStandardMaterial({ map: tuvalDokusu(corapTuvali(takim), { tekrar: true }), roughness: 0.9 }),
          taban: new THREE.MeshStandardMaterial({ color: '#F1E6CF', roughness: 0.7 }),
          disTaban: new THREE.MeshStandardMaterial({ color: '#2A2522', roughness: 0.9 }),
          aksesuar: new THREE.MeshStandardMaterial({ color: takim === 'acik' ? RENK.lacivert : '#0B1D33', roughness: 0.55 }),
        };
      });
      const ayakkabi = this._al(this.malz, `ayakkabi-${takim}-${desen}`, () => new THREE.MeshStandardMaterial({
        map: tuvalDokusu(ayakkabiTuvali(takim, desen), { tekrar: true }), roughness: 0.48,
      }));
      return { forma, ayakkabi, ...ortak };
    });
  }

  /**
   * Hızlı Maç forması (PROMPT-07 §9): kit = { anahtar: 'bos-ic', forma (js/veri/takimRenkleri.js), numara, soyad }.
   * Forma dokusu oyuncuya özeldir (gerçek numara ve soyad metni); şort, çorap ve aksesuar formaya, ayakkabı
   * forma + sporcu desenine özeldir. 30 takım × 3 forma × oyuncu sayısı önceden üretilmez: yalnız giyilenler
   * üretilir; sayaçla izlenir, kimse giymeyen malzemeler sınır aşılınca dokularıyla birlikte atılır (sızıntı yok).
   * @returns {{ forma, sort, corap, taban, disTaban, aksesuar, ayakkabi, anahtarlar: string[] }}
   */
  kitGiysi(kimlik, kit) {
    const tip = sporcuTipi(kimlik);
    const f = kit.forma;
    const soyad = kit.soyad || '';
    const anahtarlar = [
      `forma|${kimlik}|${kit.anahtar}|${kit.numara ?? ''}|${soyad}`,
      `ortak|${kit.anahtar}`,
      `ayak|${kit.anahtar}|${tip.ayakkabi?.desen ?? 0}`,
    ];
    const forma = this._kitAl(anahtarlar[0], () => {
      const dikeyYatay = this.sporcu(kimlik, 1).parcalar.forma?.userData.dikeyYatay ?? 0.56;
      return new THREE.MeshStandardMaterial({
        map: tuvalDokusu(sporFormaTuvali(tip.poz, f, { soyad, dikeyYatay, numara: kit.numara }), { anizo: 8 }),
        alphaTest: 0.5, roughness: 0.86, metalness: 0, bumpMap: this.kabarti(), bumpScale: 0.6,
      });
    });
    const ortak = this._kitAl(anahtarlar[1], () => ({
      sort: new THREE.MeshStandardMaterial({ map: tuvalDokusu(sortTuvali(f), { tekrar: true }), roughness: 0.82, metalness: 0, bumpMap: this.kabarti(), bumpScale: 0.4 }),
      corap: new THREE.MeshStandardMaterial({ map: tuvalDokusu(corapTuvali(f), { tekrar: true }), roughness: 0.9 }),
      aksesuar: new THREE.MeshStandardMaterial({ color: f.vurgu, roughness: 0.55 }),
    }));
    const ayakkabi = this._kitAl(anahtarlar[2], () => new THREE.MeshStandardMaterial({
      map: tuvalDokusu(ayakkabiTuvali(f, tip.ayakkabi?.desen ?? 0), { tekrar: true }), roughness: 0.48,
    }));
    const taban = this._al(this.malz, 'kit-taban', () => new THREE.MeshStandardMaterial({ color: '#F1E6CF', roughness: 0.7 }));
    const disTaban = this._al(this.malz, 'kit-dis-taban', () => new THREE.MeshStandardMaterial({ color: '#2A2522', roughness: 0.9 }));
    return { forma, ayakkabi, taban, disTaban, ...ortak, anahtarlar };
  }

  _kitAl(anahtar, uret) {
    let k = this.kitler.get(anahtar);
    if (!k) {
      k = { deger: uret(), sayac: 0 };
      this.kitler.set(anahtar, k);
    }
    k.sayac++;
    k.bos = 0;
    return k.deger;
  }

  /** Modelin bıraktığı forma malzemeleri: kimse kullanmıyorsa boşta bekler; boşta 24'ten fazlası atılır */
  kitBirak(anahtarlar) {
    for (const a of anahtarlar) {
      const k = this.kitler?.get(a);
      if (!k) continue;
      k.sayac = Math.max(0, k.sayac - 1);
      if (k.sayac === 0) k.bos = ++this._bosSira;
    }
    const bos = [...this.kitler.entries()].filter(([, k]) => k.sayac === 0).sort((a, b) => a[1].bos - b[1].bos);
    for (let i = 0; i < bos.length - 24; i++) {
      const [a, k] = bos[i];
      const mlz = k.deger.isMaterial ? [k.deger] : Object.values(k.deger);
      for (const m of mlz) {
        m.map?.dispose();
        m.dispose();
      }
      this.kitler.delete(a);
    }
  }

  /** Kullanımdaki forma malzemesi sayısı (performans ve sızıntı testi) */
  kitSayisi() {
    return this.kitler ? this.kitler.size : 0;
  }
}

/** Hızlı Maç forması mı ('acik' | 'koyu' değil)? */
function kitMi(takim) {
  return !!takim && typeof takim === 'object';
}

/** Ayrıntı seviyesi adları (inceleme ekranı ve rapor) */
export const LOD_ADLARI = ['LOD 0 (yakın plan)', 'LOD 1 (yakın maç)', 'LOD 2 (uzak maç)'];

export class OyuncuModeli {
  /**
   * @param {string} kimlik Sporcu kimliği (PG1 … C2)
   * @param {'acik'|'koyu'} forma Takım forması
   * @param {ModelOrtak} ortak
   * @param {object} [lod] Maç sporcuları için ayrıntı seviyeleri. Verilmezse tam ayrıntı (menü, portre, inceleme).
   * @param {number} [lod.detay] Yakın görünüm ayrıntısı (0–1)
   * @param {number} [lod.uzakDetay] Uzak görünüm ayrıntısı; lod.uzaklik metreden uzakta kullanılır
   * @param {number} [lod.uzaklik] Kameraya bu uzaklıktan sonra uzak ayrıntıya geçilir (m)
   * @param {boolean} [lod.golgeVekili] Gölgeyi tek parçalı düşük ayrıntılı vekil düşürür
   */
  constructor(kimlik, forma, ortak, lod = null) {
    this.kimlik = kimlik;
    this.ortak = ortak;
    const detay = lod?.detay ?? 1;
    const s = ortak.sporcu(kimlik, detay);
    this.tip = s.tip;
    this.poz = s.tip.poz;
    this.olcu = s.olcu;
    this.sayilar = s.sayilar;
    this.detaylar = [detay];
    this.kok = new THREE.Group();
    this.kok.name = `sporcu-${kimlik}`;
    this.iskelet = new Iskelet(this.olcu);
    this.kok.add(this.iskelet.kok);
    this.kok.updateMatrixWorld(true);
    this.skeleton = this.iskelet.skeletonKur();
    this.vekilVar = !!lod?.golgeVekili;
    // Ayrıntı setleri: [yakın, uzak?]; hepsi aynı iskelete bağlı, yalnızca biri görünür
    this.setler = [this._setKur(s.parcalar)];
    if (lod?.uzakDetay && lod.uzakDetay < detay) {
      const u = ortak.sporcu(kimlik, lod.uzakDetay);
      const set = this._setKur(u.parcalar);
      for (const m of Object.values(set)) m.visible = false;
      this.setler.push(set);
      this.detaylar.push(lod.uzakDetay);
    }
    this.lodUzaklik = lod?.uzaklik ?? Infinity;
    this.lodSeviye = 0;
    /** Yakın ayrıntı seti (inceleme ve testler parçalara buradan erişir) */
    this.parcalar = this.setler[0];
    if (this.vekilVar) {
      const v = new THREE.SkinnedMesh(ortak.golgeVekili(kimlik), ortak.golgeMalzemesi());
      v.name = 'golge-vekili';
      v.castShadow = true;
      v.frustumCulled = false;
      v.layers.set(GOLGE_KATMANI);
      this.kok.add(v);
      v.bind(this.skeleton, new THREE.Matrix4());
      this.vekil = v;
    }
    this.formaGiy(forma);
    this.animator = new Animator(this.iskelet, kimlik);
    this.topDunya = new THREE.Vector3();
    this.girdi = bosGirdi();
    // Göz kırpma: sporcuya göre farklı ritim (aynı anda kırpmazlar)
    this.kirpT = 1 + (kimlik.charCodeAt(0) % 7) * 0.37 + Number(kimlik.slice(-1)) * 0.9;
    this.kirpma = 0;
    // Ara değer ve ışınlama yumuşatma (sayısal alanlar baştan sayı: kutulama olmaz)
    this._gorVar = false;
    this._gorX = 0;
    this._gorZ = 0;
    this._sapX = 0;
    this._sapZ = 0;
  }

  _setKur(parcalar) {
    const set = {};
    const birim = new THREE.Matrix4();
    for (const [ad, geo] of Object.entries(parcalar)) {
      if (!geo) continue;
      const mesh = new THREE.SkinnedMesh(geo, this.ortak.ten(this.tip.ten));
      mesh.name = ad;
      // Vekil varsa ayrıntılı parçalar gölge haritasına çizilmez
      mesh.castShadow = !this.vekilVar;
      if (!this.vekilVar) mesh.layers.enable(GOLGE_KATMANI);
      mesh.receiveShadow = false;
      // Kemikler pozu değiştirdiği için dinlenme sınır küresi güvenilmez
      mesh.frustumCulled = false;
      this.kok.add(mesh);
      mesh.bind(this.skeleton, birim);
      set[ad] = mesh;
    }
    return set;
  }

  /**
   * Kameraya uzaklığa göre ayrıntı seti seçer (geçişte 1,5 m tampon: sınırda titreme olmaz).
   * @param {THREE.Vector3} kamera Kamera konumu
   */
  lodSec(kamera) {
    if (this.setler.length < 2) return;
    const d = this.kok.position.distanceTo(kamera);
    const sinir = this.lodUzaklik + (this.lodSeviye === 1 ? -1.5 : 1.5);
    this._lodUygula(d > sinir ? 1 : 0);
  }

  _lodUygula(yeni) {
    if (yeni === this.lodSeviye) return;
    this.lodSeviye = yeni;
    this.setler.forEach((set, i) => {
      for (const m of Object.values(set)) m.visible = i === yeni;
    });
  }

  get topVar() {
    return this.animator.topVar;
  }

  get topYerel() {
    return this.animator.topYerel;
  }

  /** Forma, şort, çorap, ayakkabı ve aksesuarları verilen takımın renklerine çevirir. Beden ve yüz değişmez. */
  formaGiy(takim) {
    // takim: 'acik' | 'koyu' (Beşini Seç, Son 8 Saniye) ya da Hızlı Maç forması { anahtar, forma, numara, soyad }
    const stil = kitMi(takim) ? `${takim.anahtar}|${takim.numara ?? ''}|${takim.soyad || ''}` : takim;
    if (this.formaStili === stil) return;
    this.formaStili = stil;
    const eski = this._kitAnahtarlari;
    const m = kitMi(takim) ? this.ortak.kitGiysi(this.kimlik, takim) : this.ortak.giysi(this.kimlik, takim);
    this._kitAnahtarlari = m.anahtarlar || null;
    if (eski) this.ortak.kitBirak(eski);
    for (const p of this.setler) {
      p.ten.material = this.ortak.ten(this.tip.ten);
      if (p.forma) p.forma.material = m.forma;
      if (p.sort) p.sort.material = m.sort;
      if (p.corap) p.corap.material = m.corap;
      if (p.ayakkabi) p.ayakkabi.material = [m.ayakkabi, m.taban, m.disTaban];
      if (p.sac) p.sac.material = this.ortak.sac(this.tip.sacRenk);
      if (p.yuz) p.yuz.material = this.ortak.yuz();
      if (p.aksesuar) p.aksesuar.material = m.aksesuar;
    }
  }

  golgeAc(acik) {
    if (this.vekil) {
      this.vekil.visible = acik;
      return;
    }
    for (const set of this.setler) for (const m of Object.values(set)) m.castShadow = acik;
  }

  /** Göz kırpma (yalnızca biçim hedefi olan yakın plan setinde; hareket azaltılınca kapalı) */
  _kirp(dt, hareketAzalt) {
    const yuz = this.setler[0].yuz;
    if (!yuz?.morphTargetInfluences?.length) return;
    if (hareketAzalt) {
      this.kirpma = 0;
    } else {
      this.kirpT -= dt;
      if (this.kirpT <= 0) {
        this.kirpma = 0.16;
        this.kirpT = 2.2 + ((this.kirpT * 7919 + this.olcu.H * 131) % 1 + 1) % 1 * 3.5;
      }
      if (this.kirpma > 0) this.kirpma = Math.max(0, this.kirpma - dt);
    }
    const k = this.kirpma > 0 ? Math.sin(Math.PI * (1 - this.kirpma / 0.16)) : 0;
    yuz.morphTargetInfluences[0] = k;
  }

  /** Doğrudan animasyon girdisiyle sürme (inceleme ekranı ve testler) */
  canlandir(dt, girdi) {
    this.animator.guncelle(dt, girdi);
    this._kirp(dt, girdi.hareketAzalt);
    if (this.animator.topVar) {
      this.kok.updateMatrixWorld(true);
      this.topDunya.copy(this.animator.topYerel).applyMatrix4(this.kok.matrixWorld);
    }
  }

  /**
   * Simülasyon oyuncusundan animasyon girdisi üretir ve pozu günceller.
   * @param {number} dt
   * @param {object} o Simülasyon oyuncusu
   * @param {object} c Bağlam: { mac, alfa, hareketAzalt }
   */
  guncelle(dt, o, c) {
    // PROMPT-06: konum, yükseklik ve yön iki simülasyon adımı arasında ara değerlenir (alfa).
    // 144 Hz ekranda bazı karelere hiç adım düşmez; ara değer olmadan dönüş ve sıçrama kesik görünürdü.
    const a = c.alfa;
    const x = o.onX + (o.x - o.onX) * a;
    const z = o.onZ + (o.z - o.onZ) * a;
    const y = o.onY + (o.y - o.onY) * a;
    let fy = o.yon - o.onYon;
    if (fy > Math.PI) fy -= 2 * Math.PI;
    else if (fy < -Math.PI) fy += 2 * Math.PI;
    const yon = o.onYon + fy * a;
    // Işınlama yumuşatma: simülasyon konumu bir karede olağan hızın ötesinde sıçrarsa (oyuna sokma
    // yerleşmesi, çarpışma düzeltmesi) görüntü farkı ~0,1 sn'de kapatır. Çok büyük sıçrama (yeni maç) anında.
    if (this._gorVar) {
      const sx = this._gorX - x;
      const sz = this._gorZ - z;
      const s2 = sx * sx + sz * sz;
      const esik = Math.max(0.3, 9 * dt);
      if (s2 > esik * esik && s2 < 36) {
        this._sapX += sx;
        this._sapZ += sz;
      }
    }
    this._gorVar = true;
    this._gorX = x;
    this._gorZ = z;
    const sonum = Math.exp(-dt * 14);
    this._sapX *= sonum;
    this._sapZ *= sonum;
    this.kok.position.set(x + this._sapX, y, z + this._sapZ);
    this.kok.rotation.y = -yon;
    simGirdisi(this.girdi, o, c.mac, x, z, c.hareketAzalt, yon);
    this.canlandir(dt, this.girdi);
  }

  /** Yeni maçta ara değer belleği sıfırlanır (eski maçtaki konumdan kayma olmaz) */
  araDegerSifirla() {
    this._gorVar = false;
    this._sapX = 0;
    this._sapZ = 0;
  }
}
