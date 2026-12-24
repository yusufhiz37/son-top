// Bir basket olayından spiker repliği seçer. Saf mantık: ses çalmaz.
// Replik yalnızca olay gerçekleştikten sonra (top fileden geçince) ve olayın türüne uyuyorsa aday olur:
// ikilikte üçlük cümlesi, sıradan şutta smaç cümlesi, rakibin basketinde başka oyuncunun adı çıkmaz.
import { oyuncuBul, okunusaCevir, oyuncuReplikleri } from '../veri/kadro.js';

/** Özel anons koşulu bu şutta gerçekleşti mi? */
export function ozelKosulSaglandi(kosul, olay) {
  const s = olay.sut || {};
  const d = olay.deger;
  switch (kosul) {
    case 'uzakUcluk': return d === 3 && s.mesafe >= 8.2;
    case 'panyaliTurnike': return s.tur === 'turnike' && s.panya === true;
    case 'koseUclugu': return d === 3 && s.kose === true;
    case 'sureSonu': return s.sonSaniyeler === true;
    case 'smac': return s.tur === 'smac';
    case 'geriAdimUcluk': return d === 3 && s.geriAdim === true;
    case 'ikinciSans': return s.ikinciSans === true;
    case 'ortaMesafe': return d === 2 && s.tur === 'sut' && s.mesafe >= 3.5;
    case 'donusluBitiris': return d === 2 && s.donus === true && s.mesafe < 3.2;
    case 'yakinIsabet': return d === 2 && s.tur !== 'smac' && s.mesafe < 3.0;
    default: return false;
  }
}

/** Replik türü bu basket için doğru mu? (REPLIK_TURLERI, kadro.js) */
export function turUygun(tur, olay) {
  const s = olay.sut || {};
  switch (tur) {
    case 'uc': return olay.deger === 3;
    case 'iki': return olay.deger === 2;
    case 'yakin': return olay.deger === 2 && (s.tur === 'turnike' || s.tur === 'smac' || s.mesafe < 2.0);
    case 'smac': return olay.deger === 2 && s.tur === 'smac';
    case 'genel': return olay.deger === 2 || olay.deger === 3;
    default: return false;
  }
}

/**
 * Ek koşul sağlandı mı? baglam: { onceki: oyuncunun bu maçta önceki basket sayısı,
 * kritik: kritik an mı, cevap: önceki basketi rakip mi attı }
 */
export function kosulUygun(kosul, baglam = {}) {
  switch (kosul) {
    case null:
    case undefined: return true;
    case 'onceki': return (baglam.onceki || 0) > 0;
    case 'kritik': return !!baglam.kritik;
    case 'cevap': return !!baglam.cevap;
    default: return false;
  }
}

function replikNesnesi(oyuncu, r) {
  // kosul: ek koşul (onceki / kritik / cevap). Özel cümlenin hareket koşulu ayrıdır, burada taşınmaz.
  return { anahtar: r.anahtar, metin: r.metin, okunus: okunusaCevir(r.metin, oyuncu), tur: r.tur, kosul: r.tur === 'ozel' ? null : r.kosul || null, oyuncuId: oyuncu.id };
}

/** Bu basket için söylenebilecek bütün replikler (önce özel) */
export function anonsAdaylari(olay, baglam = {}) {
  const o = oyuncuBul(olay.oyuncu);
  if (!o || olay.tur !== 'basket') return [];
  const liste = [];
  for (const r of oyuncuReplikleri(o)) {
    if (r.tur === 'ozel') {
      if (ozelKosulSaglandi(r.kosul, olay)) liste.push(replikNesnesi(o, r));
    } else if (turUygun(r.tur, olay) && kosulUygun(r.kosul, baglam)) {
      liste.push(replikNesnesi(o, r));
    }
  }
  return liste;
}

// Daha belirli cümle daha olası: özel > smaç > koşullu > yakın/üç > iki > genel
const AGIRLIK = { ozel: 100, smac: 4, yakin: 2.5, uc: 2.5, iki: 1.6, genel: 1 };

/**
 * Repliği seçer. sonAnahtarlar: bu oyuncunun son iki repliği (tekrar edilmez, başka seçenek varsa).
 * rng: [0,1) üreten işlev (testlerde tohumlu).
 */
export function anonsSec(olay, sonAnahtarlar = [], baglam = {}, rng = Math.random) {
  const adaylar = anonsAdaylari(olay, baglam);
  if (!adaylar.length) return null;
  const yeni = adaylar.filter((a) => !sonAnahtarlar.includes(a.anahtar));
  const havuz = yeni.length ? yeni : adaylar.filter((a) => a.anahtar !== sonAnahtarlar[sonAnahtarlar.length - 1]);
  const liste = havuz.length ? havuz : adaylar;
  const agirlik = (a) => (AGIRLIK[a.tur] || 1) * (a.kosul ? 2 : 1);
  let toplam = 0;
  for (const a of liste) toplam += agirlik(a);
  let r = rng() * toplam;
  for (const a of liste) {
    r -= agirlik(a);
    if (r < 0) return a;
  }
  return liste[liste.length - 1];
}

/** Kadro ekranındaki "Anonsu dinle" önizlemesi: oyuncunun imza repliği */
export function onizlemeAnonsu(oyuncuId) {
  const o = oyuncuBul(oyuncuId);
  if (!o) return null;
  return replikNesnesi(o, oyuncuReplikleri(o)[0]);
}
