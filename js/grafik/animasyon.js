// İskelet tabanlı, oyun durumuna bağlı ortak animasyonlar (kişiye özel hareket yoktur).
// Her kare: gövde (kalça → bel → göğüs → boyun → baş) ileri kinematikle, kollar ve bacaklar
// iki kemikli ters kinematikle çözülür; eller avuç yönüyle, ayaklar topuk-parmak yuvarlanmasıyla
// yönlendirilir. Basan ayak dünyada sabit kalır (adım döngüsü simülasyondaki yol uzunluğuna bağlı).
//
// Girdi (AnimGirdisi): { v, lvx, lvz, adim, y, sahip, tutuyor, sut, pasT, pasTur, blok, savunma,
//   savunmaSut, kutlama, pasBekle, perde, surmeFazi, baskiUzak, baskiYan, bakis, hareketAzalt }
//
// PROMPT-06 (başarım): güncelleme tek dev işlev yerine orta boy yöntemlere bölündü, kare içi
// kapanımlar (closure) kaldırıldı, sayısal alanlar hep sayıdır (null yok: pasT −1, yönler NaN).
// Böylece V8 kodu iyileştirilmiş hâlde tutar ve ara sayılar için yığında kutu üretmez.
import * as THREE from 'three';
import { KEMIK, KOL, BACAK, YAN, ikiKemik, bazDonusu, dikBilesen, elDinlenmeCercevesi } from './iskelet.js';
import { ZAMANLAMA } from '../oyun/sut.js';
import { SAHA } from '../oyun/saha.js';

const sinirla = (v, a, b) => (v < a ? a : v > b ? b : v);
const yumusak = (a, b, x) => {
  const t = sinirla((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const karistir = (a, b, t) => a + (b - a) * t;
const yaklas = (hiz, dt) => 1 - Math.exp(-hiz * dt);
const v3 = () => new THREE.Vector3();
// Kare içinde yeni vektör üretilmez: el hedefleri alanlara sayı olarak yazılır, geçiciler modül düzeyinde.
// Kritik sönümlü yayın hızı (yay() dönüşünde yazılır; modül değişkenine çift yazmak kutu üretirdi)
const _yh = new Float64Array(1);
/** Kritik sönümlü yay: kapalı biçim, her dt'de kararlı; konum ve hız sürekli (C1) */
function yay(x, hiz, hedef, w0, dt) {
  const e = Math.exp(-w0 * dt);
  const f = x - hedef;
  const c = hiz + w0 * f;
  _yh[0] = (hiz - w0 * c * dt) * e;
  return hedef + (f + c * dt) * e;
}

const YUKARI = new THREE.Vector3(0, 1, 0);
const ILERI = new THREE.Vector3(1, 0, 0);
const GERI = new THREE.Vector3(-1, 0, 0);
const ASAGI = new THREE.Vector3(0, -1, 0);
const TOP_R = SAHA.topR;
// Dış tabanın topuk ucu (boy oranı; insanGeometri ayakkabı profili −0,052 H − 0,0015 H)
const TOPUK_UCU = -0.0535;
// Parmak eklemi yerden yüksekliği (dinlenme duruşu: 0,018 H)
const PARMAK_Y = 0.018;
// Bilek bükülme sınırı (rad). Ölçülen açı parmak kemiğinden alınır; dinlenme çerçevesiyle ~2° fark vardır.
const BILEK_SINIR = 1.35;
const SADE = ['yumruk', 'arkadas', 'onay'];
const BUYUK = ['ikiKol', 'sicrama'];

const _e = new THREE.Euler(0, 0, 0, 'YZX');
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _t1 = new THREE.Vector3();
const _t2 = new THREE.Vector3();
const _t3 = new THREE.Vector3();
const _t4 = new THREE.Vector3();

/** Model uzayında dönüş: sapma (y), öne eğilme (ileri pozitif), yana yatma (x) */
function yonelim(q, sapma, egilme, yatma) {
  _e.set(yatma, sapma, -egilme, 'YZX');
  return q.setFromEuler(_e);
}

/** Ayak dönüşü: y ekseninde sapma (pozitif sağa), parmak aşağı pozitif eğim */
function ayakYonelimi(q, sapma, egim) {
  _e.set(0, -sapma, -egim, 'YZX');
  return q.setFromEuler(_e);
}

/** Şut türünün zamanlaması (sabit adlı erişim: değişken anahtarla okuma iyileştirilmiş kodu bozuyordu) */
const zamanlama = (tur) => (tur === 'turnike' ? ZAMANLAMA.turnike : tur === 'smac' ? ZAMANLAMA.smac : ZAMANLAMA.sut);
const pasTuru = (t) => (t === 'sektirme' || t === 'uzun' ? t : 'gogus');

/** Animator.durum değerleri (gözlem, inceleme ekranı ve testler için) */
export const ANIM_DURUMLARI = Object.freeze([
  'IDLE', 'READY', 'WALK', 'RUN', 'SPRINT', 'DEFENSE', 'STRAFE', 'DRIBBLE', 'CROSSOVER', 'PASS', 'CATCH',
  'SHOOT_PREPARE', 'SHOOT_RELEASE', 'FOLLOW_THROUGH', 'LAYUP', 'DUNK', 'BLOCK', 'REBOUND', 'LANDING', 'CELEBRATION',
]);

/** Boş animasyon girdisi (sayısal alanlar hep sayı: pasT −1 = pas yok, yönler NaN = yok) */
export function bosGirdi() {
  // Kesirli başlangıç yalnız alan temsili içindir (alanlar çift duyarlıklı açılır); hemen sıfırlanır
  const g = {
    v: 0.5, lvx: 0.5, lvz: 0.5, adim: 0.5, y: 0.5, yon: 0.5, sahip: false, tutuyor: false, sut: null, pasT: -1, pasTur: 'gogus',
    blok: false, savunma: false, savunmaSut: false, kutlama: false, kutlamaBuyuk: false, pasBekle: false, ribaund: false,
    perde: false, pasYon: NaN, arkadasYon: NaN, baskiUzak: 99.5, baskiYan: 0.5, baskiOn: 0.5, surmeFazi: 0.5, bakis: null,
    top: null, hareketAzalt: false, capraz: 0,
    _sut: { tur: 'sut', t: 0.5, zipladi: false, birakildi: false },
    _bakis: new THREE.Vector3(),
    _top: new THREE.Vector3(),
  };
  g.v = g.lvx = g.lvz = g.adim = g.y = g.yon = 0;
  g.baskiYan = g.baskiOn = 0;
  g.baskiUzak = 99;
  g.surmeFazi = 0;
  g._sut.t = 0;
  return g;
}

/**
 * Simülasyon oyuncusundan (mac.js) animasyon girdisi. Konum (x, z) ara değerlenmiş olandır.
 * Bakış: topu tutan potaya, diğerleri topa bakar. Hepsi modelin yerel uzayında.
 * yonA (isteğe bağlı): çizimde kullanılan ara değerlenmiş yön; verilmezse o.yon. Model kökü hangi
 * yönle döndürülüyorsa aynısı verilmeli (yerel hız, bakış ve ayak kilidi bu yönle hesaplanır).
 */
export function simGirdisi(g, o, mac, x, z, hareketAzalt, yonA) {
  const top = mac.top;
  const yon = typeof yonA === 'number' ? yonA : o.yon || 0;
  const cs = Math.cos(yon);
  const sn = Math.sin(yon);
  g.v = Math.sqrt(o.vx * o.vx + o.vz * o.vz);
  g.lvx = o.vx * cs + o.vz * sn;
  g.lvz = -o.vx * sn + o.vz * cs;
  g.adim = o.adim;
  g.y = o.y;
  const e = o.eylem;
  if (e && e.tur === 'sut') {
    const s = g._sut;
    s.tur = e.sutTuru;
    s.t = e.t;
    s.zipladi = e.zipladi;
    s.birakildi = e.birakildi;
    g.sut = s;
  } else g.sut = null;
  const sahip = top.sahip === o;
  const hucumda = mac.hucumTakimi === o.takim;
  const adam = o.bakis && o.bakis.takim !== undefined && o.bakis.takim !== o.takim ? o.bakis : null;
  g.sahip = sahip;
  if (adam) {
    const ax = adam.x - o.x;
    const az = adam.z - o.z;
    g.savunma = !hucumda && ax * ax + az * az < 2.6 * 2.6 && mac.durum === 'oyun';
  } else g.savunma = false;
  g.savunmaSut = !!(adam && adam.eylem && adam.eylem.tur === 'sut');
  const pas = !!(e && e.tur === 'pas');
  g.tutuyor = sahip && !!(o.inbound || mac.durum !== 'oyun' || (e && (e.tur === 'yakala' || (pas && e.t < 0.12))));
  g.pasT = pas ? e.t : -1;
  // Pas türü (mac.js: veren.eylem.pasTur ya da top.pas.tur); yoksa göğüs pası
  g.pasTur = pasTuru(pas && e.pasTur ? e.pasTur : top.pas && top.pas.veren === o ? top.pas.tur : 'gogus');
  g.blok = !!(e && e.tur === 'blok');
  g.kutlama = o.kutlama > 0 && o.y <= 0.02;
  // Maçı bitiren basketteki uzun kutlama (mac.js: kazananlar 2,5 sn)
  g.kutlamaBuyuk = o.kutlama > 1.6;
  g.pasBekle = !!(top.durum === 'pas' && top.pas && top.pas.alan === o);
  g.perde = o.perde === true;
  g.surmeFazi = o.surmeFazi || 0;
  // PROMPT-08: C ile istenen çapraz (sayaç; her artışta bir çapraz)
  g.capraz = o.caprazNo || 0;
  g.hareketAzalt = !!hareketAzalt;
  g.yon = yon;
  // Topun yerel konumu (yakalama ve ribaund için)
  const tdx = top.x - x;
  const tdz = top.z - z;
  const topY = top.y === undefined ? 1 : top.y;
  g.top = g._top.set(tdx * cs + tdz * sn, topY - o.y, -tdx * sn + tdz * cs);
  // Ribaund hazırlığı: top boşta ya da iskalanmış şut olarak inerken yakında ve yukarıda.
  // Simülasyonda ribaund sıçraması yoktur; animasyon da sıçrama göstermez (eller yukarı, topa bakış).
  const yatayTop = Math.sqrt(tdx * tdx + tdz * tdz);
  g.ribaund = !sahip && !e && (top.durum === 'serbest' || (top.durum === 'sut' && (top.vy || 0) < 0))
    && topY > 1.7 && yatayTop < 2.6;
  // Pas yönü (yerel açı): pas atılırken gövde hedefe döner
  g.pasYon = NaN;
  if (pas && top.pas && top.pas.veren === o && top.pas.hedef) {
    const hx = top.pas.hedef.x - x;
    const hz = top.pas.hedef.z - z;
    g.pasYon = Math.atan2(-hx * sn + hz * cs, hx * cs + hz * sn);
  }
  // Kutlamada en yakın takım arkadaşının yerel yönü (ona dönüp el çakmaya uzanır)
  g.arkadasYon = NaN;
  const oyuncular = mac.oyuncular;
  if (o.kutlama > 0 && oyuncular) {
    let enIyi = 1e9;
    for (let i = 0; i < oyuncular.length; i++) {
      const a = oyuncular[i];
      if (a === o || a.takim !== o.takim) continue;
      const ax = a.x - o.x;
      const az = a.z - o.z;
      const d = ax * ax + az * az;
      if (d < enIyi) {
        enIyi = d;
        g.arkadasYon = Math.atan2(-ax * sn + az * cs, ax * cs + az * sn);
      }
    }
  }
  // Baskı (PROMPT-06): top sürene en yakın savunmacının uzaklığı ve yerel yönü (birim; z + sağ)
  g.baskiUzak = 99;
  g.baskiYan = 0;
  g.baskiOn = 0;
  if (sahip && typeof mac.rakipleri === 'function') {
    const r = mac.rakipleri(o);
    if (r) {
      for (let i = 0; i < r.length; i++) {
        const a = r[i];
        const ax = a.x - x;
        const az = a.z - z;
        const d = Math.sqrt(ax * ax + az * az);
        if (d < g.baskiUzak) {
          g.baskiUzak = d;
          if (d > 1e-3) {
            g.baskiOn = (ax * cs + az * sn) / d;
            g.baskiYan = (-ax * sn + az * cs) / d;
          }
        }
      }
    }
  }
  let bx = top.x;
  let by = sinirla(topY, 0.3, 4);
  let bz = top.z;
  if (sahip && mac.pota) {
    const p = mac.pota(o.takim);
    bx = p.x;
    by = p.y;
    bz = p.z;
  }
  const dx = bx - x;
  const dz = bz - z;
  g.bakis = g._bakis.set(dx * cs + dz * sn, by - o.y, -dx * sn + dz * cs);
  return g;
}

/** Girdideki pas zamanı geçerli mi (dış çağıranlar null da verebilir) */
const pasVarMi = (t) => typeof t === 'number' && t >= 0;
/** Girdideki yön geçerli mi (null ya da NaN: yok) */
const yonVarMi = (a) => typeof a === 'number' && a === a;

export class Animator {
  static sayac = 0;

  /**
   * @param {import('./iskelet.js').Iskelet} iskelet
   * @param {string} [kimlik] Sporcu kimliği: kutlama ve bekleme çeşitliliği buna göre dağılır
   */
  constructor(iskelet, kimlik = '') {
    this.isk = iskelet;
    const O = iskelet.O;
    this.O = O;
    let tohum = 0;
    for (let i = 0; i < kimlik.length; i++) tohum = (tohum * 31 + kimlik.charCodeAt(i)) % 9973;
    this.tohum = tohum;
    // Başlangıç zamanı kimlikten (PROMPT-05): sporcular birbirinden farklı nefes alır ama aynı
    // sporcu her çalıştırmada aynı davranır
    this.t = ((tohum * 7919) % 10007) / 1000 + 1e-6;
    /** Son karede seçilen animasyon durumu (ANIM_DURUMLARI) */
    this.durum = 'IDLE';
    this.kutlamaTur = 'yumruk';
    /** Yalnızca inceleme ekranı: kutlama türünü sabitler (maçta null) */
    this.kutlamaZorla = null;
    this.kutlamaT = 0.5;
    this.kutlamaSayac = tohum % 5;
    this.oncekiKutlama = false;
    /** Top süren el: 1 sağ, 0 sol; çapraz geçişte değişir */
    this.surmeEl = 1;
    this.surmeZ = 0.25;
    this.caprazIstek = false;
    this._caprazNo = 0;
    this.caprazK = 0.5;
    // Çapraz (PROMPT-06): top elden çıktıktan sonra bir sekme boyunca karşı yana geçer;
    // yere değme (faz 0,5) ortada, karşı el topu faz 1'de alır
    this.caprazAktif = false;
    this.caprazZ0 = 0.5;
    this.caprazZ1 = 0.5;
    this.oncekiFaz = 0.5;
    this.parmakK = new Float64Array([0.15, 0.15]);
    this._parmakH = new Float64Array([0.25, 0.25]);
    this._serbest = [true, true];
    this._dokun = [false, false];
    this._giris = new Float64Array(2);
    this.pasDonus = 0.5;
    this.arkDonus = 0.5;
    this.hop = 0.5;
    this.oncekiYon = 0.5;
    this.yonVar = false;
    this.donusHizi = 0.5;
    this.kalcaGecik = 0.5;
    this.donusYatma = 0.5;
    this.baskiK = 0.5;
    this.perdeK = 0.5;
    this.atisEl = 1;
    this.oncekiSut = false;
    this.havaTur = '';
    this.elMod = 0;
    // Durum (gözlem): bekleme kişiliği: 0 dik (ağırlık aktarır), 1 öne eğik, 2 tek bacağa yüklenmiş, 3 hazır.
    // Kimliğe göre dağılır (on sporcuda dört duruşun hepsi var). Nefes hızı da farklıdır.
    const sira = kimlik ? tohum : Animator.sayac++;
    this.durus = sira % 4;
    this.nefesHiz = 1.35 + ((sira * 0.37) % 1) * 0.75 + 1e-6;
    this.agirlikHiz = 0.36 + ((sira * 0.61 + 0.13) % 1) * 0.22 + 1e-6;
    this.bosK = 0.5;
    this.cokme = 0.02 * O.H;
    this.cokmeH = 0.5;
    this.egim = 0.05;
    this.egimH = 0.5;
    this.inis = 0.5;
    this.oncekiY = 0.5;
    this.havadaK = 0.5;
    this.havadaH = 0.5;
    this.savunmaK = 0.5;
    this.kosuK = 0.5;
    this.bakisSapma = 0.5;
    this.bakisEgim = 0.5;
    this.oncekiHiz = 0.5;
    this.ivme = 0.5;
    this.topYerel = new THREE.Vector3(0.3, 1, 0.25);
    this.topVar = false;
    this.elDinlenme = [0, 1].map((i) => elDinlenmeCercevesi(iskelet.kolYon[i], i));
    // Parmak bükme eksenleri (dinlenme çerçevesinde): parmaklar F×N çevresinde avuca, başparmak F çevresinde
    this.parmakEksen = this.elDinlenme.map((c) => new THREE.Vector3().crossVectors(c.F, c.N).normalize());
    this.basParmakEksen = this.elDinlenme.map((c) => c.F.clone());
    this.bilek = [0, 1].map((i) => iskelet.dinlenme[KOL[i].el].clone());
    this.elF = [0, 1].map((i) => this.elDinlenme[i].F.clone());
    this.elN = [0, 1].map((i) => this.elDinlenme[i].N.clone());
    this.ayak = [0, 1].map((i) => iskelet.dinlenme[BACAK[i].ayak].clone());
    this.ilk = true;
    // Kare içi paylaşılan değerler (yöntemler arası; hepsi sayı)
    this._dt = 0.5;
    this._sakin = 0.5;
    this._w = 0.5;
    this._kosu = 0.5;
    this._yonX = 0.5;
    this._yonZ = 0.5;
    this._havada = false;
    this._sv = 0.5;
    this._dy = 0.5;
    this._donus = 0.5;
    this._depar = 0.5;
    this._fren = 0.5;
    this._kesme = 0.5;
    this._kutlamaK = 0.5;
    this._kosuKutlama = 0.5;
    this._pasVar = false;
    this._pasTur = 'gogus';
    this._salinim = 0.5;
    this._bob = 0.5;
    this._nefes = 0.5;
    this._zeminY = 0.5;
    this._kolBoy = O.pazu + O.onkol;
    this._belY = 0.5;
    this._gogusY = 0.5;
    this._surer = false;
    this._topHVar = false;
    this._topH = v3();
    // Geçici
    this._dirsek = v3();
    this._bilekC = v3();
    this._diz = v3();
    this._bilekB = v3();
    this._hedefBilek = [v3(), v3()];
    this._hedefS = [v3(), v3()];
    this._hedefF = [v3(), v3()];
    this._hedefN = [v3(), v3()];
    this._elYon = [false, false];
    this._ayakH = [v3(), v3()];
    this._ayakE = new Float64Array(2);
    this._ayakS = new Float64Array(2);
    this._omuz = [v3(), v3()];
    this.adimFaz = 0.5;
    this.adimBoyK = 0.5;
    this._kilit = [0, 1].map(() => ({
      var: false, x: 0.5, z: 0.5, hx: 0.5, hz: 0.5, sonX: 0.5, sonZ: 0.5, px: 0.5, pz: 0.5, birak: false,
    }));
    for (const kl of this._kilit) kl.x = kl.z = kl.hx = kl.hz = kl.sonX = kl.sonZ = kl.px = kl.pz = 0;
    // Bilek hedefe yay ile (kritik sönümlü) gider; hız korunur, poz geçişinde kol sıçramaz
    this._bilekHiz = [v3(), v3()];
    // Dirsek kutbu kareler arası yumuşatılır (blokta dirsek bir karede ters dönüyordu)
    this._kolKutup = [v3(), v3()];
    // Kesirli başlangıçlar yalnız alan temsili içindi; gerçek başlangıç değerleri
    this.kutlamaT = this.caprazK = this.caprazZ0 = this.caprazZ1 = this.oncekiFaz = 0;
    this.pasDonus = this.arkDonus = this.hop = this.oncekiYon = this.donusHizi = this.kalcaGecik = 0;
    this.donusYatma = this.baskiK = this.perdeK = this.bosK = this.cokmeH = this.egimH = this.inis = 0;
    this.oncekiY = this.havadaK = this.havadaH = this.savunmaK = this.kosuK = this.bakisSapma = this.bakisEgim = 0;
    this.oncekiHiz = this.ivme = this.adimFaz = 0;
  }

  /**
   * @param {number} dt
   * @param {object} g AnimGirdisi
   */
  guncelle(dt, g) {
    this._dt = dt;
    this.t += dt;
    this._sakin = g.hareketAzalt ? 0 : 1;
    this._durumHesapla(g);
    this._govde(g);
    this._adimlar(g);
    this._havaBacak(g);
    this._omurga(g);
    this._eller(g);
    this._bilekler(g);
    for (let i = 0; i < 2; i++) this._kol(i, g);
    for (let i = 0; i < 2; i++) this._bacak(i);
    this.ilk = false;
    this.isk.uygula();
  }

  // ------------------------------------------------ durum
  _durumHesapla(g) {
    const dt = this._dt;
    const sakin = this._sakin;
    const v = g.v;
    const w = sinirla(v / 1.1, 0, 1);
    this._w = w;
    // PROMPT-12: koşu hızları %10 arttığı için koşu ve depar eşikleri de %10 büyüdü (2,8/2,2 → 3,1/2,4; 5/1,2 → 5,5/1,3)
    const kosuHedef = sinirla((v - 3.1) / 2.4, 0, 1);
    this.kosuK += (kosuHedef - this.kosuK) * yaklas(6, dt);
    this._kosu = this.kosuK;
    this._yonX = v > 0.05 ? g.lvx / v : 1;
    this._yonZ = v > 0.05 ? g.lvz / v : 0;
    if (dt > 0) {
      this.ivme += ((v - this.oncekiHiz) / Math.max(dt, 1e-3) - this.ivme) * yaklas(5, dt);
      this.oncekiHiz = v;
    }
    const sut = g.sut;
    const havada = g.y > 0.02;
    this._havada = havada;
    // İniş: önceki karede havadaydı ve yeterince uzun havada kaldı (son hava karesi alçak olsa da)
    if (this.oncekiY > 0.02 && !havada && this.havadaK > 0.3) this.inis = 0.24;
    this.oncekiY = g.y;
    if (this.inis > 0) this.inis = Math.max(0, this.inis - dt);
    // Havada ağırlığı kritik sönümlü yayla değişir: kalkışta ve inişte hız sıçramaz (PROMPT-06:
    // birinci derece süzgeç inişte ayakları bir karede hızlandırıyordu)
    if (this.ilk) {
      this.havadaK = havada ? 1 : 0;
      this.havadaH = 0;
    } else {
      this.havadaK = yay(this.havadaK, this.havadaH, havada ? 1 : 0, havada ? 24 : 19, dt);
      this.havadaH = _yh[0];
      if (this.havadaK < 0) { this.havadaK = 0; this.havadaH = 0; }
      if (this.havadaK > 1) { this.havadaK = 1; this.havadaH = 0; }
    }
    const savunma = g.savunma && !havada;
    this.savunmaK += ((savunma ? 1 : 0) - this.savunmaK) * yaklas(7, dt);
    this._sv = this.savunmaK;
    this._zeminY = -g.y;
    // Dönüş hızı (rad/sn): baş ve omuzlar dönüşe önden katılır, kalça geriden izler
    if (!this.yonVar || this.ilk) {
      this.oncekiYon = g.yon;
      this.yonVar = true;
    }
    let dy = g.yon - this.oncekiYon;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.oncekiYon = g.yon;
    this._dy = dy;
    this.donusHizi += (sinirla(dy / Math.max(dt, 1e-3), -8, 8) - this.donusHizi) * yaklas(10, dt);
    this._donus = sinirla(this.donusHizi, -6, 6) * sakin;
    // Kalça dönüşü geriden izler (PROMPT-06): baş ve omuzlar önde, kalça arkada, ayaklar kilitte
    this.kalcaGecik = sinirla(this.kalcaGecik + dy * sakin, -0.5, 0.5);
    this.kalcaGecik *= 1 - yaklas(7, dt);
    // Dönüşe yatma: merkezcil ivme (v·ω) yönünde gövde içe eğilir
    const yatHedef = sinirla((v * this.donusHizi) / 9.81, -0.7, 0.7) * 0.42 * sakin * (1 - 0.5 * this._sv);
    this.donusYatma += (yatHedef - this.donusYatma) * yaklas(8, dt);
    // Keskin kesme (yön değişimi şiddeti): basan ayağa yüklenme, dizler kırılır
    this._kesme = sinirla((Math.abs(this.donusHizi) * v) / 14, 0, 1) * sakin;
    // Depar: koşudan daha belirgin öne eğilme ve uzun adım
    this._depar = sinirla((v - 5.5) / 1.3, 0, 1);
    // Ani duruş: yavaşlarken dizler kırılır, ağırlık merkezi iner
    this._fren = sinirla(-this.ivme / 14, 0, 1) * w;

    // Kutlama türü: basketin başında bir kez seçilir. Normal basket kısa ve sade, maçı bitiren
    // basket daha belirgin. Hareket azaltılınca yalnızca küçük baş onayı.
    if (g.kutlama && !this.oncekiKutlama) {
      this.kutlamaSayac++;
      this.kutlamaTur = g.hareketAzalt ? 'onay'
        : this.kutlamaZorla ? this.kutlamaZorla
        : g.kutlamaBuyuk ? BUYUK[(this.tohum + this.kutlamaSayac) % 2] : SADE[(this.tohum + this.kutlamaSayac) % 3];
      this.kutlamaT = 0;
    }
    this.oncekiKutlama = g.kutlama;
    if (g.kutlama) this.kutlamaT += dt;
    // Kutlama koşarken söner: oyuncu durmaz, savunmaya dönüşü engellemez
    const hareket = sinirla((v - 1.2) / 1.6, 0, 1);
    this._kutlamaK = g.kutlama ? (1 - hareket) * yumusak(0, 0.12, this.kutlamaT) : 0;
    // Koşarken sıradan basket: yalnız hafif yumruk (geri koşarken bir kez), 1,3 sn'de söner
    this._kosuKutlama = g.kutlama && !g.kutlamaBuyuk && !g.hareketAzalt
      ? hareket * yumusak(0, 0.12, this.kutlamaT) * (1 - yumusak(0.9, 1.3, this.kutlamaT)) : 0;
    this._pasVar = pasVarMi(g.pasT);
    this._pasTur = pasTuru(g.pasTur);
    // Baskı altında sürme (en yakın savunmacı ~2,4 m'den yakın) ve perde duruşu
    const baskiH = g.sahip && !sut && typeof g.baskiUzak === 'number' ? yumusak(2.4, 0.9, g.baskiUzak) : 0;
    this.baskiK += (baskiH - this.baskiK) * yaklas(6, dt);
    const perdeH = g.perde === true && !g.sahip && !havada ? 1 : 0;
    this.perdeK += (perdeH - this.perdeK) * yaklas(6, dt);
    // Atış eli şutun başında bir kez seçilir. Turnikede savunmacıdan uzak el; savunmacı yoksa
    // potanın tarafına göre dış el (pota solda ise sağ el)
    if (sut && !this.oncekiSut) {
      let el = 1;
      if (sut.tur === 'turnike') {
        const yan = typeof g.baskiYan === 'number' ? g.baskiYan : 0;
        if (this.baskiK > 0.4 && Math.abs(yan) > 0.25) el = yan > 0 ? 0 : 1;
        else if (g.bakis && Math.abs(g.bakis.z) > 0.35) el = g.bakis.z < 0 ? 1 : 0;
      }
      this.atisEl = el;
    }
    this.oncekiSut = !!sut;

    // Animasyon durumu (gözlem ve test için; pozlar aşağıda yumuşak geçişlerle karışır)
    const sv = this._sv;
    this.durum = havada
      ? (sut ? (sut.tur === 'smac' ? 'DUNK' : sut.tur === 'turnike' ? 'LAYUP' : sut.birakildi ? 'FOLLOW_THROUGH' : 'SHOOT_RELEASE') : g.blok ? 'BLOCK' : 'REBOUND')
      : sut ? (sut.birakildi ? 'FOLLOW_THROUGH' : 'SHOOT_PREPARE')
        : this.inis > 0 ? 'LANDING'
          : g.kutlama && this._kutlamaK > 0.3 ? 'CELEBRATION'
            : this._pasVar ? 'PASS'
              : g.tutuyor ? 'CATCH'
                : g.pasBekle ? 'CATCH'
                  : g.ribaund ? 'REBOUND'
                    : g.sahip ? (this.caprazK > 0.05 ? 'CROSSOVER' : 'DRIBBLE')
                      : sv > 0.5 ? (v > 0.6 ? 'STRAFE' : 'DEFENSE')
                        : v > 5 ? 'SPRINT' : v > 2.8 ? 'RUN' : v > 0.25 ? 'WALK'
                          : this.durus === 3 || this.perdeK > 0.5 ? 'READY' : 'IDLE';
  }

  // ------------------------------------------------ gövde yüksekliği ve eğim
  _govde(g) {
    const dt = this._dt;
    const H = this.O.H;
    const w = this._w;
    const kosu = this._kosu;
    const sv = this._sv;
    const sut = g.sut;
    const havada = this._havada;
    const sakin = this._sakin;
    // Beklerken dizler yalnızca hafif kırık (dik, atletik duruş); yürürken ve koşarken artar
    let cokme = 0.007 * H + 0.019 * H * w + 0.012 * H * kosu + 0.05 * H * this._fren + 0.03 * H * this._kesme;
    // Depar öne daha çok eğik; frende gövde geriye yaslanır (ivme terimi)
    let egim = 0.05 + 0.2 * kosu + 0.14 * this._depar + sinirla(this.ivme * 0.025, -0.1, 0.12);
    if (g.ribaund && !havada) {
      cokme += 0.03 * H;
      egim += 0.04;
    }
    // Kontrollü sevinç sıçraması (en çok iki kez): diz kırma → küçük sıçrama → iniş.
    // Yalnızca görseldir; simülasyondaki y değişmez, oyuncu yerinde kalır.
    this.hop = 0;
    const kutlamaK = this._kutlamaK;
    const kT = this.kutlamaT;
    if (kutlamaK > 0 && this.kutlamaTur === 'sicrama' && sakin && kT < 1.24) {
      const q = (kT % 0.62) / 0.62;
      if (q < 0.25) cokme += 0.04 * H * Math.sin(Math.PI * q / 0.25) * kutlamaK;
      else if (q < 0.75) this.hop = 0.06 * H * Math.sin(Math.PI * (q - 0.25) / 0.5) * kutlamaK;
      else cokme += 0.035 * H * Math.sin(Math.PI * (q - 0.75) / 0.25) * kutlamaK;
    }
    cokme += sv * 0.075 * H;
    // Koşuda gövde biraz alçalır: basan bacak erişim sınırına dayanıp dizi kilitlemez
    cokme += 0.014 * H * kosu * w;
    egim += sv * 0.32;
    if (g.sahip && !sut && !g.tutuyor) {
      // Yerinde sürerken gövde daha alçak, topun üstüne eğik; baskı altında daha da alçak
      cokme += 0.028 * H + 0.014 * H * (1 - w) + 0.03 * H * this.baskiK;
      egim += 0.1 + 0.04 * (1 - w) + 0.06 * this.baskiK;
    }
    if (g.tutuyor) cokme += 0.02 * H;
    if (sut && !sut.zipladi) {
      const Z = zamanlama(sut.tur);
      const k = sinirla(sut.t / Z.toplanma, 0, 1);
      cokme += 0.03 * H + 0.05 * H * k;
      // Hareket hâlinde şut: gövde biraz daha öne (duran şuttan ayırt edilir)
      egim += 0.08 + 0.06 * sinirla((g.v - 1.5) / 2, 0, 1);
    }
    // Perde: ayaklar geniş, dizler kırık, gövde dik ve sağlam
    cokme += 0.04 * H * this.perdeK;
    egim += 0.04 * this.perdeK;
    // Boşta bekleme duruşu (top, şut ve hareket yokken)
    const bosHedef = sakin * (1 - w) * (1 - sv) * (1 - this.perdeK)
      * (g.sahip || sut || g.tutuyor || havada || g.pasBekle || g.kutlama ? 0 : 1);
    this.bosK += (bosHedef - this.bosK) * yaklas(3, dt);
    const bos = this.bosK;
    // Bekleme duruşları: 1 hafif öne eğik, 3 hazır (dizler kırık, gövde öne), 2 tek bacağa yüklenmiş
    if (this.durus === 1) {
      egim += 0.06 * bos;
      cokme += 0.012 * H * bos;
    } else if (this.durus === 3) {
      egim += 0.08 * bos;
      cokme += 0.026 * H * bos;
    } else if (this.durus === 2) {
      cokme += 0.004 * H * bos;
    }
    if (havada) cokme = 0.008 * H;
    if (this.inis > 0) cokme += 0.08 * H * (this.inis / 0.24);
    if (this._pasVar) {
      const k = Math.sin(Math.PI * sinirla(g.pasT / 0.3, 0, 1));
      const tur = this._pasTur;
      // Uzun pasta gövde öne atılır; sektirme pasında dizler kırılır
      egim += (tur === 'uzun' ? 0.16 : 0.08) * k;
      if (tur === 'sektirme') cokme += 0.03 * H * k;
    }
    // Gövde yüksekliği ve eğim kritik sönümlü yayla izlenir (PROMPT-06): durum değişince
    // (iniş, duruş, sürmeye geçiş) hız sıçramaz
    if (this.ilk) {
      this.cokme = cokme;
      this.egim = egim;
      this.cokmeH = this.egimH = 0;
    } else {
      this.cokme = yay(this.cokme, this.cokmeH, cokme, 17, dt);
      this.cokmeH = _yh[0];
      this.egim = yay(this.egim, this.egimH, egim, 13, dt);
      this.egimH = _yh[0];
    }
  }

  // ------------------------------------------------ adım döngüsü
  // PROMPT-05 ayak kayması: (1) adım fazı animatörde v·dt/C ile birikir. (2) Geri ve yana adımda
  // adım boyu kısılmaz; geri giderken ve savunma kaymasında adımlar sıklaşır. (3) Basan ayak aşağıda
  // dünyaya kilitlenir.
  _adimlar(g) {
    const dt = this._dt;
    const O = this.O;
    const H = O.H;
    const v = g.v;
    const w = this._w;
    const kosu = this._kosu;
    const sv = this._sv;
    const yonX = this._yonX;
    const yonZ = this._yonZ;
    const havada = this._havada;
    const zeminY = this._zeminY;
    const dy = this._dy;
    const doluluk = karistir(0.6, 0.36, kosu);
    const genis = karistir(O.kalcaYari * 0.95 + 0.008 * H, O.kalcaYari * 0.78, kosu) + sv * 0.1 * H
      + (this.durus === 3 ? 0.04 * H : this.durus === 2 ? 0.012 * H : 0) * this.bosK + 0.085 * H * this.perdeK;
    const geriK = yumusak(-0.1, -0.6, yonX);
    // Depar: adım uzar (adım sıklığı aynı hızda biraz düşer)
    let C = (sv > 0.5 ? 0.9 + 0.25 * v : 0.95 + 0.42 * v) * (1 - 0.3 * geriK) * karistir(0.6, 1, w) * (1 + 0.1 * this._depar);
    // Savunmada ayaklar çaprazlanmaz: yanal adım iki ayak arası boşluğu geçemez, adım sıklaşır
    const yanSinir = (1.6 * genis) / (doluluk * Math.abs(yonZ) + 1e-3);
    C = karistir(C, Math.min(C, Math.max(0.35, yanSinir)), sv);
    if (this.ilk) this.adimFaz = ((g.adim / C) % 1 + 1) % 1;
    else this.adimFaz = (this.adimFaz + (v * dt) / C) % 1;
    const faz = this.adimFaz;
    // Adım boyu ve adım ağırlığı yumuşak izlenir (PROMPT-06): hız bir karede değişince (ani
    // yavaşlama, duruştan kalkış) salınımdaki ayak 0,1–0,2 m sıçrıyordu
    if (this.ilk) this.adimBoyK = doluluk * C;
    else this.adimBoyK += (doluluk * C - this.adimBoyK) * yaklas(12, dt);
    const adimBoy = this.adimBoyK;
    const kaldir = H * (0.03 + 0.12 * kosu + 0.03 * this._depar) * w;
    const tekme = H * 0.12 * kosu * w;
    this._salinim = Math.cos(2 * Math.PI * faz);
    // Adım boyu yalnız çok yavaşken (≤0,45 m/sn) kısılır: duruşta ayaklar nötre toplanır
    const wHedef = sinirla(v / 0.45, 0, 1);
    const wAdim = wHedef;
    this._bob = (0.006 * H * (1 - kosu) - 0.022 * H * kosu) * w * Math.cos(4 * Math.PI * (faz - doluluk / 2));
    const hareketYonu = Math.atan2(yonZ, yonX);
    // Keskin dönüşte dış ayak (dönüşün karşı yanı) daha dışa basar: ağırlık ona aktarılır
    const disYon = this.donusHizi > 0 ? -1 : 1;
    for (let i = 0; i < 2; i++) {
      const p = (faz + i * 0.5) % 1;
      let along;
      let h = 0;
      let e;
      if (p < doluluk) {
        const q = p / doluluk;
        along = adimBoy * (0.5 - q);
        e = (-0.22 * (1 - yumusak(0, 0.18, q)) + 0.5 * yumusak(0.55, 1, q)) * w;
      } else {
        const q = (p - doluluk) / (1 - doluluk);
        const ez = q * q * (3 - 2 * q);
        along = -adimBoy / 2 + adimBoy * ez - tekme * Math.sin(Math.PI * q) * (1 - q);
        h = kaldir * Math.pow(Math.sin(Math.PI * q), 0.85) + tekme * 0.6 * Math.sin(Math.PI * Math.min(1, q * 1.4));
        e = karistir(0.55, -0.2, yumusak(0.1, 0.95, q)) * w;
      }
      const yan = YAN[i];
      const tx = 0.012 * H + yonX * along * wAdim;
      const tz = yan * genis + yonZ * along * wAdim + (yan === disYon ? yan * 0.035 * H * this._kesme : 0);
      // Ayak kilidi: basma evresinde ayak dünyada sabit kalır (model uzayında kökün hızı ve dönüşü
      // kadar geri kayar); salınımda kilit noktasından yordamsal yola yumuşakça geçer
      const kl = this._kilit[i];
      if (p >= doluluk) kl.birak = false;
      const basma = p < doluluk && wHedef > 0.6 && !havada && !this.ilk && !kl.birak;
      if (basma) {
        if (!kl.var) {
          // Yeniden kilitlenirken ayak bulunduğu yerde kilitlenir
          kl.var = true;
          kl.x = tx + kl.sonX;
          kl.z = tz + kl.sonZ;
        } else {
          kl.x -= g.lvx * dt;
          kl.z -= g.lvz * dt;
          if (dy !== 0) {
            const c = Math.cos(dy);
            const s = Math.sin(dy);
            const x = kl.x;
            kl.x = x * c + kl.z * s;
            kl.z = -x * s + kl.z * c;
          }
          // Aşırı gerilmede (ani yön değişimi) ayak sıçramaz: kilit en çok 0,12 H geride tutulur
          const ux = kl.x - tx;
          const uz = kl.z - tz;
          const d = Math.sqrt(ux * ux + uz * uz);
          if (d > 0.12 * H) {
            kl.x = tx + (ux * 0.12 * H) / d;
            kl.z = tz + (uz * 0.12 * H) / d;
            // Sınıra gelen ayak sürüklenmez; kilit bırakılır, ayak kalkarak yerleşir
            kl.birak = true;
          }
        }
      }
      if (basma && kl.var && !kl.birak) {
        this._ayakH[i].set(kl.x, zeminY + h, kl.z);
        kl.hx = kl.x - tx;
        kl.hz = kl.z - tz;
        kl.sonX = kl.hx;
        kl.sonZ = kl.hz;
      } else {
        if (kl.var) kl.var = false;
        // Salınımın başında kalan fark ayak kalkarken sıfıra iner
        let sx = 0;
        let sz = 0;
        if (p >= doluluk && !havada && wHedef > 0.6) {
          const q = (p - doluluk) / (1 - doluluk);
          const k = 1 - yumusak(0, 0.7, q);
          sx = kl.hx * k;
          sz = kl.hz * k;
          if (k === 0) kl.hx = kl.hz = 0;
        } else {
          // Duruşa geçerken ya da havada: kalan fark zamanla söner (ayak bir karede sıçramaz)
          const k = Math.exp(-(kl.birak ? 12 : 6) * dt);
          kl.hx *= k;
          kl.hz *= k;
          sx = kl.hx;
          sz = kl.hz;
          // Yerleşme adımı: kalan fark kapanırken ya da kilitsiz ayak hızla yer değiştirirken ayak kalkar
          if (!havada && !this.ilk && dt > 0) {
            const mx = tx + sx - kl.px;
            const mz = tz + sz - kl.pz;
            const hizA = Math.sqrt(mx * mx + mz * mz) / dt;
            h += Math.min(0.035 * H, 0.45 * Math.sqrt(sx * sx + sz * sz) + 0.012 * H * hizA);
          }
        }
        kl.sonX = sx;
        kl.sonZ = sz;
        this._ayakH[i].set(tx + sx, zeminY + h, tz + sz);
      }
      kl.px = this._ayakH[i].x;
      kl.pz = this._ayakH[i].z;
      this._ayakE[i] = e;
      // Ayak ucu hareket yönüne biraz döner; dışa hafif açık (perdede daha açık)
      const donus = v > 0.4 && yonX > -0.2 ? sinirla(hareketYonu, -0.6, 0.6) * 0.35 * w : 0;
      this._ayakS[i] = yan * (0.1 + sv * 0.12 + 0.12 * this.perdeK) + donus;
    }
    // Tek bacağa yüklenen sporcu: serbest sol ayak biraz önde ve dışa açık
    if (this.durus === 2 && this.bosK > 0) {
      this._ayakH[0].x += 0.05 * H * this.bosK;
      this._ayakS[0] -= 0.12 * this.bosK;
    } else if (this.durus === 3 && this.bosK > 0) this._ayakH[0].x += 0.03 * H * this.bosK;
    // Savunma duruşunda sol ayak önde
    if (sv > 0) this._ayakH[0].x += sv * 0.045 * H;
    // Pas ve tutuşta ön ayak öne adım atar (kayarak değil kalkarak)
    if (this._pasVar && w < 0.5) {
      const q = sinirla(g.pasT / 0.3, 0, 1);
      const pasK = Math.sin(Math.PI * q);
      this._ayakH[0].x += pasK * (this._pasTur === 'uzun' ? 0.12 : 0.09) * H;
      this._ayakH[0].y += 0.022 * H * Math.abs(Math.sin(2 * Math.PI * q));
    }
  }

  // Havada: şut, turnike, smaç ve blok bacak pozları
  _havaBacak(g) {
    const hk = this.havadaK;
    if (hk > 0.001) {
      const O = this.O;
      const H = O.H;
      const L = O.bacak;
      const sut = g.sut;
      // Hava pozu türü havadayken belirlenir ve inişte korunur (PROMPT-06: iniş karesinde şut
      // biterken tür 'blok'a dönüyor, turnikedeki kalkık diz bir karede 0,5 m düşüyordu)
      if (this._havada || this.havaTur === '') this.havaTur = sut ? sut.tur : 'blok';
      const tur = this.havaTur;
      for (let i = 0; i < 2; i++) {
        const yan = YAN[i];
        const hava = _t1;
        let e;
        // Turnikede atış elinin yanındaki diz kalkar (sağ elle turnike: sol ayaktan sıçrama, sağ diz yukarı)
        if (tur === 'turnike' && i === this.atisEl) {
          hava.set(0.13 * H, -0.24 * H, yan * O.kalcaYari);
          e = 0.45;
        } else if (tur === 'turnike') {
          hava.set(-0.06 * H, -0.95 * L, yan * O.kalcaYari);
          e = 0.8;
        } else if (tur === 'smac') {
          hava.set(-0.13 * H, -0.7 * L, yan * (O.kalcaYari + 0.01 * H));
          e = 0.85;
        } else {
          hava.set(-0.025 * H + (i === 0 ? 0.02 * H : 0), -0.93 * L, yan * (O.kalcaYari - 0.004 * H));
          e = 0.7;
        }
        hava.y += O.kalcaEklemY - this.cokme;
        this._ayakH[i].lerp(hava, hk);
        this._ayakE[i] = karistir(this._ayakE[i], e, hk);
        this._ayakS[i] = karistir(this._ayakS[i], yan * 0.08, hk);
      }
    }
    if (this.hop > 0) {
      const H = this.O.H;
      for (let i = 0; i < 2; i++) {
        this._ayakH[i].y += this.hop;
        this._ayakE[i] = karistir(this._ayakE[i], 0.35, this.hop / (0.06 * H));
      }
    }
  }

  // ------------------------------------------------ kalça, omurga, baş
  _omurga(g) {
    const dt = this._dt;
    const O = this.O;
    const H = O.H;
    const isk = this.isk;
    const P = isk.P;
    const Q = isk.Q;
    const w = this._w;
    const sv = this._sv;
    const kosu = this._kosu;
    const sakin = this._sakin;
    const salinim = this._salinim;
    const donus = this._donus;
    const kutlamaK = this._kutlamaK;
    const salla = sakin * (1 - w) * (1 - sv);
    const nefes = Math.sin(this.t * this.nefesHiz) * sakin;
    this._nefes = nefes;
    const agirlik = Math.sin(this.t * this.agirlikHiz) * salla;
    const pelvisSapma = -0.15 * w * (1 - sv) * salinim * (1 - 0.3 * kosu);
    const tekBacak = this.durus === 2 ? this.bosK : 0;
    const pelvisYatma = 0.06 * w * (1 - kosu * 0.5) * salinim + agirlik * 0.03 - 0.07 * tekBacak;
    // Dönüşte kalça geride kalır (gecikme), gövde dönüş yönüne yatar; kalça hafif içe kayar
    const gecik = this.kalcaGecik;
    const yat = this.donusYatma;
    P[KEMIK.kalca].set(-0.004 * H + agirlik * 0.004 * H, O.kalcaY - this.cokme + this._bob + this.hop,
      agirlik * 0.012 * H + 0.018 * H * tekBacak + 0.07 * H * yat);
    const egilme = this.egim;
    yonelim(Q[KEMIK.kalca], pelvisSapma + gecik, egilme * 0.4, pelvisYatma + yat * 0.75);
    yonelim(Q[KEMIK.bel], pelvisSapma * 0.4 + gecik * 0.55, egilme * 0.72, pelvisYatma * 0.4 + yat * 0.9);
    isk.ileri(KEMIK.bel);
    // Pas: gövde pas yönüne döner. Kutlama: en yakın takım arkadaşına döner.
    const pasHedef = yonVarMi(g.pasYon) ? sinirla(-g.pasYon, -0.9, 0.9) : 0;
    this.pasDonus += (pasHedef - this.pasDonus) * yaklas(pasHedef ? 14 : 6, dt);
    const arkHedef = kutlamaK > 0 && this.kutlamaTur === 'arkadas' && yonVarMi(g.arkadasYon)
      ? sinirla(-g.arkadasYon, -1.1, 1.1) * kutlamaK : 0;
    this.arkDonus += (arkHedef - this.arkDonus) * yaklas(5, dt);
    const gogusSapma = -pelvisSapma * 0.55 - donus * 0.05 + this.pasDonus * 0.55 + this.arkDonus * 0.45 + gecik * 0.2;
    // Nefes: göğüs ve omuzlar 3–5 mm kalkar
    yonelim(Q[KEMIK.gogus], gogusSapma, egilme - nefes * 0.028, -pelvisYatma * 0.2 + yat * 0.85);
    isk.ileri(KEMIK.gogus);

    // Baş: bakış hedefi (top, pota) yönünde; gövdeye göre sınırlı
    isk.ileri(KEMIK.boyun);
    let hedefSapma = gogusSapma * 0.3;
    let hedefEgim = -0.08 * egilme;
    if (g.bakis) {
      const bx = g.bakis.x - P[KEMIK.boyun].x;
      const bz = g.bakis.z - P[KEMIK.boyun].z;
      const by = g.bakis.y - (P[KEMIK.boyun].y + 0.08 * H);
      const yatay = Math.sqrt(bx * bx + bz * bz);
      if (yatay > 0.25) {
        hedefSapma = sinirla(-Math.atan2(bz, bx), -1.05, 1.05);
        // Yukarı bakış çoğunlukla gözle yapılır: baş yalnızca biraz kalkar
        const a = Math.atan2(by, yatay);
        hedefEgim = a > 0 ? Math.min(0.3, a * 0.55) : Math.max(-0.4, a * 0.8);
      }
    }
    const sut = g.sut;
    if (sut && !sut.birakildi) hedefEgim = Math.max(hedefEgim, 0.18);
    // Dönüşte baş önden gider
    hedefSapma = sinirla(hedefSapma - donus * 0.09, -1.15, 1.15);
    // Beklerken ara ara çevreye bakınma (iki yavaş dalganın çarpımı: seyrek ve düzensiz)
    const bakin = Math.sin(this.t * 0.23 + this.tohum) * Math.sin(this.t * 0.61 + 1.7 * this.tohum);
    hedefSapma += this.bosK * 0.45 * bakin * Math.abs(bakin);
    if (this.arkDonus) hedefSapma = karistir(hedefSapma, this.arkDonus * 1.2, Math.abs(this.arkDonus) / 1.1);
    this.bakisSapma += (hedefSapma - this.bakisSapma) * yaklas(7, dt);
    this.bakisEgim += (hedefEgim - this.bakisEgim) * yaklas(7, dt);
    // Baş onayı (hareket azaltmada da küçük ölçekte kalır)
    const kT = this.kutlamaT;
    const onay = kutlamaK > 0 && this.kutlamaTur === 'onay' && kT < 1.3
      ? (g.hareketAzalt ? 0.07 : 0.16) * Math.max(0, Math.sin(kT * 8.5)) * kutlamaK : 0;
    // Baş dönüşte yatıştan kısmen dikleşir (göz hizası korunur)
    yonelim(Q[KEMIK.boyun], (gogusSapma + this.bakisSapma) * 0.5, egilme * 0.55 - this.bakisEgim * 0.4 + onay * 0.4, yat * 0.6);
    isk.ileri(KEMIK.bas);
    yonelim(Q[KEMIK.bas], this.bakisSapma, egilme * 0.15 - this.bakisEgim + nefes * 0.008 + onay, yat * 0.35);
  }

  // ------------------------------------------------ el hedefleri
  /** El (bilek) hedefi: serbest değil */
  _el(i, x, y, z) {
    this._serbest[i] = false;
    this._hedefBilek[i].set(x, y, z);
  }

  /** Avuç yönü: F parmak yönü, N avuç normali (normalize edilir) */
  _elYonu(i, fx, fy, fz, nx, ny, nz) {
    this._hedefF[i].set(fx, fy, fz).normalize();
    this._hedefN[i].set(nx, ny, nz).normalize();
    this._elYon[i] = true;
  }

  /**
   * Avuç topun (this._topH) yüzeyinde: (yx, yy, yz) topun merkezinden avuca yön,
   * (px, py, pz) yaklaşık parmak yönü. El topa kilitlenir (_dokun).
   */
  _topaDokun(i, yx, yy, yz, px, py, pz) {
    const H = this.O.H;
    const N = _t2.set(-yx, -yy, -yz).normalize();
    const F = dikBilesen(_t4.set(px, py, pz), N, _t3, YUKARI);
    const T = this._topH;
    const r = TOP_R + 0.004 * H;
    this._el(i,
      T.x - N.x * r - F.x * 0.03 * H - N.x * 0.011 * H,
      T.y - N.y * r - F.y * 0.03 * H - N.y * 0.011 * H,
      T.z - N.z * r - F.z * 0.03 * H - N.z * 0.011 * H);
    this._hedefF[i].copy(F);
    this._hedefN[i].copy(N);
    this._elYon[i] = true;
    this._dokun[i] = true;
    // Parmaklar topun eğrisine sarılır
    this._parmakH[i] = 0.42;
  }

  _eller(g) {
    const isk = this.isk;
    const P = isk.P;
    const Q = isk.Q;
    const R = isk.dinlenme;
    for (let i = 0; i < 2; i++) {
      isk.ileri(KOL[i].kurek);
      // Omuz konumu (kürek kaldırılmadan önceki tahmin)
      this._omuz[i].subVectors(R[KOL[i].kol], R[KOL[i].kurek]).applyQuaternion(Q[KEMIK.gogus]).add(P[KOL[i].kurek]);
    }
    this._belY = P[KEMIK.kalca].y;
    this._gogusY = P[KEMIK.gogus].y;
    this._elYon[0] = this._elYon[1] = false;
    this._serbest[0] = this._serbest[1] = true;
    this._dokun[0] = this._dokun[1] = false;
    this._parmakH[0] = this._parmakH[1] = karistir(0.25, 0.5, this._kosu);
    this._topHVar = false;
    const sut = g.sut;
    this._surmeDurumu(g);
    if (g.sahip && sut) this._elSutHazirlik(g);
    else if (sut && sut.birakildi) this._elTakip(g);
    else if (g.tutuyor) this._elTut(g);
    else if (this._pasVar) this._elPas(g);
    else if (g.sahip) this._elSurme(g);
    else if (g.blok || (this._havada && !sut)) this._elBlok();
    else if (this._kutlamaK > 0.3) this._elKutlama(g);
    else if (g.pasBekle) this._elPasBekle(g);
    else if (g.ribaund && !this._havada) this._elRibaund();
    else if (this.perdeK > 0.3) this._elPerde();
    else if (this._sv > 0.3) this._elSavunma(g);
    for (let i = 0; i < 2; i++) if (this._serbest[i]) this._elSerbest(i);
    // Tutuş biçimi değişince (sürme → tutuş → şut) eller topa yeniden yerleşir: kavrama hedefi
    // bir karede değişse de el yayla gelir (PROMPT-06: şut başında el bir karede sıçrıyordu)
    const mod = this._topHVar ? (this._surer ? 1 : sut ? 3 : 2) : 0;
    if (mod !== this.elMod) {
      this._giris[0] = this._giris[1] = 0;
      this.elMod = mod;
    }
  }

  /** Top sürme eli ve çapraz geçiş */
  _surmeDurumu(g) {
    const dt = this._dt;
    const O = this.O;
    const H = O.H;
    const surer = g.sahip && !g.sut && !g.tutuyor && !this._pasVar;
    this._surer = surer;
    const p = g.surmeFazi || 0;
    // PROMPT-08: oyuncunun C ile istediği çapraz (simülasyondaki sayaç arttı)
    const caprazNo = g.capraz || 0;
    if (caprazNo !== this._caprazNo) {
      if (surer && !this.caprazAktif) this.caprazIstek = true;
      this._caprazNo = caprazNo;
    }
    if (surer) {
      // Çapraz isteği: hareket süren elin tersine güçlü döndü ya da savunmacı süren elin yanında
      if (!this.caprazIstek && !this.caprazAktif) {
        if (g.lvz * YAN[this.surmeEl] < -1.2) this.caprazIstek = true;
        else if (this.baskiK > 0.55 && typeof g.baskiYan === 'number' && g.baskiYan * YAN[this.surmeEl] > 0.35) this.caprazIstek = true;
      }
      // Çapraz top elden yeni çıkmışken başlar (faz 0–0,25)
      if (this.caprazIstek && !this.caprazAktif && p < 0.25) {
        this.caprazAktif = true;
        this.caprazIstek = false;
        this.caprazZ0 = this.surmeZ;
        this.caprazZ1 = -YAN[this.surmeEl] * Math.abs(this.surmeZ);
        // Başlangıç karesi faz dönüşü sayılmaz (çapraz aynı karede bitip topu ışınlıyordu)
        this.oncekiFaz = p;
      }
      if (this.caprazAktif) {
        this.caprazK = 1;
        // Top yere değdiği anda (faz 0,5) karşı el sürmeyi devralır
        if (p >= 0.5 && YAN[this.surmeEl] * this.caprazZ1 < 0) this.surmeEl = 1 - this.surmeEl;
        // Sekme tamamlandı (faz başa döndü): çapraz biter
        if (p < this.oncekiFaz - 0.5) {
          this.caprazAktif = false;
          this.surmeZ = this.caprazZ1;
          if (YAN[this.surmeEl] * this.caprazZ1 < 0) this.surmeEl = 1 - this.surmeEl;
        }
      }
    } else {
      this.caprazIstek = false;
      this.caprazAktif = false;
      if (!g.sahip) this.surmeEl = 1;
    }
    this.oncekiFaz = p;
    if (!this.caprazAktif) this.caprazK = Math.max(0, this.caprazK - dt / 0.4);
    const surmeYan = YAN[this.surmeEl];
    // Top diz ve uyluğun içinden geçmez: yan uzaklık kalça + bacak + top yarıçapı; baskıda daha dışarıda
    const surmeZHedef = surmeYan * (Math.max(0.25, O.kalcaYari + 0.035 * H + TOP_R) + 0.05 * (1 - this._w) + 0.04 * this.baskiK + 0.025 * H * this._kosu);
    if (this.ilk || !surer) this.surmeZ = surmeZHedef;
    else if (!this.caprazAktif) this.surmeZ += (surmeZHedef - this.surmeZ) * yaklas(9, dt);
  }

  _elSutHazirlik(g) {
    // Şut hazırlığı: top göğüsten alnın üstüne çıkar (bırakma noktası maçtaki el noktasıyla aynı)
    const H = this.O.H;
    const b = H;
    const sut = g.sut;
    const Z = zamanlama(sut.tur);
    const kHaz = sinirla(sut.t / (Z.toplanma + 0.24), 0, 1);
    const yumus = kHaz * kHaz * (3 - 2 * kHaz);
    const atis = this.atisEl;
    const ay = YAN[atis];
    let sx;
    let sy;
    let sz;
    if (sut.tur === 'sut') { sx = 0.18; sy = b + 0.36; sz = 0; }
    else if (sut.tur === 'turnike') { sx = 0.32; sy = b + 0.42; sz = 0.08 * ay; }
    else { sx = 0.38; sy = b + 0.5; sz = 0; }
    const T = this._topH;
    T.set(karistir(0.3, sx, yumus), karistir(this._gogusY - 0.04 * H, sy, yumus), karistir(0.04 * ay, sz, yumus));
    // Düz yol yüzün içinden geçiyordu; top alnın önünden kavisle çıkar
    T.x += 0.11 * Math.sin(Math.PI * yumus);
    this._topHVar = true;
    if (sut.tur === 'smac') {
      this._topaDokun(0, -0.3, 0.1, -1, 0.3, 1, 0);
      this._topaDokun(1, -0.3, 0.1, 1, 0.3, 1, 0);
    } else {
      // Atan el topun altında ve arkasında, bilek geride; diğer el yandan destekler
      const d = 1 - atis;
      if (yumus > 0.5) this._topaDokun(atis, -0.55, -0.75, 0.2 * ay, -0.2, 1, 0);
      else this._topaDokun(atis, -0.55, -0.75, 0.2 * ay, 0.6, 1, 0);
      if (sut.tur === 'turnike') this._el(d, 0.15, b * 0.62, YAN[d] * (this.O.omuzYari + 0.12));
      else this._topaDokun(d, -0.15, 0, YAN[d], 0.3, 1, 0);
    }
  }

  _elTakip(g) {
    // Bırakış sonrası takip: kol uzanır, bilek aşağı kırılır (parmaklar potaya sarkar)
    const b = this.O.H;
    const sut = g.sut;
    if (sut.tur === 'smac') {
      for (let i = 0; i < 2; i++) {
        this._el(i, 0.36, b + 0.36, YAN[i] * 0.13);
        this._elYonu(i, 0.6, 0.6, 0, 0.7, -0.7, 0);
      }
    } else {
      // Atan el yukarıda kalır; destek eli açık (sola atılan turnikede yanlar aynalanır)
      const a = this.atisEl;
      const d = 1 - a;
      const ay = YAN[a];
      this._el(a, 0.28, b + 0.32, 0.06 * ay);
      this._elYonu(a, 0.75, -0.65, 0, -0.2, -1, 0);
      this._el(d, 0.16, b + 0.14, 0.2 * YAN[d]);
      this._elYonu(d, 0.4, 1, 0, 0, 0, ay);
      this._parmakH[a] = 0.38;
      this._parmakH[d] = 0.08;
    }
  }

  _elTut(g) {
    // İki elle tutuş; pas anında top pas türüne göre itilir:
    // göğüs: göğüsten ileri; sektirme: bel hizasından ileri ve aşağı; uzun: başın üstünden ileri
    const H = this.O.H;
    const b = H;
    const itme = this._pasVar ? sinirla(g.pasT / 0.12, 0, 1) : 0;
    const pa = -this.pasDonus * itme;
    const tur = this._pasVar ? this._pasTur : 'gogus';
    const T = this._topH;
    const gy = this._gogusY - 0.07 * H;
    if (tur === 'uzun') {
      const k = yumusak(0, 0.7, itme);
      const ileri = 0.22 + 0.2 * yumusak(0.5, 1, itme);
      T.set(ileri * Math.cos(pa), karistir(gy, b + 0.16, k), 0.02 + ileri * Math.sin(pa));
      this._topHVar = true;
      this._topaDokun(0, -0.25, karistir(-0.05, 0.2, k), -1, karistir(0.5, 0.2, k), karistir(0.8, 1, k), 0);
      this._topaDokun(1, -0.25, karistir(-0.05, 0.2, k), 1, karistir(0.5, 0.2, k), karistir(0.8, 1, k), 0);
    } else if (tur === 'sektirme') {
      const ileri = 0.3 + 0.24 * itme;
      T.set(ileri * Math.cos(pa), gy - 0.12 * H * itme, 0.02 + ileri * Math.sin(pa));
      this._topHVar = true;
      this._topaDokun(0, -0.4, 0.25 * itme, -1, 0.5, 0.8 - 0.6 * itme, 0);
      this._topaDokun(1, -0.4, 0.25 * itme, 1, 0.5, 0.8 - 0.6 * itme, 0);
    } else {
      const ileri = 0.3 + 0.25 * itme;
      T.set(ileri * Math.cos(pa), gy + 0.06 * itme, 0.02 + ileri * Math.sin(pa));
      this._topHVar = true;
      this._topaDokun(0, -0.35, -0.05, -1, 0.5, 0.8, 0);
      this._topaDokun(1, -0.35, -0.05, 1, 0.5, 0.8, 0);
    }
  }

  _elPas(g) {
    // Pas sonrası: kollar pas yönüne uzanır, avuçlar dışa döner, parmaklar açılır.
    // Göğüs: yatay itiş, başparmaklar aşağı. Sektirme: aşağı ileri itiş. Uzun: baş üstünden ileri.
    const H = this.O.H;
    const k = sinirla((g.pasT - 0.12) / 0.18, 0, 1);
    const pa = -this.pasDonus;
    const ca = Math.cos(pa);
    const sa = Math.sin(pa);
    const tur = this._pasTur;
    const kolBoy = this._kolBoy;
    for (let i = 0; i < 2; i++) {
      const S = this._omuz[i];
      const yan = YAN[i];
      if (tur === 'sektirme') {
        const u = kolBoy * (0.84 - 0.25 * k);
        this._el(i, S.x + u * ca * 0.85, S.y - 0.24 * H - 0.05 * H * k, S.z + u * sa - yan * 0.05 * H);
        this._elYonu(i, ca, -0.75 - 0.4 * k, sa, 0.2, -0.6, yan);
      } else if (tur === 'uzun') {
        // Baş üstünden bırakış: kollar öne uzanır (yukarı değil), bilekler aşağı kırılır
        const u = kolBoy * (0.9 - 0.2 * k);
        this._el(i, S.x + u * ca * 0.92, S.y + 0.13 * H - 0.12 * H * k, S.z + u * sa * 0.92 - yan * 0.05 * H);
        this._elYonu(i, ca, 0.3 - 0.9 * k, sa, 0.25, -0.7, yan * 0.6);
      } else {
        const u = kolBoy * (0.86 - 0.3 * k);
        this._el(i, S.x + u * ca, S.y - 0.06 * H - 0.08 * H * k, S.z + u * sa - yan * 0.07 * H);
        this._elYonu(i, ca, -0.1 - 0.4 * k, sa, 0.1, -0.4, yan);
      }
      this._parmakH[i] = 0.04;
    }
  }

  _elSurme(g) {
    // Top sürme: faz 0 elde, 0,5 zeminde (mac.js 'topSurme' sesi 0,5'te). Süren el topu iter,
    // diğer kol topu korur. Yerinde top yanda, koşarken önde; deparda top daha ileri sektirilir.
    const H = this.O.H;
    const p = g.surmeFazi || 0;
    const w = this._w;
    const kosu = this._kosu;
    const bk = this.baskiK;
    const cosp = Math.abs(Math.cos(Math.PI * p));
    const sinp = Math.sin(Math.PI * p);
    const zeminY = this._zeminY;
    // Baskı altında top daha alçak sürülür
    const elY = this._belY - 0.02 * H - 0.07 * H * bk;
    const ileri = 0.3 + 0.12 * w + 0.09 * kosu + 0.12 * this._depar + 0.05 * this.caprazK - 0.07 * bk - 0.06 * this._fren;
    // Sekme boyunca top ileri gidip döner (yere değme en önde): deparda top öne itilir
    const sekme = (0.04 + 0.07 * kosu + 0.24 * this._depar) * w * (1 - 0.5 * bk) + (this.caprazAktif ? 0.06 : 0);
    const se = this.surmeEl;
    const di = 1 - se;
    const surmeYan = YAN[se];
    let sz = this.surmeZ + surmeYan * 0.02 * H * this._sv;
    if (this.caprazAktif) sz = karistir(this.caprazZ0, this.caprazZ1, yumusak(0.04, 0.96, p));
    const T = this._topH;
    T.set(ileri + sekme * sinp, zeminY + TOP_R + (elY - zeminY - TOP_R) * cosp, sz);
    // Top bacağın içinden geçmez: diz ve baldıra yaklaşınca yatayda dışarı itilir (önceki karenin bacakları)
    this._topBacaktanIt(T);
    this._topHVar = true;
    const temas = Math.pow(cosp, 4);
    const ustY = karistir(elY + 0.07 * H, T.y + TOP_R + 0.018 * H, temas);
    const itis = sinp;
    const elZ = karistir(T.z * 0.85, T.z, temas);
    this._el(se, T.x - 0.04 * H - sekme * sinp * (1 - temas), ustY, elZ);
    this._elYonu(se, 1, -0.25 - 0.9 * itis, 0.05 * surmeYan, 0.15 + 0.3 * itis, -1, 0.05 * surmeYan);
    this._dokun[se] = true;
    this._parmakH[se] = 0.3 - 0.12 * temas;
    // Koruyan kol: baskıda öne ve yukarı kalkar (dirsek bükük, avuç savunmacıya dönük)
    const Sd = this._omuz[di];
    const yd = YAN[di];
    this._el(di, Sd.x + (0.13 + 0.08 * bk) * H, Sd.y - (0.2 - 0.06 * bk) * H, Sd.z + yd * (0.06 - 0.03 * bk) * H);
    this._elYonu(di, 0.7 - 0.3 * bk, 0.55 + 0.25 * bk, -yd * 0.3, 0.4 + 0.6 * bk, 0, -yd * (1 - 0.6 * bk));
    this._parmakH[di] = 0.18;
  }

  /** Sürülen topu (T) önceki karenin uyluk ve baldır kapsüllerinden yatayda dışarı iter (C0 sürekli) */
  _topBacaktanIt(T) {
    const P = this.isk.P;
    const H = this.O.H;
    for (let i = 0; i < 2; i++) {
      const bc = BACAK[i];
      for (let s = 0; s < 2; s++) {
        const A = s === 0 ? P[bc.uyluk] : P[bc.baldir];
        const B = s === 0 ? P[bc.baldir] : P[bc.ayak];
        const r = TOP_R + (s === 0 ? 0.065 : 0.05) * H;
        const abx = B.x - A.x;
        const aby = B.y - A.y;
        const abz = B.z - A.z;
        const l2 = abx * abx + aby * aby + abz * abz;
        if (l2 < 1e-8) continue;
        const u = sinirla(((T.x - A.x) * abx + (T.y - A.y) * aby + (T.z - A.z) * abz) / l2, 0, 1);
        const dx = T.x - (A.x + abx * u);
        const dy = T.y - (A.y + aby * u);
        const dz = T.z - (A.z + abz * u);
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d >= r) continue;
        let nx = dx;
        let nz = dz;
        let nl = Math.sqrt(nx * nx + nz * nz);
        if (nl < 1e-4) {
          nx = 0.6;
          nz = T.z >= 0 ? 0.8 : -0.8;
          nl = 1;
        }
        const it = r - d;
        T.x += (nx / nl) * it;
        T.z += (nz / nl) * it;
      }
    }
  }

  _elBlok() {
    // Eller başın önünden ve yanından kalkar
    const b = this.O.H;
    for (let i = 0; i < 2; i++) {
      this._el(i, 0.22, b + 0.47, YAN[i] * 0.19);
      this._elYonu(i, 0.15, 1, 0, 1, 0, -YAN[i] * 0.2);
      this._parmakH[i] = 0.04;
    }
  }

  _elKutlama() {
    // Kutlamalar: türü basketin başında seçilir; kullanılmayan kol serbest sarkar
    const H = this.O.H;
    const tur = this.kutlamaTur;
    const kT = this.kutlamaT;
    const S1 = this._omuz[1];
    if (tur === 'yumruk') {
      // Sağ yumruk omuz önünden kalça yanına iki kez sertçe çekilir ("evet!"), sonra bel hizasında kalır
      const pompa = kT < 1.1 ? 0.5 + 0.5 * Math.cos(kT * 8.5) : 0.15;
      this._el(1, S1.x + karistir(0.09, 0.14, pompa) * H, S1.y - 0.21 * H + 0.2 * H * pompa, S1.z + 0.035 * H);
      this._elYonu(1, karistir(0.9, 0.25, pompa), 1, 0, 0, 0, -1);
      this._parmakH[1] = 1;
    } else if (tur === 'arkadas') {
      // Arkadaşına dönüp el çakmaya uzanır (gövde ve baş arkadaşa döndü)
      const a = this.arkDonus === 0 ? 0 : -this.arkDonus * 0.8;
      const i = a >= 0 ? 1 : 0;
      const S = this._omuz[i];
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      this._el(i, S.x + 0.16 * H * ca, S.y + 0.2 * H, S.z + YAN[i] * 0.06 * H + 0.16 * H * sa);
      this._elYonu(i, 0.1, 1, YAN[i] * 0.15, ca, 0, sa);
      this._parmakH[i] = 0.05;
    } else if (tur === 'onay') {
      // Baş onayı, tek yumruk karın önünde sıkılır
      this._el(1, S1.x + 0.13 * H, S1.y - 0.24 * H, S1.z - 0.05 * H);
      this._elYonu(1, 0.6, 0.8, -0.2, 0, 0, -1);
      this._parmakH[1] = 1;
    } else if (tur === 'ikiKol') {
      // Maçı bitiren basket: iki kol V biçiminde yukarı, yumruklar sıkılı
      const dalga = this._sakin ? 0.03 * H * Math.sin(kT * 7) : 0;
      for (let i = 0; i < 2; i++) {
        const S = this._omuz[i];
        this._el(i, S.x + 0.06 * H, S.y + 0.27 * H + dalga, S.z + YAN[i] * 0.13 * H);
        this._elYonu(i, 0.1, 1, YAN[i] * 0.35, 0, 0, -YAN[i]);
        this._parmakH[i] = 1;
      }
    } else {
      // Sıçrama: iki yumruk göğüs önünde, dirsekler bükük; sıçramada yumruklar biraz kalkar
      for (let i = 0; i < 2; i++) {
        const S = this._omuz[i];
        this._el(i, S.x + 0.18 * H, S.y - 0.08 * H + 0.5 * this.hop, S.z - YAN[i] * 0.025 * H);
        this._elYonu(i, 0.35, 1, -YAN[i] * 0.15, 0, 0, -YAN[i]);
        this._parmakH[i] = 1;
      }
    }
  }

  _elPasBekle(g) {
    // Pası bekleyen eller: göğüs önünde hedef gösterir, avuçlar topa dönük; top yaklaştıkça uzanır
    const H = this.O.H;
    const t = g.top;
    const d = t ? Math.sqrt(t.x * t.x + t.z * t.z) : 99;
    const uz = yumusak(4.5, 1.1, d);
    let ux = 0;
    let uy = 0;
    let uzz = 0;
    if (uz > 0 && d > 1e-3) {
      const dy = sinirla(t.y - this._gogusY, -0.35, 0.6);
      const l = Math.sqrt(t.x * t.x + dy * dy + t.z * t.z);
      ux = (t.x / l) * 0.11 * H * uz;
      uy = (dy / l) * 0.11 * H * uz;
      uzz = (t.z / l) * 0.11 * H * uz;
    }
    for (let i = 0; i < 2; i++) {
      this._el(i, 0.17 * H + ux, this._gogusY - 0.01 * H + uy, YAN[i] * 0.085 * H + uzz);
      this._elYonu(i, 0.3, 1, -YAN[i] * 0.2, 1, 0, -YAN[i] * 0.55);
      this._parmakH[i] = 0.12;
    }
  }

  _elRibaund() {
    // Ribaund hazırlığı: eller baş hizasının üstünde, avuçlar topa dönük
    const H = this.O.H;
    for (let i = 0; i < 2; i++) {
      const S = this._omuz[i];
      this._el(i, S.x + 0.12 * H, S.y + 0.2 * H, S.z + YAN[i] * 0.05 * H);
      this._elYonu(i, 0.25, 1, YAN[i] * 0.15, 1, 0.15, -YAN[i] * 0.3);
      this._parmakH[i] = 0.12;
    }
  }

  _elPerde() {
    // Perde: kollar önde aşağıda çaprazlanır (yumruklar kasık önünde), sağ kol önde
    const H = this.O.H;
    const k = this.perdeK;
    for (let i = 0; i < 2; i++) {
      const S = this._omuz[i];
      this._el(i, S.x + (0.1 + (i ? 0.03 : 0)) * H * k, karistir(S.y - 0.3 * H, this._belY - 0.01 * H, k), karistir(S.z + YAN[i] * 0.03 * H, -YAN[i] * 0.035 * H, k));
      this._elYonu(i, 0.15, -0.35, -YAN[i], -1, 0, -YAN[i] * 0.2);
      this._parmakH[i] = 0.85;
    }
  }

  _elSavunma(g) {
    // Savunma: kollar yana açık, avuçlar yukarı; şut atan rakibe karşı el kalkar
    const H = this.O.H;
    for (let i = 0; i < 2; i++) {
      const S = this._omuz[i];
      this._el(i, S.x + 0.1 * H, S.y - 0.2 * H, S.z + YAN[i] * 0.2 * H);
      this._elYonu(i, 0.3, -0.2, YAN[i], 0.4, 1, 0);
      this._parmakH[i] = 0.1;
    }
    if (g.savunmaSut) {
      this._el(1, 0.24, H + 0.42, 0.1);
      this._elYonu(1, 0.1, 1, 0, 1, 0, 0);
      this._parmakH[1] = 0.04;
    }
  }

  /** Serbest kol: yürüyüşte sarkar, koşuda bükülü dirsekle ritmik salınım; beklerken hafif kıpırdar */
  _elSerbest(i) {
    const H = this.O.H;
    const w = this._w;
    const kosu = this._kosu;
    const depar = this._depar;
    const kolBoy = this._kolBoy;
    const S = this._omuz[i];
    const yon = YAN[i] * this._salinim;
    const hazir = this.durus === 3 ? this.bosK : 0;
    const yuX = S.x + 0.025 * H + yon * 0.09 * H * w + 0.09 * H * hazir;
    const yuY = S.y - kolBoy * (0.95 - 0.18 * hazir);
    const yuZ = S.z + YAN[i] * (0.03 + 0.05 * hazir) * H;
    const koX = S.x + 0.06 * H + yon * (0.2 + 0.07 * depar) * H;
    const koY = S.y - kolBoy * 0.6 + (0.07 + 0.04 * depar) * H * Math.max(0, yon);
    const koZ = S.z + YAN[i] * 0.012 * H;
    let x = karistir(yuX, koX, kosu);
    let y = karistir(yuY, koY, kosu) + this._nefes * 0.003 * H;
    let z = karistir(yuZ, koZ, kosu);
    // Yukarıdan inen kol (kutlama, blok, şut sonrası) omzun içinden değil yandan ve önden yay çizerek iner
    const yuk = yumusak(S.y - 0.16 * H, S.y + 0.06 * H, this.bilek[i].y);
    if (yuk > 0) {
      x += 0.12 * H * yuk;
      z += YAN[i] * 0.2 * H * yuk;
      y += 0.1 * H * yuk;
    }
    const kipir = this.bosK * Math.sin(this.t * 1.13 + this.tohum * 0.7 + i * 2.1);
    x += 0.008 * H * kipir;
    z += YAN[i] * 0.005 * H * kipir;
    let parmak = karistir(0.25, 0.5, kosu) + 0.08 * kipir;
    // Koşarken sıradan basket: sağ yumruk bir kez omuz hizasına kalkıp iner (oyuncu durmaz)
    const kk = i === 1 ? this._kosuKutlama : 0;
    if (kk > 0) {
      const pompa = Math.sin(Math.PI * sinirla(this.kutlamaT / 0.7, 0, 1));
      x = karistir(x, S.x + 0.16 * H, kk * pompa);
      y = karistir(y, S.y - 0.03 * H, kk * pompa);
      z = karistir(z, S.z + 0.07 * H, kk * pompa);
      parmak = karistir(parmak, 1, kk);
    }
    this._hedefBilek[i].set(x, y, z);
    this._parmakH[i] = parmak;
  }

  // ------------------------------------------------ bilekler ve top
  _bilekler(g) {
    const dt = this._dt;
    const H = this.O.H;
    const hB = this._hedefBilek;
    const T = this._topH;
    // Görünen top: sürerken doğrudan (el ve top aynı fazdan), tutuşta yumuşak izler
    if (this._topHVar) {
      if (!this.topVar || this._surer) this.topYerel.copy(T);
      else this.topYerel.lerp(T, yaklas(30, dt));
      this.topVar = true;
    } else {
      this.topVar = false;
    }
    // Topa dokunan elin hedefi görünen topla birlikte kayar (el topun gerisinde kalmaz, topa gömülmez)
    const kx = this.topYerel.x - T.x;
    const ky = this.topYerel.y - T.y;
    const kz = this.topYerel.z - T.z;
    for (let i = 0; i < 2; i++) {
      const b0 = this.bilek[i];
      const vh = this._bilekHiz[i];
      const hS = this._hedefS[i];
      const dokun = this._dokun[i] && this._topHVar;
      if (dokun) hB[i].x += kx, hB[i].y += ky, hB[i].z += kz;
      if (this.ilk) {
        b0.copy(hB[i]);
        hS.copy(hB[i]);
        vh.set(0, 0, 0);
        this._giris[i] = 1;
        if (this._elYon[i]) {
          this.elF[i].copy(this._hedefF[i]);
          this.elN[i].copy(this._hedefN[i]);
        }
        continue;
      }
      if (dt <= 0) continue;
      // Omuz hizasını büyük bir yolla geçen bilek omzun etrafından dolaşır: hedef yatayda omuzdan
      // en az ~0,3 H uzağa itilir (düz yol omza çok yaklaşınca dirsek bir karede ters dönüyordu)
      let hx = hB[i].x;
      let hz = hB[i].z;
      const Si = this._omuz[i];
      const dyS = Math.abs(b0.y - Si.y);
      if (dyS < 0.22 * H && Math.abs(hB[i].y - b0.y) > 0.15 * H) {
        let ax = b0.x - Si.x;
        let az = b0.z - Si.z;
        let yat = Math.sqrt(ax * ax + az * az);
        if (yat < 1e-3) {
          ax = 0.8;
          az = YAN[i] * 0.6;
          yat = 1;
        }
        const gerek = (0.3 * H - yat) * (1 - dyS / (0.22 * H));
        if (gerek > 0) {
          hx += (ax / yat) * gerek * 2;
          hz += (az / yat) * gerek * 2;
        }
      }
      // Aşağıdan baş üstüne kalkan el önce omzun önündeki bir ara noktaya yönelir (PROMPT-06): kol
      // katlanıp omuz hizasını omzun dibinden geçince dirsek bir karede 0,4 m savruluyordu (blok).
      // Ağırlık elin o anki yüksekliğine bağlıdır; el omuz hizasını geçince hedef asıl hedefe döner.
      let hy = hB[i].y;
      if (!dokun) {
        const alt = Si.y - b0.y;
        const ust = hy - Si.y;
        const k = yumusak(-0.06 * H, 0.12 * H, alt) * yumusak(0.04 * H, 0.16 * H, ust);
        if (k > 0) {
          hx = karistir(hx, Si.x + 0.3 * H, k);
          hy = karistir(hy, Si.y + 0.1 * H, k);
          hz = karistir(hz, Si.z + YAN[i] * 0.1 * H, k);
        }
      }
      // Hedef önce süzülür, sonra yay izler (PROMPT-06): hedef bir karede sıçrasa da (blok,
      // kutlama, pas) elin ivmesi sıçramaz
      const rS = yaklas(30, dt);
      hS.x += (hx - hS.x) * rS;
      hS.y += (hy - hS.y) * rS;
      hS.z += (hz - hS.z) * rS;
      const px = b0.x;
      const py = b0.y;
      const pz = b0.z;
      const w0 = 22;
      const e = Math.exp(-w0 * dt);
      const fx = b0.x - hS.x;
      const fy = b0.y - hS.y;
      const fz = b0.z - hS.z;
      const cx = vh.x + w0 * fx;
      const cy = vh.y + w0 * fy;
      const cz = vh.z + w0 * fz;
      b0.set(hS.x + (fx + cx * dt) * e, hS.y + (fy + cy * dt) * e, hS.z + (fz + cz * dt) * e);
      vh.set((vh.x - w0 * cx * dt) * e, (vh.y - w0 * cy * dt) * e, (vh.z - w0 * cz * dt) * e);
      // Topa dokunan el: kısa bir giriş süresinden sonra tam topun üstünde (aynı kaynaktan)
      if (dokun) {
        this._giris[i] = Math.min(1, this._giris[i] + dt / 0.16);
        const k = yumusak(0, 1, this._giris[i]);
        b0.lerp(hB[i], k);
        // Hız sonlu farktan: top bırakılınca yay elin gerçek hızıyla devam eder (sıçramaz)
        const ix = (b0.x - px) / dt;
        const iy = (b0.y - py) / dt;
        const iz = (b0.z - pz) / dt;
        vh.set(karistir(vh.x, ix, k), karistir(vh.y, iy, k), karistir(vh.z, iz, k));
        hS.copy(b0);
      } else {
        this._giris[i] = 0;
      }
    }
    // Sürmeye geçişte (giriş süresi dolmadan) top elin gecikmesi kadar elle birlikte kayar: el gelirken
    // top avucun içine girmez. Giriş bitince fark sıfırdır (top yine tam fazında).
    if (this._surer && this._topHVar && !this.ilk) {
      const se = this.surmeEl;
      if (this._giris[se] < 1) {
        const b0 = this.bilek[se];
        this.topYerel.x += b0.x - hB[se].x;
        this.topYerel.y += b0.y - hB[se].y;
        this.topYerel.z += b0.z - hB[se].z;
        if (this.topYerel.y < this._zeminY + TOP_R) this.topYerel.y = this._zeminY + TOP_R;
      }
    }
  }

  // ------------------------------------------------ kollar: kürek, ters kinematik, el yönü
  _kol(i, g) {
    const dt = this._dt;
    const O = this.O;
    const H = O.H;
    const isk = this.isk;
    const P = isk.P;
    const Q = isk.Q;
    const k = KOL[i];
    const yan = YAN[i];
    const bilek = this.bilek[i];
    const S = this._omuz[i];
    // Kol kalkınca kürek kemiği yükselir; öne uzanınca öne kayar
    const kalk = 0.34 * yumusak(S.y - 0.04 * H, S.y + 0.26 * H, bilek.y);
    const one = 0.22 * yumusak(0.02 * H, 0.3 * H, bilek.x - S.x);
    _q.setFromAxisAngle(ILERI, -yan * kalk);
    _q2.setFromAxisAngle(YUKARI, yan * one);
    Q[k.kurek].copy(Q[KEMIK.gogus]).multiply(_q2).multiply(_q);
    isk.ileri(k.kol);
    const omuz = P[k.kol];
    // Dirsek yönü: el aşağıdayken geriye ve dışa, yukarıdayken öne ve dışa
    const yukarida = yumusak(omuz.y - 0.05 * H, omuz.y + 0.16 * H, bilek.y);
    const kutupH = _t1.set(karistir(-0.75, 0.85, yukarida), karistir(-0.3, -0.25, yukarida), yan * karistir(0.55, 0.45, yukarida)).normalize();
    const kutup = this._kolKutup[i];
    // Dirsek en çok ~32°'ye kadar bükülür (kas hacmi): el hedefi omuza bundan yakınsa dışa itilir
    const elHedef = _t3.copy(bilek);
    const dEnAz = Math.sqrt(O.pazu * O.pazu + O.onkol * O.onkol - 2 * O.pazu * O.onkol * 0.848);
    const dx = elHedef.x - omuz.x;
    const dyK = elHedef.y - omuz.y;
    const dz = elHedef.z - omuz.z;
    const dK = Math.sqrt(dx * dx + dyK * dyK + dz * dz);
    if (dK < dEnAz) {
      if (dK < 1e-4) elHedef.set(omuz.x + dEnAz * 0.7, omuz.y - dEnAz * 0.7, omuz.z);
      else elHedef.set(omuz.x + (dx * dEnAz) / dK, omuz.y + (dyK * dEnAz) / dK, omuz.z + (dz * dEnAz) / dK);
    }
    // Dirsek kutbu süreklidir (PROMPT-06): önceki karedeki dirseğin kol eksenine dik yönünden
    // istenen kutba dt'ye bağlı hızla döner. El omuz hizasını geçerken kutup ekseni kesip dirseği bir
    // karede ters çeviriyordu (blok ve şut bırakışında 0,3 m'lik tek kare sıçrama).
    if (this.ilk || kutup.lengthSq() < 1e-6) kutup.copy(kutupH);
    else {
      const ex = elHedef.x - omuz.x;
      const ey = elHedef.y - omuz.y;
      const ez = elHedef.z - omuz.z;
      const el = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
      const ax = ex / el;
      const ay = ey / el;
      const az = ez / el;
      const D = P[k.onkol];
      let px = D.x - omuz.x;
      let py = D.y - omuz.y;
      let pz = D.z - omuz.z;
      const iz = px * ax + py * ay + pz * az;
      px -= ax * iz;
      py -= ay * iz;
      pz -= az * iz;
      const pl = Math.sqrt(px * px + py * py + pz * pz);
      if (pl < 1e-4) kutup.copy(kutupH);
      else {
        // Kol katlıyken (el omza yakın) kutup yavaş döner: dirsek yerinde kalır, el yanından geçer
        const a = yaklas(karistir(3, 16, yumusak(0.45, 0.8, el / (O.pazu + O.onkol))), dt);
        px /= pl;
        py /= pl;
        pz /= pl;
        // Tam karşıt yönde iki yol eşitken dışa doğru dönülür
        const zit = px * kutupH.x + py * kutupH.y + pz * kutupH.z < -0.9 ? 0.4 : 0;
        kutup.set(px + (kutupH.x - px) * a, py + (kutupH.y - py) * a, pz + (kutupH.z - pz) * a + yan * zit * a);
        if (kutup.lengthSq() < 1e-6) kutup.copy(kutupH);
        else kutup.normalize();
      }
    }
    const kutupGercek = ikiKemik(omuz, elHedef, O.pazu, O.onkol, kutup, this._dirsek, this._bilekC);
    const ustYon = _t2.subVectors(this._dirsek, omuz).normalize();
    bazDonusu(isk.kolYon[i], GERI, ustYon, kutupGercek, Q[k.kol]);
    P[k.onkol].copy(this._dirsek);
    const altYon = _t3.subVectors(this._bilekC, this._dirsek).normalize();
    _q.setFromUnitVectors(ustYon, altYon);
    Q[k.onkol].copy(_q).multiply(Q[k.kol]);
    P[k.el].copy(this._bilekC);
    // El yönü: belirtilmişse avuç yönüne, yoksa ön kolu izler (avuç gövdeye döner)
    let hedefF;
    let hedefN;
    if (this._elYon[i]) {
      hedefF = this._hedefF[i];
      hedefN = this._hedefN[i];
    } else {
      hedefF = altYon;
      hedefN = dikBilesen(_t1.set(-0.25, 0, -yan), altYon, this._hedefN[i], GERI);
    }
    if (this.ilk) {
      this.elF[i].copy(hedefF);
      this.elN[i].copy(hedefN);
    }
    // Şut takibinde bilek hızla kırılır (bilek vuruşu)
    const sut = g.sut;
    const r = yaklas(sut && sut.birakildi ? 30 : g.sahip ? 26 : 16, dt);
    this.elF[i].lerp(hedefF, r).normalize();
    this.elN[i].lerp(hedefN, r).normalize();
    // Bilek bükülmesi sınırlı: parmak yönü ön kolla en çok ~78° açı yapar
    const F = this.elF[i];
    const aci = F.angleTo(altYon);
    if (aci > BILEK_SINIR) {
      const eksen = _t1.crossVectors(altYon, F);
      if (eksen.lengthSq() > 1e-10) {
        _q.setFromAxisAngle(eksen.normalize(), BILEK_SINIR);
        F.copy(altYon).applyQuaternion(_q);
      }
    }
    const N = dikBilesen(this.elN[i], F, _t2, hedefN);
    const c0 = this.elDinlenme[i];
    bazDonusu(c0.F, c0.N, F, N, Q[k.el]);
    // Parmaklar ve başparmak: el dönüşünün üstüne bükülme (topu kavrama, yumruk, açık el)
    if (this.ilk) this.parmakK[i] = this._parmakH[i];
    this.parmakK[i] += (this._parmakH[i] - this.parmakK[i]) * yaklas(14, dt);
    const pk = sinirla(this.parmakK[i], 0, 1);
    _q.setFromAxisAngle(this.parmakEksen[i], 1.25 * pk - 0.12);
    Q[k.parmak].copy(Q[k.el]).multiply(_q);
    isk.ileri(k.parmak);
    _q.setFromAxisAngle(this.basParmakEksen[i], -yan * 0.55 * pk);
    Q[k.basParmak].copy(Q[k.el]).multiply(_q);
    isk.ileri(k.basParmak);
  }

  // ------------------------------------------------ bacaklar
  _bacak(i) {
    const O = this.O;
    const H = O.H;
    const isk = this.isk;
    const P = isk.P;
    const Q = isk.Q;
    const bc = BACAK[i];
    const yan = YAN[i];
    isk.ileri(bc.uyluk);
    const kalcaEklem = P[bc.uyluk];
    const sapma = this._ayakS[i];
    const egimA = this._ayakE[i];
    // Ayak bileği: yerdeki dayanak noktasından topuk-parmak yuvarlanmasıyla. PROMPT-06: dayanak
    // tabanın gerçek ucu: topuk kalkarken parmak ekleminin kendisi (parmaklar yerde düz kalır),
    // topuk basarken dış tabanın topuk ucu. Önceden dayanak tabanın 3–5 mm içindeydi, taban yere giriyordu.
    const taban = this._ayakH[i];
    const cs = Math.cos(sapma);
    const sn = Math.sin(sapma);
    let pX;
    let pY;
    if (egimA >= 0) {
      pX = O.tabanX;
      pY = PARMAK_Y * H;
    } else {
      pX = TOPUK_UCU * H;
      pY = 0;
    }
    const rx = -pX;
    const ry = O.ayakY - pY;
    const ce = Math.cos(egimA);
    const se = Math.sin(egimA);
    const lx = pX + rx * ce + ry * se;
    const ly = pY - rx * se + ry * ce;
    const hedef = _t1.set(taban.x + lx * cs, taban.y + ly, taban.z + lx * sn);
    // Diz yönü: ayak ucuyla aynı, hafif dışa; geniş savunma ve perde duruşunda daha dışa
    const kutup = _t2.set(Math.cos(sapma), 0.05, Math.sin(sapma) + yan * (0.12 + 0.45 * this.savunmaK + 0.3 * this.perdeK)).normalize();
    // Yumuşak IK: diz tam gerilip kilitlenmez ve erişim sınırında karede sıçramaz
    const L = O.uyluk + O.baldir;
    const hx = hedef.x - kalcaEklem.x;
    const hy = hedef.y - kalcaEklem.y;
    const hz = hedef.z - kalcaEklem.z;
    const dH = Math.sqrt(hx * hx + hy * hy + hz * hz);
    const ds = 0.97 * L;
    if (dH > ds) {
      const o = (ds + 0.025 * L * (1 - Math.exp(-(dH - ds) / (0.025 * L)))) / dH;
      hedef.set(kalcaEklem.x + hx * o, kalcaEklem.y + hy * o, kalcaEklem.z + hz * o);
    }
    const kutupGercek = ikiKemik(kalcaEklem, hedef, O.uyluk, O.baldir, kutup, this._diz, this._bilekB);
    const ustYon = _t3.subVectors(this._diz, kalcaEklem).normalize();
    bazDonusu(ASAGI, ILERI, ustYon, kutupGercek, Q[bc.uyluk]);
    P[bc.baldir].copy(this._diz);
    const altYon = _t4.subVectors(this._bilekB, this._diz).normalize();
    _q.setFromUnitVectors(ustYon, altYon);
    Q[bc.baldir].copy(_q).multiply(Q[bc.uyluk]);
    P[bc.ayak].copy(this._bilekB);
    ayakYonelimi(Q[bc.ayak], sapma, egimA);
    isk.ileri(bc.parmak);
    // Topuk kalkıkken parmaklar yere paralel kalır
    const parmakEgim = egimA > 0 ? egimA * (1 - this.havadaK) : 0;
    ayakYonelimi(Q[bc.parmak], sapma, egimA - parmakEgim);
  }
}
