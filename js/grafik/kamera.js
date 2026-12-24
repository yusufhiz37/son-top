// Kamera düzenleri. Maç kamerası hep aynı yandan (+z) bakar: ekranın sağı +x, yukarısı −z.
// Yalnızca kaydırılır, eğilir, yaklaşır/uzaklaşır; asla dönmez (girdi eşlemesi buna dayanır).
//
// Maç kamerasının üç seçeneği vardır (Ayarlar > Görüntü > Kamera):
//  - yayin : yayın kamerası (varsayılan). Hafif yüksek yan açı; top, aktif oyuncu ve hücum edilen
//            pota birlikte görünür. Hücum yönüne önden bakar, pota yakınında (turnike, şut, ribaund)
//            potayı kadrajda tutar. Yarı saha hücumunda biraz yaklaşır, hızlı hücumda biraz açılır.
//  - takip : oyuncu takip kamerası. Daha yakın ve alçak; kontrol edilen oyuncuya daha çok ağırlık,
//            daha küçük ölü bölge.
//  - genis : geniş taktik kamerası. Daha yüksek ve uzak; yarı sahanın çoğu ve geçiş görünür.
//
// Ortak yapı: hedef (top + önden bakış + aktif oyuncu + pota payı) → ölü bölge (histerezis) →
// kritik sönümlü yay (kapalı biçimli, kare hızından bağımsız) → güvenli kadraj düzeltmesi.
// Kare içinde nesne, dizi ya da kapanış üretilmez; bütün ara değerler alanlarda tutulur.
import * as THREE from 'three';
import { SAHA } from '../oyun/saha.js';

const sinirla = (v, a, b) => (v < a ? a : v > b ? b : v);
const _h = new THREE.Vector3();
const DERECE = Math.PI / 180;

/** Ayarlar ekranındaki kamera seçenekleri: anahtar → ekrandaki ad */
export const KAMERA_SECENEKLERI = Object.freeze([
  Object.freeze(['yayin', 'Yayın kamerası']),
  Object.freeze(['takip', 'Oyuncu takip kamerası']),
  Object.freeze(['genis', 'Geniş taktik kamerası']),
]);

/**
 * Ekran oranına göre temel yerleşim (yayın kamerası, yakınlaştırma 1).
 * yuk/uzak: kameranın odağa göre yüksekliği ve geriliği (m); egim: odağın z'si topun z'sinin bu
 * katıdır; zKaydir: dar ekranda saha yukarı alınır (alttaki dokunmatik kontroller); potaPayi:
 * kadraj hücum edilen potaya bu oranda kayar. Sabit nesneler: her kare yeniden üretilmez.
 */
const ORAN_AYARI = Object.freeze({
  // PROMPT-08 §15: dikey telefonda kamera daha dik bakar ve biraz daha dar açıyla yaklaşır: ekranın üst
  // %27'sini kaplayan tribün payı küçülür, saha ve sporcular büyür (önce: fov 62, yuk 16, uzak 13,5, zKaydir 2,4)
  dikey: Object.freeze({ fov: 57, yuk: 17.5, uzak: 11.2, egim: 0.24, potaPayi: 0.35, zKaydir: 2.0 }),
  kare: Object.freeze({ fov: 44, yuk: 13, uzak: 14, egim: 0.25, potaPayi: 0.38, zKaydir: 1 }),
  // PROMPT-11: açık hava sahasında üst bantta deniz görünsün diye ~2° daha yatık (önce: yuk 12,2 / uzak 14,2 ve
  // 11,6 / 15,2). Saha, top ve potalar yine önceliklidir; dikey ve kare oranlar değişmedi.
  yatay: Object.freeze({ fov: 35, yuk: 11.5, uzak: 14.8, egim: 0.3, potaPayi: 0.3, zKaydir: 0 }),
  genisEkran: Object.freeze({ fov: 32, yuk: 11.0, uzak: 15.7, egim: 0.3, potaPayi: 0.26, zKaydir: 0.3 }),
});

/**
 * Kamera seçenekleri. mesafe/yukK: yerleşimin katsayıları; fovEk: derece; olu: ölü bölge (m);
 * w: yayın açısal frekansı (1/s, kritik sönüm); oyuncuX/Z: aktif oyuncunun hedefteki payı;
 * potaK: pota payı katsayısı; potaZorla: kritik anda potayı kadrajda tutma gücü (0..1); onden: top hızının önden bakış katsayısı (s), ondenEn: en çok (m);
 * yakin: yarı saha hücumunda yakınlaştırma; hizli: hızlı hücumda açılma.
 */
export const KAMERA_MODLARI = Object.freeze({
  yayin: Object.freeze({ mesafe: 1, yukK: 1, fovEk: 0, olu: 1.0, oluZ: 0.4, w: 2.3, oyuncuX: 0.3, oyuncuZ: 0.4, potaK: 1, potaZorla: 1, onden: 0.24, ondenEn: 1.8, yakin: 0.88, hizli: 1.08 }),
  takip: Object.freeze({ mesafe: 0.72, yukK: 0.8, fovEk: 0, olu: 0.6, oluZ: 0.25, w: 2.8, oyuncuX: 0.62, oyuncuZ: 0.6, potaK: 0.55, potaZorla: 0.5, onden: 0.2, ondenEn: 1.4, yakin: 0.95, hizli: 1.06 }),
  genis: Object.freeze({ mesafe: 1.0, yukK: 1.3, fovEk: 2, olu: 0.9, oluZ: 0.5, w: 2.0, oyuncuX: 0.18, oyuncuZ: 0.25, potaK: 1.15, potaZorla: 1, onden: 0.3, ondenEn: 2.4, yakin: 0.96, hizli: 1.05 }),
});

const GUVENLI_DIKEY = Object.freeze({ alt: -0.28, ust: 0.5 });
const GUVENLI_KARE = Object.freeze({ alt: -0.42, ust: 0.55 });
const GUVENLI_YATAY = Object.freeze({ alt: -0.56, ust: 0.6 });

/**
 * Kapalı biçimli kritik sönümlü yay adımı. Hedef adım boyunca `onceki`den `hedef`e doğrusal
 * gider (birinci derece tutma); böylece hareketli hedefte de sonuç kare hızından bağımsızdır.
 * Yeni hız `_yayHiz` içine yazılır (dönüş için nesne üretilmez).
 */
let _yayHiz = 0;
function yayAdim(x, v, onceki, hedef, w, dt) {
  if (dt <= 0) {
    _yayHiz = v;
    return x;
  }
  const r = (hedef - onceki) / dt; // hedefin hızı
  const p = (2 * r) / w; // sabit hızlı hedefte kalıcı gecikme
  const f = x - onceki + p;
  const fv = v - r;
  const u = Math.exp(-w * dt);
  const c = fv + w * f;
  _yayHiz = (fv - w * c * dt) * u + r;
  return hedef + (f + c * dt) * u - p;
}

/** Üstel yaklaşma katsayısı (kare hızından bağımsız) */
const yaklas = (hiz, dt) => 1 - Math.exp(-hiz * dt);

/** Kamera girdisi: motor bunu bir kez oluşturup her kare alanlarını doldurur */
export function kameraGirdisi() {
  return {
    genislik: 1, yukseklik: 1, hareketAzalt: false,
    top: null, topHizX: 0, topHizZ: 0, topDurum: null,
    aktif: null, sutcu: null, potaX: null, hizliHucum: false,
  };
}

export class KameraYonetici {
  constructor(kamera) {
    this.k = kamera;
    this.mod = 'menu';
    this.secim = 'yayin';
    this.odak = new THREE.Vector3(0, 0, 0);
    this.t = 0;
    this.ilk = true;
    this.hizX = 0;
    this.hizZ = 0;
    this.ondenX = 0;
    this.ondenZ = 0;
    this.tutX = 0; // ölü bölgenin tuttuğu hedef
    this.tutZ = 0;
    this.potaYum = 0; // hücum edilen potanın yumuşatılmış x'i (top el değiştirince sıçramaz)
    this.kritik = 0; // 0..1: pota yakınında turnike, şut ya da ribaund
    this.zoom = 1;
    this.zoomHiz = 0;
    this.yuk = 0; // seçenek/oran değişiminde yumuşak geçiş için etkin değerler
    this.uzak = 0;
    this.fov = 0;
    this.zDuzelt = 0;
    this.xDuzelt = 0;
    this.aktifRef = null; // son karedeki aktif oyuncu konum nesnesi (yalnız kimlik karşılaştırması)
    this.aktifX = 0;
    this.aktifZ = 0;
    this.aktifSapX = 0;
    this.aktifSapZ = 0;
    this.sutcuX = 0; // son şutçunun konumu ve hedefteki payı (0..0,4)
    this.sutcuZ = 0;
    this.sutPay = 0;
    this.yariGenislik = 10; // odak derinliğinde görünen yarı genişlik (m), bilgi ve test için
    this.sunumda = false; // karşılaşma sunumu (PROMPT-07)
    this.sunumT = 0;
    this.sunumSure = 4;
  }

  modAyarla(mod) {
    if (mod !== this.mod) this.ilk = true;
    this.mod = mod;
  }

  /**
   * Karşılaşma sunumu (PROMPT-07 §13): sahanın çaprazından geniş bir yayla yayın açısına iner. Maç
   * kamerası değildir (girdi yokken oynar); bitince maç kamerası ilk karesinden kurulur.
   */
  sunumBaslat(sure = 4) {
    this.sunumda = true;
    this.sunumT = 0;
    this.sunumSure = Math.max(0.5, sure);
  }

  sunumBitir() {
    this.sunumda = false;
    this.ilk = true;
  }

  _sunum(dt, d) {
    const k = this.k;
    k.clearViewOffset();
    this.sunumT = Math.min(this.sunumSure, this.sunumT + dt);
    const oran = d.genislik / Math.max(1, d.yukseklik);
    const fov = oran < 0.8 ? 58 : oran < 1.25 ? 46 : 36;
    if (k.fov !== fov) {
      k.fov = fov;
      k.updateProjectionMatrix();
    }
    // PROMPT-11: önce deniz, güneş ve karşı burundaki fener (sahanın güneyinden, alçaktan), sonra kamera yükselip
    // sahaya iner ve yayın açısına yakın geniş planda biter. Hareket azaltılınca son konumda sabit geniş plan.
    const s = d.hareketAzalt ? 1 : this.sunumT / this.sunumSure;
    const e = s * s * (3 - 2 * s);
    const b = Math.min(1, Math.max(0, (s - 0.18) / 0.82));
    const eb = b * b * (3 - 2 * b);
    k.position.set(-4 * (1 - e), 5.5 + 5.1 * e, 26 - 8 * e);
    k.lookAt(70 * (1 - eb), 4 - 3.5 * eb, -160 + 159.4 * eb);
    k.updateMatrixWorld();
  }

  /** Maç kamerası seçeneği: 'yayin' | 'takip' | 'genis'. Geçiş yumuşaktır, sıçrama olmaz. */
  secimAyarla(secim) {
    this.secim = KAMERA_MODLARI[secim] ? secim : 'yayin';
  }

  /** Ekran oranına göre maç kamerası ayarı */
  _macAyari(oran) {
    if (oran < 0.8) return ORAN_AYARI.dikey;
    if (oran < 1.25) return ORAN_AYARI.kare;
    if (oran < 1.9) return ORAN_AYARI.yatay;
    return ORAN_AYARI.genisEkran;
  }

  /** Güvenli kadraj: aktif oyuncunun ayakları alttaki ipucu ve dokunmatik kontrollerin üstünde kalmalı */
  _guvenliAlan(oran) {
    if (oran < 0.8) return GUVENLI_DIKEY;
    if (oran < 1.25) return GUVENLI_KARE;
    return GUVENLI_YATAY;
  }

  _kur(yuk, uzak) {
    const k = this.k;
    const cx = this.odak.x + this.xDuzelt;
    const cz = this.odak.z + this.zDuzelt;
    k.position.set(cx, yuk, cz + uzak);
    k.lookAt(cx, 0.6, cz - 1.2);
    k.updateMatrixWorld();
  }

  /**
   * @param {number} dt
   * @param {object} d kameraGirdisi() ile üretilip her kare doldurulan nesne:
   *   genislik, yukseklik, hareketAzalt; top (x,y,z) ya da null; topHizX/Z (m/s);
   *   topDurum 'el'|'pas'|'sut'|'serbest'|null; aktif (x,z) ya da null; sutcu (x,z) ya da null;
   *   potaX hücum edilen potanın x'i ya da null; hizliHucum.
   */
  guncelle(dt, d) {
    const k = this.k;
    const genislik = d.genislik;
    const yukseklik = d.yukseklik;
    const hareketAzalt = !!d.hareketAzalt;
    const oran = genislik / Math.max(1, yukseklik);
    this.t += dt;
    const salinim = hareketAzalt ? 0 : 1;
    if (this.sunumda && (this.mod === 'oyun' || this.mod === 'sonuc')) {
      this._sunum(dt, d);
      return;
    }

    if (this.mod === 'oyun' || this.mod === 'sonuc') {
      k.clearViewOffset();
      const a = this._macAyari(oran);
      const sonuc = this.mod === 'sonuc';
      const m = KAMERA_MODLARI[this.secim] || KAMERA_MODLARI.yayin;
      const top = d.top;
      const aktif = sonuc ? null : d.aktif;
      const potaX = d.potaX;
      const ilk = this.ilk;
      // Kontrol edilen oyuncu değişince (pas alan, çalma, ribaund, E ile değiştirme) kadraj
      // yeni oyuncuya sıçramaz: eski noktayla aradaki fark üstel olarak söner.
      let ax = 0;
      let az = 0;
      if (aktif) {
        if (aktif !== this.aktifRef && this.aktifRef && !ilk) {
          this.aktifSapX = this.aktifX - aktif.x;
          this.aktifSapZ = this.aktifZ - aktif.z;
        } else if (ilk || !this.aktifRef) {
          this.aktifSapX = 0;
          this.aktifSapZ = 0;
        }
        const s = Math.exp(-dt * (hareketAzalt ? 2.2 : 3.2));
        this.aktifSapX *= s;
        this.aktifSapZ *= s;
        ax = aktif.x + this.aktifSapX;
        az = aktif.z + this.aktifSapZ;
        this.aktifX = ax;
        this.aktifZ = az;
      }
      this.aktifRef = aktif;

      // --- Etkin yerleşim (seçenek ya da ekran oranı değişince yumuşak geçiş)
      let yukH = a.yuk * m.yukK;
      let uzakH = a.uzak * m.mesafe;
      let fovH = a.fov + m.fovEk;
      if (sonuc) {
        yukH = a.yuk * 0.78;
        uzakH = a.uzak * 0.8;
        fovH = a.fov * 0.95;
      }
      if (ilk) {
        this.yuk = yukH;
        this.uzak = uzakH;
        this.fov = fovH;
      } else {
        const g = yaklas(hareketAzalt ? 2 : 3, dt);
        this.yuk += (yukH - this.yuk) * g;
        this.uzak += (uzakH - this.uzak) * g;
        this.fov += (fovH - this.fov) * g;
      }

      // --- Oyun durumu: pota yakınlığı, yarı saha hücumu, hızlı hücum
      const topX = top ? top.x : 0;
      const topZ = top ? top.z : 0;
      if (ilk || potaX === null) this.potaYum = potaX === null ? 0 : potaX;
      else this.potaYum += (potaX - this.potaYum) * yaklas(hareketAzalt ? 1.2 : 1.8, dt);
      const yon = potaX === null ? 0 : potaX > 0 ? 1 : -1;
      let kritikH = 0;
      if (yon !== 0 && top && !sonuc) {
        const pm = Math.hypot(topX - potaX, topZ);
        kritikH = sinirla((8 - pm) / 3.5, 0, 1);
        if (d.topDurum === 'sut') kritikH = 1;
      }
      this.kritik = ilk ? kritikH : this.kritik + (kritikH - this.kritik) * yaklas(kritikH > this.kritik ? 4 : 1.5, dt);
      let zoomH = 1;
      if (!sonuc && !hareketAzalt && yon !== 0) {
        if (d.hizliHucum) zoomH = m.hizli;
        else if (d.topDurum === 'el' && topX * yon > 1) zoomH = m.yakin;
      }
      // Sığdırma: top ile kontrol edilen oyuncu yatayda kadraja sığmıyorsa (özellikle dikey
      // telefonda) kamera en çok %35 geri çekilir. İşlevseldir, hareket azaltmada da çalışır.
      if (aktif && top && !sonuc) {
        const yariTemel = this.yariGenislik / Math.max(0.5, this.zoom);
        const gerekli = Math.abs(topX - ax) * 0.5 + 1.6;
        const sigdir = Math.min(1.35, gerekli / (yariTemel * 0.8)); // görünen yarı genişlik ≈ yariTemel · zoom
        if (sigdir > zoomH) zoomH = sigdir;
      }
      if (ilk) {
        this.zoom = zoomH;
        this.zoomHiz = 0;
      } else {
        this.zoom = yayAdim(this.zoom, this.zoomHiz, zoomH, zoomH, hareketAzalt ? 0.9 : 1.4, dt);
        this.zoomHiz = _yayHiz;
      }
      const yuk = this.yuk * this.zoom;
      const uzak = this.uzak * this.zoom;
      // Kamera yalnız x'te kaydığı için bir noktanın ekran x'i = (X − kameraX) · q(y, z); q derinliğe
      // bağlıdır ve kameranın x'inden bağımsızdır. Böylece "şu nokta ekranın şu oranında kalsın"
      // koşulu doğrudan kamera x'ine çevrilir (yaklaşık değil, kesin).
      const tanY = Math.tan(this.fov * 0.5 * DERECE) * oran;
      const cz = this.odak.z + this.zDuzelt;
      const fy = 0.6 - yuk;
      const fz = -1.2 - uzak;
      const fl = Math.hypot(fy, fz);
      const qCember = 1 / (tanY * Math.max(1, ((SAHA.cemberY - yuk) * fy + (0 - cz - uzak) * fz) / fl));
      const qDip = 1 / (tanY * Math.max(1, ((0 - yuk) * fy + (0 - cz - uzak) * fz) / fl));
      const yariG = 1 / qDip; // dip çizgi derinliğinde görünen yarı genişlik (m)
      this.yariGenislik = yariG;

      // --- Hedef: top + önden bakış (+ şutta şutçu) + aktif oyuncu + pota payı
      const hizli = d.hizliHucum && !sonuc;
      let ox = 0;
      let oz = 0;
      if (!sonuc) {
        ox = d.topHizX * m.onden;
        oz = d.topHizZ * m.onden;
        const ol = Math.hypot(ox, oz);
        const en = hizli ? m.ondenEn * 1.6 : m.ondenEn;
        if (ol > en) {
          ox *= en / ol;
          oz *= en / ol;
        }
      }
      if (ilk) {
        this.ondenX = ox;
        this.ondenZ = oz;
      } else {
        const g = yaklas(hareketAzalt ? 1.6 : 2.5, dt);
        this.ondenX += (ox - this.ondenX) * g;
        this.ondenZ += (oz - this.ondenZ) * g;
      }
      let tx = topX + this.ondenX;
      let tz = topZ + this.ondenZ;
      // Şut sırasında top izlenir ama şutçu da kadrajda kalır. Pay yumuşak açılıp kapanır;
      // top çembere ulaşınca hedef şutçudan topa sıçramaz.
      const sutVar = d.topDurum === 'sut' && !!d.sutcu && !sonuc;
      if (sutVar) {
        this.sutcuX = d.sutcu.x;
        this.sutcuZ = d.sutcu.z;
      }
      this.sutPay = ilk ? 0 : this.sutPay + ((sutVar ? 0.4 : 0) - this.sutPay) * yaklas(sutVar ? 6 : 1.6, dt);
      if (this.sutPay > 1e-3) {
        tx += (this.sutcuX - tx) * this.sutPay;
        tz += (this.sutcuZ - tz) * this.sutPay;
      }
      // Kontrol edilen oyuncu da kadraja katılır: top uzağa gitse de oyuncu kaybolmaz
      if (aktif) {
        tx = tx * (1 - m.oyuncuX) + ax * m.oyuncuX;
        tz = tz * (1 - m.oyuncuZ) + az * m.oyuncuZ;
      }
      if (potaX !== null && !sonuc) {
        // Hücum yönüne önden bakış: pas seçenekleri ve pota görünür
        tx += (this.potaYum - tx) * sinirla(a.potaPayi * m.potaK, 0, 0.9);
        // Kritik anda (pota yakını: turnike, şut, ribaund) çember ekran genişliğinin iç bölümünde
        // tutulur: yatayda merkezden en çok %50, dikey telefonda %70 uzakta (ölü bölge payı dahil değil).
        const gerek = this.potaYum - (yon * (oran < 0.8 ? 0.7 : 0.5)) / qCember;
        const zorunlu = yon > 0 ? (tx > gerek ? tx : gerek) : tx < gerek ? tx : gerek;
        tx += (zorunlu - tx) * this.kritik * m.potaZorla;
      }
      // Dip çizginin ötesinde boş alan gösterme: pota hizasında dip çizgi ekran kenarından en az
      // %20 (kritik anda %40) içeride kalabilir (pano ve direk görünür), daha fazla dış alan gösterilmez.
      const xSinir = Math.max(0, SAHA.yariBoy - (0.8 - 0.2 * this.kritik) * yariG);
      const hamX = sinirla(tx, -xSinir, xSinir);
      // Dar ekranda alt kısmı dokunmatik kontroller kapladığı için kadraj sahayı yukarı alır
      const hamZ = sinirla(tz * a.egim, -1.6, 1.4) + a.zKaydir;

      // --- Ölü bölge: küçük hareketlerde kamera kıpırdamaz (histerezis)
      const olu = sonuc ? 0 : hareketAzalt ? m.olu * 1.25 : m.olu;
      const oluZ = sonuc ? 0 : m.oluZ * a.egim;
      const oncekiX = this.tutX;
      const oncekiZ = this.tutZ;
      if (ilk) {
        this.tutX = hamX;
        this.tutZ = hamZ;
      } else {
        if (hamX > this.tutX + olu) this.tutX = hamX - olu;
        else if (hamX < this.tutX - olu) this.tutX = hamX + olu;
        if (hamZ > this.tutZ + oluZ) this.tutZ = hamZ - oluZ;
        else if (hamZ < this.tutZ - oluZ) this.tutZ = hamZ + oluZ;
      }

      // --- Kritik sönümlü yay (kapalı biçim): sarsıntı ve aşma olmaz, kare hızından bağımsız
      if (ilk) {
        this.odak.set(this.tutX, 0, this.tutZ);
        this.hizX = 0;
        this.hizZ = 0;
        this.zDuzelt = 0;
        this.xDuzelt = 0;
        this.ilk = false;
      } else {
        const w = sonuc ? 1.2 : hareketAzalt ? m.w * 0.75 : m.w;
        this.odak.x = yayAdim(this.odak.x, this.hizX, oncekiX, this.tutX, w, dt);
        this.hizX = _yayHiz;
        this.odak.z = yayAdim(this.odak.z, this.hizZ, oncekiZ, this.tutZ, w, dt);
        this.hizZ = _yayHiz;
      }
      if (Math.abs(k.fov - this.fov) > 1e-4) {
        k.fov = this.fov;
        k.updateProjectionMatrix();
      }
      this._kur(yuk, uzak);
      // Güvenli kadraj: aktif oyuncu alttaki ipucu/kontrollerin altına, üst tabelanın arkasına ya
      // da yan kenara düşerse kamera (yayın dışında, doğrudan) kayar; sorun kalkınca düzeltme söner.
      if (aktif) {
        const g = this._guvenliAlan(oran);
        // Pota yakınındaki kritik anda oyuncu kenara daha çok yaklaşabilir; çember de görünsün
        const kp = this.kritik * m.potaZorla;
        const yanSinir = oran < 0.8 ? 0.5 + 0.38 * kp : 0.72 + 0.12 * kp;
        const ayak = _h.set(ax, 0, az).project(k);
        const ayakY = ayak.y;
        const ayakX = ayak.x;
        const basY = _h.set(ax, 2.1, az).project(k).y;
        // Bir metrelik kaymanın ekranda karşılığı (yerel doğrusal yaklaşım)
        const dY = Math.max(0.02, _h.set(ax, 0, az - 1).project(k).y - ayakY);
        const dX = Math.max(0.02, _h.set(ax + 1, 0, az).project(k).x - ayakX);
        // Taşma varsa hızlı düzeltilir; oyuncu güvenli alanın rahatça içindeyse düzeltme yavaşça
        // (0,6/s) söner; arada (histerezis bandı) olduğu gibi kalır → pompalama olmaz.
        const hizK = yaklas(hareketAzalt ? 4 : 7, dt);
        const sonK = yaklas(0.6, dt);
        let zD = this.zDuzelt;
        if (ayakY < g.alt) zD += (g.alt - ayakY) / dY * hizK;
        else if (basY > g.ust) zD -= (basY - g.ust) / dY * hizK;
        else if (ayakY > g.alt + 0.15 && basY < g.ust - 0.1) zD -= zD * sonK;
        let xD = this.xDuzelt;
        if (ayakX < -yanSinir) xD -= (-yanSinir - ayakX) / dX * hizK;
        else if (ayakX > yanSinir) xD += (ayakX - yanSinir) / dX * hizK;
        else if (Math.abs(ayakX) < yanSinir - 0.12) xD -= xD * sonK;
        // Top her zaman önceliklidir: oyuncu için yapılan yan düzeltme topu kadraj dışına itemez
        // (dar ekranda oyuncu ile top birbirinden çok uzaksa oyuncu kenarda kalır, top kaybolmaz).
        if (top) {
          const tp = _h.set(top.x, top.y, top.z).project(k).x;
          const tq = Math.max(0.01, _h.set(top.x + 1, top.y, top.z).project(k).x - tp);
          const sinirX = sinirla(xD, this.xDuzelt + (tp - 0.82) / tq, this.xDuzelt + (tp + 0.82) / tq);
          xD += (sinirX - xD) * hizK; // yumuşak: top sıçrasa da (oyuna sokma) kamera sıçramaz
        }
        this.zDuzelt = sinirla(zD, -3, 7);
        this.xDuzelt = sinirla(xD, -6, 6);
      } else {
        const sond = 1 - Math.exp(-dt * 1.5);
        this.zDuzelt -= this.zDuzelt * sond;
        this.xDuzelt -= this.xDuzelt * sond;
      }
      this._kur(yuk, uzak);
      return;
    }

    if (this.mod === 'menu') {
      // Lobi: önde top süren sporcu, arkada şut atan sporcu ve pota; arka planda deniz.
      // Kamera yalnızca çok yavaş ve küçük bir yay çizer (hareket azaltılınca durur).
      const dar = oran < 0.9;
      const fov = dar ? 46 : 36;
      if (k.fov !== fov) {
        k.fov = fov;
        k.updateProjectionMatrix();
      }
      const a = Math.sin(this.t * 0.11) * salinim;
      const b = Math.sin(this.t * 0.07 + 1.3) * salinim;
      if (dar) {
        k.position.set(3.9 + a * 0.25, 1.7 + b * 0.05, 8.4 - a * 0.2);
        k.lookAt(9.2, 2.05, 0.2);
        // Dikey ekranda sahne üst yarıda, menü altta
        k.setViewOffset(genislik, yukseklik, genislik * 0.04, yukseklik * 0.2, genislik, yukseklik);
      } else {
        k.position.set(3.3 + a * 0.3, 1.62 + b * 0.06, 7.9 - a * 0.25);
        k.lookAt(9.4, 1.85, 0.1);
        // Masaüstünde menü sol %35'te; sahnenin odağı sağ tarafa kayar
        k.setViewOffset(genislik, yukseklik, -genislik * 0.2, 0, genislik, yukseklik);
      }
      return;
    }

    if (this.mod === 'kart') {
      // Yakın plan: top çembere doğru giderken pota ve file; arka planda deniz
      const dar = oran < 0.9;
      const fov = dar ? 50 : this.mod === 'kart' ? 40 : 42;
      if (k.fov !== fov) {
        k.fov = fov;
        k.updateProjectionMatrix();
      }
      const ofs = Math.sin(this.t * 0.25) * 0.25 * salinim;
      k.position.set(7.4 + ofs, dar ? 2.0 : 2.25, 5.4 - ofs * 0.6);
      k.lookAt(11.6, 3.05, -0.2);
      // Görüş kaydırma: masaüstünde pota sağ tarafta, dikey telefonda üstte durur
      if (dar) k.setViewOffset(genislik, yukseklik, 0, yukseklik * 0.24, genislik, yukseklik);
      else if (this.mod === 'kart') k.setViewOffset(genislik, yukseklik, -genislik * 0.2, 0, genislik, yukseklik);
      else k.setViewOffset(genislik, yukseklik, -genislik * 0.17, 0, genislik, yukseklik);
      return;
    }

    if (this.mod === 'kadro') {
      k.clearViewOffset();
      const fov = oran < 0.9 ? 60 : 45;
      if (k.fov !== fov) {
        k.fov = fov;
        k.updateProjectionMatrix();
      }
      const a = this.t * 0.05 * salinim;
      k.position.set(Math.sin(a) * 6, 12, 17);
      k.lookAt(Math.sin(a) * 2, 0, -3);
    }
  }
}
