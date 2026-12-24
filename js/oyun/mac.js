// Maç simülasyonu: Son 8 Saniye ve tam maç aynı sahayı, saatleri, şut hesabını
// ve kuralları kullanır. Three.js ve DOM kullanmaz; Node'da test edilir.
// Koordinatlar: takım 0 (sen) +x potasına, takım 1 (rakip) −x potasına hücum eder.
import { oyuncuBul, GOVDE } from '../veri/kadro.js';
import { SAHA, potaMerkezi, potayaMesafe, sayiDegeri, koseMi, yerel, dunya, sinirla, aciFarki } from './saha.js';
import { topAdimi, cemberdenGectiMi, yeniTop } from './fizik.js';
import {
  ZAMANLAMA, zamanlamaDegerlendir, baskiHesapla, sutTuruSec, sutSigmasi, sutCikisi,
  panyaUygunMu, yapayZekaBirakmasi, yetenekPuani,
} from './sut.js';
import { rastgeleUretec } from './rastgele.js';
import { YapayZeka } from './yapayZeka.js';
import {
  tuketimKatsayisi, dayanimKatsayisi, etkinlik, EYLEM_BEDELI, ORTALAMA_ETKINLIK, macKaybi, molaToparlanmasi,
  yorgunluk, YORGUNLUK_ETKISI, molaHakki,
} from './kondisyon.js';
import { Koc } from './koc.js';

/** Hücum ve savunma taktikleri (PROMPT-08 §5–6); davranış yapayZeka.js içinde */
export const HUCUM_TAKTIKLERI = Object.freeze(['dengeli', 'hizli', 'dis', 'pota', 'pickroll']);
export const SAVUNMA_TAKTIKLERI = Object.freeze(['adam', 'alan23', 'alan32', 'baski', 'boyali']);

export const ADIM = 1 / 120;
export const MAC_SURESI = 90;
export const HUCUM_SURESI = 12;
export const GOREV_SURESI = 8;
const OYUNCU_R = 0.36;
// PROMPT-06 hareket modeli: hız vektörü ileri (hızlanma), geri (fren) ve yanal (dönüş) bileşenlere
// ayrılır. Düşük hızda ilk tepki güçlüdür (tuşa basınca hemen kıpırdar), en yüksek hıza yaklaştıkça
// hızlanma azalır; hızlıyken dönüş yayı genişler (ağırlık ve momentum hissi).
// PROMPT-12 tempo (önceki değerler parantezde): koşu hızı +%10, depar +%8, hızlanma +%15, fren +%12,5,
// yön değiştirme +%13, pas hızı +%12. Oyun saati, yerçekimi, şut fiziği ve şut zamanlaması değişmedi.
export const HIZ_TABAN = 5.06; // (4,6) en yüksek koşu hızının tabanı, m/sn
const IVME_ILK = 34.5; // (30) durgunken (m/sn²)
const IVME_UST = 10.35; // (9) en yüksek hıza yakınken
const FREN = 27; // (24) hareket yönüne ters bileşen
const YANAL_YAVAS = 29.5; // (26) yavaşken yön değiştirme
const YANAL_HIZLI = 12.5; // (11) depardayken yön değiştirme
const KOSU = 1.3; // (1,32) depar çarpanı: koşu +%10 ile birlikte depar +%8,3
export const PAS_HIZ_K = 1.12; // (1) pas hızı çarpanı
// Saha dışı kaçış alanı: oyuncular tribüne giremez (zemin ±17,5 × ±10,5; tribünler bunun dışında)
export const KACIS_X = 15.1;
export const KACIS_Z = 8.9;
// Pota taşıyıcısının yastıklı gövdesi (arena.js: dip çizginin 1,35 m arkasında, 1,1 × 1,0 m)
const DIREK_X = 14 + 1.35;
const DIREK_R = 0.62;
// PROMPT-08: calma (F, top çalma denemesi) ve capraz (C, çapraz top sürme) tek basışta tetiklenir
export const BOS_GIRDI = Object.freeze({ x: 0, z: 0, kos: false, sut: false, pas: 0, pasNo: 0, pasSecim: false, calma: false, capraz: false });
/** Top çalma denemesi (F): bekleme, başarısızlık cezası ve erişim */
const CALMA_BEKLEME = 0.85;
const CALMA_CEZA = 0.55;
const CALMA_ERISIM = 1.3;
/** Çapraz (C): yön değiştirme penceresi ve bekleme */
const CAPRAZ_SURE = 0.45;
const CAPRAZ_BEKLEME = 1.1;

function mesafe(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export class Mac {
  /**
   * @param {object} p
   * @param {'son8'|'tam'} p.mod
   * @param {string[]} p.benim Benim beşim (PG..C sırasıyla kimlikler)
   * @param {string[]} p.rakip Rakip beş
   * @param {number} [p.tohum]
   * @param {boolean} [p.otomatikPilot] Takım 0'ı da yapay zekâ oynar (testler için)
   */
  /**
   * @param {object} p
   * @param {string[]} p.benim, p.rakip  sahadaki beşler (oyuncu kimlikleri; dizi sırası saha yeridir: 0 PG … 4 C)
   * @param {(id: string) => object|null} [p.oyuncuKaynagi]  oyuncu verisi kaynağı (TAKIM-SISTEMI-HAZIRLIK.md);
   *   varsayılan kadro.js. Takım sistemi geldiğinde kendi kadrosunu buradan verir.
   * @param {string[]} [p.takimKimlikleri]  takım kimliği (forma ve ad için); oyuncu kimliğinden bağımsızdır
   */
  /**
   * PROMPT-07 (Hızlı Maç):
   * @param {number} [p.macSuresi]  saniye (90, 120, 180, 300, 600); varsayılan 90
   * @param {number} [p.hucumSuresi]  hücum saati; varsayılan 12 (MAC_AYARLARI.md: süreye göre 12–24)
   * @param {'kolay'|'normal'|'zor'|'profesyonel'} [p.zorluk]  rakip yapay zekânın zorluğu (takım 1).
   *   Kullanıcının takım arkadaşları hep 'normal' oynar. Zorluk fizik avantajı vermez, girdiyi okumaz.
   * @param {object[]} [p.egilimler]  [takım0, takım1] oyun eğilimi (takimGucu.js); kadrodan hesaplanır
   */
  /**
   * PROMPT-08 (yalnız Hızlı Maç; Beşini Seç ve Son 8 Saniye'de null, davranış değişmez):
   * @param {object} [p.yonetim]
   * @param {string[][]} p.yonetim.yedekler  [takım0, takım1] yedek kimlikleri
   * @param {(id: string, slot: number) => object} p.yonetim.kayit  giren oyuncunun o saha yerindeki motor kaydı
   * @param {Array<{hucum: string, savunma: string}>} [p.yonetim.taktik]  maç öncesi taktikler
   * @param {boolean[]} [p.yonetim.koc]  [takım0, takım1] yapay zekâ koçu açık mı (varsayılan: rakip açık;
   *   kullanıcı takımı yalnız otomatik pilotta)
   */
  constructor({
    mod, benim, rakip, tohum = 1, otomatikPilot = false, oyuncuKaynagi = oyuncuBul, takimKimlikleri = null,
    macSuresi = MAC_SURESI, hucumSuresi = HUCUM_SURESI, zorluk = 'normal', egilimler = null, yonetim = null,
  }) {
    this.mod = mod;
    this.yonetim = yonetim && mod === 'tam' ? yonetim : null;
    this.macSuresi = macSuresi;
    this.hucumSuresi = hucumSuresi;
    this.zorluk = ['normal', zorluk];
    this.egilimler = egilimler || [null, null];
    this.r = rastgeleUretec(tohum);
    this.otomatikPilot = otomatikPilot;
    this.zaman = 0;
    this.oyunZamani = 0; // saat akarken geçen süre
    this.durum = 'hazir'; // hazir | oyun | olu | oyunaSokma | bitti
    this.evre = 'normal'; // normal | uzatma
    this.olaylar = [];
    this.dinleyiciler = new Set();
    this.sonuc = null;
    this.sonBasket = null;
    this.sonSut = null;
    this.sonPas = null;
    this.hucumRibaundu = null;
    this.sonSutBekleniyor = false;
    this.hucumSaatiDoldu = false;
    this.oncekiSut = false;
    this.oncekiCalma = false;
    this.oncekiCapraz = false;
    this.pasHedefi = null;
    /** pasHedefi'nin hangi top sahibi için seçildiği (E'nin gerçek hedefi göstergeyle aynı olsun) */
    this.pasHedefiSahip = null;
    this.oyunaSokma = null;
    this.olu = null;
    this.baslamaZamani = null;

    this.takimlar = [
      { no: 0, kimlik: takimKimlikleri ? takimKimlikleri[0] : 'benim', ad: 'SEN', isaret: 1, skor: mod === 'son8' ? 48 : 0, oyuncular: [] },
      { no: 1, kimlik: takimKimlikleri ? takimKimlikleri[1] : 'rakip', ad: 'RAKİP', isaret: -1, skor: mod === 'son8' ? 50 : 0, oyuncular: [] },
    ];
    this.baslangicSkoru = [this.takimlar[0].skor, this.takimlar[1].skor];
    this.oyuncuKaynagi = oyuncuKaynagi;
    this.oyuncular = [];
    [benim, rakip].forEach((liste, takim) => {
      liste.forEach((id, i) => {
        const veri = oyuncuKaynagi(id);
        if (!veri) throw new Error(`Oyuncu bulunamadı: ${id}`);
        const o = this._oyuncuOlustur(veri, takim, i);
        this.oyuncular.push(o);
        this.takimlar[takim].oyuncular.push(o);
      });
    });

    this.top = { ...yeniTop(), onX: 0, onY: 1, onZ: 0, durum: 'el', sahip: null, pas: null, sut: null, durtme: null, sonDokunan: null, sonDokunanTakim: 0, ucusT: 0 };
    /** Top adımında oluşan temas olayları (her adımda yeniden kullanılır; kare içinde dizi üretilmez) */
    this._topOlaylari = [];
    /** Doğrudan pas numaraları: kullanıcının takımında top sahibi dışındaki dört oyuncu (sıra düzeninde) */
    this.pasListesi = [null, null, null, null];
    this.bekleyenPasNo = 0;
    this.bekleyenPasT = 0;
    /** PROMPT-12: yakalama sürerken basılan E unutulmaz (numaralı pas gibi kısa süre bekletilir) */
    this.bekleyenPas = false;
    this.bekleyenPasET = 0;
    this.sutBekliyor = false;
    this.oyunSaati = mod === 'son8' ? GOREV_SURESI : macSuresi;
    this.hucumSaati = mod === 'son8' ? null : hucumSuresi;
    this.hucumTakimi = 0;
    this.hucumNo = 1;
    this._yonetimKur();
    this.ai = new YapayZeka(this);
    this._dizilis();
    this.kontrolEdilen = this.otomatikPilot ? null : this.takimlar[0].oyuncular[0];
    const kocAcik = this.yonetim?.koc || [this.otomatikPilot, true];
    this.koclar = this.yonetim ? [0, 1].map((t) => (kocAcik[t] ? new Koc(this, t) : null)) : [null, null];
  }

  /**
   * Kadro yönetimi (PROMPT-08): kondisyon, oyuncu değişikliği, mola ve taktik durumu. Her oyuncu kimliğinin
   * tek bir kaydı vardır (sahadaki ve yedekteki); sahadaki oyuncu nesnesi kendi kaydına bağlıdır (o.kayit).
   */
  _yonetimKur() {
    const y = this.yonetim;
    this.taktik = [0, 1].map((t) => ({
      hucum: y?.taktik?.[t]?.hucum && HUCUM_TAKTIKLERI.includes(y.taktik[t].hucum) ? y.taktik[t].hucum : 'dengeli',
      savunma: y?.taktik?.[t]?.savunma && SAVUNMA_TAKTIKLERI.includes(y.taktik[t].savunma) ? y.taktik[t].savunma : 'adam',
    }));
    this.kayitlar = new Map();
    this.bekleyenDegisiklik = [[], []];
    this.molaHakki = y ? [molaHakki(this.macSuresi), molaHakki(this.macSuresi)] : [0, 0];
    this.molaBekleyen = [false, false];
    this.mola = null;
    this.degisiklikSayisi = [0, 0];
    this._yedekListe = [[], []];
    this._tuketimK = tuketimKatsayisi(this.macSuresi);
    this._toparlanmaTemel = (macKaybi(this.macSuresi) / this.macSuresi) * 1.7;
    this._yorgunlukT = 0;
    const kayitAc = (id, takim, sahada) => {
      const k = { id, takim, kond: 100, sahada, uyarildi: false };
      this.kayitlar.set(id, k);
      return k;
    };
    for (const t of [0, 1]) {
      for (const o of this.takimlar[t].oyuncular) o.kayit = kayitAc(o.id, t, true);
      if (y) for (const id of y.yedekler?.[t] || []) if (!this.kayitlar.has(id)) kayitAc(id, t, false);
    }
    this._yedekleriYenile();
  }

  _yedekleriYenile() {
    for (const t of [0, 1]) {
      const L = this._yedekListe[t];
      L.length = 0;
      for (const k of this.kayitlar.values()) if (k.takim === t && !k.sahada) L.push(k);
    }
  }

  /** Nitelikten türeyen hareket değerleri (oluşturmada ve oyuncu değişikliğinde) */
  _nitelikleriKur(o) {
    const n = o.nit;
    o.maksHiz0 = HIZ_TABAN * (0.82 + 0.36 * (n.hiz / 100));
    // PROMPT-07 ayrıntılı yetenekler (takım kadroları). Beşini Seç oyuncularında yoktur: eski formül kullanılır.
    o.ivmeKat0 = n.hizlanma != null ? 0.86 + 0.28 * (n.hizlanma / 100) : 1;
    o.maksHiz = o.maksHiz0;
    o.ivmeKat = o.ivmeKat0;
    o.deparKat = 1;
    o.yorgunluk = 0;
    o.dayanim = dayanimKatsayisi(n.kondisyon);
    o.blokDeger = n.blok ?? n.savunma;
    o.calmaDeger = n.calma ?? n.savunma;
    o.ribHucum = n.hRib ?? n.ribaund;
    o.ribSavunma = n.sRib ?? n.ribaund;
  }

  // ---------------------------------------------------------------- kurulum

  _oyuncuOlustur(veri, takim, i) {
    // PROMPT-07: takım kadrolarındaki oyuncunun gövde ölçüsü gerçek boyundan gelir (kadroYonetimi.motorKaydi)
    const govde = veri.govde || GOVDE[veri.poz];
    const n = veri.nitelik;
    const o = {
      i: this.oyuncular.length,
      sira: i, // saha yeri (0–4); oyuncu kimliği ve pozisyondan ayrıdır
      id: veri.id,
      veri,
      nit: n,
      ozel: veri.yetenek.ozel,
      poz: veri.poz,
      govde,
      takim,
      // Bütün sayısal alanlar baştan sayı (null değil): V8 alanları kutulamadan saklar, kare başına
      // yeni sayı nesnesi üretilmez (PROMPT-06 bellek ölçümü). on*: önceki adımın değeri (ara değer).
      x: 0, z: 0, onX: 0, onZ: 0, vx: 0, vz: 0, y: 0, onY: 0,
      yon: 0, onYon: 0,
      hedefVar: false, hedefX: 0, hedefZ: 0, kos: false, hizOrani: 1, bakis: null,
      girdiX: 0, girdiZ: 0, kosuIstegi: false, kosuyor: false, perde: false,
      kacX: 0, kacZ: 0, // yerel kaçınma (yumuşatılmış itme yönü)
      maksHiz: 0, maksHiz0: 0, ivmeKat: 1, ivmeKat0: 1, deparKat: 1, yorgunluk: 0, dayanim: 1,
      blokDeger: 0, calmaDeger: 0, ribHucum: 0, ribSavunma: 0,
      // PROMPT-08: kondisyon kaydı, F (çalma) ve C (çapraz) zamanlayıcıları
      kayit: null, calmaBekleme: 0, calmaCeza: 0, caprazT: 0, caprazBekleme: 0, caprazNo: 0,
      ziplama: null,
      eylem: null,
      inbound: false,
      surmeFazi: 0,
      adim: 0,
      yonGecmisi: [],
      calmaSayaci: 0.3 + i * 0.07,
      kutlama: 0,
      ai: { kararT: 0, mod: null, hedef: null, postT: 0, bekleT: 0 },
    };
    this._nitelikleriKur(o);
    return o;
  }

  _yerlestir(o, u, v, isaret, yonHedef = null) {
    const p = dunya(u, v, isaret);
    o.x = o.onX = p.x;
    o.z = o.onZ = p.z;
    o.vx = o.vz = 0;
    const h = yonHedef || potaMerkezi(isaret);
    o.yon = o.onYon = Math.atan2(h.z - o.z, h.x - o.x);
  }

  /**
   * Her adımın başında önceki durum saklanır: görüntü iki adım arasını ara değerler (alfa).
   * Işınlama gereken yerlerde (yerleştirme, oyuna sokma) on* değerleri de birlikte atanır.
   */
  _oncekiKaydet() {
    const L = this.oyuncular;
    for (let i = 0; i < L.length; i++) {
      const o = L[i];
      o.onX = o.x;
      o.onZ = o.z;
      o.onY = o.y;
      o.onYon = o.yon;
    }
    const t = this.top;
    t.onX = t.x;
    t.onY = t.y;
    t.onZ = t.z;
  }

  _dizilis() {
    const [biz, onlar] = this.takimlar;
    if (this.mod === 'son8') {
      // Hücum: top oyun kurucuda, sağ kanatta üçlük çizgisinin gerisinde.
      const s = biz.isaret;
      const hucum = [[5.0, 5.55], [0.85, -6.95], [5.4, -4.9], [7.6, -1.2], [6.2, 3.1]];
      biz.oyuncular.forEach((o, i) => this._yerlestir(o, hucum[i][0], hucum[i][1], s));
      // Savunma: her savunmacı adamı ile pota arasında
      const pota = potaMerkezi(s);
      onlar.oyuncular.forEach((d, i) => {
        const adam = biz.oyuncular[i];
        const mesafeOran = i === 0 ? 2.1 : i === 4 ? 1.1 : 1.5;
        const dx = pota.x - adam.x;
        const dz = pota.z - adam.z;
        const l = Math.hypot(dx, dz);
        d.x = d.onX = adam.x + (dx / l) * mesafeOran;
        d.z = d.onZ = adam.z + (dz / l) * mesafeOran;
        d.yon = d.onYon = Math.atan2(adam.z - d.z, adam.x - d.x);
      });
    } else {
      const s = biz.isaret;
      const hucum = [[15.4, 0.8], [13.6, 4.6], [13.6, -4.6], [16.5, -2.4], [17.2, 2.2]];
      biz.oyuncular.forEach((o, i) => this._yerlestir(o, hucum[i][0], hucum[i][1], s));
      const savunma = [[9.5, 0.6], [8.6, 4.0], [8.6, -4.0], [6.5, -2.0], [5.6, 1.6]];
      onlar.oyuncular.forEach((o, i) => this._yerlestir(o, savunma[i][0], savunma[i][1], s, biz.oyuncular[i]));
    }
    const pg = biz.oyuncular[0];
    this._topuVer(pg, true);
  }

  // ---------------------------------------------------------------- olaylar

  dinle(cb) {
    this.dinleyiciler.add(cb);
    return () => this.dinleyiciler.delete(cb);
  }

  yay(tur, veri = {}) {
    // oyunZamani: saat akarken geçen süre (istatistikte oyuncu dakikası ve +/- bununla hesaplanır)
    const olay = { tur, zaman: this.zaman, oyunSaati: this.oyunSaati, oyunZamani: this.oyunZamani, ...veri };
    this.olaylar.push(olay);
    for (const cb of this.dinleyiciler) {
      try {
        cb(olay, this);
      } catch (e) {
        console.error('Olay dinleyici hatası', e);
      }
    }
    return olay;
  }

  // ---------------------------------------------------------------- sorgular

  get skor() {
    return [this.takimlar[0].skor, this.takimlar[1].skor];
  }

  takimIsareti(takim) {
    return this.takimlar[takim].isaret;
  }

  pota(takim) {
    return potaMerkezi(this.takimlar[takim].isaret);
  }

  rakipleri(o) {
    return this.takimlar[1 - o.takim].oyuncular;
  }

  arkadaslari(o) {
    return this.takimlar[o.takim].oyuncular;
  }

  kullaniciMi(o) {
    return !this.otomatikPilot && o === this.kontrolEdilen;
  }

  /** Şut göstergesi için kullanıcının aktif şutu */
  sutGostergesi() {
    const o = this.kontrolEdilen;
    if (!o || !o.eylem || o.eylem.tur !== 'sut') return null;
    const e = o.eylem;
    return { oyuncu: o, m: e.m, pencere: ZAMANLAMA[e.sutTuru].pencere, birakildi: e.birakildi, tur: e.sutTuru };
  }

  /** Şutun bırakılacağı el noktası (renderer da aynı noktayı kullanır) */
  elNoktasi(o) {
    const e = o.eylem;
    const tur = e && e.tur === 'sut' ? e.sutTuru : 'sut';
    const pota = this.pota(o.takim);
    const dx = pota.x - o.x;
    const dz = pota.z - o.z;
    const d = Math.hypot(dx, dz) || 1;
    if (tur === 'smac' && d < 1.15) {
      return { x: pota.x - (dx / d) * 0.2, y: SAHA.cemberY + 0.3, z: pota.z - (dz / d) * 0.2 };
    }
    if (tur === 'turnike' || tur === 'smac') {
      // Top çember halkasının altından değil, önünden ve yukarıdan bırakılır
      const ileri = Math.max(0, Math.min(0.4, d - 0.95));
      return { x: o.x + (dx / d) * ileri, y: o.govde.boy + 0.42 + o.y, z: o.z + (dz / d) * ileri };
    }
    return { x: o.x + Math.cos(o.yon) * 0.18, y: o.govde.boy + 0.36 + o.y, z: o.z + Math.sin(o.yon) * 0.18 };
  }

  // ---------------------------------------------------------------- ana adım

  adim(dt, girdi = BOS_GIRDI) {
    this._oncekiKaydet();
    if (this.durum === 'bitti') {
      this.zaman += dt;
      this._oyunculariHareketEttir(dt, true);
      this._topuIlerlet(dt);
      return;
    }
    if (this.durum === 'hazir') {
      const ilk = this.otomatikPilot || Math.hypot(girdi.x, girdi.z) > 0.15 || girdi.sut || girdi.pas > 0 || girdi.pasNo > 0;
      if (!ilk) {
        this._girdiKaydet(girdi);
        this._durusAnimasyonu(dt);
        // Saat donukken de pas hedefi gösterilir (içeri pas seçeneği görünsün)
        const s = this.top.sahip;
        if (s && this.kullaniciMi(s)) this._pasGostergesi(s, girdi);
        else this.pasHedefi = this.pasHedefiSahip = null;
        return;
      }
      this.durum = 'oyun';
      this.baslamaZamani = this.zaman;
      // Sahadaki beşler olayda yazılır: oyuncu dakikası ve +/- yalnız olaylardan hesaplanır (istatistik.js)
      this.yay('basladi', { mod: this.mod, sahada: this.takimlar.map((t) => t.oyuncular.map((o) => o.id)) });
    }
    this.zaman += dt;
    if (this.mola) {
      // Mola: saatler durur, oyuncular yavaşlayıp durur; mola bitince oyun kaldığı yerden sürer
      this._molaIlerlet(dt);
      this._girdiKaydet(girdi);
      this.pasHedefi = null;
      this.pasHedefiSahip = null;
      return;
    }
    this._kontrolGirdisi(girdi, dt);
    this.ai.guncelle(dt);
    this._oyunculariHareketEttir(dt, false);
    this._eylemleriIlerlet(dt);
    this._cizgiKontrol();
    this._topuIlerlet(dt);
    this._saatleriIlerlet(dt);
    this._oluTopIlerlet(dt);
    if (this.yonetim && this.durum !== 'bitti') {
      this._kondisyonIlerlet(dt);
      if (this.koclar[0]) this.koclar[0].guncelle(dt);
      if (this.koclar[1]) this.koclar[1].guncelle(dt);
      if (this.molaBekleyen[0] || this.molaBekleyen[1]) this._bekleyenMolaKontrol();
    }
    this._girdiKaydet(girdi);
    // PROMPT-12: gösterge yakalama sırasında da hesaplanır (hedef topu alır almaz görünür, E ilk adımda uyar)
    const sahip = this.top.sahip;
    if (sahip && this.kullaniciMi(sahip) && !(sahip.eylem && sahip.eylem.tur !== 'yakala')) {
      this._pasGostergesi(sahip, girdi);
    } else {
      this.pasHedefi = null;
      this.pasHedefiSahip = null;
    }
  }

  /**
   * Top sahibi yerdeyken çizgiye ya da dışarıya basarsa top saha dışıdır (çizgi dışarı sayılır).
   * Topun kimden çıktığı sahibin kendisidir; rakip takım oyuna sokar.
   */
  _cizgiKontrol() {
    if (this.durum !== 'oyun') return;
    const o = this.top.sahip;
    if (!o || o.inbound || o.y > 0.01 || (o.eylem && o.eylem.tur === 'sut')) return;
    if (Math.abs(o.x) > SAHA.yariBoy - 0.05 || Math.abs(o.z) > SAHA.yariEn - 0.05) {
      this.top.sonDokunan = o;
      this.top.sonDokunanTakim = o.takim;
      this._sahaDisi(o.takim, o);
    }
  }

  _girdiKaydet(girdi) {
    this.oncekiSut = !!girdi.sut;
    this.oncekiCalma = !!girdi.calma;
    this.oncekiCapraz = !!girdi.capraz;
  }

  _durusAnimasyonu(dt) {
    this._topuElde(dt);
  }

  /**
   * Doğrudan pas listesi (Q basılıyken 1–4): top sahibinin takımında, sahip dışındaki oyuncular
   * sıra düzeninde (PG → C). Numara oyuncunun pozisyonuyla birlikte sabit kalır.
   * @returns {Array} this.pasListesi (yeniden kullanılır)
   */
  pasListesiGuncelle(sahip) {
    const L = this.pasListesi;
    let k = 0;
    if (sahip) {
      const ark = this.takimlar[sahip.takim].oyuncular;
      for (let i = 0; i < ark.length && k < 4; i++) if (ark[i] !== sahip) L[k++] = ark[i];
    }
    for (; k < 4; k++) L[k] = null;
    return L;
  }

  /** Kullanıcının pas isteği: numara varsa o oyuncu, yoksa yöne göre en uygun arkadaş */
  _pasHedefiGirdiden(o, girdi) {
    if (girdi.pasNo > 0) {
      const h = this.pasListesiGuncelle(o)[girdi.pasNo - 1];
      if (h) return h;
    }
    return this._akilliPasHedefi(o, girdi);
  }

  /**
   * PROMPT-12: E'nin gerçek hedefi ekranda gösterilen hedefin kendisidir (önceki adımın sonunda aynı işlevle,
   * aynı top sahibi için seçildi). Gösterge yoksa (ör. yakalama sürerken) aynı işlev şimdi çalışır.
   */
  _akilliPasHedefi(o, girdi) {
    const h = this.pasHedefi;
    if (h && this.pasHedefiSahip === o && h !== o && h.takim === o.takim && this.takimlar[o.takim].oyuncular.includes(h)) return h;
    return this.ai.pasHedefiSec(o, girdi, null);
  }

  /** Göstergeyi günceller: hedef, aynı top sahibi için önceki hedefe yapışkanlık payıyla seçilir */
  _pasGostergesi(s, girdi) {
    const onceki = this.pasHedefiSahip === s ? this.pasHedefi : null;
    this.pasHedefi = this.ai.pasHedefiSec(s, girdi, onceki);
    this.pasHedefiSahip = s;
  }

  // ---------------------------------------------------------------- kullanıcı

  _kontrolGirdisi(girdi, dt) {
    const o = this.kontrolEdilen;
    if (!o || this.otomatikPilot) return;
    const sutBas = girdi.sut && !this.oncekiSut;
    const sutBirak = !girdi.sut && this.oncekiSut;
    const mag = Math.hypot(girdi.x, girdi.z);
    o.girdiX = mag > 1 ? girdi.x / mag : girdi.x;
    o.girdiZ = mag > 1 ? girdi.z / mag : girdi.z;
    o.kosuIstegi = !!girdi.kos;

    const pasIstegi = girdi.pas > 0 || girdi.pasNo > 0;
    if (this.durum === 'oyunaSokma') {
      const ok = this.oyunaSokma;
      if (ok && ok.oyuncu === o && ok.asama === 'hazir' && pasIstegi) this._oyunaSokmaPasi(girdi);
      return;
    }
    if (this.durum !== 'oyun') return;

    // Numara, oyuncu bir eylemi (yakalama, sürme dönüşü) bitirirken basılırsa kısa süre bekletilir
    if (girdi.pasNo > 0) {
      this.bekleyenPasNo = girdi.pasNo;
      this.bekleyenPasT = 0.35;
    } else if (this.bekleyenPasNo > 0) {
      this.bekleyenPasT -= dt;
      if (this.bekleyenPasT <= 0 || this.top.sahip !== o) this.bekleyenPasNo = 0;
    }
    // PROMPT-12: topu yakalarken basılan E kaybolmaz; yakalama biter bitmez pas çıkar (en çok 0,3 sn bekletilir)
    if (girdi.pas > 0 && this.top.sahip === o && o.eylem && o.eylem.tur === 'yakala') {
      this.bekleyenPas = true;
      this.bekleyenPasET = 0.3;
    } else if (this.bekleyenPas) {
      this.bekleyenPasET -= dt;
      if (this.bekleyenPasET <= 0 || this.top.sahip !== o) this.bekleyenPas = false;
    }
    const caprazBas = girdi.capraz && !this.oncekiCapraz;
    const calmaBas = girdi.calma && !this.oncekiCalma;
    // PROMPT-10: top tutulurken (yakalama, sürme dönüşü) basılan Boşluk unutulmaz; tuş basılı kaldıkça eylem biter bitmez
    // şut başlar ve yay o anda dolmaya başlar. Tuş bırakılır ya da top elden çıkarsa istek düşer.
    if (sutBas && this.top.sahip === o && o.eylem && o.eylem.tur !== 'sut') this.sutBekliyor = true;
    if (!girdi.sut || this.top.sahip !== o) this.sutBekliyor = false;
    if (this.top.sahip === o && !o.eylem) {
      if (sutBas || this.sutBekliyor) {
        this.sutBekliyor = false;
        this.bekleyenPasNo = 0;
        this.bekleyenPas = false;
        this.sutBaslat(o);
      } else if (pasIstegi || this.bekleyenPasNo > 0 || this.bekleyenPas) {
        const no = this.bekleyenPasNo;
        this.bekleyenPasNo = 0;
        this.bekleyenPas = false;
        const h = no > 0 ? this.pasListesiGuncelle(o)[no - 1] || this._akilliPasHedefi(o, girdi) : this._pasHedefiGirdiden(o, girdi);
        if (h) this.pasVer(o, h);
      } else if (caprazBas) {
        this.caprazYap(o);
      }
    } else if (o.eylem && o.eylem.tur === 'sut' && !o.eylem.birakildi) {
      if (sutBirak || !girdi.sut) this.sutBirak(o);
    } else if (!this.top.sahip || this.top.sahip.takim !== o.takim) {
      if (sutBas) this.blokZipla(o);
      else if (calmaBas) this.calmaDene(o);
      if (girdi.pas > 0 && this.top.sahip && this.top.sahip.takim !== o.takim) this.oyuncuDegistir();
    }
  }

  /**
   * F: top çalma denemesi (PROMPT-08 §9). Top sahibine yakın olmak gerekir; başarı zamanlamaya (top elden
   * çıkmışken), çalma becerisine, top sahibinin top kontrolüne ve konuma (arkadan uzanmak zor) bağlıdır.
   * Başarısız deneme kısa bir denge cezası verir (yavaşlar); bekleme süresi art arda basmayı yararsız kılar.
   * @returns {boolean|null} başarılı mı (null: deneme yapılamadı)
   */
  calmaDene(o) {
    if (this.durum !== 'oyun' || o.calmaBekleme > 0 || o.ziplama || o.inbound || (o.eylem && o.eylem.tur === 'sut')) return null;
    o.calmaBekleme = CALMA_BEKLEME;
    o.eylem = { tur: 'calma', t: 0 };
    this._eylemBedeli(o, EYLEM_BEDELI.calma);
    const h = this.top.sahip;
    let basarili = false;
    let d = 99;
    if (h && h.takim !== o.takim && !h.inbound && !(h.eylem && h.eylem.tur === 'sut') && this.top.durum === 'el') {
      const dx = o.x - h.x;
      const dz = o.z - h.z;
      d = Math.hypot(dx, dz);
      if (d <= CALMA_ERISIM) {
        const onde = (Math.cos(h.yon) * dx + Math.sin(h.yon) * dz) / (d || 1);
        const topKontrol = (h.nit.top / 100) * (1 - YORGUNLUK_ETKISI.top * h.yorgunluk);
        let p = 0.08 + 0.3 * (o.calmaDeger / 100) - 0.2 * topKontrol + 0.12 * (1 - d / CALMA_ERISIM);
        // Zamanlama: top elden çıkıp yere gidip gelirken (sürme fazı 0,25–0,75) uzanmak daha etkilidir
        const faz = h.surmeFazi;
        p += faz > 0.25 && faz < 0.75 ? 0.1 : -0.04;
        // Çaprazdaki top: iyi top sürücü korur, zayıf olan açık verir
        if (h.caprazT > 0) p += h.nit.top < 70 ? 0.05 : -0.05;
        if (onde < -0.2) p *= 0.35; // arkadan uzanma
        p *= 1 - 0.3 * o.yorgunluk;
        p = sinirla(p, 0.03, 0.5);
        if (this.r() < p) {
          basarili = true;
          this._topuDurt(o, h, dx, dz, d);
        }
      }
    }
    if (!basarili) o.calmaCeza = CALMA_CEZA;
    this.yay('calmaDenemesi', { oyuncu: o.id, takim: o.takim, basarili, mesafe: d });
    return basarili;
  }

  /**
   * C: çapraz top sürme (PROMPT-08 §9). Top öbür ele geçer; kısa bir süre yön değiştirmek (girdiyle) kolaylaşır.
   * Kondisyon harcar, bekleme süresi vardır ve savunmacıyı kendiliğinden geçmez. Top kontrolü zayıfsa yakındaki
   * savunmacı topa uzanabilir.
   */
  caprazYap(o) {
    if (this.durum !== 'oyun' || this.top.sahip !== o || o.eylem || o.inbound || o.ziplama || o.caprazBekleme > 0) return false;
    o.caprazBekleme = CAPRAZ_BEKLEME;
    o.caprazT = CAPRAZ_SURE;
    o.caprazNo++;
    this._eylemBedeli(o, EYLEM_BEDELI.capraz);
    this.yay('capraz', { oyuncu: o.id, takim: o.takim });
    // Top kontrolü: önündeki yakın savunmacı zayıf çaprazı yakalayabilir
    const topKontrol = (o.nit.top / 100) * (1 - YORGUNLUK_ETKISI.top * o.yorgunluk);
    const pKayip = Math.max(0, 0.1 - 0.11 * topKontrol);
    if (pKayip > 0) {
      const rak = this.rakipleri(o);
      for (let i = 0; i < rak.length; i++) {
        const s = rak[i];
        const dx = s.x - o.x;
        const dz = s.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.0 || s.ziplama) continue;
        const onde = (Math.cos(o.yon) * dx + Math.sin(o.yon) * dz) / (d || 1);
        if (onde > 0 && this.r() < pKayip) {
          this._topuDurt(s, o, dx, dz, d);
          break;
        }
      }
    }
    return true;
  }

  /** Kondisyondan tek seferlik eylem bedeli (bedel: ortalama etkinlikte kaç saniyelik tüketim) */
  _eylemBedeli(o, bedel) {
    if (!this.yonetim || !o.kayit) return;
    const k = o.kayit;
    k.kond = Math.max(0, k.kond - bedel * ORTALAMA_ETKINLIK * this._tuketimK * o.dayanim);
  }

  /** Savunmada topa en yakın savunmacıya geç (E / Değiştir) */
  oyuncuDegistir() {
    if (this.otomatikPilot) return;
    const benim = this.takimlar[0].oyuncular;
    const hedef = this.top.sahip || this.top;
    const sirali = [...benim].sort((a, b) => mesafe(a, hedef) - mesafe(b, hedef));
    const yeni = sirali[0] === this.kontrolEdilen ? sirali[1] : sirali[0];
    if (yeni && yeni !== this.kontrolEdilen) {
      this.kontrolEdilen = yeni;
      this.yay('kontrolDegisti', { oyuncu: yeni.id });
    }
  }

  _kontrolSec(o) {
    if (this.otomatikPilot || !o || o.takim !== 0) return;
    if (this.kontrolEdilen !== o) {
      this.kontrolEdilen = o;
      this.yay('kontrolDegisti', { oyuncu: o.id });
    }
  }

  // ---------------------------------------------------------------- hareket

  _oyunculariHareketEttir(dt, sadeceYavasla) {
    const L = this.oyuncular;
    for (let i = 0; i < L.length; i++) {
      const o = L[i];
      let istX = 0;
      let istZ = 0;
      const topta = this.top.sahip === o;
      const kullanici = this.kullaniciMi(o) && this.durum === 'oyun';
      let kos = false;
      let maks = o.maksHiz;
      if (!sadeceYavasla && !o.inbound) {
        // Yorgunlukta depar çarpanı düşer (deparKat); başarısız çalma denemesinden sonra kısa denge cezası
        const ceza = o.calmaCeza > 0 ? 0.55 : 1;
        if (kullanici) {
          kos = o.kosuIstegi;
          maks = o.maksHiz * (kos ? KOSU * o.deparKat : 1) * (topta ? 0.93 : 1) * ceza;
          istX = o.girdiX * maks;
          istZ = o.girdiZ * maks;
        } else if (o.hedefVar) {
          kos = o.kos;
          maks = o.maksHiz * (kos ? KOSU * o.deparKat : 1) * (topta ? 0.93 : 1) * o.hizOrani * ceza;
          const dx = o.hedefX - o.x;
          const dz = o.hedefZ - o.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.06) {
            // Frenleme mesafesine göre varış (v² = 2·a·s): hedefi aşıp geri dönmez, uzun yavaş yaklaşma da yok
            const hiz = Math.min(maks, Math.sqrt(2 * FREN * 0.5 * (d - 0.05)));
            istX = (dx / d) * hiz;
            istZ = (dz / d) * hiz;
          }
          // Yerel kaçınma: takım arkadaşına ve rakibe çarpmadan yanından dolaşır
          if (this.durum === 'oyun' && !o.ziplama) {
            this._kacinma(o, istX, istZ, dt);
            istX += o.kacX * maks;
            istZ += o.kacZ * maks;
            const l = Math.hypot(istX, istZ);
            if (l > maks) {
              istX *= maks / l;
              istZ *= maks / l;
            }
          }
        }
      }
      // Şut sırasında hareket kısıtı
      const e = o.eylem;
      if (e && e.tur === 'sut') {
        if (e.sutTuru === 'sut') {
          istX = 0;
          istZ = 0;
        } else {
          const pota = this.pota(o.takim);
          const dx = pota.x - o.x;
          const dz = pota.z - o.z;
          const d = Math.hypot(dx, dz) || 1;
          const dur = e.sutTuru === 'smac' ? 0.45 : 1.05;
          const h = d > dur ? Math.max(2.2, Math.min(4.5, e.hiz + 0.5)) : 0;
          istX = (dx / d) * h;
          istZ = (dz / d) * h;
        }
      }
      // Pası atan kısa süre yavaşlar (PROMPT-12: 0,15 → 0,12 sn)
      if (e && e.tur === 'pas' && e.t < 0.12) {
        istX *= 0.4;
        istZ *= 0.4;
      }
      const sutHavada = o.ziplama && e && e.tur === 'sut' && e.sutTuru !== 'sut';
      if (o.ziplama && !sutHavada) {
        // Havada yön değiştirilemez
        istX = o.vx;
        istZ = o.vz;
      }
      this._hizlan(o, istX, istZ, dt, sutHavada);
      o.x += o.vx * dt;
      o.z += o.vz * dt;
      const hiz = Math.hypot(o.vx, o.vz);
      o.adim += hiz * dt;
      o.kosuyor = kos && hiz > o.maksHiz * 0.9;

      // Bakış yönü
      let hedefYon = NaN;
      if (e && e.tur === 'sut') {
        const pota = this.pota(o.takim);
        hedefYon = Math.atan2(pota.z - o.z, pota.x - o.x);
      } else if (o.bakis && !kullanici) {
        hedefYon = Math.atan2(o.bakis.z - o.z, o.bakis.x - o.x);
      } else if (hiz > 0.5) {
        hedefYon = Math.atan2(o.vz, o.vx);
      } else if (topta && !o.inbound) {
        const pota = this.pota(o.takim);
        hedefYon = Math.atan2(pota.z - o.z, pota.x - o.x);
      } else if (kullanici && this.top) {
        hedefYon = Math.atan2(this.top.z - o.z, this.top.x - o.x);
      }
      if (hedefYon === hedefYon) {
        const fark = aciFarki(hedefYon, o.yon);
        // Hızlıyken gövde daha yavaş döner (momentum); şutta potaya hızlı yönelir
        // PROMPT-12: gövde dönüşü +%12 (12 − 5·oran → 13,5 − 5,6·oran); şutta değişmedi
        const donus = e && e.tur === 'sut' ? 14 : 13.5 - 5.6 * Math.min(1, hiz / (o.maksHiz * KOSU));
        const oran = donus * dt;
        o.yon += Math.abs(fark) < oran ? fark : Math.sign(fark) * oran;
        if (o.yon > Math.PI) o.yon -= 2 * Math.PI;
        else if (o.yon < -Math.PI) o.yon += 2 * Math.PI;
      }
      // Bakış geçmişi (dönüşlü bitiriş algısı için): halka arabellek, adımda nesne üretilmez
      this._yonKaydet(o);
      if (o.kutlama > 0) o.kutlama -= dt;
    }
    this._carpismalar();
    for (let i = 0; i < L.length; i++) this._sinirlar(L[i]);
  }

  /**
   * Hız vektörünü istenen hıza doğru sınırlı ivmeyle götürür: hız yönündeki bileşen hızlanma ya da fren,
   * dik bileşen dönüş. İlk tepki güçlü, en yüksek hıza yaklaştıkça hızlanma ve dönüş azalır.
   */
  _hizlan(o, istX, istZ, dt, serbest) {
    let dvx = istX - o.vx;
    let dvz = istZ - o.vz;
    const v = Math.hypot(o.vx, o.vz);
    if (serbest) {
      // Turnike/smaç koşusu: eski davranış (sabit ivme)
      const a = Math.hypot(dvx, dvz);
      const s = 15 * dt;
      if (a > s) {
        dvx *= s / a;
        dvz *= s / a;
      }
      o.vx += dvx;
      o.vz += dvz;
      return;
    }
    if (v < 0.05) {
      const a = Math.hypot(dvx, dvz);
      const s = IVME_ILK * o.ivmeKat * dt;
      if (a > s) {
        dvx *= s / a;
        dvz *= s / a;
      }
      o.vx += dvx;
      o.vz += dvz;
      return;
    }
    const ux = o.vx / v;
    const uz = o.vz / v;
    let par = dvx * ux + dvz * uz;
    let perX = dvx - par * ux;
    let perZ = dvz - par * uz;
    const oran = Math.min(1, v / (o.maksHiz * KOSU));
    // Çapraz (C) penceresinde yön değiştirmek ve frenlemek kolaylaşır
    const capraz = o.caprazT > 0 ? 1 : 0;
    if (par >= 0) {
      const s = (IVME_ILK + (IVME_UST - IVME_ILK) * Math.sqrt(oran)) * o.ivmeKat * (1 + 0.15 * capraz) * dt;
      if (par > s) par = s;
    } else {
      const s = FREN * (1 + 0.35 * capraz) * dt;
      if (par < -s) par = -s;
    }
    const yan = (YANAL_YAVAS + (YANAL_HIZLI - YANAL_YAVAS) * oran) * (1 + 0.7 * capraz) * dt;
    const per = Math.hypot(perX, perZ);
    if (per > yan) {
      perX *= yan / per;
      perZ *= yan / per;
    }
    o.vx += par * ux + perX;
    o.vz += par * uz + perZ;
  }

  /**
   * Yerel kaçınma (yalnızca yapay zekâ oyuncuları): yakındaki oyunculardan uzaklaştıran ve önündekinin
   * yanından dolandıran yumuşatılmış bir yön. Top sahibini savunan ile top sahibi birbirinden kaçmaz;
   * perde kuran oyuncu yerinde durur.
   */
  _kacinma(o, istX, istZ, dt) {
    let px = 0;
    let pz = 0;
    if (!o.perde) {
      const L = this.oyuncular;
      const sahip = this.top.sahip;
      const istL = Math.hypot(istX, istZ);
      for (let i = 0; i < L.length; i++) {
        const b = L[i];
        if (b === o || b.inbound) continue;
        const ayni = b.takim === o.takim;
        // Top sahibi ile onu savunan birbirine yaklaşabilir; savunmacılar kendi adamına yaklaşabilir
        if (!ayni && (b === sahip || o === sahip)) continue;
        // Perde gerçek bir engeldir: savunmacı onu kendiliğinden dolanmaz, takılır (çarpışma durdurur)
        if (!ayni && b.perde) continue;
        const R = ayni ? 1.35 : 0.95;
        const dx = o.x - b.x;
        const dz = o.z - b.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > R * R || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        const k = (1 - d / R);
        const g = k * k * 1.6;
        px += (dx / d) * g;
        pz += (dz / d) * g;
        // Önündeyse yana dolan: istenen yönün diki, kendi bulunduğu tarafa
        if (istL > 0.3) {
          const ileri = (-dx * istX - dz * istZ) / (d * istL);
          if (ileri > 0.3) {
            const yanX = -istZ / istL;
            const yanZ = istX / istL;
            const taraf = dx * yanX + dz * yanZ >= 0 ? 1 : -1;
            px += yanX * taraf * k * ileri * 0.9;
            pz += yanZ * taraf * k * ileri * 0.9;
          }
        }
      }
      const l = Math.hypot(px, pz);
      if (l > 0.85) {
        px *= 0.85 / l;
        pz *= 0.85 / l;
      }
    }
    const y = 1 - Math.exp(-dt * 9);
    o.kacX += (px - o.kacX) * y;
    o.kacZ += (pz - o.kacZ) * y;
  }

  /** Son 1,6 sn'lik bakış yönleri (0,1 sn aralıkla) halka arabellekte */
  _yonKaydet(o) {
    let g = o.yonGecmisi;
    if (g.length < 16) {
      if (!g.length || this.zaman - g[g.length - 1].t >= 0.1) g.push({ t: this.zaman, yon: o.yon });
      return;
    }
    // Dolu: en eskiyi (ilk) en sona taşı ve üzerine yaz
    if (this.zaman - g[15].t < 0.1) return;
    const k = g.shift();
    k.t = this.zaman;
    k.yon = o.yon;
    g.push(k);
  }

  /** Saha dışı kaçış alanı ve pota taşıyıcısı: oyuncular tribüne ve direğe giremez (ışınlama yok, hız söner) */
  _sinirlar(o) {
    if (o.x > KACIS_X) { o.x = KACIS_X; if (o.vx > 0) o.vx = 0; }
    else if (o.x < -KACIS_X) { o.x = -KACIS_X; if (o.vx < 0) o.vx = 0; }
    if (o.z > KACIS_Z) { o.z = KACIS_Z; if (o.vz > 0) o.vz = 0; }
    else if (o.z < -KACIS_Z) { o.z = -KACIS_Z; if (o.vz < 0) o.vz = 0; }
    // Yapay zekâ oyuncuları sahada kalır (oyuna sokan hariç); kullanıcı çizgiyi geçebilir (saha dışı kuralı)
    if (!this.kullaniciMi(o) && !o.inbound && !(this.durum === 'oyunaSokma' && this.oyunaSokma?.oyuncu === o)) {
      // Çizginin dışında kalmış oyuncu (ör. içeri pası yeni atan) tek adımda içeri ışınlanmaz:
      // en çok 4,5 m/sn ile sahaya döner
      const geri = 4.5 * ADIM;
      if (o.x > 13.75) { o.x = Math.max(13.75, o.x - geri); if (o.vx > 0) o.vx = 0; }
      else if (o.x < -13.75) { o.x = Math.min(-13.75, o.x + geri); if (o.vx < 0) o.vx = 0; }
      if (o.z > 7.25) { o.z = Math.max(7.25, o.z - geri); if (o.vz > 0) o.vz = 0; }
      else if (o.z < -7.25) { o.z = Math.min(-7.25, o.z + geri); if (o.vz < 0) o.vz = 0; }
    }
    // Pota taşıyıcısı (iki uç): daire engel
    const s = o.x > 0 ? 1 : -1;
    const dx = o.x - s * DIREK_X;
    const dz = o.z;
    const min = DIREK_R + OYUNCU_R;
    const d2 = dx * dx + dz * dz;
    if (d2 < min * min) {
      const d = Math.sqrt(d2) || 1e-6;
      const nx = d2 > 1e-12 ? dx / d : -s;
      const nz = d2 > 1e-12 ? dz / d : 0;
      o.x = s * DIREK_X + nx * min;
      o.z = nz * min;
      const vn = o.vx * nx + o.vz * nz;
      if (vn < 0) {
        o.vx -= vn * nx;
        o.vz -= vn * nz;
      }
    }
  }

  _carpismalar() {
    const L = this.oyuncular;
    for (let i = 0; i < L.length; i++) {
      for (let j = i + 1; j < L.length; j++) {
        const a = L[i];
        const b = L[j];
        if (a.inbound || b.inbound) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const min = OYUNCU_R * 2;
        if (d >= min || d < 1e-6) continue;
        // Bir adımda en çok 4 cm itilir: üst üste binen oyuncular birkaç adımda ayrılır, ışınlanma görünmez
        const pay = Math.min(min - d, 0.04);
        // Top sahibi daha az itilir (savunmacı gövdesiyle durdurur); perde kuran sabittir
        let wa = 0.5;
        if (this.top.sahip === a) wa = 0.3;
        else if (this.top.sahip === b) wa = 0.7;
        if (a.perde && !b.perde) wa = 0.15;
        else if (b.perde && !a.perde) wa = 0.85;
        if (a.ziplama && !b.ziplama) wa = 0.2;
        if (b.ziplama && !a.ziplama) wa = 0.8;
        const nx = dx / d;
        const nz = dz / d;
        a.x -= nx * pay * wa;
        a.z -= nz * pay * wa;
        b.x += nx * pay * (1 - wa);
        b.z += nz * pay * (1 - wa);
        // Birbirine doğru bağıl hız söner: oyuncular içinden geçmez, titreşmez
        const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rv < 0) {
          a.vx += nx * rv * wa;
          a.vz += nz * rv * wa;
          b.vx -= nx * rv * (1 - wa);
          b.vz -= nz * rv * (1 - wa);
        }
      }
    }
  }

  // ---------------------------------------------------------------- eylemler

  _eylemleriIlerlet(dt) {
    for (const o of this.oyuncular) {
      // F / C zamanlayıcıları
      if (o.calmaBekleme > 0) o.calmaBekleme -= dt;
      if (o.calmaCeza > 0) o.calmaCeza -= dt;
      if (o.caprazT > 0) o.caprazT -= dt;
      if (o.caprazBekleme > 0) o.caprazBekleme -= dt;
      // Sıçrama
      if (o.ziplama) {
        const z = o.ziplama;
        z.t += dt;
        if (z.t >= z.sure) {
          o.ziplama = null;
          o.y = 0;
        } else {
          o.y = z.h * Math.sin((Math.PI * z.t) / z.sure);
        }
      }
      const e = o.eylem;
      if (!e) continue;
      e.t += dt;
      if (e.tur === 'sut') this._sutIlerlet(o, e);
      // PROMPT-12 kontrol gecikmesi: pas eylemi 0,3 → 0,22 sn, yakalama 0,25 → 0,18 sn. Havada yakalayan oyuncu
      // (ribaund) yere inmeden eylem bitmez: kısa kilit, topu havada tutan oyuncuya pas/şut açmasın.
      else if (e.tur === 'pas' && e.t > 0.22) o.eylem = null;
      else if (e.tur === 'blok' && !o.ziplama) o.eylem = null;
      else if (e.tur === 'yakala' && e.t > 0.18 && !o.ziplama) o.eylem = null;
      else if (e.tur === 'calma' && e.t > 0.3) o.eylem = null;
    }
    this._topuElde(dt);
    this._calmaDenemeleri(dt);
    if (this.durum === 'oyunaSokma') this._oyunaSokmaIlerlet(dt);
  }

  sutBaslat(o) {
    if (this.top.sahip !== o || o.eylem || o.inbound || this.durum !== 'oyun') return false;
    const isaret = this.takimIsareti(o.takim);
    const pota = potaMerkezi(isaret);
    const d = potayaMesafe(o.x, o.z, isaret);
    const ux = (pota.x - o.x) / (d || 1);
    const uz = (pota.z - o.z) / (d || 1);
    const potayaDogruHiz = o.vx * ux + o.vz * uz;
    const potaYonu = Math.atan2(uz, ux);
    let onuAcik = true;
    for (const s of this.rakipleri(o)) {
      const sx = s.x - o.x;
      const sz = s.z - o.z;
      const sd = Math.hypot(sx, sz);
      if (sd < 1.1 && (sx * ux + sz * uz) / (sd || 1) > 0.2) onuAcik = false;
    }
    const sutTuru = sutTuruSec({ mesafe: d, potayaDogruHiz, onuAcik, atletizm: o.nit.atletizm, ozel: o.ozel });
    const gecmis = o.yonGecmisi.find((g) => this.zaman - g.t <= 0.6) || { yon: o.yon };
    const sirt = Math.max(Math.abs(aciFarki(o.yon, potaYonu)), Math.abs(aciFarki(gecmis.yon, potaYonu)));
    o.eylem = {
      tur: 'sut', sutTuru, t: 0, m: 0, birakildi: false, zipladi: false,
      hiz: Math.hypot(o.vx, o.vz), geriAdim: potayaDogruHiz < -0.8, donus: sirt > (100 * Math.PI) / 180,
      sonBasma: null, aiHedef: null, baslangic: { x: o.x, z: o.z },
    };
    if (!this.kullaniciMi(o)) {
      const puan = yetenekPuani(o.nit, sutTuru, d, 2);
      o.eylem.aiHedef = yapayZekaBirakmasi(sutTuru, puan, this.r);
    }
    this.yay('sutHazirlik', { oyuncu: o.id, takim: o.takim, sutTuru });
    return true;
  }

  _sutIlerlet(o, e) {
    const Z = ZAMANLAMA[e.sutTuru];
    // Bırakıştan sonra yay donar: oyuncu bıraktığı yeri görür
    if (!e.birakildi) e.m = Math.min(1, e.t / Z.sure);
    if (!e.zipladi && e.t >= Z.toplanma) {
      e.zipladi = true;
      e.sonBasma = { x: o.x, z: o.z };
      const kat = (e.sutTuru === 'sut' ? 1 : 0.8 + 0.4 * (o.nit.atletizm / 100)) * (1 - YORGUNLUK_ETKISI.ziplama * o.yorgunluk);
      o.ziplama = { t: 0, sure: Z.havada, h: Z.ziplama * kat };
      this._eylemBedeli(o, e.sutTuru === 'smac' ? EYLEM_BEDELI.smac : EYLEM_BEDELI.ziplama);
    }
    if (!e.birakildi) {
      if (e.aiHedef !== null && e.m >= e.aiHedef) this.sutBirak(o);
      else if (e.t >= Z.toplanma + Z.havada - 0.06) this.sutBirak(o); // havada sonsuza kadar kalınmaz
    } else if (!o.ziplama && e.t > Z.toplanma) {
      o.eylem = null;
    }
  }

  sutBirak(o) {
    const e = o.eylem;
    if (!e || e.tur !== 'sut' || e.birakildi || this.top.sahip !== o) return;
    e.birakildi = true;
    const isaret = this.takimIsareti(o.takim);
    const pota = potaMerkezi(isaret);
    const basma = e.sonBasma || { x: o.x, z: o.z };
    const tur = e.sutTuru;
    const deger = tur === 'sut' ? sayiDegeri(basma.x, basma.z, isaret) : 2;
    const mes = potayaMesafe(basma.x, basma.z, isaret);
    const zam = zamanlamaDegerlendir(tur, e.m);
    const rakipler = this.rakipleri(o);
    const baski = baskiHesapla(o, pota, rakipler.map((s) => ({ x: s.x, z: s.z, erisim: s.nit.erisim, blokErisim: s.ozel === 'blokErisim', ziplamaY: s.y })));
    let sigma = sutSigmasi({
      tur, mesafe: mes, deger, nitelik: o.nit, ozel: o.ozel, zamanlama: zam, baski,
      hiz: e.hiz, geriAdim: e.geriAdim, donus: e.donus, yanMesafe: Math.abs(yerel(basma.x, basma.z, isaret).v),
    });
    // Yorgunluk şut dengesini bozar (kademeli; PROMPT-08 §3). Yalnız Hızlı Maç'ta sıfırdan büyüktür.
    if (o.yorgunluk > 0) sigma *= 1 + YORGUNLUK_ETKISI.sut * o.yorgunluk;
    const bas = this.elNoktasi(o);
    const cikis = sutCikisi({ bas, isaret, tur, sigma, rastgele: this.r, panyaIste: tur === 'turnike' && panyaUygunMu(o.x, o.z, isaret) });

    const top = this.top;
    top.x = bas.x;
    top.y = bas.y;
    top.z = bas.z;
    top.vx = cikis.vx;
    top.vy = cikis.vy;
    top.vz = cikis.vz;
    top.fileIcinde = 0;
    top.sahip = null;
    top.durum = 'sut';
    top.ucusT = 0;
    top.sonDokunan = o;
    top.sonDokunanTakim = o.takim;

    const asistci = this.sonPas && this.sonPas.alan === o.id && this.sonPas.hucumNo === this.hucumNo && this.zaman - this.sonPas.zaman < 4.5 ? this.sonPas.veren : null;
    this.sonPas = null;
    const ikinciSans = !!(this.hucumRibaundu && this.hucumRibaundu.takim === o.takim && this.hucumRibaundu.hucumNo === this.hucumNo && this.zaman - this.hucumRibaundu.zaman < 7);
    const sonSaniyeler = (this.oyunSaati !== null && this.oyunSaati <= 2.0) || (this.hucumSaati !== null && this.hucumSaati <= 2.0);
    top.sut = {
      atan: o, takim: o.takim, isaret, deger, tur, mesafe: mes, kose: deger === 3 && koseMi(basma.x, basma.z, isaret),
      geriAdim: e.geriAdim, donus: e.donus, ikinciSans, sonSaniyeler, panya: false, cemberDegdi: false,
      sayildi: false, cozuldu: false, bloklandi: false, asistci, sigma, baski, zamanlama: zam.sinif,
      birakmaOyunSaati: this.oyunSaati, birakmaHucumSaati: this.hucumSaati, basma: { ...basma },
      m: e.m, pencere: ZAMANLAMA[tur].pencere, blokDenendi: new Set(), blokYakin: new Map(), hucumNo: this.hucumNo,
    };
    this.sonSut = {
      oyuncu: o.id, takim: o.takim, deger, tur, mesafe: mes, basma: { ...basma }, isaret,
      savunmacilar: rakipler.map((s) => ({ x: s.x, z: s.z })), baski, zamanlama: zam.sinif, m: e.m,
      pencere: ZAMANLAMA[tur].pencere, oyunSaati: this.oyunSaati, sonuc: 'havada', kullanici: this.kullaniciMi(o),
    };
    this.yay('sutGirisimi', { oyuncu: o.id, takim: o.takim, deger, sutTuru: tur, mesafe: mes });
    this.yay('sutBirakildi', {
      oyuncu: o.id, takim: o.takim, zamanlama: zam.sinif, baski, kullanici: this.kullaniciMi(o), deger, sutTuru: tur, mesafe: mes,
    });
    this._blokKontrol(o, bas, true);
  }

  blokZipla(o) {
    if (o.ziplama || (o.eylem && o.eylem.tur === 'sut') || this.top.sahip === o) return;
    o.eylem = { tur: 'blok', t: 0 };
    const h = (0.55 + 0.3 * (o.nit.atletizm / 100)) * (1 - YORGUNLUK_ETKISI.ziplama * o.yorgunluk);
    o.ziplama = { t: 0, sure: 0.62, h };
    this._eylemBedeli(o, EYLEM_BEDELI.ziplama);
    this.yay('blokSicrama', { oyuncu: o.id });
  }

  /**
   * Bırakma anında ve uçuşun başında sıçrayan savunmacı topa uzanabiliyor mu?
   * PROMPT-07: uçuş sırasında deneme, savunmacının topa EN YAKIN geldiği anda yapılır. PROMPT-06'da top erişim
   * çemberine girdiği ilk adımda (çemberin kıyısında, olasılık en düşükken) bir kez zar atılıyordu; bu yüzden
   * erişimdeki sıçramaların ~%2'si blok oluyordu (OYUNCU-PUANLAMA.md, QA-BULGULARI.md).
   * @param {boolean} birakma  bırakma anı (hemen değerlendirilir)
   * @param {boolean} son  uçuş penceresi bitti: bekleyen en yakın yaklaşımlar değerlendirilir
   */
  _blokKontrol(sutcu, nokta, birakma, son = false) {
    const top = this.top;
    const sut = top.sut;
    if (!sut || sut.bloklandi || sut.sayildi) return;
    for (const s of this.rakipleri(sutcu)) {
      if (sut.blokDenendi.has(s.id)) continue;
      const blokErisim = s.ozel === 'blokErisim';
      const erisimR = 0.5 + 0.32 * (s.nit.erisim / 100) + (blokErisim ? 0.2 : 0);
      let yatay = Math.hypot(s.x - nokta.x, s.z - nokta.z);
      const elY = s.govde.boy * 1.27 + s.y + (blokErisim ? 0.16 : 0);
      const menzilde = !!s.ziplama && yatay <= erisimR && elY >= nokta.y - 0.08 && !son;
      if (!birakma) {
        const bekleyen = sut.blokYakin.get(s.id);
        // Hâlâ yaklaşıyor: en yakın uzaklık kaydedilir, zar sonra atılır
        if (menzilde && (bekleyen === undefined || yatay < bekleyen - 0.004)) {
          sut.blokYakin.set(s.id, yatay);
          continue;
        }
        if (bekleyen === undefined) continue;
        yatay = bekleyen; // uzaklaşmaya başladı ya da menzilden çıktı: en yakın anda değerlendir
        sut.blokYakin.delete(s.id);
      } else if (!menzilde) continue;
      sut.blokDenendi.add(s.id);
      // Erişimde olmak bloğu garanti etmez: çoğu sıçrama yalnızca şutu zorlaştırır
      let p = 0.06 + 0.3 * (s.blokDeger / 100) * (1 - yatay / erisimR) + (blokErisim ? 0.1 : 0);
      if (sut.tur === 'smac') p -= sutcu.ozel === 'gucluGiris' ? 0.25 : 0.12;
      if (!birakma) p *= 0.8;
      if (this.r() < Math.max(0.03, p)) {
        sut.bloklandi = true;
        const pota = potaMerkezi(sut.isaret);
        const dx = top.x - pota.x;
        const dz = top.z - pota.z;
        const d = Math.hypot(dx, dz) || 1;
        const guc = 2.4 + this.r() * 2.2;
        top.vx = (dx / d) * guc + (this.r() - 0.5) * 2.5;
        top.vz = (dz / d) * guc + (this.r() - 0.5) * 2.5;
        top.vy = 0.6 + this.r() * 2.2;
        top.sonDokunan = s;
        top.sonDokunanTakim = s.takim;
        this.sonSut.sonuc = 'blok';
        this.yay('blok', { oyuncu: s.id, takim: s.takim, sutcu: sutcu.id });
        return;
      }
    }
  }

  /**
   * Pas türü (PROMPT-06): mesafe ve pas yolundaki savunmaya göre.
   * - uzun: 10,5 m'den uzun ya da yol kapalıyken uzak alıcı; yüksek kavis, daha uzun uçuş
   * - sektirme: yolda savunmacı varken kısa/orta mesafe; top alıcının önünde yere bir kez seker
   * - gogus: açık yol; düz ve hızlı
   */
  pasTuruSec(veren, alan) {
    // Oyuna sokma pası hep düz: dip çizginin arkasından kavisli top panyaya çarpar
    if (veren.inbound) return 'gogus';
    const d = Math.hypot(alan.x - veren.x, alan.z - veren.z);
    const risk = this.ai.pasRiski(veren, alan);
    if (d > 10.5 || (risk > 0.55 && d > 7.5)) return 'uzun';
    if (risk > 0.3 && d > 2.5 && d < 8.5 && !veren.inbound) return 'sektirme';
    return 'gogus';
  }

  /**
   * Pasın yatay hızı (m/sn). Göğüs pası en hızlı; sektirme ve uzun pas daha yavaş (kavisli).
   * PROMPT-12 tempo: taban hız %12 arttı (10,2 + 2,6·pas → PAS_HIZ_K ×). Akıllı pas da uçuş süresini buradan alır.
   */
  /** Oyuncunun depardaki en yüksek hızı (pas kesme hesabı; akıllı pas da aynısını kullanır) */
  deparHizi(o) {
    return o.maksHiz * KOSU;
  }

  pasHizi(veren, pasTur) {
    const hizlandir = veren.ozel === 'hizliPas' ? 1.2 : 1;
    const turKat = pasTur === 'gogus' ? 1 : pasTur === 'sektirme' ? 0.86 : 0.85;
    return (10.2 + 2.6 * (veren.nit.pas / 100)) * PAS_HIZ_K * hizlandir * turKat;
  }

  /** Pas: topun gerçek uçuşuyla gösterilir; uygun mesafedeki savunmacı kesebilir. */
  pasVer(veren, alan, tur = null) {
    if (this.top.sahip !== veren || veren.eylem || !alan || alan === veren) return false;
    const pasTur = tur || this.pasTuruSec(veren, alan);
    const hiz = this.pasHizi(veren, pasTur);
    const by = pasTur === 'uzun' ? 1.95 : pasTur === 'sektirme' ? 1.15 : 1.35;
    const bas = { x: veren.x + Math.cos(veren.yon) * 0.3, y: by, z: veren.z + Math.sin(veren.yon) * 0.3 };
    // Alıcının hareketine göre öndeki noktaya at (yalnızca yatay süre; kavis süreyi değiştirmez)
    let hx = alan.x;
    let hz = alan.z;
    let t = 0.3;
    for (let i = 0; i < 3; i++) {
      t = Math.max(0.2, Math.hypot(hx - bas.x, hz - bas.z) / hiz);
      hx = alan.x + alan.vx * t * 0.8;
      hz = alan.z + alan.vz * t * 0.8;
    }
    hx = sinirla(hx, -13.6, 13.6);
    hz = sinirla(hz, -7.2, 7.2);
    let vy;
    let sekme = null;
    if (pasTur === 'sektirme') {
      // Yolun %62'sinde yere değer, sekip alıcıya bel hizasında ulaşır. Sekmeden sonra yatay hız
      // %6 azalır (fizik.js zemin sürtünmesi); süre buna göre düzeltilir.
      const f = 0.62;
      const t1 = t * f;
      vy = (SAHA.topR - bas.y + 0.5 * 9.81 * t1 * t1) / t1;
      const t2 = (t * (1 - f)) / 0.94;
      t = t1 + t2;
      sekme = { t: t1 };
    } else {
      const yHedef = pasTur === 'uzun' ? 1.55 : 1.25;
      vy = (yHedef - bas.y + 0.5 * 9.81 * t * t) / t;
    }
    // Top yerdeyken yatay hız (sektirmede ilk bölüm) — kesme hesabı yaklaşık yükseklikle yapılır
    const yatayT = sekme ? sekme.t / 0.62 : t;
    const yAniHesap = (tb) => {
      if (!sekme || tb <= sekme.t) return bas.y + vy * tb - 0.5 * 9.81 * tb * tb;
      const vyS = -(vy - 9.81 * sekme.t) * 0.8;
      const ts = tb - sekme.t;
      return SAHA.topR + vyS * ts - 0.5 * 9.81 * ts * ts;
    };
    // Pas arası: en erken yetişebilen savunmacı
    let kesen = null;
    let kesmeNoktasi = null;
    let enErken = Infinity;
    let kesilmeKatsayisi = veren.ozel === 'hizliPas' || veren.ozel === 'ribaundAsist' ? 0.6 : 1;
    // Sektirme pası eller aşağıda olduğu için zor kesilir; uzun pas uzun uçtuğu için daha kolay okunur
    if (pasTur === 'sektirme') kesilmeKatsayisi *= 0.65;
    else if (pasTur === 'uzun') kesilmeKatsayisi *= 1.15;
    const ax = hx - bas.x;
    const az = hz - bas.z;
    const L2 = ax * ax + az * az || 1;
    for (const s of this.rakipleri(veren)) {
      if (s.ziplama) continue;
      let k = ((s.x - bas.x) * ax + (s.z - bas.z) * az) / L2;
      k = sinirla(k, 0.15, 0.88);
      const px = bas.x + ax * k;
      const pz = bas.z + az * k;
      const dd = Math.hypot(s.x - px, s.z - pz);
      const uzanma = 0.55 + 0.3 * (s.nit.erisim / 100);
      const tb = k * (sekme ? yatayT : t);
      // Pas yolunun üstünde duran savunmacının hareket etmesine gerek yok; kısa tepki yeter
      const gerek = Math.max(0, dd - uzanma) / this.deparHizi(s) + (dd < uzanma ? 0.06 : 0.18);
      if (dd > 2.6 || gerek >= tb) continue;
      // Top o anda savunmacının uzanabileceği yükseklikte değilse (aşırtma pas) kesilemez
      const yAni = yAniHesap(tb);
      if (yAni > s.govde.boy * 1.25 + 0.25 * (s.nit.atletizm / 100) || yAni < 0.25) continue;
      const pay = 1 - gerek / tb;
      const p = sinirla((0.12 + 0.5 * pay + 0.18 * ((s.nit.savunma - 60) / 40)) * kesilmeKatsayisi, 0, 0.75);
      if (tb < enErken && this.r() < p) {
        enErken = tb;
        kesen = s;
        kesmeNoktasi = { x: px, z: pz, y: yAni, t: tb };
      }
    }
    const top = this.top;
    top.sahip = null;
    top.durum = 'pas';
    top.x = bas.x;
    top.y = bas.y;
    top.z = bas.z;
    const yatay = sekme ? yatayT : t;
    top.vx = (hx - bas.x) / yatay;
    top.vz = (hz - bas.z) / yatay;
    top.vy = vy;
    top.ucusT = 0;
    top.sonDokunan = veren;
    top.sonDokunanTakim = veren.takim;
    top.pas = { veren, alan, kesen, kesmeNoktasi, sure: t, hedef: { x: hx, z: hz }, inbound: !!veren.inbound, tur: pasTur, sekme: sekme ? sekme.t : 0 };
    veren.eylem = { tur: 'pas', t: 0, pasTur };
    veren.inbound = false;
    this.yay('pasAtildi', { oyuncu: veren.id, alan: alan.id, takim: veren.takim, pasTur });
    return true;
  }

  _oyunaSokmaPasi(girdi) {
    const ok = this.oyunaSokma;
    if (!ok || ok.asama !== 'hazir') return;
    // Kullanıcının takımı (kendisi ya da beklemeyince kendiliğinden) akıllı pası kullanır; rakip ve otomatik
    // pilot önceki seçimle oynar (yapay zekâ dengesi PROMPT-12'de değişmedi)
    const kullaniciTakimi = !this.otomatikPilot && ok.oyuncu.takim === 0;
    const hedef = kullaniciTakimi ? this._pasHedefiGirdiden(ok.oyuncu, girdi) : this.ai.oyunaSokmaHedefi(ok.oyuncu);
    if (!hedef) return;
    this.durum = 'oyun';
    this.oyunaSokma = null;
    this.pasVer(ok.oyuncu, hedef);
    this.yay('oyunaSokuldu', { takim: hedef.takim });
  }

  _oyunaSokmaIlerlet(dt) {
    const ok = this.oyunaSokma;
    ok.t += dt;
    const o = ok.oyuncu;
    if (ok.asama === 'yuru') {
      o.hedefVar = true;
      o.hedefX = ok.x;
      o.hedefZ = ok.z;
      o.kos = true;
      o.hizOrani = 1;
      // PROMPT-06: oyuncu yerine gerçekten koşar (kalan en çok 15 cm yerleşir). 1,8 sn güvenlik sınırı
      // yalnız yolu kapalıysa devreye girer; o sıçrama da görüntüde birkaç karede kapanır.
      if (Math.hypot(o.x - ok.x, o.z - ok.z) < 0.15 || ok.t > 1.8) {
        o.x = ok.x;
        o.z = ok.z;
        o.vx = o.vz = 0;
        o.inbound = true;
        ok.asama = 'hazir';
        ok.t = 0;
        this._topuVer(o, true);
        const pota = this.pota(o.takim);
        o.yon = Math.atan2(-o.z * 0.6, (Math.sign(pota.x) * 4 - o.x) * 0.3 || -Math.sign(o.x));
        this._kontrolSec(o);
      }
    } else if (ok.asama === 'hazir') {
      const kullanici = this.kullaniciMi(o);
      // PROMPT-12 tempo: yapay zekâ 0,35 → 0,25 sn, kullanıcı beklemezse 1,4 → 1,1 sn
      if (!kullanici && ok.t > 0.25) this._oyunaSokmaPasi(BOS_GIRDI);
      // PROMPT-06 tempo: kullanıcı beklemezse kısa sürede kendiliğinden oyna. PROMPT-08 §10: basket sonrası
      // gereksiz bekleme 2,2 sn'den 1,4 sn'ye indi (Beşini Seç ve Son 8 Saniye'de de aynı tempo)
      else if (kullanici && ok.t > 1.1) this._oyunaSokmaPasi(BOS_GIRDI);
    }
  }

  _calmaDenemeleri(dt) {
    const h = this.top.sahip;
    if (!h || this.durum !== 'oyun' || h.inbound || (h.eylem && h.eylem.tur === 'sut')) return;
    for (const s of this.rakipleri(h)) {
      // PROMPT-08: kullanıcının oyuncusu kendiliğinden topa uzanmaz; çalma F ile denenir (calmaDene)
      if (this.kullaniciMi(s)) continue;
      s.calmaSayaci -= dt;
      if (s.calmaSayaci > 0 || s.ziplama) continue;
      const dx = s.x - h.x;
      const dz = s.z - h.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.95) continue;
      s.calmaSayaci = 0.55 + this.r() * 0.2;
      const onde = (Math.cos(h.yon) * dx + Math.sin(h.yon) * dz) / (d || 1);
      if (onde < -0.2) continue;
      const topKontrol = h.yorgunluk > 0 ? (h.nit.top / 100) * (1 - YORGUNLUK_ETKISI.top * h.yorgunluk) : h.nit.top / 100;
      const p = 0.035 + 0.085 * (s.calmaDeger / 100) - 0.05 * topKontrol + (Math.hypot(h.vx, h.vz) > 4.2 ? 0.02 : 0);
      if (this.r() < p) {
        this._topuDurt(s, h, dx, dz, d);
        return;
      }
    }
  }

  /** Savunmacı s, h'nin elindeki topa dokundu: top serbest kalır (kim alırsa; çalma istatistiği yakalayınca) */
  _topuDurt(s, h, dx, dz, d) {
    const top = this.top;
    top.sahip = null;
    top.durum = 'serbest';
    top.x = h.x + Math.cos(h.yon) * 0.35;
    top.z = h.z + Math.sin(h.yon) * 0.35;
    top.y = 0.7;
    const l = d || 1;
    top.vx = (dx / l) * 2.2 + (this.r() - 0.5) * 1.6;
    top.vz = (dz / l) * 2.2 + (this.r() - 0.5) * 1.6;
    top.vy = 1.2;
    top.sonDokunan = s;
    top.sonDokunanTakim = s.takim;
    top.durtme = { calan: s, kaybeden: h, zaman: this.zaman };
    this.yay('topDurtuldu', { oyuncu: s.id, kaybeden: h.id });
  }

  // ---------------------------------------------------------------- top

  _topuVer(o, sessiz = false) {
    const top = this.top;
    top.sahip = o;
    top.durum = 'el';
    top.pas = null;
    top.sonDokunan = o;
    top.sonDokunanTakim = o.takim;
    o.surmeFazi = 0;
    if (!sessiz) o.eylem = o.eylem && o.eylem.tur === 'sut' ? o.eylem : { tur: 'yakala', t: 0 };
    this._topuElde(0);
  }

  _topuElde(dt) {
    const o = this.top.sahip;
    if (!o) return;
    const top = this.top;
    if (o.eylem && o.eylem.tur === 'sut') {
      const p = this.elNoktasi(o);
      const k = Math.min(1, o.eylem.t / 0.22);
      top.x = o.x + (p.x - o.x) * k;
      top.z = o.z + (p.z - o.z) * k;
      top.y = 1.0 + (p.y - 1.0) * k;
    } else {
      top.x = o.x + Math.cos(o.yon) * 0.32 + Math.cos(o.yon - Math.PI / 2) * 0.22;
      top.z = o.z + Math.sin(o.yon) * 0.32 + Math.sin(o.yon - Math.PI / 2) * 0.22;
      top.y = 0.95;
      // Top sürme fazı: zemine her değişte ses olayı
      if (!o.inbound && !o.ziplama && dt > 0 && this.durum !== 'hazir') {
        const hiz = Math.hypot(o.vx, o.vz);
        // PROMPT-06: sürme ritmi duruma göre. Depardayken top öne itilir (daha uzun sekme), savunmacı
        // yakındayken alçak ve hızlı sürülür. Animasyon aynı fazı kullanır (0: el, 0,5: zemin).
        let yakin = 9;
        const rak = this.takimlar[1 - o.takim].oyuncular;
        for (let i = 0; i < rak.length; i++) {
          const d = Math.hypot(rak[i].x - o.x, rak[i].z - o.z);
          if (d < yakin) yakin = d;
        }
        // PROMPT-12: hız eşikleri koşu hızıyla birlikte %10 büyüdü (5,2 → 5,7; 3 → 3,3); ritim değerleri aynı
        let periyot = hiz > 5.7 ? 0.42 : hiz > 3.3 ? 0.37 : hiz > 0.6 ? 0.44 : 0.5;
        if (yakin < 1.4 && hiz < 5.7) periyot = Math.min(periyot, 0.34);
        const once = o.surmeFazi;
        // Ölü topta süren oyuncu elindeki sekmeyi bitirir ve topu tutar (çizgi dışında sürme sürmez)
        const olu = this.durum === 'olu';
        if (!(olu && once === 0)) {
          o.surmeFazi = (o.surmeFazi + dt / periyot) % 1;
          if (olu && o.surmeFazi < once) o.surmeFazi = 0;
          if (once < 0.5 && o.surmeFazi >= 0.5) this.yay('topSurme', { oyuncu: o.id, guc: 0.5 + Math.min(0.5, hiz / 8) });
        }
      }
    }
    top.vx = o.vx;
    top.vz = o.vz;
    top.vy = 0;
  }

  _topuIlerlet(dt) {
    const top = this.top;
    if (top.durum === 'el') return;
    top.ucusT += dt;
    const olaylar = this._topOlaylari;
    olaylar.length = 0;
    const alt = 2;
    for (let i = 0; i < alt; i++) {
      const ox = top.x;
      const oy = top.y;
      const oz = top.z;
      topAdimi(top, dt / alt, olaylar);
      const sut = top.sut;
      if (sut && !sut.sayildi && !sut.bloklandi && this.durum !== 'bitti' && cemberdenGectiMi(ox, oy, oz, top, sut.isaret)) {
        this._basket(sut);
      }
    }
    for (const o of olaylar) {
      if (top.sut && !top.sut.sayildi) {
        if (o.tur === 'cember' && o.isaret === top.sut.isaret) top.sut.cemberDegdi = true;
        if (o.tur === 'panya' && o.isaret === top.sut.isaret) top.sut.panya = true;
      }
      this.yay(o.tur, { guc: o.guc, isaret: o.isaret, yer: o.yer, x: top.x });
    }
    if (this.durum === 'bitti') return;
    const sut = top.sut;
    if (top.durum === 'sut' && sut && !sut.cozuldu && !sut.bloklandi) {
      if (top.ucusT < 0.4) this._blokKontrol(sut.atan, top, false);
      else if (sut.blokYakin.size > 0) this._blokKontrol(sut.atan, top, false, true);
    }
    // Ölü top ve oyuna sokma sırasında top kapılamaz, saha dışı işlemez
    if (this.durum !== 'oyun') return;

    // Saha dışı: top dışarıda yere değdi ya da duvara çarptı
    const disarida = Math.abs(top.x) > SAHA.yariBoy || Math.abs(top.z) > SAHA.yariEn;
    if (disarida && (top.y < SAHA.topR + 0.05 || Math.abs(top.x) > 16 || Math.abs(top.z) > 9.5) && this.durum === 'oyun') {
      if (sut && !sut.cozuldu) this._sutCozuldu(sut);
      if (this.durum === 'oyun') this._sahaDisi(top.sonDokunanTakim, top.sonDokunan);
      return;
    }

    if (top.durum === 'pas') this._pasIlerlet();
    else if (top.durum === 'sut' || top.durum === 'serbest') this._serbestTop();

    // Şut yere düştüyse çözüldü sayılır
    if (sut && !sut.cozuldu && !sut.sayildi && top.y < SAHA.topR + 0.02 && top.ucusT > 0.3) this._sutCozuldu(sut);
  }

  _pasIlerlet() {
    const top = this.top;
    const p = top.pas;
    if (p.kesen) {
      const k = p.kesen;
      const d = Math.hypot(k.x - top.x, k.z - top.z);
      if (d < 0.75 && top.y < k.govde.boy * 1.25 + 0.25 * (k.nit.atletizm / 100) + k.y && top.y > 0.4) {
        this._yakala(k, 'pasKesme');
        return;
      }
    }
    const a = p.alan;
    const d = Math.hypot(a.x - top.x, a.z - top.z);
    // Yakalama: top alıcının kol menzilinde (uzaktan "çekilmez"; görüntüde el topa uzanır)
    if (d < 0.62 && top.y < a.govde.boy * 1.2 + a.y && top.y > 0.3) {
      this._yakala(a, 'pas');
      return;
    }
    // Sektirme pası yere bir kez değer; ikinci kez değerse ya da süre aşılırsa top serbest kalır
    const yerde = top.y < SAHA.topR + 0.02 && !(p.tur === 'sektirme' && top.ucusT < p.sekme + 0.06);
    if (top.ucusT > p.sure + 0.5 || yerde) {
      top.durum = 'serbest';
      top.pas = null;
    }
  }

  _serbestTop() {
    const top = this.top;
    const sut = top.sut;
    // Şut çembere/panyaya değmeden ya da tepe noktasından inmeden yakalanamaz
    if (sut && !sut.cozuldu && !sut.bloklandi && !sut.cemberDegdi && !sut.panya && (top.vy > 0 || top.y > SAHA.cemberY - 0.1)) return;
    if (sut && sut.sayildi) return;
    let en = null;
    let enPuan = -Infinity;
    for (const o of this.oyuncular) {
      if (o.inbound) continue;
      const d = Math.hypot(o.x - top.x, o.z - top.z);
      // Hücum ribaundu ile savunma ribaundu ayrı becerilerdir (takım kadrolarında); şut yoksa ortalama
      const rib = sut ? (sut.takim === o.takim ? o.ribHucum : o.ribSavunma) : o.nit.ribaund;
      const kapma = 0.55 + (o.ozel === 'ribaundAsist' ? 0.3 : 0) + 0.1 * (rib / 100);
      const uzanma = o.govde.boy * 1.22 + o.y + (o.ozel === 'blokErisim' ? 0.12 : 0);
      if (d > kapma || top.y > uzanma || top.y < 0.05) continue;
      const puan = (kapma - d) * 2 + rib / 100 + o.y * 1.5 + this.r() * 0.35;
      if (puan > enPuan) {
        enPuan = puan;
        en = o;
      }
    }
    if (en) this._yakala(en, sut && !sut.cozuldu ? 'ribaund' : top.durtme ? 'durtme' : 'serbest');
  }

  _yakala(o, neden) {
    const top = this.top;
    const sut = top.sut;
    const pas = top.pas;
    const durtme = top.durtme;
    const oncekiTakim = this.hucumTakimi;
    if (sut && !sut.cozuldu) this._sutCozuldu(sut);
    if (this.durum !== 'oyun') {
      // Sonuç belirlendi (ör. görev bitti); topu yine de eline ver ama kural işletme
      this._topuVer(o);
      return;
    }
    top.sut = null;
    top.pas = null;
    top.durtme = null;
    this._topuVer(o);

    if (neden === 'pas' && pas) {
      this.sonPas = { veren: pas.veren.id, alan: o.id, zaman: this.zaman, hucumNo: this.hucumNo };
      this.yay('pas', { oyuncu: pas.veren.id, alan: o.id, takim: o.takim });
    } else if (neden === 'pasKesme' && pas) {
      this.yay('topKaybi', { oyuncu: pas.veren.id, takim: pas.veren.takim, neden: 'pasKesme', calan: o.id });
    } else if (neden === 'ribaund' && sut) {
      const cesit = o.takim === sut.takim ? 'hucum' : 'savunma';
      this.yay('ribaund', { oyuncu: o.id, takim: o.takim, cesit });
      if (cesit === 'hucum') {
        this.hucumRibaundu = { takim: o.takim, zaman: this.zaman, hucumNo: this.hucumNo };
        if (sut.cemberDegdi && this.hucumSaati !== null) this.hucumSaati = this.hucumSuresi;
      }
    } else if (durtme && o.takim !== durtme.kaybeden.takim) {
      this.yay('topKaybi', { oyuncu: durtme.kaybeden.id, takim: durtme.kaybeden.takim, neden: 'calma', calan: durtme.calan.id });
    }
    if (o.takim !== oncekiTakim) this._hucumDegisti(o.takim, neden);
    if (this.durum !== 'oyun') return;
    if (o.takim === 0) this._kontrolSec(o);
    if (this.hucumSaatiDoldu) {
      // Hücum saati havadaki şutta doldu ve top çembere değmedi
      this.hucumSaatiDoldu = false;
      if (o.takim === oncekiTakim && !(sut && sut.cemberDegdi)) this._hucumSuresiIhlali();
    }
  }

  _sutCozuldu(sut) {
    if (sut.cozuldu) return;
    sut.cozuldu = true;
    if (!sut.sayildi) {
      if (this.sonSut && this.sonSut.sonuc === 'havada') this.sonSut.sonuc = 'iska';
      this.yay('iska', { oyuncu: sut.atan.id, takim: sut.takim, deger: sut.deger, cemberDegdi: sut.cemberDegdi, bloklandi: sut.bloklandi });
      if (this.hucumSaatiDoldu && sut.cemberDegdi) this.hucumSaatiDoldu = false;
      if (this.sonSutBekleniyor) {
        this.sonSutBekleniyor = false;
        this._normalSureSonu('iska');
      }
    }
  }

  _basket(sut) {
    sut.sayildi = true;
    sut.cozuldu = true;
    const takim = this.takimlar[sut.takim];
    takim.skor += sut.deger;
    const o = sut.atan;
    // PROMPT-06: normal basket kutlaması kısa; oyuncu hemen savunmaya döner (büyük kutlama yalnız maç sonunda)
    o.kutlama = 0.9;
    if (this.sonSut) this.sonSut.sonuc = 'isabet';
    const olay = this.yay('basket', {
      oyuncu: o.id, takim: sut.takim, deger: sut.deger, asist: sut.asistci,
      skor: this.skor, hucumNo: sut.hucumNo,
      sut: {
        tur: sut.tur, mesafe: sut.mesafe, kose: sut.kose, panya: sut.panya, geriAdim: sut.geriAdim,
        donus: sut.donus, ikinciSans: sut.ikinciSans, sonSaniyeler: sut.sonSaniyeler, zamanlama: sut.zamanlama,
        cemberDegdi: sut.cemberDegdi, sonSut: this.sonSutBekleniyor || this.oyunSaati === 0,
      },
    });
    this.sonBasket = olay;
    this.hucumSaatiDoldu = false;
    const bekleniyor = this.sonSutBekleniyor;
    this.sonSutBekleniyor = false;

    if (this.evre === 'uzatma') {
      this._oluTopBaslat(1.3, () => this._bitir(sut.takim, 'uzatmaSayisi'));
      return;
    }
    if (this.mod === 'son8') {
      if (sut.takim === 0 && sut.deger === 3) this._oluTopBaslat(1.3, () => this._bitir(0, 'ucluk'));
      else if (sut.takim === 0) this._oluTopBaslat(1.4, () => this._uzatmaBaslat());
      else this._oluTopBaslat(1.3, () => this._bitir(1, 'rakipSayi'));
      return;
    }
    if (bekleniyor || this.oyunSaati === 0) {
      this._oluTopBaslat(1.3, () => this._normalSureSonu('basket'));
      return;
    }
    // Sayıdan sonra karşı takım dip çizgiden hızlı başlatır
    const yeni = 1 - sut.takim;
    // PROMPT-06 tempo: basketten sonra kısa ölü top (önceden 1,0 sn); PROMPT-12: 0,55 → 0,45 sn
    this._oluTopBaslat(0.45, () => {
      const s = this.takimIsareti(yeni);
      this._hucumDegisti(yeni, 'basket');
      this._oyunaSokmaHazirla(yeni, { x: -s * 14.45, z: sinirla(this.top.z, -1.8, 1.8) || 1 });
    }, yeni);
  }

  _sahaDisi(kaybedenTakim, sonDokunan) {
    const top = this.top;
    const kazanan = 1 - kaybedenTakim;
    this.yay('sahaDisi', { takim: kaybedenTakim, oyuncu: sonDokunan ? sonDokunan.id : null });
    if (kaybedenTakim === this.hucumTakimi) {
      this.yay('topKaybi', { oyuncu: sonDokunan && sonDokunan.takim === kaybedenTakim ? sonDokunan.id : null, takim: kaybedenTakim, neden: 'sahaDisi' });
    }
    top.sut = null;
    top.pas = null;
    top.durtme = null;
    const nokta = Math.abs(top.x) > SAHA.yariBoy
      ? { x: Math.sign(top.x) * 14.45, z: sinirla(top.z, -6.5, 6.5) }
      : { x: sinirla(top.x, -12.5, 12.5), z: Math.sign(top.z || 1) * 7.95 };
    if (this.mod === 'son8' && this.evre === 'normal' && kazanan === 1) {
      this._hucumDegisti(1, 'sahaDisi');
      return;
    }
    this._oluTopBaslat(0.7, () => {
      this._hucumDegisti(kazanan, 'sahaDisi');
      if (this.durum !== 'bitti') this._oyunaSokmaHazirla(kazanan, nokta);
    }, kazanan);
  }

  _hucumSuresiIhlali() {
    const sahip = this.top.sahip;
    const takim = this.hucumTakimi;
    this.yay('hucumSuresiIhlali', { takim });
    this.yay('topKaybi', { oyuncu: sahip && sahip.takim === takim ? sahip.id : null, takim, neden: 'hucumSuresi' });
    const top = this.top;
    const nokta = { x: sinirla(top.x, -12.5, 12.5), z: Math.sign(top.z || 1) * 7.95 };
    top.sahip = null;
    top.durum = 'serbest';
    top.vx = top.vz = 0;
    top.vy = 1;
    top.sut = null;
    this._oluTopBaslat(0.7, () => {
      this._hucumDegisti(1 - takim, 'hucumSuresi');
      if (this.durum !== 'bitti') this._oyunaSokmaHazirla(1 - takim, nokta);
    }, 1 - takim);
  }

  // ---------------------------------------------------------------- hücum ve ölü top

  _hucumDegisti(yeni, neden) {
    if (this.hucumTakimi === yeni && neden !== 'basket' && neden !== 'uzatma') return;
    if (this.mod === 'son8' && this.evre === 'normal' && yeni === 1) {
      this.hucumTakimi = 1;
      this._bitir(1, neden);
      return;
    }
    this.hucumTakimi = yeni;
    this.hucumNo++;
    this.hucumRibaundu = null;
    this.sonPas = null;
    this.hucumSaatiDoldu = false;
    if (this.hucumSaati !== null || this.evre === 'uzatma') this.hucumSaati = this.hucumSuresi;
    this.ai.hucumDegisti(yeni);
    this.yay('hucumDegisti', { takim: yeni, neden });
    if (yeni === 1 && !this.otomatikPilot) {
      // Savunmada topa en yakın oyuncuna geç
      const hedef = this.top.sahip || this.top;
      const en = [...this.takimlar[0].oyuncular].sort((a, b) => mesafe(a, hedef) - mesafe(b, hedef))[0];
      this._kontrolSecZorla(en);
    }
  }

  _kontrolSecZorla(o) {
    if (this.otomatikPilot || !o) return;
    if (this.kontrolEdilen !== o) {
      this.kontrolEdilen = o;
      this.yay('kontrolDegisti', { oyuncu: o.id });
    }
  }

  /** Ölü top: sure saniye sonra sonra() çalışır. sonraki: topu alacak takım (yapay zekâ önceden konumlanır) */
  _oluTopBaslat(sure, sonra, sonraki = null) {
    this.durum = 'olu';
    this.olu = { t: 0, sure, sonra, sonraki };
    // PROMPT-08: bekleyen oyuncu değişiklikleri ilk ölü topta uygulanır
    if (this.yonetim) this._degisiklikleriUygula('oluTop');
  }

  _oluTopIlerlet(dt) {
    if (this.durum !== 'olu' || !this.olu) return;
    this.olu.t += dt;
    if (this.olu.t >= this.olu.sure) {
      const f = this.olu.sonra;
      this.olu = null;
      this.durum = 'oyun';
      f();
    }
  }

  _oyunaSokmaHazirla(takim, nokta) {
    if (this.yonetim) this._degisiklikleriUygula('oluTop');
    const adaylar = this.takimlar[takim].oyuncular;
    const oyuncu = [...adaylar].sort((a, b) => mesafe(a, nokta) - mesafe(b, nokta))[0];
    const top = this.top;
    top.sahip = null;
    top.durum = 'serbest';
    top.sut = null;
    top.pas = null;
    top.durtme = null;
    top.x = nokta.x;
    top.z = nokta.z;
    top.y = 0.5;
    top.vx = top.vy = top.vz = 0;
    for (const o of this.oyuncular) o.eylem = null;
    this.oyunaSokma = { takim, oyuncu, x: nokta.x, z: nokta.z, asama: 'yuru', t: 0 };
    this.durum = 'oyunaSokma';
    if (takim === 0) this._kontrolSecZorla(oyuncu);
    this.yay('oyunaSokma', { takim, oyuncu: oyuncu.id });
  }

  // ---------------------------------------------------------------- kadro yönetimi (PROMPT-08)

  /** Takımın sahadaki ve yedekteki oyuncu kayıtları (arayüz için; kare içinde çağrılmaz) */
  kadroDurumu(takim) {
    const sahada = this.takimlar[takim].oyuncular.map((o) => o.kayit);
    return { sahada, yedek: [...this._yedekListe[takim]], bekleyen: [...this.bekleyenDegisiklik[takim]] };
  }

  kondisyonu(id) {
    const k = this.kayitlar.get(id);
    return k ? k.kond : null;
  }

  /** Değişiklik hemen uygulanabilir mi? (maç başlamadan, ölü topta, molada) */
  _duraksamaMi() {
    return !!this.mola || this.durum === 'hazir' || this.durum === 'olu' || this.durum === 'oyunaSokma';
  }

  /**
   * Oyuncu değişikliği isteği: saha yerindeki oyuncu çıkar, yedekteki giren o yere geçer. Molada, maç
   * başlamadan ve ölü topta hemen; oyun akarken ilk ölü topta uygulanır. Aynı yere yeni istek eskisinin yerine geçer.
   * @returns {{ tamam: boolean, hemen?: boolean, neden?: string }}
   */
  degisiklikIste(takim, slot, girenId) {
    if (!this.yonetim) return { tamam: false, neden: 'Bu modda oyuncu değişikliği yok.' };
    if (this.durum === 'bitti') return { tamam: false, neden: 'Maç bitti.' };
    if (!(slot >= 0 && slot < 5)) return { tamam: false, neden: 'Geçersiz saha yeri.' };
    const k = this.kayitlar.get(girenId);
    if (!k || k.takim !== takim) return { tamam: false, neden: 'Oyuncu bu takımda değil.' };
    if (k.sahada) return { tamam: false, neden: 'Oyuncu zaten sahada.' };
    const L = this.bekleyenDegisiklik[takim];
    for (let i = L.length - 1; i >= 0; i--) {
      if (L[i].slot === slot) L.splice(i, 1);
      else if (L[i].giren === girenId) return { tamam: false, neden: 'Bu oyuncu başka bir değişiklikte bekliyor.' };
    }
    const cikan = this.takimlar[takim].oyuncular[slot].id;
    L.push({ slot, giren: girenId, cikan });
    this.yay('degisiklikIstendi', { takim, slot, giren: girenId, cikan });
    const hemen = this._duraksamaMi();
    if (hemen) this._degisiklikleriUygula(this.mola ? 'mola' : 'duraksama', takim);
    return { tamam: true, hemen };
  }

  /** Bekleyen değişikliği iptal eder (slot verilmezse takımın bütün bekleyenleri) */
  degisiklikIptal(takim, slot = null) {
    const L = this.bekleyenDegisiklik[takim];
    let n = 0;
    for (let i = L.length - 1; i >= 0; i--) {
      if (slot === null || L[i].slot === slot) {
        const d = L.splice(i, 1)[0];
        n++;
        this.yay('degisiklikIptal', { takim, slot: d.slot, giren: d.giren, cikan: d.cikan });
      }
    }
    return n;
  }

  _degisiklikleriUygula(gerekce, yalniz = null) {
    for (let t = 0; t < 2; t++) {
      if (yalniz !== null && t !== yalniz) continue;
      const L = this.bekleyenDegisiklik[t];
      if (!L.length) continue;
      const liste = L.splice(0, L.length);
      for (const d of liste) {
        const o = this.takimlar[t].oyuncular[d.slot];
        const k = this.kayitlar.get(d.giren);
        // İstekten sonra durum değiştiyse (giren başka yoldan sahaya girdi) atlanır
        if (!o || !k || k.sahada || o.id !== d.cikan) continue;
        this._oyuncuyuDegistir(o, d.giren, gerekce);
      }
    }
  }

  /**
   * Saha yerindeki oyuncu nesnesine yeni oyuncunun verisi bağlanır. Nesne (ve 3B model yuvası, konum, top
   * sahipliği, kontrol, eşleşme ve pas listesi bağları) aynı kalır; kimlik, nitelikler, gövde ve kondisyon kaydı
   * değişir. Çıkan oyuncunun istatistiği olaylarda kimliğiyle durur; yedekte dinlenir ve yeniden girebilir.
   */
  _oyuncuyuDegistir(o, girenId, gerekce) {
    const veri = this.yonetim.kayit(girenId, o.sira);
    if (!veri) return false;
    const cikan = o.id;
    o.kayit.sahada = false;
    o.id = veri.id;
    o.veri = veri;
    o.nit = veri.nitelik;
    o.ozel = veri.yetenek?.ozel ?? null;
    o.poz = veri.poz;
    o.govde = veri.govde || GOVDE[veri.poz];
    this._nitelikleriKur(o);
    o.kayit = this.kayitlar.get(girenId);
    o.kayit.sahada = true;
    o.kayit.uyarildi = false;
    o.calmaBekleme = o.calmaCeza = o.caprazT = o.caprazBekleme = 0;
    this._yorgunlukGuncelle(o);
    this.ai.oyuncuDegisti(o);
    this._yedekleriYenile();
    this.degisiklikSayisi[o.takim]++;
    this.yay('degisiklik', { takim: o.takim, slot: o.sira, giren: girenId, cikan, gerekce });
    return true;
  }

  /**
   * Mola isteği. Uygun anda (kendi top sahipliği, ölü top) hemen alınır; değilse ilk uygun anda.
   * @returns {{ tamam: boolean, hemen?: boolean, neden?: string }}
   */
  molaIste(takim) {
    if (!this.yonetim) return { tamam: false, neden: 'Bu modda mola yok.' };
    if (this.durum === 'bitti') return { tamam: false, neden: 'Maç bitti.' };
    if (this.durum === 'hazir') return { tamam: false, neden: 'Maç henüz başlamadı.' };
    if (this.mola) return { tamam: false, neden: 'Mola sürüyor.' };
    if (this.molaHakki[takim] <= 0) return { tamam: false, neden: 'Mola hakkı kalmadı.' };
    if (this._molaUygunMu(takim)) {
      this._molaBaslat(takim);
      return { tamam: true, hemen: true };
    }
    if (!this.molaBekleyen[takim]) {
      this.molaBekleyen[takim] = true;
      this.yay('molaIstendi', { takim });
    }
    return { tamam: true, hemen: false };
  }

  molaIptal(takim) {
    if (!this.molaBekleyen[takim]) return false;
    this.molaBekleyen[takim] = false;
    this.yay('molaIptal', { takim });
    return true;
  }

  _molaUygunMu(takim) {
    if (this.durum === 'olu' || this.durum === 'oyunaSokma') return true;
    if (this.durum !== 'oyun') return false;
    const s = this.top.sahip;
    return this.top.durum === 'el' && !!s && s.takim === takim && !s.inbound && !(s.eylem && s.eylem.tur === 'sut') && !s.ziplama;
  }

  _bekleyenMolaKontrol() {
    for (let t = 0; t < 2; t++) {
      if (!this.molaBekleyen[t] || this.mola) continue;
      if (this.molaHakki[t] <= 0) {
        this.molaBekleyen[t] = false;
        continue;
      }
      if (this._molaUygunMu(t)) this._molaBaslat(t);
    }
  }

  _molaBaslat(takim) {
    this.molaHakki[takim]--;
    this.molaBekleyen[takim] = false;
    const canli = this.durum === 'oyun';
    const top = this.top;
    // Akan oyunda alınan mola: aynı takım topu kenar çizgiden (topun hizasından) oyuna sokar
    const nokta = canli ? { x: sinirla(top.x, -12.5, 12.5), z: Math.sign(top.z || 1) * 7.95 } : null;
    // Kullanıcının molası menüde geçer (oyun duraklatılmıştır); sahadaki kısa duraksama yalnız geçiştir
    const kullanici = takim === 0 && !this.otomatikPilot;
    this.mola = { takim, t: 0, sure: kullanici ? 0.6 : 2.4, canli, nokta };
    // Sınırlı toparlanma molada bir kez uygulanır (menüyü açıp kapamak yeniden vermez)
    const M = molaToparlanmasi(this.macSuresi);
    for (const k of this.kayitlar.values()) k.kond = Math.min(100, k.kond + M);
    for (const o of this.oyuncular) {
      o.eylem = o.eylem && o.eylem.tur === 'sut' ? o.eylem : null;
      o.perde = false;
      this._yorgunlukGuncelle(o);
    }
    this._degisiklikleriUygula('mola');
    this.yay('mola', { takim, kalan: this.molaHakki[takim], toparlanma: M });
  }

  /** Molada kullanıcı "devam" deyince (ya da yapay zekâ molası bitince) oyun kısa bir geçişle sürer */
  molayiBitir() {
    if (this.mola) this.mola.t = Math.max(this.mola.t, this.mola.sure - 0.3);
  }

  _molaIlerlet(dt) {
    const m = this.mola;
    m.t += dt;
    this._oyunculariHareketEttir(dt, true);
    this._topuElde(0);
    if (this.top.durum !== 'el') this._topuIlerlet(dt);
    if (m.t < m.sure) return;
    this.mola = null;
    this.yay('molaBitti', { takim: m.takim });
    if (m.canli && this.durum === 'oyun') {
      this._oyunaSokmaHazirla(m.takim, m.nokta);
    }
  }

  /**
   * Taktik değişikliği (hücum ve/veya savunma). Oyuncular yeni yerlerine koşarak geçer (ışınlama yok).
   * @returns {boolean} değişti mi
   */
  taktikSec(takim, { hucum, savunma } = {}) {
    if (!this.yonetim) return false;
    const t = this.taktik[takim];
    let degisti = false;
    if (hucum && HUCUM_TAKTIKLERI.includes(hucum) && t.hucum !== hucum) {
      t.hucum = hucum;
      degisti = true;
    }
    if (savunma && SAVUNMA_TAKTIKLERI.includes(savunma) && t.savunma !== savunma) {
      t.savunma = savunma;
      degisti = true;
    }
    if (degisti) {
      this.ai.taktikDegisti(takim);
      this.yay('taktikDegisti', { takim, hucum: t.hucum, savunma: t.savunma });
    }
    return degisti;
  }

  /**
   * Kondisyon (her adım; nesne üretmez). Saat akarken ve ölü topta sahadakiler etkinliğe göre yorulur,
   * yedektekiler dinlenir. Maç başlamadan, molada ve maç bitince değişmez; oyun duraklatılınca adım atılmaz.
   */
  _kondisyonIlerlet(dt) {
    if (this.durum === 'hazir') return;
    const K = this._tuketimK * dt;
    const sahip = this.top.sahip;
    const L = this.oyuncular;
    for (let i = 0; i < L.length; i++) {
      const o = L[i];
      const k = o.kayit;
      const hiz = Math.hypot(o.vx, o.vz);
      const savunmada = this.hucumTakimi !== o.takim;
      let baski = false;
      if (savunmada && sahip && sahip.takim !== o.takim) {
        const dx = sahip.x - o.x;
        const dz = sahip.z - o.z;
        baski = dx * dx + dz * dz < 2.9;
      }
      let kat = o.dayanim;
      const tk = this.taktik[o.takim];
      if (!savunmada && tk.hucum === 'hizli') kat *= 1.15;
      if (savunmada) {
        if (tk.savunma === 'baski') kat *= 1.3;
        else if (tk.savunma === 'alan23' || tk.savunma === 'alan32') kat *= 0.92;
      }
      const e = etkinlik(hiz / o.maksHiz0, o.kosuyor, baski, sahip === o && hiz > 0.6);
      k.kond -= e * K * kat;
      if (k.kond < 0) k.kond = 0;
    }
    for (let t = 0; t < 2; t++) {
      const Y = this._yedekListe[t];
      for (let i = 0; i < Y.length; i++) {
        const k = Y[i];
        if (k.kond >= 100) continue;
        k.kond += this._toparlanmaTemel * (1 + 0.5 * Math.max(0, (70 - k.kond) / 70)) * dt;
        if (k.kond > 100) k.kond = 100;
      }
    }
    // Etkiler 0,25 sn'de bir güncellenir (kademeli; kare başına hesap gerekmez)
    this._yorgunlukT -= dt;
    if (this._yorgunlukT <= 0) {
      this._yorgunlukT = 0.25;
      for (let i = 0; i < L.length; i++) {
        const o = L[i];
        this._yorgunlukGuncelle(o);
        const k = o.kayit;
        // Çok yorulan oyuncu için tek seferlik, rahatsız etmeyen değişiklik önerisi (kullanıcı takımı)
        if (o.takim === 0 && !k.uyarildi && k.kond < 30) {
          k.uyarildi = true;
          this.yay('kondisyonUyari', { takim: 0, oyuncu: o.id, slot: o.sira, kondisyon: Math.round(k.kond) });
        } else if (k.uyarildi && k.kond > 55) k.uyarildi = false;
      }
    }
  }

  _yorgunlukGuncelle(o) {
    if (!this.yonetim) return;
    const f = yorgunluk(o.kayit.kond);
    o.yorgunluk = f;
    o.maksHiz = o.maksHiz0 * (1 - YORGUNLUK_ETKISI.hiz * f);
    o.deparKat = 1 - YORGUNLUK_ETKISI.depar * f;
    o.ivmeKat = o.ivmeKat0 * (1 - YORGUNLUK_ETKISI.ivme * f);
  }

  // ---------------------------------------------------------------- saatler ve sonuç

  _saatleriIlerlet(dt) {
    if (this.durum !== 'oyun') return;
    this.oyunZamani += dt;
    if (this.oyunSaati !== null && this.oyunSaati > 0) {
      this.oyunSaati = Math.max(0, this.oyunSaati - dt);
      if (this.oyunSaati === 0) {
        this.yay('sureBitti', {});
        this._sureBitti();
        if (this.durum !== 'oyun') return;
      }
    }
    const sut = this.top.sut;
    if (this.hucumSaati !== null && this.hucumSaati > 0) {
      const once = this.hucumSaati;
      this.hucumSaati = Math.max(0, this.hucumSaati - dt);
      if (this.hucumSaati < 3 && Math.ceil(once) !== Math.ceil(this.hucumSaati) && this.hucumSaati > 0) {
        this.yay('hucumSaatiBip', { kalan: Math.ceil(this.hucumSaati) });
      }
      if (this.hucumSaati === 0 && !(this.oyunSaati === 0)) {
        if (this.top.durum === 'sut' && sut && !sut.cozuldu && !sut.sayildi) {
          if (!sut.cemberDegdi) this.hucumSaatiDoldu = true;
        } else if (!(sut && sut.cemberDegdi)) {
          this.yay('hucumSaatiKornasi', {});
          this._hucumSuresiIhlali();
        }
      }
    }
  }

  _sureBitti() {
    const top = this.top;
    const sut = top.sut;
    if (top.durum === 'sut' && sut && !sut.cozuldu && !sut.sayildi && sut.birakmaOyunSaati > 0) {
      // Süre bitmeden elden çıkan top: sonucu beklenir
      this.sonSutBekleniyor = true;
      this.yay('sonSutHavada', { oyuncu: sut.atan.id });
      return;
    }
    this._normalSureSonu('sure');
  }

  _normalSureSonu(neden) {
    if (this.durum === 'bitti') return;
    if (this.mod === 'son8' && this.evre === 'normal') {
      this._bitir(1, neden === 'iska' ? 'sonSutIska' : 'sureBitti');
      return;
    }
    const [a, b] = this.skor;
    if (a === b) this._oluTopBaslat(1.0, () => this._uzatmaBaslat());
    else this._bitir(a > b ? 0 : 1, 'sure');
  }

  _uzatmaBaslat() {
    this.evre = 'uzatma';
    this.oyunSaati = null;
    this.hucumSaati = this.hucumSuresi;
    this.sonSutBekleniyor = false;
    const ilkTop = this.sonBasket ? 1 - this.sonBasket.takim : 0;
    this.yay('uzatma', { takim: ilkTop });
    const s = this.takimIsareti(ilkTop);
    this.hucumTakimi = 1 - ilkTop;
    this._hucumDegisti(ilkTop, 'uzatma');
    this._oyunaSokmaHazirla(ilkTop, { x: -s * 14.45, z: 1.2 });
  }

  _bitir(kazanan, neden) {
    if (this.durum === 'bitti') return;
    this.durum = 'bitti';
    this.oyunaSokma = null;
    for (const o of this.oyuncular) {
      o.hedefVar = true;
      o.hedefX = o.x;
      o.hedefZ = o.z;
      o.inbound = false;
      o.perde = false;
    }
    const kazananlar = this.takimlar[kazanan].oyuncular;
    for (const o of kazananlar) o.kutlama = 2.5;
    this.sonuc = { kazanan, neden, skor: this.skor, mod: this.mod, evre: this.evre, cumle: this._sonucCumlesi(kazanan, neden) };
    this.yay('macSonu', { kazanan, neden, skor: this.skor, cumle: this.sonuc.cumle });
  }

  _sonucCumlesi(kazanan, neden) {
    const [a, b] = this.skor;
    const skor = `${a}–${b}`;
    const sb = this.sonBasket;
    const ad = (id) => this.oyuncuKaynagi(id)?.ad || 'Bir oyuncu';
    const ilgi = (id) => this.oyuncuKaynagi(id)?.ilgi || 'Takımın';
    const son = [...this.olaylar].reverse();
    if (this.mod === 'son8' && this.evre === 'normal') {
      if (kazanan === 0) return `${ilgi(sb.oyuncu)} üçlüğü ${skor} ile galibiyeti getirdi.`;
      const kayip = son.find((o) => o.tur === 'topKaybi');
      const ribaund = son.find((o) => o.tur === 'ribaund' && o.cesit === 'savunma');
      // Blok yalnızca son kaçan şut bloklandıysa anlatılır
      const sonIska = son.find((o) => o.tur === 'iska');
      const blok = sonIska && sonIska.bloklandi ? son.find((o) => o.tur === 'blok') : null;
      switch (neden) {
        case 'pasKesme': return `${ad(kayip?.calan)} pası kesti; son hücum ${skor} ile bitti.`;
        case 'serbest':
        case 'durtme': return kayip?.calan ? `${ad(kayip.calan)} topu çaldı; son hücum ${skor} ile bitti.` : `Top rakipte kaldı; son hücum ${skor} ile bitti.`;
        case 'ribaund': return blok
          ? `${ad(blok.oyuncu)} son şutu blokladı, top rakipte kaldı; skor ${skor}.`
          : `Son şut kaçtı ve ribaundu ${ad(ribaund?.oyuncu)} aldı; skor ${skor}.`;
        case 'sahaDisi': return `Top saha dışına çıktı ve rakibe geçti; skor ${skor}.`;
        case 'sonSutIska': return `Süre bitmeden bırakılan son şut çemberden döndü; skor ${skor}.`;
        case 'sureBitti': return son.some((o) => o.tur === 'sutGirisimi')
          ? `Hücum ribaundu alındı ama süre ikinci şuttan önce bitti; skor ${skor}.`
          : `Süre şut atılmadan bitti; skor ${skor}.`;
        default: return `Top rakibe geçti; son hücum ${skor} ile bitti.`;
      }
    }
    if (this.evre === 'uzatma' && neden === 'uzatmaSayisi') {
      return kazanan === 0
        ? `${ad(sb.oyuncu)} uzatmadaki ilk sayıyı attı; ${skor} ile kazandın.`
        : `Uzatmadaki ilk sayıyı ${ad(sb.oyuncu)} attı; rakip ${skor} ile kazandı.`;
    }
    const fark = Math.abs(a - b);
    return kazanan === 0
      ? `${skor} kazandın; fark ${fark} sayı.`
      : `Rakip ${skor} kazandı; fark ${fark} sayı.`;
  }
}
