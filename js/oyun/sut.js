// Şut modeli. Başarı; zamanlama hatası, mesafe, o mesafedeki yetenek ve
// savunmacının uzaklığı ile açısından gelen bir nişan hatasına (sigma, metre) dönüşür.
// Hata örneklenir, top gerçek fizikle uçar; isabeti fizik belirler.
import { SAHA, potaMerkezi, yerel, aciFarki } from './saha.js';
import { G, topAdimi } from './fizik.js';

/** Bırakma göstergesi: sure saniyede 0 → 1 dolar, pencere ideal aralıktır. */
export const ZAMANLAMA = Object.freeze({
  sut: { sure: 0.95, pencere: [0.62, 0.76], toplanma: 0.14, havada: 0.86, ziplama: 0.42 },
  turnike: { sure: 0.72, pencere: [0.52, 0.8], toplanma: 0.18, havada: 0.68, ziplama: 0.6 },
  smac: { sure: 0.58, pencere: [0.4, 0.85], toplanma: 0.15, havada: 0.72, ziplama: 0.82 },
});

/** Gösterge değerini sınıflandırır: erken | tam | kusursuz | gec */
export function zamanlamaDegerlendir(tur, m) {
  const [a, b] = ZAMANLAMA[tur].pencere;
  const orta = (a + b) / 2;
  if (m < a) return { sinif: 'erken', sapma: a - m };
  if (m > b) return { sinif: 'gec', sapma: m - b };
  if (Math.abs(m - orta) <= 0.022) return { sinif: 'kusursuz', sapma: 0 };
  return { sinif: 'tam', sapma: 0 };
}

/**
 * Savunma baskısı 0..1. Önümdeki savunmacı tam etkiler, yandaki daha az,
 * arkamdaki çok az. Erişimi yüksek savunmacının etki alanı geniştir.
 * @param {{x:number,z:number}} sutcu
 * @param {{x:number,z:number}} pota
 * @param {Array<{x:number,z:number,erisim:number,blokErisim?:boolean,ziplamaY?:number}>} savunmacilar
 */
export function baskiHesapla(sutcu, pota, savunmacilar) {
  const hx = pota.x - sutcu.x;
  const hz = pota.z - sutcu.z;
  const hd = Math.hypot(hx, hz) || 1;
  let en = 0;
  let ikinci = 0;
  for (const s of savunmacilar) {
    const dx = s.x - sutcu.x;
    const dz = s.z - sutcu.z;
    const d = Math.hypot(dx, dz);
    const menzil = (s.blokErisim ? 1.35 : 1) * (1.6 + 0.4 * (s.erisim / 100));
    if (d > menzil) continue;
    // 1 m önde duran savunmacı ~0,45; burun buruna ~0,8; 1,5 m ~0,15 baskı verir
    const yakinlik = Math.pow(Math.min(1, Math.max(0, (menzil - d) / (menzil - 0.45))), 1.5);
    const cos = d < 1e-6 ? 1 : (dx * hx + dz * hz) / (d * hd);
    let aci;
    if (cos >= 0.7) aci = 1;
    else if (cos >= -0.3) aci = 0.35 + 0.65 * ((cos + 0.3) / 1.0);
    else aci = 0.12;
    const sicrama = s.ziplamaY ? Math.min(0.2, s.ziplamaY * 0.35) : 0;
    const b = Math.min(1, yakinlik * aci * (0.7 + 0.25 * (s.erisim / 100)) + sicrama * aci * yakinlik);
    if (b > en) {
      ikinci = en;
      en = b;
    } else if (b > ikinci) ikinci = b;
  }
  return Math.min(1, en + ikinci * 0.25);
}

/** Pota yakınında aynı düğme: smaç, turnike ya da normal şut */
export function sutTuruSec({ mesafe, potayaDogruHiz, onuAcik, atletizm, ozel }) {
  const smacMenzil = (ozel === 'gucluGiris' ? 2.45 : 1.9) * (0.75 + 0.35 * (atletizm / 100));
  if (mesafe <= smacMenzil && onuAcik && atletizm >= 55 && potayaDogruHiz > -0.6) return 'smac';
  if (mesafe <= 3.1) return 'turnike';
  return 'sut';
}

function mesafeTabani(m) {
  return 0.05 + 0.01 * m + (m > 7.3 ? 0.025 * Math.pow(m - 7.3, 1.6) : 0);
}

/** Şutçu için mesafeye uygun yetenek puanı */
export function yetenekPuani(nitelik, tur, mesafe, deger) {
  // PROMPT-07: takım kadrolarında turnike ve smaç ayrı becerilerdir (Beşini Seç oyuncularında yakın kullanılır)
  if (tur === 'turnike' && nitelik.turnike != null) return Math.round(0.5 * nitelik.yakin + 0.5 * nitelik.turnike);
  if (tur === 'smac' && nitelik.smac != null) return Math.round(0.4 * nitelik.yakin + 0.6 * nitelik.smac);
  if (tur !== 'sut' || mesafe < 3) return nitelik.yakin;
  if (deger === 3 || mesafe > 6.6) return nitelik.uzak;
  return nitelik.orta;
}

/**
 * Nişan hatası (metre, çember düzleminde standart sapma).
 * @param {object} p
 * @param {'sut'|'turnike'|'smac'} p.tur
 * @param {number} p.mesafe Potaya yatay mesafe
 * @param {number} p.deger 2 | 3
 * @param {object} p.nitelik Oyuncu nitelikleri
 * @param {string} p.ozel Özel yetenek kodu
 * @param {{sinif:string, sapma:number}} p.zamanlama
 * @param {number} p.baski 0..1
 * @param {number} p.hiz Toplanma anındaki hız (m/s)
 * @param {boolean} p.geriAdim Potadan uzaklaşırken mi attı
 * @param {boolean} p.donus Sırtı dönükken dönüp mü attı
 * @param {number} p.yanMesafe |v| (kanat/köşe ölçüsü)
 */
export function sutSigmasi(p) {
  const { tur, mesafe, deger, nitelik, ozel, zamanlama, baski } = p;
  let s;
  if (tur === 'smac') s = 0.022;
  else if (tur === 'turnike') s = 0.075 + 0.018 * mesafe;
  else {
    const etkin = ozel === 'uzakSut' && mesafe > 6.5 ? 6.5 + (mesafe - 6.5) * 0.5 : mesafe;
    s = mesafeTabani(etkin);
  }
  const puan = yetenekPuani(nitelik, tur, mesafe, deger);
  s *= 1.42 - 0.62 * (puan / 100);

  if (tur === 'sut') {
    const hareketsizlik = ozel === 'geriCekilme' && p.geriAdim;
    if (!hareketsizlik) s *= 1 + 0.07 * Math.min(6, p.hiz || 0);
    if (ozel === 'geriCekilme' && p.geriAdim) s *= 0.88;
    if (ozel === 'durarakSut' && (p.hiz || 0) < 0.6) s *= 0.85;
    if (ozel === 'kanatSutu' && (p.yanMesafe || 0) > 3) s *= 0.88;
    if (ozel === 'ortaMesafe' && deger === 2 && mesafe >= 3.5) s *= 0.8;
  }
  if (ozel === 'sirtiDonuk' && mesafe < 3.2 && p.donus) s *= 0.75;

  if (zamanlama.sinif === 'kusursuz') s *= baski < 0.2 ? 0.72 : 0.82;
  else if (zamanlama.sinif === 'tam') s *= 0.92;
  else s *= 1 + 4.5 * zamanlama.sapma;

  // Turnikede savunma topu çok daha az bozar: vücut teması değil, yalnızca erişim önemli
  const baskiEtkisi = tur === 'sut' ? 0.95 : ozel === 'gucluGiris' ? 0.4 : 0.7;
  s *= 1 + baskiEtkisi * baski;
  return s;
}

/**
 * Verilen kalkış açısıyla (derece) hedefe ulaşan hız.
 * @returns {{vx:number, vy:number, vz:number, sure:number}}
 */
export function atisHizi(bas, hedef, aciDerece) {
  const dx = hedef.x - bas.x;
  const dz = hedef.z - bas.z;
  const d = Math.hypot(dx, dz);
  const dy = hedef.y - bas.y;
  if (d < 0.05) return { vx: 0, vy: dy > 0 ? Math.sqrt(2 * G * dy) : -1, vz: 0, sure: 0.3 };
  let aci = (aciDerece * Math.PI) / 180;
  for (let i = 0; i < 14; i++) {
    const c = Math.cos(aci);
    const pay = d * Math.tan(aci) - dy;
    if (pay > 0.03) {
      const v = Math.sqrt((G * d * d) / (2 * c * c * pay));
      const yatay = v * c;
      return { vx: (yatay * dx) / d, vy: v * Math.sin(aci), vz: (yatay * dz) / d, sure: d / yatay };
    }
    aci = Math.min(1.45, aci + 0.07);
  }
  return { vx: dx, vy: 6, vz: dz, sure: 1 };
}

/** Panyaya vurup hedefe (çember merkezi + hata) düşecek hızı yinelemeli arar. */
export function panyaNisani(bas, hedef, isaret, aciDerece = 58) {
  const duzlem = isaret * (SAHA.panyaX - SAHA.topR);
  const aynaX = 2 * duzlem - hedef.x;
  const oran = (duzlem - bas.x) / (aynaX - bas.x || 1e-6);
  let bz = bas.z + (hedef.z - bas.z) * oran;
  let by = SAHA.cemberY + 0.36;
  let enIyi = null;
  for (let i = 0; i < 9; i++) {
    bz = Math.max(-SAHA.panyaYariEn + 0.15, Math.min(SAHA.panyaYariEn - 0.15, bz));
    by = Math.max(SAHA.cemberY + 0.12, Math.min(SAHA.panyaUstY - 0.12, by));
    const v = atisHizi(bas, { x: duzlem, y: by, z: bz }, aciDerece);
    const top = { x: bas.x, y: bas.y, z: bas.z, vx: v.vx, vy: v.vy, vz: v.vz, fileIcinde: 0 };
    const olaylar = [];
    let panya = false;
    let kesisim = null;
    for (let t = 0; t < 2.2; t += 1 / 240) {
      const oy = top.y;
      const ox = top.x;
      const oz = top.z;
      topAdimi(top, 1 / 240, olaylar);
      if (!panya && olaylar.some((o) => o.tur === 'panya')) panya = true;
      if (panya && oy > hedef.y && top.y <= hedef.y) {
        const k = (oy - hedef.y) / (oy - top.y);
        kesisim = { x: ox + (top.x - ox) * k, z: oz + (top.z - oz) * k };
        break;
      }
    }
    if (!kesisim) {
      by -= 0.06;
      continue;
    }
    const hata = Math.hypot(kesisim.x - hedef.x, kesisim.z - hedef.z);
    if (!enIyi || hata < enIyi.hata) enIyi = { hata, v };
    if (hata < 0.012) break;
    const asma = isaret * (hedef.x - kesisim.x);
    by -= asma * 0.55;
    bz -= (kesisim.z - hedef.z) * 0.85;
  }
  return enIyi && enIyi.hata < 0.12 ? enIyi.v : null;
}

/** Bu açı ve konumda panyalı turnike mantıklı mı? */
export function panyaUygunMu(x, z, isaret) {
  const { u, v } = yerel(x, z, isaret);
  const aci = Math.atan2(Math.abs(v), Math.max(0.05, u));
  const d = Math.hypot(u, v);
  return d > 0.9 && d < 3.4 && aci > 0.42 && aci < 1.25;
}

/**
 * Şutun çıkış hızını hesaplar. Hata örneklenir, sonucu fizik belirler.
 * @returns {{vx:number,vy:number,vz:number,sigma:number,panyaNisan:boolean}}
 */
export function sutCikisi({ bas, isaret, tur, sigma, rastgele, panyaIste }) {
  const pota = potaMerkezi(isaret);
  const dx = pota.x - bas.x;
  const dz = pota.z - bas.z;
  const d = Math.hypot(dx, dz) || 1;
  const yx = dx / d;
  const yz = dz / d;
  const derinlik = rastgele.gauss() * sigma;
  const yan = rastgele.gauss() * sigma * 0.75;
  const hedef = { x: pota.x + yx * derinlik - yz * yan, y: pota.y, z: pota.z + yz * derinlik + yx * yan };

  if (tur === 'smac') {
    // Top çemberin hemen üstünden aşağı bastırılır
    const vy = -2.6;
    const h = bas.y - pota.y;
    const t = (vy + Math.sqrt(vy * vy + 2 * G * h)) / G;
    return { vx: (hedef.x - bas.x) / t, vy, vz: (hedef.z - bas.z) / t, sigma, panyaNisan: false };
  }
  if (tur === 'turnike' && panyaIste) {
    const v = panyaNisani(bas, hedef, isaret, 56);
    if (v) return { ...v, sigma, panyaNisan: true };
  }
  const aci = tur === 'turnike' ? 63 : Math.max(47, Math.min(56, 58 - 1.2 * d));
  const v = atisHizi(bas, hedef, aci);
  return { vx: v.vx, vy: v.vy, vz: v.vz, sigma, panyaNisan: false };
}

/** Yapay zekâ için bırakma zamanı: yetenekli oyuncu pencereye daha sık denk getirir. */
export function yapayZekaBirakmasi(tur, puan, rastgele) {
  const [a, b] = ZAMANLAMA[tur].pencere;
  const orta = (a + b) / 2;
  const sapma = 0.058 - 0.026 * (puan / 100);
  return Math.max(0.2, Math.min(1, orta + rastgele.gauss() * sapma));
}

// Sigma → isabet olasılığı (fizik simülasyonuyla ölçülmüş tablo; araclar/kalibrasyon ile üretildi)
const ISABET_TABLOSU = {
  sut: [[0.02, 0.95], [0.05, 0.75], [0.08, 0.59], [0.11, 0.48], [0.14, 0.36], [0.18, 0.255], [0.25, 0.14], [0.35, 0.1], [0.5, 0.06]],
  turnike: [[0.02, 1], [0.05, 0.99], [0.08, 0.94], [0.11, 0.81], [0.14, 0.67], [0.18, 0.55], [0.25, 0.34], [0.35, 0.2], [0.5, 0.1]],
  smac: [[0.02, 1], [0.05, 0.98], [0.1, 0.8], [0.2, 0.32], [0.4, 0.1]],
};

/** Yapay zekânın karar verirken kullandığı tahmini isabet olasılığı */
export function isabetTahmini(sigma, tur = 'sut') {
  const t = ISABET_TABLOSU[tur] || ISABET_TABLOSU.sut;
  if (sigma <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    if (sigma <= t[i][0]) {
      const [s0, p0] = t[i - 1];
      const [s1, p1] = t[i];
      return p0 + ((sigma - s0) / (s1 - s0)) * (p1 - p0);
    }
  }
  return t[t.length - 1][1];
}

export { aciFarki };
