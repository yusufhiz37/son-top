// Saha geometrisi (metre). x: saha boyu, z: saha eni, y: yukarı.
// Ölçüler FIBA sahasına göre: 28 × 15 m, çember 3,05 m, üçlük yayı 6,75 m.

export const SAHA = Object.freeze({
  yariBoy: 14,
  yariEn: 7.5,
  potaX: 12.425, // çember merkezinin |x| değeri (dip çizgiden 1,575 m)
  cemberY: 3.05,
  cemberR: 0.225, // iç yarıçap
  cemberTup: 0.011,
  panyaX: 12.8, // panya ön yüzü |x|
  panyaKalinlik: 0.05,
  panyaAltY: 2.9,
  panyaUstY: 3.95,
  panyaYariEn: 0.9,
  ucR: 6.75, // üçlük yayının dış kenarı
  koseZ: 6.6, // köşe çizgisinin dış kenarı |z|
  koseU: Math.sqrt(6.75 * 6.75 - 6.6 * 6.6), // yay ile köşe çizgisinin buluştuğu u
  cizgiGenisligi: 0.05,
  topR: 0.12,
  ayakR: 0.12, // ayağın yere bastığı alanın yarıçapı
  boyaYariEn: 2.45,
  serbestAtisU: 4.225,
  ortaYuvarlakR: 1.8,
});

/** Hücum yönündeki potanın merkezi. isaret: +1 sağ pota, -1 sol pota */
export function potaMerkezi(isaret) {
  return { x: isaret * SAHA.potaX, y: SAHA.cemberY, z: 0 };
}

/** Dünya koordinatını potaya göre yerel koordinata çevirir: u sahanın ortasına doğru, v yana */
export function yerel(x, z, isaret) {
  return { u: SAHA.potaX - isaret * x, v: z };
}

export function dunya(u, v, isaret) {
  return { x: isaret * (SAHA.potaX - u), z: v };
}

export function potayaMesafe(x, z, isaret) {
  return Math.hypot(x - isaret * SAHA.potaX, z);
}

/**
 * Noktanın üçlük çizgisinin dış kenarına işaretli uzaklığı.
 * Pozitif: çizginin dışı (üçlük bölgesi), negatif: içi.
 */
export function ucCizgisiMesafesi(x, z, isaret) {
  const { u, v } = yerel(x, z, isaret);
  if (u < SAHA.koseU) return Math.abs(v) - SAHA.koseZ;
  return Math.hypot(u, v) - SAHA.ucR;
}

/**
 * Şutörün sıçramadan önce bastığı son noktanın değeri.
 * Ayak çizgiye değiyorsa (çizginin üstü) iki sayıdır.
 */
export function sayiDegeri(x, z, isaret) {
  return ucCizgisiMesafesi(x, z, isaret) > SAHA.ayakR ? 3 : 2;
}

/** Ayak üçlük çizgisine basıyor mu? */
export function cizgiyeBasiyorMu(x, z, isaret) {
  return Math.abs(ucCizgisiMesafesi(x, z, isaret) - SAHA.cizgiGenisligi / 2) <= SAHA.ayakR + SAHA.cizgiGenisligi / 2;
}

/** Köşe üçlüğü bölgesi: dip çizgiye yakın ve köşe çizgisinin dışında */
export function koseMi(x, z, isaret) {
  const { u, v } = yerel(x, z, isaret);
  return u < SAHA.koseU + 0.9 && Math.abs(v) > SAHA.koseZ;
}

export function sahaIcinde(x, z, pay = 0) {
  return Math.abs(x) <= SAHA.yariBoy - pay && Math.abs(z) <= SAHA.yariEn - pay;
}

export function sinirla(deger, min, max) {
  return deger < min ? min : deger > max ? max : deger;
}

/** Açı farkı (-π, π] */
export function aciFarki(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}
