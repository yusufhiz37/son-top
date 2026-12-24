// Yapılar: tepelerdeki alçak kıyı evleri (açık sıva, kiremit kırma çatı), Şile Feneri'nden esinlenen özgün fener
// ve bekçi evi, sahil yürüyüş yolu donatıları (bank, çöp kutusu, aydınlatma direği, bisiklet parkı).
// Hepsi tek köşe renkli MeshLambert (düz gölgeleme). Akşam yanan pencereler, direk lambaları ve fener camı ayrı
// tek bir MeshBasic ağdadır (ışık hesabı yok). Gerçek ışık kaynağı yoktur.
import * as THREE from 'three';
import { KIYI, KIYI_RENK } from '../yerlesim.js';
import { birlestir, guverteMesafe, kiyiBilgi, kutu, matris, rastgele } from './ortak.js';

const F = KIYI.fener;
const Y = KIYI.yol;

/** Kırma çatı (mahya x ekseninde, W ≥ D); indekssiz, düz gölgeleme için */
function kirmaCati(W, D, h) {
  const a = Math.max(0, (W - D) / 2);
  const v = [[-W / 2, 0, -D / 2], [W / 2, 0, -D / 2], [W / 2, 0, D / 2], [-W / 2, 0, D / 2], [-a, h, 0], [a, h, 0]];
  const yuz = [3, 2, 5, 3, 5, 4, 1, 0, 4, 1, 4, 5, 2, 1, 5, 0, 3, 4, 0, 1, 2, 0, 2, 3];
  const p = new Float32Array(yuz.length * 3);
  yuz.forEach((k, i) => p.set(v[k], i * 3));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  return g;
}

const SIVALAR = ['#E3D3BC', '#EAE3D6', '#E6CFB0', '#DCCDB8', '#EBDCCB', '#D9C7AE'];
const CATILAR = [KIYI_RENK.kiremitCati, '#A9573A', '#8E4630', '#B0603F'];
const PENCERE_KOYU = '#3A3634';
const PENCERE_ISIK = new THREE.Color('#FFB86A');

/**
 * @param {(x:number, z:number) => number} yukseklik arazi ağının yüksekliği
 * @returns {{ yapi: THREE.Mesh, isik: THREE.Mesh, evler: {x:number,z:number,r:number}[], fenerIsik: THREE.Vector3, ucgen: number }}
 */
export function yapilarKur(yukseklik) {
  const rnd = rastgele(2026);
  const yapi = [];
  const isik = [];
  const evler = [];
  const kb = {};

  // ---------------------------------------------------------------- evler
  const _m = new THREE.Matrix4();
  const ekle = (liste, geo, M, yerel, renk, koyuAlt) => {
    liste.push({ geo, matris: _m.multiplyMatrices(M, yerel).clone(), renk, koyuAlt });
  };
  function ev(x, z, w, d, kat, ry) {
    // Taban: köşelerdeki en alçak ve en yüksek arazi; yokuşta alt kat taş kaide olarak görünür
    let en = Infinity;
    let ek = -Infinity;
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    for (const [a, b] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) {
      const h = yukseklik(x + a * c + b * s, z - a * s + b * c);
      en = Math.min(en, h);
      ek = Math.max(ek, h);
    }
    const yb = ek + 0.15;
    const alt = en - 1.2;
    const ust = yb + kat * 3;
    const M = matris(x, 0, z, 0, ry, 0);
    const siva = SIVALAR[Math.floor(rnd() * SIVALAR.length)];
    ekle(yapi, new THREE.BoxGeometry(w, ust - alt, d), M, matris(0, (ust + alt) / 2, 0), siva, [yb - 0.2, yb + 0.9, 0.72]);
    // Saçak altı ince bant
    ekle(yapi, new THREE.BoxGeometry(w + 0.3, 0.22, d + 0.3), M, matris(0, ust + 0.11, 0), '#CFC3B0');
    const genis = w >= d;
    const W = (genis ? w : d) + 0.7;
    const D = (genis ? d : w) + 0.7;
    const cati = kirmaCati(W, D, Math.min(W, D) * (0.26 + rnd() * 0.08) + 0.4);
    ekle(yapi, cati, M, matris(0, ust + 0.22, 0, 0, genis ? 0 : Math.PI / 2), CATILAR[Math.floor(rnd() * CATILAR.length)]);
    // Bacalar: evlerin yarısında
    if (rnd() < 0.5) ekle(yapi, new THREE.BoxGeometry(0.5, 1.4, 0.5), M, matris(w * 0.22, ust + 1.0, d * 0.1), '#B7A895');
    // Pencereler ve kapı: dört cephe, her kat
    const yuzler = [[0, d / 2, w, 0], [0, -d / 2, w, Math.PI], [w / 2, 0, d, Math.PI / 2], [-w / 2, 0, d, -Math.PI / 2]];
    for (let yi = 0; yi < 4; yi++) {
      const [ox, oz, L, ra] = yuzler[yi];
      const n = Math.max(1, Math.floor((L - 1.2) / 2.5));
      const nx = Math.sin(ra);
      const nz = Math.cos(ra);
      for (let k = 0; k < kat; k++) {
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n - 0.5;
          const px = ox + nx * 0.04 + Math.cos(ra) * t * (L - 1.4);
          const pz = oz + nz * 0.04 - Math.sin(ra) * t * (L - 1.4);
          const kapi = yi === 0 && k === 0 && i === Math.floor(n / 2);
          const yuk = kapi ? 2.1 : 1.25;
          const py = yb + k * 3 + (kapi ? 1.05 : 1.65);
          const yerel = matris(px, py, pz, 0, ra, 0);
          const geo = new THREE.PlaneGeometry(kapi ? 1.0 : 0.85, yuk);
          if (!kapi && rnd() < 0.3) {
            const g = 0.75 + rnd() * 0.6;
            isik.push({ geo, matris: _m.multiplyMatrices(M, yerel).clone(), renk: PENCERE_ISIK.clone().multiplyScalar(g) });
          } else {
            ekle(yapi, geo, M, yerel, kapi ? '#5A4334' : PENCERE_KOYU);
          }
        }
      }
    }
    evler.push({ x, z, r: Math.hypot(w, d) / 2 + 2.5 });
  }

  function kume(cx, cz, r, n, bakX, bakZ) {
    let deneme = 0;
    let konan = 0;
    while (konan < n && deneme++ < n * 40) {
      const a = rnd() * Math.PI * 2;
      const u = Math.sqrt(rnd()) * r;
      const x = cx + Math.cos(a) * u;
      const z = cz + Math.sin(a) * u;
      const w = 6.5 + rnd() * 4;
      const d = 6 + rnd() * 3;
      const yari = Math.hypot(w, d) / 2;
      if (kiyiBilgi(x, z, kb).d < yari + 6) continue;
      if (guverteMesafe(x, z) < yari + 12) continue;
      if (Math.hypot(x - F.x, z - F.z) < 26 + yari) continue;
      if (evler.some((e) => Math.hypot(e.x - x, e.z - z) < e.r + yari + 3)) continue;
      // Eğim: köşeler arası fark çok büyükse (dik yamaç) yer değiştir
      const h0 = yukseklik(x - yari, z);
      const h1 = yukseklik(x + yari, z);
      const h2 = yukseklik(x, z - yari);
      const h3 = yukseklik(x, z + yari);
      if (Math.max(h0, h1, h2, h3) - Math.min(h0, h1, h2, h3) > 3.2) continue;
      const kat = 1 + Math.floor(rnd() * rnd() * 3);
      // Ön cephe manzaraya (denize) döner; küçük sapmalar sıra dizilişi kırar
      const ry = Math.atan2(bakX - x, bakZ - z) + (rnd() - 0.5) * 0.6;
      ev(x, z, w, d, kat, ry);
      konan++;
    }
  }
  kume(-120, 28, 50, 9, 0, -120);
  kume(-10, 108, 45, 6, 20, -60);
  kume(-330, 70, 90, 6, -300, -200);
  // Fener burnunun omurgasında, fenerin arkasında küçük bir yerleşim (menü kadrajında fenerin yanında)
  kume(F.x + 0.2 * 120, F.z - 0.98 * 120, 45, 5, F.x - 60, F.z + 120);
  kume(300, 400, 90, 7, 200, 200);

  // ---------------------------------------------------------------- fener (Şile Feneri'nden esinlenen)
  // Sekizgen kâgir gövde, beyaz; dar koyu yatay bantlar; balkon ve metal korkuluk; fener odası; koyu kubbe.
  // Bitişik tek katlı bekçi evi ve alçak avlu duvarı. Gövde ~19 m.
  const tb = yukseklik(F.x, F.z);
  const fy = (y) => tb + y;
  const ff = (geo, y, renk, ek = {}) => yapi.push({ geo, matris: matris(F.x, fy(y), F.z, 0, Math.PI / 8), renk, ...ek });
  const beyaz = '#EEE9DE';
  const koyu = '#2C2E31';
  ff(new THREE.CylinderGeometry(2.95, 3.25, 1.5, 8), 0.45, '#A39888');
  const govdeH = 13.6;
  ff(new THREE.CylinderGeometry(2.0, 2.6, govdeH, 8), 1.2 + govdeH / 2, beyaz, { koyuAlt: [fy(1.2), fy(4), 0.86] });
  for (const t of [0.3, 0.58, 0.86]) {
    const r = 2.6 - 0.6 * t + 0.03;
    ff(new THREE.CylinderGeometry(r - 0.03, r, 0.42, 8), 1.2 + govdeH * t, koyu);
  }
  const ust = 1.2 + govdeH;
  ff(new THREE.CylinderGeometry(2.75, 2.05, 0.55, 8), ust + 0.27, '#E2DCCF');
  ff(new THREE.CylinderGeometry(2.8, 2.8, 0.18, 8), ust + 0.63, '#9A9388');
  for (const h of [0.55, 1.05]) {
    yapi.push({ geo: new THREE.TorusGeometry(2.72, 0.045, 3, 16), matris: matris(F.x, fy(ust + 0.72 + h), F.z, Math.PI / 2, 0, 0), renk: koyu });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    yapi.push(kutu(0.06, 1.05, 0.06, F.x + Math.cos(a) * 2.72, fy(ust + 1.25), F.z + Math.sin(a) * 2.72, koyu));
  }
  // Fener odası: kaide, cam (ışık ağında), dikmeler, kubbe ve tepe topuzu
  ff(new THREE.CylinderGeometry(1.5, 1.5, 0.7, 8), ust + 1.07, '#D9D3C6');
  const camY = ust + 1.42 + 1.05;
  isik.push({ geo: new THREE.CylinderGeometry(1.3, 1.3, 2.1, 8), matris: matris(F.x, fy(camY), F.z, 0, Math.PI / 8), renk: new THREE.Color('#FFE6B8').multiplyScalar(1.35) });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    yapi.push(kutu(0.1, 2.15, 0.1, F.x + Math.cos(a) * 1.34, fy(camY), F.z + Math.sin(a) * 1.34, '#33403F'));
  }
  ff(new THREE.CylinderGeometry(1.62, 1.62, 0.16, 8), camY + 1.12, '#33403F');
  ff(new THREE.ConeGeometry(1.6, 1.35, 8), camY + 1.88, '#2F3B3A');
  yapi.push({ geo: new THREE.SphereGeometry(0.22, 6, 4), matris: matris(F.x, fy(camY + 2.7), F.z), renk: '#2F3B3A' });
  yapi.push(kutu(0.05, 0.9, 0.05, F.x, fy(camY + 3.2), F.z, koyu));
  const fenerIsik = new THREE.Vector3(F.x, fy(camY), F.z);
  // Bekçi evi: gövdeye bitişik, tek katlı kâgir, alçak kırma çatı (kameraya bakan güney yanında)
  {
    const M = matris(F.x + 1.2, 0, F.z + 5.4, 0, 0.18, 0);
    ekle(yapi, new THREE.BoxGeometry(9, 4.6, 5.2), M, matris(0, tb + 1.3, 0), '#E4DED2', [tb - 0.2, tb + 0.8, 0.8]);
    ekle(yapi, new THREE.BoxGeometry(9.3, 0.2, 5.5), M, matris(0, tb + 3.7, 0), '#CDC5B6');
    ekle(yapi, kirmaCati(9.6, 5.8, 1.6), M, matris(0, tb + 3.8, 0), CATILAR[0]);
    for (const px of [-3, -0.6, 2.8]) {
      const yerel = matris(px, tb + 2.0, 2.64, 0, 0, 0);
      if (px === -0.6) ekle(yapi, new THREE.PlaneGeometry(1, 2.1), M, matris(px, tb + 1.25, 2.64), '#4E3B2E');
      else if (px === 2.8) isik.push({ geo: new THREE.PlaneGeometry(0.9, 1.1), matris: _m.multiplyMatrices(M, yerel).clone(), renk: PENCERE_ISIK.clone() });
      else ekle(yapi, new THREE.PlaneGeometry(0.9, 1.1), M, yerel, PENCERE_KOYU);
    }
    // Küçük depo
    const D = matris(F.x - 7.5, 0, F.z + 4.5, 0, -0.3, 0);
    ekle(yapi, new THREE.BoxGeometry(3.2, 3.6, 3.0), D, matris(0, tb + 0.9, 0), '#DDD5C7', [tb - 0.2, tb + 0.6, 0.8]);
    ekle(yapi, kirmaCati(3.7, 3.5, 0.9), D, matris(0, tb + 2.7, 0), CATILAR[2]);
  }
  // Avlu duvarı: sekizgen, alçak, güneybatıda kapı boşluğu
  for (let i = 0; i < 8; i++) {
    if (i === 3) continue;
    const a0 = (i / 8) * Math.PI * 2;
    const a1 = ((i + 1) / 8) * Math.PI * 2;
    const R = 10;
    const x0 = F.x + Math.cos(a0) * R;
    const z0 = F.z + Math.sin(a0) * R;
    const x1 = F.x + Math.cos(a1) * R;
    const z1 = F.z + Math.sin(a1) * R;
    const L = Math.hypot(x1 - x0, z1 - z0);
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    const h = yukseklik(mx, mz);
    yapi.push(kutu(L + 0.35, 1.6, 0.4, mx, h + 0.35, mz, '#E7E1D5', -Math.atan2(z1 - z0, x1 - x0), { koyuAlt: [h - 0.4, h + 0.5, 0.8] }));
  }
  evler.push({ x: F.x, z: F.z, r: 14 });

  // ---------------------------------------------------------------- yürüyüş yolu donatıları
  // Güney kenarda, yol şeridinin (Y.z ± Y.en/2) güneyinde, güverte üstünde (y = 0)
  const zd = Y.z + Y.en / 2 + 0.9;
  const ahsap = '#8A5E3C';
  const dokum = '#24292E';
  for (const x of [-24, -8.5, 7]) {
    // Bank: döküm ayaklar, üç oturma ve iki sırt çıtası; kuzeye (sahaya) bakar
    for (const s of [-0.75, 0.75]) {
      yapi.push(kutu(0.07, 0.45, 0.5, x + s, 0.225, zd, dokum));
      yapi.push(kutu(0.07, 0.5, 0.07, x + s, 0.7, zd + 0.24, dokum));
    }
    for (const dz of [-0.18, 0, 0.18]) yapi.push(kutu(1.8, 0.045, 0.13, x, 0.47, zd + dz, ahsap));
    for (const h of [0.68, 0.86]) yapi.push(kutu(1.8, 0.11, 0.04, x, h, zd + 0.27, ahsap));
    // Çöp kutusu: bankın yanında
    yapi.push({ geo: new THREE.CylinderGeometry(0.26, 0.24, 0.85, 8), matris: matris(x + 1.45, 0.425, zd + 0.15), renk: '#2E3B3A' });
    yapi.push({ geo: new THREE.CylinderGeometry(0.29, 0.29, 0.06, 8), matris: matris(x + 1.45, 0.88, zd + 0.15), renk: dokum });
  }
  for (const x of [-27, -15, -3, 9, 21]) {
    // Aydınlatma direği: ince gövde, kısa kol, sıcak ışıklı başlık (ışık ağında)
    const z = zd + 0.6;
    yapi.push({ geo: new THREE.CylinderGeometry(0.06, 0.09, 4.2, 6), matris: matris(x, 2.1, z), renk: dokum });
    yapi.push({ geo: new THREE.CylinderGeometry(0.16, 0.16, 0.18, 8), matris: matris(x, 0.09, z), renk: dokum });
    yapi.push(kutu(0.06, 0.06, 0.7, x, 4.15, z - 0.32, dokum));
    yapi.push(kutu(0.42, 0.16, 0.42, x, 4.2, z - 0.62, dokum));
    isik.push({ geo: new THREE.BoxGeometry(0.34, 0.08, 0.34), matris: matris(x, 4.1, z - 0.62), renk: new THREE.Color('#FFD39A').multiplyScalar(1.5) });
  }
  // Bisiklet parkı: üç ters U demir ve üç basit bisiklet (gövde, tekerlekler, gidon, sele)
  const renkler = ['#24D6C7', '#C2643C', '#F4F1E8'];
  for (let i = 0; i < 3; i++) {
    const x = 15.6 + i * 1.15;
    const z = zd + 0.1;
    yapi.push({ geo: new THREE.TorusGeometry(0.38, 0.03, 4, 10, Math.PI), matris: matris(x - 0.4, 0.42, z, 0, Math.PI / 2, 0), renk: '#8C9196' });
    yapi.push(kutu(0.06, 0.42, 0.06, x - 0.4, 0.21, z - 0.38, '#8C9196'));
    yapi.push(kutu(0.06, 0.42, 0.06, x - 0.4, 0.21, z + 0.38, '#8C9196'));
    const bz = z;
    const bx = x;
    const r = 0.33;
    for (const dz of [-0.52, 0.52]) {
      yapi.push({ geo: new THREE.TorusGeometry(r, 0.025, 4, 14), matris: matris(bx, r, bz + dz, 0, Math.PI / 2, 0), renk: '#1E2226' });
    }
    const c = renkler[i];
    yapi.push({ geo: new THREE.BoxGeometry(0.04, 0.04, 0.78), matris: matris(bx, 0.58, bz, 0.12, 0, 0), renk: c });
    yapi.push({ geo: new THREE.BoxGeometry(0.04, 0.5, 0.04), matris: matris(bx, 0.52, bz - 0.12, -0.35, 0, 0), renk: c });
    yapi.push({ geo: new THREE.BoxGeometry(0.04, 0.42, 0.04), matris: matris(bx, 0.5, bz + 0.44, 0.3, 0, 0), renk: c });
    yapi.push(kutu(0.5, 0.03, 0.03, bx, 0.92, bz + 0.5, '#1E2226'));
    yapi.push(kutu(0.1, 0.05, 0.24, bx, 0.86, bz - 0.24, '#1E2226'));
  }

  const yapiGeo = birlestir(yapi);
  const yapiMesh = new THREE.Mesh(yapiGeo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  yapiMesh.name = 'kiyiYapilar';
  yapiMesh.matrixAutoUpdate = false;
  const isikGeo = birlestir(isik);
  const isikMesh = new THREE.Mesh(isikGeo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }));
  isikMesh.name = 'kiyiIsiklar';
  isikMesh.matrixAutoUpdate = false;
  return { yapi: yapiMesh, isik: isikMesh, evler, fenerIsik, ucgen: (yapiGeo.index.count + isikGeo.index.count) / 3 };
}
