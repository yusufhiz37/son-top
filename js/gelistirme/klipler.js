// Karakter inceleme ekranı ve testler için animasyon klipleri.
// Her klip, mac.js'deki oyuncu nesnesinin biçiminde sahte bir oyuncu ve maç durumu üretir;
// model bunları oyundakiyle aynı yoldan (simGirdisi) okur. Oyuncu yerinde koşar (koşu bandı):
// konum sabit kalır, hız ve adım uzunluğu ilerler. Three.js ve DOM kullanmaz.
import { ZAMANLAMA } from '../oyun/sut.js';
import { SAHA } from '../oyun/saha.js';

export const KLIPLER = [
  { id: 'bekleme', ad: 'Bekleme' },
  { id: 'yuruyus', ad: 'Yürüyüş' },
  { id: 'kosu', ad: 'Koşu' },
  { id: 'hizliKosu', ad: 'Hızlı koşu' },
  { id: 'geri', ad: 'Geri geri koşu' },
  { id: 'savunma', ad: 'Savunma kayması' },
  { id: 'surme', ad: 'Yerinde top sürme' },
  { id: 'kosuSurme', ad: 'Koşarak top sürme' },
  { id: 'sut', ad: 'Sıçrayarak şut' },
  { id: 'turnike', ad: 'Turnike' },
  { id: 'smac', ad: 'Smaç' },
  { id: 'capraz', ad: 'Çapraz top sürme (el değiştirme)' },
  { id: 'yonDegistir', ad: 'Koşuda yön değiştirme' },
  { id: 'aniDurma', ad: 'Hızlı koşudan ani duruş' },
  { id: 'pas', ad: 'Göğüs pası' },
  { id: 'yanPas', ad: 'Yana pas (gövde döner)' },
  { id: 'yakalama', ad: 'Pas karşılama' },
  { id: 'blok', ad: 'Blok' },
  { id: 'ribaund', ad: 'Ribaund hazırlığı ve topu alma' },
  { id: 'kutlama', ad: 'Kutlama (maçtaki gibi sıra ile)' },
  { id: 'kutlamaYumruk', ad: 'Kutlama: yumruk', kutlama: 'yumruk' },
  { id: 'kutlamaArkadas', ad: 'Kutlama: takım arkadaşına dönme', kutlama: 'arkadas' },
  { id: 'kutlamaOnay', ad: 'Kutlama: baş onayı', kutlama: 'onay' },
  { id: 'kutlamaIkiKol', ad: 'Kutlama: iki kol (maçı bitiren basket)', kutlama: 'ikiKol' },
  { id: 'kutlamaSicrama', ad: 'Kutlama: kontrollü sıçrama (maçı bitiren basket)', kutlama: 'sicrama' },
  // PROMPT-06
  { id: 'sektirmePas', ad: 'Sektirme pası' },
  { id: 'uzunPas', ad: 'Uzun pas (baş üstünden)' },
  { id: 'hizliSurme', ad: 'Deparda top sürme (top önde)' },
  { id: 'baskiSurme', ad: 'Baskı altında top sürme (savunmacı yanda)' },
  { id: 'surmeDurus', ad: 'Top sürerken ani duruş' },
  { id: 'turnikeSol', ad: 'Turnike, pota sağda (sol el)' },
  { id: 'kosuKutlama', ad: 'Basket sonrası geri koşu (hafif yumruk)' },
  { id: 'perde', ad: 'Perde (sabit, geniş duruş)' },
];

/** Pas kliplerinin pas türü */
const PAS_TURU = { pas: 'gogus', yanPas: 'gogus', sektirmePas: 'sektirme', uzunPas: 'uzun' };

/** Klibin zorladığı kutlama türü (yoksa null: animasyon kendi sırasıyla seçer) */
export function klipKutlamasi(id) {
  return KLIPLER.find((k) => k.id === id)?.kutlama ?? null;
}

/** İnceleme ekranında pota önde, 6 m ileride */
export const KLIP_POTA = { x: 6, y: SAHA.cemberY, z: 0 };

function yeniOyuncu() {
  return {
    id: 'inceleme', takim: 0, x: 0, z: 0, onX: 0, onZ: 0, vx: 0, vz: 0, y: 0, yon: 0, onY: 0, onYon: 0,
    adim: 0, eylem: null, bakis: null, kutlama: 0, inbound: false, surmeFazi: 0, ziplama: null, perde: false,
  };
}

export class KlipOynatici {
  constructor(id) {
    this.id = id;
    this.o = yeniOyuncu();
    // Top elde değilken ileride, göğüs hizasında (başka bir oyuncuda gibi): sporcu yere değil ileriye bakar
    this.top = { sahip: null, durum: 'serbest', pas: null, x: 6, y: 1.2, z: 0.4, vx: 0, vy: 0, vz: 0 };
    // Kutlamada dönülecek takım arkadaşı: sağ önde 2,5 m
    this.arkadas = { id: 'arkadas', takim: 0, x: 1.6, z: 1.9 };
    // Savunmacı (baskılı sürme klibinde yakında, diğerlerinde uzakta)
    this.savunmaci = { id: 'savunmaci', takim: 1, x: 30, z: 0 };
    this.rakipler = [this.savunmaci];
    // Turnike (sol el) klibinde pota sağ yanda: animasyon dış eli seçer
    const pota = id === 'turnikeSol' ? { x: KLIP_POTA.x, y: KLIP_POTA.y, z: 1.6 } : KLIP_POTA;
    this.mac = {
      top: this.top,
      hucumTakimi: 0,
      durum: 'oyun',
      pota: () => pota,
      oyuncular: [this.o, this.arkadas],
      rakipleri: () => this.rakipler,
    };
    this.t = 0;
    this.evre = 0;
    this.evreT = 0;
    /** Topun elden çıktığı an (inceleme ekranı topu buradan uçurur) */
    this.birakis = null;
    /** Şut kliplerinde top bırakıldıktan sonra yeniden ele gelmeden önceki bekleme (s) */
    this.donusSuresi = 1.1;
    this._kur();
  }

  _kur() {
    const o = this.o;
    const top = this.top;
    o.vx = o.vz = 0;
    o.eylem = null;
    o.kutlama = 0;
    o.bakis = null;
    o.perde = false;
    this.mac.hucumTakimi = 0;
    top.sahip = null;
    top.durum = 'serbest';
    top.pas = null;
    o.yon = 0;
    switch (this.id) {
      case 'surme':
      case 'kosuSurme':
      case 'capraz':
      case 'sut':
      case 'turnike':
      case 'smac':
      case 'pas':
      case 'yanPas':
      case 'sektirmePas':
      case 'uzunPas':
      case 'hizliSurme':
      case 'baskiSurme':
      case 'surmeDurus':
      case 'turnikeSol':
        top.sahip = o;
        top.durum = 'elde';
        break;
      case 'perde':
        o.perde = true;
        break;
      case 'savunma':
        // Rakip hücumda, karşıdaki adam 1,6 m önde
        this.mac.hucumTakimi = 1;
        o.bakis = { takim: 1, x: 1.6, z: 0, eylem: null };
        break;
      default:
        break;
    }
    this.evre = 0;
    this.evreT = 0;
  }

  get kutlamaKlibi() {
    return this.id.startsWith('kutlama');
  }

  /** Bir zaman adımı ilerletir */
  ilerle(dt) {
    const o = this.o;
    const top = this.top;
    this.t += dt;
    this.evreT += dt;
    this.birakis = null;
    let hiz = 0;
    let yonX = 1;
    let yonZ = 0;
    switch (this.id) {
      case 'yuruyus': hiz = 1.4; break;
      case 'kosu': hiz = 4.2; break;
      case 'hizliKosu': hiz = 6.1; break;
      case 'geri': hiz = 2.2; yonX = -1; break;
      case 'kosuSurme': hiz = 4; break;
      case 'hizliSurme': hiz = 6; break;
      case 'kosuKutlama': hiz = 4.5; break;
      case 'baskiSurme': {
        // Yavaş sürüş; savunmacı 1,1 m'de, 2 sn'de bir sağdan sola geçer
        hiz = 1;
        const s = Math.floor(this.t / 2) % 2 ? -1 : 1;
        this.savunmaci.x = 0.8;
        this.savunmaci.z = 0.7 * s;
        break;
      }
      case 'surmeDurus': {
        // Top sürerek koşu → 0,3 sn'de duruş → yerinde sürme
        const tc = this.t % 2.8;
        hiz = tc < 1.4 ? 5 * Math.min(1, tc / 0.5) : tc < 1.7 ? 5 * (1 - (tc - 1.4) / 0.3) : 0;
        break;
      }
      case 'capraz': {
        // Çapraz sürüş: 1,6 sn'de bir sağ çapraza, sonra sol çapraza (gövde öne bakar)
        const s = Math.floor(this.t / 1.6) % 2 ? -1 : 1;
        hiz = 3;
        yonX = 0.55;
        yonZ = 0.835 * s;
        break;
      }
      case 'yonDegistir': {
        // Koşarken 1,3 sn'de bir keskin yön değişimi: yavaşla, dön, hızlan
        const n = Math.floor(this.t / 1.3);
        const tc = this.t - n * 1.3;
        const hedef = n % 2 ? 0.8 : -0.8;
        o.yon += (hedef - o.yon) * (1 - Math.exp(-9 * dt));
        hiz = 4.6 * (1 - 0.55 * Math.exp(-tc / 0.2));
        yonX = Math.cos(o.yon);
        yonZ = Math.sin(o.yon);
        break;
      }
      case 'aniDurma': {
        // Hızlı koşu → 0,3 sn'de duruş → bekleme
        const tc = this.t % 2.8;
        hiz = tc < 1.4 ? 6.2 * Math.min(1, tc / 0.5) : tc < 1.7 ? 6.2 * (1 - (tc - 1.4) / 0.3) : 0;
        break;
      }
      case 'savunma': {
        // Yan yan kayma: sağa ve sola gidip gelir
        const s = Math.sin(this.t * 1.4);
        hiz = 2.4 * Math.min(1, Math.abs(s) * 1.6);
        yonX = 0;
        yonZ = Math.sign(s) || 1;
        o.bakis.eylem = Math.sin(this.t * 0.5) > 0.85 ? { tur: 'sut' } : null;
        break;
      }
      default: break;
    }
    if (this.id === 'capraz') {
      // Maçtaki gibi ivme sınırlı: yön bir karede tersine dönmez
      const k = 1 - Math.exp(-7 * dt);
      o.vx += (hiz * yonX - o.vx) * k;
      o.vz += (hiz * yonZ - o.vz) * k;
      hiz = Math.hypot(o.vx, o.vz);
    } else {
      o.vx = hiz * yonX;
      o.vz = hiz * yonZ;
    }
    o.adim += hiz * dt;
    if (this.kutlamaKlibi || this.id === 'kosuKutlama') {
      // 1,6 sn kutlama, 0,8 sn ara; maçtaki gibi her basket yeni bir kutlama başlatır.
      // Sade türler normal basket (1,4 sn), büyük türler maçı bitiren basket (2,5 sn) değeriyle.
      const n = Math.floor(this.t / 2.4);
      const tc = this.t - n * 2.4;
      const tur = klipKutlamasi(this.id);
      const buyuk = tur ? tur === 'ikiKol' || tur === 'sicrama' : this.id !== 'kosuKutlama' && n % 3 === 2;
      o.kutlama = tc < 1.6 ? (buyuk ? 2.5 : 1.4) - tc * 0.4 : 0;
    }

    // Top sürme fazı
    if (top.sahip === o && !o.eylem) {
      const periyot = 0.62 - Math.min(0.18, hiz * 0.03);
      o.surmeFazi = (o.surmeFazi + dt / periyot) % 1;
    }

    switch (this.id) {
      case 'sut':
      case 'turnike':
      case 'smac':
      case 'turnikeSol':
        this._sutKlibi(dt);
        break;
      case 'pas':
      case 'yanPas':
      case 'sektirmePas':
      case 'uzunPas':
        this._pasKlibi(dt);
        break;
      case 'ribaund':
        this._ribaundKlibi(dt);
        break;
      case 'yakalama':
        this._yakalamaKlibi(dt);
        break;
      case 'blok':
        this._blokKlibi(dt);
        break;
      default:
        break;
    }
    this._ziplamaIlerle(dt);
    this._topIlerle(dt);
  }

  _ziplamaIlerle(dt) {
    const o = this.o;
    if (!o.ziplama) return;
    const z = o.ziplama;
    z.t += dt;
    if (z.t >= z.sure) {
      o.ziplama = null;
      o.y = 0;
    } else {
      o.y = z.h * Math.sin((Math.PI * z.t) / z.sure);
    }
  }

  _sutKlibi(dt) {
    const o = this.o;
    const tur = this.id === 'turnikeSol' ? 'turnike' : this.id;
    const Z = ZAMANLAMA[tur];
    if (this.evre === 0) {
      // Top sürerken hazırlan
      if (this.evreT > 0.9) {
        this.evre = 1;
        this.evreT = 0;
        o.eylem = { tur: 'sut', sutTuru: tur, t: 0, zipladi: false, birakildi: false };
      }
      return;
    }
    if (this.evre === 1) {
      const e = o.eylem;
      e.t += dt;
      if (!e.zipladi && e.t >= Z.toplanma) {
        e.zipladi = true;
        o.ziplama = { t: 0, sure: Z.havada, h: Z.ziplama };
      }
      const birak = Z.toplanma + Z.havada * (tur === 'sut' ? 0.52 : 0.6);
      if (!e.birakildi && e.t >= birak) {
        e.birakildi = true;
        this.top.sahip = null;
        this.top.durum = 'ucus';
        this.birakis = tur === 'smac' ? 'smac' : 'sut';
      }
      if (e.birakildi && !o.ziplama && e.t > Z.toplanma) {
        o.eylem = null;
        this.evre = 2;
        this.evreT = 0;
      }
      return;
    }
    if (this.evreT > this.donusSuresi) {
      this.top.sahip = o;
      this.top.durum = 'elde';
      this.evre = 0;
      this.evreT = 0;
    }
  }

  _pasKlibi(dt) {
    const o = this.o;
    if (this.evre === 0) {
      // Topu iki elle tut
      if (!o.eylem) o.eylem = { tur: 'yakala', t: 0 };
      o.eylem.t = Math.min(0.2, o.eylem.t + dt);
      if (this.evreT > 0.7) {
        this.evre = 1;
        this.evreT = 0;
        const pasTur = PAS_TURU[this.id] ?? 'gogus';
        o.eylem = { tur: 'pas', t: 0, pasTur };
        this.top.pas = { veren: o, alan: null, tur: pasTur, hedef: this.id === 'yanPas' ? { x: 2.4, z: 3.2 } : { x: 6, z: 0 } };
      }
      return;
    }
    if (this.evre === 1) {
      o.eylem.t += dt;
      if (this.top.sahip === o && o.eylem.t >= 0.12) {
        this.top.sahip = null;
        this.top.durum = 'ucus';
        this.birakis = 'pas';
      }
      if (o.eylem.t > 0.3) {
        o.eylem = null;
        this.top.pas = null;
        this.evre = 2;
        this.evreT = 0;
      }
      return;
    }
    if (this.evreT > 0.9) {
      this.top.sahip = o;
      this.top.durum = 'elde';
      this.evre = 0;
      this.evreT = 0;
    }
  }

  _yakalamaKlibi(dt) {
    const o = this.o;
    const top = this.top;
    if (this.evre === 0) {
      // Top karşıdan gelir
      top.durum = 'pas';
      top.pas = { alan: o };
      const k = Math.min(1, this.evreT / 0.9);
      top.x = 7 - 6.6 * k;
      top.y = 1.3 + 0.5 * Math.sin(Math.PI * k);
      top.z = 0.05;
      if (k >= 1) {
        this.evre = 1;
        this.evreT = 0;
        top.sahip = o;
        top.durum = 'elde';
        top.pas = null;
        o.eylem = { tur: 'yakala', t: 0 };
      }
      return;
    }
    if (this.evre === 1) {
      if (o.eylem) {
        o.eylem.t += dt;
        if (o.eylem.t > 0.25) o.eylem = null;
      }
      if (this.evreT > 0.8) {
        top.sahip = null;
        top.durum = 'serbest';
        top.x = 7;
        top.y = 1.3;
        this.evre = 2;
        this.evreT = 0;
      }
      return;
    }
    if (this.evreT > 0.5) {
      this.evre = 0;
      this.evreT = 0;
    }
  }

  _ribaundKlibi(dt) {
    const o = this.o;
    const top = this.top;
    if (this.evre === 0) {
      // İskalanan top çemberden sekip yukarıdan iner (oyuncu yerinde, sıçrama yok: maçta da yok)
      top.durum = 'serbest';
      top.sahip = null;
      const k = Math.min(1, this.evreT / 1.1);
      top.x = 1.6 - 1.15 * k;
      top.z = 0.25 - 0.2 * k;
      top.y = 3.6 + 0.5 * Math.sin(Math.PI * k * 0.6) - 2.3 * k * k;
      if (k >= 1) {
        this.evre = 1;
        this.evreT = 0;
        top.sahip = o;
        top.durum = 'elde';
        o.eylem = { tur: 'yakala', t: 0 };
      }
      return;
    }
    if (this.evre === 1) {
      if (o.eylem) {
        o.eylem.t += dt;
        if (o.eylem.t > 0.25) o.eylem = null;
      }
      if (this.evreT > 0.9) {
        top.sahip = null;
        top.durum = 'serbest';
        top.y = 3.6;
        this.evre = 2;
        this.evreT = 0;
      }
      return;
    }
    if (this.evreT > 0.5) {
      this.evre = 0;
      this.evreT = 0;
    }
  }

  _blokKlibi() {
    const o = this.o;
    if (this.evre === 0 && this.evreT > 0.6) {
      this.evre = 1;
      this.evreT = 0;
      o.eylem = { tur: 'blok', t: 0 };
      o.ziplama = { t: 0, sure: 0.72, h: 0.62 };
    } else if (this.evre === 1 && !o.ziplama) {
      o.eylem = null;
      this.evre = 0;
      this.evreT = 0;
    }
  }

  /** Topu verilen konumdan, klibe uygun hızla bırakır */
  topuUcur(x, y, z) {
    const top = this.top;
    top.x = x;
    top.y = y;
    top.z = z;
    if (this.birakis === 'pas') {
      const h = top.pas?.hedef ?? { x: 6, z: 0 };
      const a = Math.atan2(h.z - z, h.x - x);
      top.vx = 7 * Math.cos(a);
      top.vy = 1.2;
      top.vz = 7 * Math.sin(a);
    } else {
      // Potaya yay çizen atış
      const t = this.birakis === 'smac' ? 0.25 : 1.05;
      const dx = KLIP_POTA.x - x;
      top.vx = dx / t;
      top.vz = (KLIP_POTA.z - z) / t;
      top.vy = (KLIP_POTA.y - y + 0.5 * 9.81 * t * t) / t;
    }
  }

  _topIlerle(dt) {
    const top = this.top;
    if (top.durum !== 'ucus') return;
    top.vy -= 9.81 * dt;
    top.x += top.vx * dt;
    top.y += top.vy * dt;
    top.z += top.vz * dt;
    if (top.y < SAHA.topR) {
      top.y = SAHA.topR;
      top.vy = Math.abs(top.vy) * 0.6;
      top.vx *= 0.8;
      top.vz *= 0.8;
    }
  }
}
