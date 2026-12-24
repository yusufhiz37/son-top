// Çift taraflı kadro seçimi: her pozisyonda seçilen aday benim tarafıma,
// diğeri aynı anda rakibe geçer. Bütün işlevler saf ve değişmezdir.
import { POZISYONLAR, pozisyonAdaylari } from '../veri/kadro.js';

const KODLAR = POZISYONLAR.map((p) => p.kod);

export function bosSecim() {
  const secim = {};
  for (const k of KODLAR) secim[k] = null;
  return { secim, gecmis: [] };
}

export function secimdenDurum(secim) {
  const d = bosSecim();
  for (const k of KODLAR) d.secim[k] = secim[k] ?? null;
  return d;
}

/** Bir pozisyonda aday seçer. Aynı adayı tekrar seçmek durumu değiştirmez. */
export function sec(durum, poz, secenek) {
  if (!KODLAR.includes(poz)) throw new Error(`Bilinmeyen pozisyon: ${poz}`);
  if (secenek !== 0 && secenek !== 1) throw new Error(`Geçersiz seçenek: ${secenek}`);
  if (durum.secim[poz] === secenek) return durum;
  return {
    secim: { ...durum.secim, [poz]: secenek },
    gecmis: [...durum.gecmis, { poz, onceki: durum.secim[poz] }],
  };
}

/** Son seçimi geri alır; diğer pozisyonlara dokunmaz. */
export function geriAl(durum) {
  if (durum.gecmis.length === 0) return durum;
  const son = durum.gecmis[durum.gecmis.length - 1];
  return {
    secim: { ...durum.secim, [son.poz]: son.onceki },
    gecmis: durum.gecmis.slice(0, -1),
  };
}

/** Yalnızca boş pozisyonları rastgele doldurur. rastgele: () => [0,1) */
export function rastgeleTamamla(durum, rastgele = Math.random) {
  let d = durum;
  for (const k of KODLAR) {
    if (d.secim[k] === null) d = sec(d, k, rastgele() < 0.5 ? 0 : 1);
  }
  return d;
}

export function sifirla() {
  return bosSecim();
}

export function ilerleme(durum) {
  return KODLAR.filter((k) => durum.secim[k] !== null).length;
}

export function tamamMi(durum) {
  return ilerleme(durum) === KODLAR.length;
}

/** İlk boş pozisyon; hepsi doluysa null */
export function siradakiPozisyon(durum) {
  return KODLAR.find((k) => durum.secim[k] === null) ?? null;
}

/** Benim ve rakip beşin oyuncu kimlikleri (pozisyon sırasıyla, boşsa null) */
export function takimlar(durum) {
  const benim = [];
  const rakip = [];
  for (const k of KODLAR) {
    const s = durum.secim[k];
    const [a, b] = pozisyonAdaylari(k);
    if (s === null) {
      benim.push(null);
      rakip.push(null);
    } else {
      benim.push((s === 0 ? a : b).id);
      rakip.push((s === 0 ? b : a).id);
    }
  }
  return { benim, rakip };
}

/** Tarafları değiştirir: rakibe bıraktığım beşi alırım. */
export function tarafDegistir(durum) {
  const secim = {};
  for (const k of KODLAR) secim[k] = durum.secim[k] === null ? null : 1 - durum.secim[k];
  return { secim, gecmis: [] };
}

/** 2^5 = 32 farklı tam seçim */
export function butunKombinasyonlar() {
  const liste = [];
  for (let maske = 0; maske < 1 << KODLAR.length; maske++) {
    const secim = {};
    KODLAR.forEach((k, i) => (secim[k] = (maske >> i) & 1));
    liste.push(secimdenDurum(secim));
  }
  return liste;
}

/** Seçimi kısa metne çevirir (ör. "01001"); yerel saklama ve adres için */
export function secimKodu(durum) {
  return KODLAR.map((k) => (durum.secim[k] === null ? '-' : String(durum.secim[k]))).join('');
}

export function koddanSecim(kod) {
  if (typeof kod !== 'string' || kod.length !== KODLAR.length) return bosSecim();
  const secim = {};
  KODLAR.forEach((k, i) => {
    const c = kod[i];
    secim[k] = c === '0' ? 0 : c === '1' ? 1 : null;
  });
  return secimdenDurum(secim);
}
