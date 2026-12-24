// Şile kıyısı çevresi (PROMPT-11): falez ve kayalar, köpük, deniz feneri burnu, çamlar, çalılar, evler, tekneler,
// martılar, yürüyüş yolu donatıları. Sahiplik: çevre ajanı. Parçalar js/grafik/kiyi/cevre/ altındadır.
// Arayüz (arena.js kullanır; imzalar değişmez):
//   const c = new KiyiCevre({ profil });   profil: kaliteProfili.KALITE[seviye]
//   c.kur(grup)                            grup: THREE.Group (arena sahnesi); her şey buraya eklenir
//   c.kaliteUygula(profil)                 seviye değişince (yeni geometri kurmadan görünürlük/sayı)
//   c.guncelle(dt, { t, hareketAzalt, kamera })   kare başına; yeni nesne üretmez
//
// Çizim bütçesi (en yüksek seviye): 13 çağrı, ~65 bin üçgen. Gerçek ışık ve gölge yok (castShadow = false);
// ışık almayan ışıklı parçalar (pencere, lamba, fener camı) tek MeshBasic ağda. Malzemeler MeshLambert / MeshBasic.
import * as THREE from 'three';
import { KALITE } from '../kaliteProfili.js';
import { araziKur } from './cevre/arazi.js';
import { bitkiKur, ormanYogunlugu } from './cevre/bitki.js';
import { FenerHuzmesi, Martilar, Tekneler } from './cevre/canlilar.js';
import { falezKur } from './cevre/falez.js';
import { yapilarKur } from './cevre/yapilar.js';

/** Kalite seviyesine göre örnek oranları ve canlı ayrıntılar */
const AYRINTI = Object.freeze({
  dusuk: { cam: 0.3, fistik: 0.35, cali: 0, marti: 0, tekne: 2 },
  orta: { cam: 0.75, fistik: 0.8, cali: 0.7, marti: 4, tekne: 3 },
  yuksek: { cam: 1, fistik: 1, cali: 1, marti: 6, tekne: 4 },
  ultra: { cam: 1, fistik: 1, cali: 1, marti: 6, tekne: 4 },
});

function seviyeBul(profil) {
  for (const k of Object.keys(KALITE)) if (KALITE[k] === profil) return k;
  return profil && profil.efekt === 'azaltilmis' ? 'dusuk' : 'yuksek';
}

export class KiyiCevre {
  constructor({ profil } = {}) {
    this.profil = profil;
    this.grup = new THREE.Group();
    this.grup.name = 'kiyiCevre';
    this._t = 0;
    this.kurulumMs = 0;
    this.ucgen = 0;
  }

  kur(grup) {
    const t0 = performance.now();
    const arazi = araziKur(ormanYogunlugu);
    const falez = falezKur();
    const yapilar = yapilarKur(arazi.yukseklik);
    const bitki = bitkiKur(arazi.yukseklik, yapilar.evler);
    this.arazi = arazi.mesh;
    this.kaya = falez.kaya;
    this.kopuk = falez.kopuk;
    this.kopukZaman = falez.kopukZaman;
    this.yapi = yapilar.yapi;
    this.isik = yapilar.isik;
    this.camlar = bitki.camlar;
    this.fistiklar = bitki.fistiklar;
    this.calilar = bitki.calilar;
    this.ruzgar = bitki.ruzgar;
    this.martilar = new Martilar();
    this.tekneler = new Tekneler();
    this.fener = new FenerHuzmesi(yapilar.fenerIsik);
    for (const m of [
      this.arazi, this.kaya, this.kopuk, this.yapi, this.isik, this.camlar, this.fistiklar, this.calilar,
      this.tekneler.mesh, this.martilar.mesh, this.fener.huzme, this.fener.parilti,
    ]) {
      m.castShadow = false;
      m.receiveShadow = false;
      if (!m.isInstancedMesh && m.matrixAutoUpdate === false) m.updateMatrix();
      this.grup.add(m);
    }
    this._ucgenTaban = arazi.ucgen + falez.ucgen + yapilar.ucgen;
    grup.add(this.grup);
    this.kaliteUygula(this.profil);
    this._canliGuncelle(0, false, null);
    this.kurulumMs = performance.now() - t0;
  }

  kaliteUygula(profil) {
    this.profil = profil;
    if (!this.camlar) return;
    const a = AYRINTI[seviyeBul(profil)];
    const say = (m, k) => {
      m.count = Math.round(m.userData.toplam * k);
      m.visible = m.count > 0;
    };
    say(this.camlar, a.cam);
    say(this.fistiklar, a.fistik);
    say(this.calilar, a.cali);
    this.martilar.mesh.count = a.marti;
    this.martilar.mesh.visible = a.marti > 0;
    this.tekneler.mesh.count = a.tekne;
    this.fener.huzme.visible = !profil || profil.efekt !== 'azaltilmis';
    const u = (m) => (m.visible ? (m.geometry.index.count / 3) * m.count : 0);
    this.ucgen = this._ucgenTaban + u(this.camlar) + u(this.fistiklar) + u(this.calilar)
      + (this.martilar.mesh.visible ? this.martilar.ucgen * (a.marti / 6) : 0) + this.tekneler.ucgen * (a.tekne / 4)
      + (this.fener.huzme.visible ? this.fener.ucgen : 20);
    this._canliGuncelle(this._t, false, null);
  }

  guncelle(dt, d = {}) {
    if (!this.camlar) return;
    const az = !!(d && d.hareketAzalt);
    if (!az) this._t += Math.min(Math.max(dt || 0, 0), 0.1);
    this._canliGuncelle(this._t, az, d ? d.kamera : null);
  }

  _canliGuncelle(t, az, kamera) {
    this.kopukZaman.value = t;
    this.ruzgar.value = t;
    if (this.martilar.mesh.visible) this.martilar.guncelle(t);
    this.tekneler.guncelle(t);
    this.fener.guncelle(t, az, kamera);
  }

  /** Çizim çağrısı ve üçgen sayısı (inceleme ve rapor için) */
  bilgi() {
    let cizim = 0;
    this.grup.traverse((o) => {
      if (o.isMesh && o.visible) cizim++;
    });
    return { cizim, ucgen: Math.round(this.ucgen), kurulumMs: Math.round(this.kurulumMs) };
  }
}
