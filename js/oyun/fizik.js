// Top fiziği: yerçekimi, çember (simit), panya (kutu), file sönümü, zemin ve duvar.
// İsabet ve ıska aynı adım işlevinden çıkar; hiçbir sonuç önceden yazılmaz.
import { SAHA } from './saha.js';

export const G = 9.81;
const E_ZEMIN = 0.8;
const E_CEMBER = 0.55;
const E_PANYA = 0.62;
const DUVAR_X = 16.5;
const DUVAR_Z = 10;

export function yeniTop() {
  return { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, fileIcinde: 0 };
}

function cemberCarpismasi(top, s, olaylar) {
  const cx = s * SAHA.potaX;
  const cy = SAHA.cemberY;
  const dx = top.x - cx;
  const dz = top.z;
  const dy = top.y - cy;
  if (dy > 0.4 || dy < -0.4 || dx * dx + dz * dz > 0.55 * 0.55) return;
  let r = Math.hypot(dx, dz);
  let ux = dx;
  let uz = dz;
  if (r < 1e-6) {
    ux = 1;
    uz = 0;
    r = 1;
  }
  const qx = cx + (ux / r) * SAHA.cemberR;
  const qz = (uz / r) * SAHA.cemberR;
  const nx0 = top.x - qx;
  const ny0 = dy;
  const nz0 = top.z - qz;
  const d = Math.hypot(nx0, ny0, nz0);
  const sinir = SAHA.topR + SAHA.cemberTup;
  if (d >= sinir || d < 1e-9) return;
  const nx = nx0 / d;
  const ny = ny0 / d;
  const nz = nz0 / d;
  const pay = sinir - d;
  top.x += nx * pay;
  top.y += ny * pay;
  top.z += nz * pay;
  const vn = top.vx * nx + top.vy * ny + top.vz * nz;
  if (vn < 0) {
    // Normal yönde sekme, teğet yönde sürtünme
    const tx = top.vx - vn * nx;
    const ty = top.vy - vn * ny;
    const tz = top.vz - vn * nz;
    const yeniVn = -E_CEMBER * vn;
    top.vx = tx * 0.86 + yeniVn * nx;
    top.vy = ty * 0.86 + yeniVn * ny;
    top.vz = tz * 0.86 + yeniVn * nz;
    // yer: çemberin dip çizgi tarafı 'arka', saha tarafı 'on' (yalnızca ses için bilgi; fiziği etkilemez)
    if (olaylar && -vn > 0.25) olaylar.push({ tur: 'cember', isaret: s, guc: Math.min(1, -vn / 6), yer: dx * s > 0 ? 'arka' : 'on' });
  }
}

function panyaCarpismasi(top, s, olaylar) {
  const on = s * SAHA.panyaX;
  const arka = s * (SAHA.panyaX + SAHA.panyaKalinlik);
  const x0 = Math.min(on, arka);
  const x1 = Math.max(on, arka);
  const px = Math.max(x0, Math.min(top.x, x1));
  const py = Math.max(SAHA.panyaAltY, Math.min(top.y, SAHA.panyaUstY));
  const pz = Math.max(-SAHA.panyaYariEn, Math.min(top.z, SAHA.panyaYariEn));
  let nx = top.x - px;
  let ny = top.y - py;
  let nz = top.z - pz;
  const d = Math.hypot(nx, ny, nz);
  if (d >= SAHA.topR) return;
  if (d < 1e-9) {
    // Merkez panyanın içine girdiyse ön yüze it
    nx = -s;
    ny = 0;
    nz = 0;
    top.x = on - s * SAHA.topR;
  } else {
    nx /= d;
    ny /= d;
    nz /= d;
    const pay = SAHA.topR - d;
    top.x += nx * pay;
    top.y += ny * pay;
    top.z += nz * pay;
  }
  const vn = top.vx * nx + top.vy * ny + top.vz * nz;
  if (vn < 0) {
    const tx = top.vx - vn * nx;
    const ty = top.vy - vn * ny;
    const tz = top.vz - vn * nz;
    const yeniVn = -E_PANYA * vn;
    top.vx = tx * 0.9 + yeniVn * nx;
    top.vy = ty * 0.9 + yeniVn * ny;
    top.vz = tz * 0.9 + yeniVn * nz;
    if (olaylar && -vn > 0.2) olaylar.push({ tur: 'panya', isaret: s, guc: Math.min(1, -vn / 7) });
  }
}

// File: çemberin altındaki daralan torba. Topu yavaşlatır ve ortalar.
function fileEtkisi(top, s, olaylar, dt) {
  const cx = s * SAHA.potaX;
  const dx = top.x - cx;
  const dz = top.z;
  const r = Math.hypot(dx, dz);
  const derinlik = SAHA.cemberY - top.y;
  if (derinlik > 0 && derinlik < 0.42 && r < SAHA.cemberR + 0.01) {
    const sonum = Math.exp(-6.5 * dt);
    top.vx *= sonum;
    top.vz *= sonum;
    const izin = Math.max(0.015, SAHA.cemberR - derinlik * 0.18 - SAHA.topR * 0.55);
    if (r > izin && r > 1e-6) {
      top.x = cx + (dx / r) * izin;
      top.z = (dz / r) * izin;
    }
    if (top.vy < -5.5) top.vy = -5.5;
    if (top.vy > 0.5) top.vy *= Math.exp(-10 * dt);
    if (top.fileIcinde !== s) {
      top.fileIcinde = s;
      if (olaylar) olaylar.push({ tur: 'file', isaret: s, guc: 1 });
    }
  } else if (top.fileIcinde === s && (derinlik > 0.6 || r > 0.45 || derinlik < -0.3)) {
    top.fileIcinde = 0;
  }
}

/** Topu dt kadar ilerletir. olaylar dizisi verilirse temasları ekler. */
export function topAdimi(top, dt, olaylar = null) {
  top.vy -= G * dt;
  top.x += top.vx * dt;
  top.y += top.vy * dt;
  top.z += top.vz * dt;

  if (Math.abs(top.x) > 11.6) {
    const s = top.x > 0 ? 1 : -1;
    cemberCarpismasi(top, s, olaylar);
    panyaCarpismasi(top, s, olaylar);
    fileEtkisi(top, s, olaylar, dt);
  }

  if (top.y < SAHA.topR) {
    top.y = SAHA.topR;
    if (top.vy < 0) {
      const guc = -top.vy;
      top.vy = guc > 0.45 ? guc * E_ZEMIN : 0;
      top.vx *= 0.94;
      top.vz *= 0.94;
      if (olaylar && guc > 0.45) olaylar.push({ tur: 'zemin', guc: Math.min(1, guc / 6) });
    }
  }
  if (top.y <= SAHA.topR + 1e-4 && top.vy === 0) {
    const s = Math.exp(-1.3 * dt);
    top.vx *= s;
    top.vz *= s;
  }
  if (Math.abs(top.x) > DUVAR_X) {
    top.x = Math.sign(top.x) * DUVAR_X;
    top.vx = -top.vx * 0.5;
  }
  if (Math.abs(top.z) > DUVAR_Z) {
    top.z = Math.sign(top.z) * DUVAR_Z;
    top.vz = -top.vz * 0.5;
  }
}

/**
 * Top bu adımda çember düzlemini yukarıdan aşağıya, çemberin içinden geçti mi?
 * onceY: adımdan önceki yükseklik.
 */
export function cemberdenGectiMi(onceX, onceY, onceZ, top, isaret) {
  if (!(onceY > SAHA.cemberY && top.y <= SAHA.cemberY)) return false;
  const t = (onceY - SAHA.cemberY) / Math.max(1e-9, onceY - top.y);
  const gx = onceX + (top.x - onceX) * t;
  const gz = onceZ + (top.z - onceZ) * t;
  return Math.hypot(gx - isaret * SAHA.potaX, gz) < SAHA.cemberR - 0.02;
}

/** Topun kopyasını ileri simüle eder (yapay zekâ ribaund tahmini ve nişan için). */
export function yoluTahminEt(top, sure, adim = 1 / 240, kosul = null) {
  const k = { ...top };
  const yol = [];
  for (let t = 0; t < sure; t += adim) {
    const ox = k.x;
    const oy = k.y;
    const oz = k.z;
    topAdimi(k, adim, null);
    if (kosul) {
      const s = kosul(k, t + adim, ox, oy, oz);
      if (s) return { ...k, t: t + adim, sonuc: s };
    } else if (yol.length === 0 || t - yol[yol.length - 1].t > 0.05) {
      yol.push({ x: k.x, y: k.y, z: k.z, t });
    }
  }
  return kosul ? null : yol;
}
