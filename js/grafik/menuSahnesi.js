// Ana menünün sinematik sahnesi: önde top süren bir sporcu, arkada potaya şut atan bir sporcu.
// Sporcular oyundaki iskeletli modellerin aynısıdır ve oyundaki animasyon klipleriyle sürülür.
// Yalnızca ana menüde güncellenir ve görünür; menüden çıkınca hiçbir hesap yapılmaz.
import * as THREE from 'three';
import { OyuncuModeli } from './oyuncuModeli.js';
import { KlipOynatici } from '../gelistirme/klipler.js';
import { topAdimi, cemberdenGectiMi } from '../oyun/fizik.js';
import { sutCikisi } from '../oyun/sut.js';
import { SAHA } from '../oyun/saha.js';

const POTA = { x: SAHA.potaX, y: SAHA.cemberY, z: 0 };
// Menü sporcuları kameraya yakın: tam ayrıntı; gölgeyi tek parçalı düşük ayrıntılı vekil düşürür
const MENU_LOD = Object.freeze({ detay: 1, golgeVekili: true });

/** Sahte maç: klip oyuncusunun bakışı dünyadaki potaya döner */
function sahneMaci(k) {
  k.mac.pota = () => POTA;
  return k;
}

export class MenuSahnesi {
  /**
   * @param {object} p
   * @param {THREE.Scene} p.scene
   * @param {import('./oyuncuModeli.js').ModelOrtak} p.ortak
   * @param {THREE.Mesh} p.top Maçtaki top (şut atanın topu olarak kullanılır)
   * @param {object} p.menuTop Fizik topu (motor.js ile ortak)
   * @param {(i:number) => void} p.fileVur
   */
  constructor({ scene, ortak, top, menuTop, fileVur }) {
    this.menuTop = menuTop;
    this.topMesh = top;
    this.fileVur = fileVur;
    this.grup = new THREE.Group();
    this.grup.name = 'menu-sahnesi';
    scene.add(this.grup);

    // Önde top süren sporcu: kameraya dönük, büyük ve ayrıntılı görünür
    this.surucu = {
      model: new OyuncuModeli('SG1', 'acik', ortak, MENU_LOD),
      klip: sahneMaci(new KlipOynatici('surme')),
      x: 7.35, z: 2.55, yon: 2.35,
    };
    // Arkada şut atan sporcu: potaya döner
    this.sutcu = {
      model: new OyuncuModeli('PF2', 'koyu', ortak, MENU_LOD),
      klip: sahneMaci(new KlipOynatici('sut')),
      x: 8.15, z: -1.7, yon: 0.2,
    };
    this.sutcu.klip.donusSuresi = 2.9;
    for (const s of [this.surucu, this.sutcu]) {
      s.model.kok.position.set(s.x, 0, s.z);
      s.model.kok.rotation.y = -s.yon;
      s.klip.o.yon = s.yon;
      s.model.golgeAc(true);
      this.grup.add(s.model.kok);
    }
    // Sürücünün kendi topu (maç topuyla aynı geometri ve malzeme)
    /** Gölge kamerasının sığdırılacağı yerler (motor.js) */
    this.golgeNoktalari = [this.surucu.model.kok.position, this.sutcu.model.kok.position];
    this.surucuTopu = new THREE.Mesh(top.geometry, top.material);
    this.grup.add(this.surucuTopu);
    this.geriPas = false;
    this.ucusta = false;
    this.donuk = false;
    this.aktif = false;
    this.grup.visible = false;
  }

  /** Menüye girince/çıkınca */
  goster(acik) {
    this.aktif = acik;
    this.grup.visible = acik;
  }

  golgeAc(acik) {
    this.surucu.model.golgeAc(acik);
    this.sutcu.model.golgeAc(acik);
  }

  /**
   * @param {number} dt
   * @param {boolean} hareketAzalt Açıksa sahne sabit bir anda durur (top elde, şut hazırlığında)
   * @returns {THREE.Vector3|null} Şut topunun görünen yeri
   */
  guncelle(dt, hareketAzalt) {
    if (!this.aktif) return null;
    if (hareketAzalt) {
      if (!this.donuk) {
        // Tek bir duruş anı: sürücü topu elinde, şutçu atışa hazırlanıyor
        for (const s of [this.surucu, this.sutcu]) {
          for (let t = 0; t < 1.05; t += 1 / 60) this._adim(s, 1 / 60);
        }
        this.donuk = true;
      }
      return this._topYeri();
    }
    this.donuk = false;
    this._adim(this.surucu, dt);
    this._adim(this.sutcu, dt);

    // Şutçu topu bıraktı: fizik topu elinden potaya
    const k = this.sutcu.klip;
    if (k.birakis === 'sut') {
      const el = this.sutcu.model.topDunya;
      const bas = { x: el.x, y: el.y, z: el.z };
      const c = sutCikisi({ bas, isaret: 1, tur: 'sut', sigma: 0, rastgele: { gauss: () => 0 }, panyaIste: false });
      Object.assign(this.menuTop, { x: bas.x, y: bas.y, z: bas.z, vx: c.vx, vy: c.vy, vz: c.vz, fileIcinde: 0 });
      this.ucusta = true;
      this.geriPas = false;
    }
    if (this.ucusta) {
      const t = this.menuTop;
      const adim = 1 / 240;
      const n = Math.min(60, Math.round(dt / adim));
      for (let i = 0; i < n; i++) {
        const ox = t.x;
        const oy = t.y;
        const oz = t.z;
        topAdimi(t, adim, null);
        if (cemberdenGectiMi(ox, oy, oz, t, 1)) this.fileVur(0);
      }
      // Top filenin altından düşünce kısa bir geri pasla şutçuya döner
      if (k.evre === 2 && k.evreT > 1.9 && !this.geriPas) {
        this.geriPas = true;
        const h = new THREE.Vector3(this.sutcu.x + 0.35, 1.15, this.sutcu.z + 0.1);
        const s = 0.75;
        t.vx = (h.x - t.x) / s;
        t.vz = (h.z - t.z) / s;
        t.vy = (h.y - t.y + 0.5 * 9.81 * s * s) / s;
      }
      if (k.top.sahip) this.ucusta = false;
    }
    return this._topYeri();
  }

  _adim(s, dt) {
    s.klip.ilerle(dt);
    s.model.kok.position.set(s.x, s.klip.o.y, s.z);
    simGirdisiKoru(s);
    s.model.guncelle(dt, s.klip.o, { mac: s.klip.mac, alfa: 1, hareketAzalt: false });
    // guncelle konumu klip oyuncusundan alır; sahnedeki yere geri koy
    s.model.kok.position.set(s.x, s.klip.o.y, s.z);
    if (s.model.topVar) {
      s.model.kok.updateMatrixWorld(true);
      s.model.topDunya.copy(s.model.topYerel).applyMatrix4(s.model.kok.matrixWorld);
    }
    if (s === this.surucu) this.surucuTopu.position.copy(s.model.topDunya);
  }

  _topYeri() {
    const m = this.sutcu.model;
    if (!this.ucusta && m.topVar) return m.topDunya;
    return new THREE.Vector3(this.menuTop.x, this.menuTop.y, this.menuTop.z);
  }
}

/** Klip oyuncusu dünyada sabit durur; konum alanlarını sahnedeki yere eşitler */
function simGirdisiKoru(s) {
  const o = s.klip.o;
  o.x = o.onX = s.x;
  o.z = o.onZ = s.z;
  o.yon = o.onYon = s.yon;
  // PROMPT-06'dan beri model önceki değerlerden (on*) ara değer alır; tanımsız onY bütün iskeleti NaN yapıyor,
  // menü sporcuları görünmüyordu (PROMPT-11'de bulundu)
  o.onY = o.y;
}
