// Bütün dokular burada kodla çizilir: parke ve saha çizgileri, formalar, top,
// file, gökyüzü, deniz ve yardımcı ışık lekeleri. Dışarıdan görsel indirilmez.
import * as THREE from 'three';
import { SAHA } from '../oyun/saha.js';
import { GOVDE, pozisyonBilgisi } from '../veri/kadro.js';
import { FORMA_V } from './insanGeometri.js';
import { hexRgb, karistir, parlaklik, gorunurZemin } from '../veri/takimRenkleri.js';

export const RENK = {
  lacivert: '#081321',
  krem: '#F4F1E8',
  turkuaz: '#24D6C7',
  turuncu: '#FF6B24',
};

const DAR_YAZI = "800 {b}px 'Barlow Condensed', 'Arial Narrow', sans-serif";

function tuval(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function dokuYap(c, { renkUzayi = true, tekrar = false, anizo = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (renkUzayi) t.colorSpace = THREE.SRGBColorSpace;
  if (tekrar) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anizo;
  t.needsUpdate = true;
  return t;
}

// Tekrarlanabilir küçük rastgele üreteç: her yüklemede aynı parke deseni
function tohumlu(s) {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Zemin boyutu (metre): saha + çevresindeki koyu bant */
export const ZEMIN = { yariBoy: 17.5, yariEn: 10.5 };

/**
 * Açık renkli parke, lacivert boyalı alanlar ve kırık beyaz çizgiler.
 * Tuval satırı z, sütunu x eksenidir (üst satır z = −yariEn).
 */
export function sahaDokusu(pikselMetre = 56) {
  const W = Math.round(ZEMIN.yariBoy * 2 * pikselMetre);
  const H = Math.round(ZEMIN.yariEn * 2 * pikselMetre);
  const c = tuval(W, H);
  const g = c.getContext('2d');
  const px = (x) => (x + ZEMIN.yariBoy) * pikselMetre;
  const pz = (z) => (z + ZEMIN.yariEn) * pikselMetre;
  const m = (v) => v * pikselMetre;
  const r = tohumlu(17);

  // Saha dışı bant: koyu lacivert, hafif doku
  g.fillStyle = '#0D223B';
  g.fillRect(0, 0, W, H);

  // Parke: saha boyunca uzanan şeritler, kaydırılmış eklemler
  const serit = m(0.085);
  const x0 = px(-SAHA.yariBoy - 0.9);
  const x1 = px(SAHA.yariBoy + 0.9);
  const z0 = pz(-SAHA.yariEn - 0.9);
  const z1 = pz(SAHA.yariEn + 0.9);
  g.save();
  g.beginPath();
  g.rect(x0, z0, x1 - x0, z1 - z0);
  g.clip();
  for (let y = z0, satir = 0; y < z1; y += serit, satir++) {
    let x = x0 - r() * m(1.6);
    while (x < x1) {
      const uzunluk = m(0.9 + r() * 1.3);
      const ton = r();
      const l = 76 + ton * 7;
      const s = 52 + ton * 12;
      g.fillStyle = `hsl(${31 + ton * 6}, ${s}%, ${l}%)`;
      g.fillRect(x, y, uzunluk, serit);
      // Damar çizgileri
      g.strokeStyle = `hsla(28, 45%, ${58 + ton * 10}%, 0.18)`;
      g.lineWidth = Math.max(1, m(0.006));
      for (let k = 0; k < 2; k++) {
        const yy = y + serit * (0.25 + r() * 0.5);
        g.beginPath();
        g.moveTo(x + 2, yy);
        g.bezierCurveTo(x + uzunluk * 0.3, yy + (r() - 0.5) * 3, x + uzunluk * 0.7, yy + (r() - 0.5) * 3, x + uzunluk - 2, yy);
        g.stroke();
      }
      // Ek yeri
      g.fillStyle = 'rgba(120, 78, 40, 0.28)';
      g.fillRect(x + uzunluk - 1, y, 1, serit);
      x += uzunluk;
    }
    g.fillStyle = 'rgba(120, 78, 40, 0.16)';
    g.fillRect(x0, y + serit - 1, x1 - x0, 1);
    void satir;
  }
  g.restore();
  // Parke kenarı: koyu bantla arasında ince çizgi
  g.strokeStyle = 'rgba(244, 241, 232, 0.25)';
  g.lineWidth = Math.max(1, m(0.03));
  g.strokeRect(x0, z0, x1 - x0, z1 - z0);

  // Boyalı alanlar: iki pota altı lacivert, orta yuvarlak turuncu halka
  const cizgi = m(SAHA.cizgiGenisligi);
  for (const s of [1, -1]) {
    const dip = s * SAHA.yariBoy;
    const serbest = s * (SAHA.yariBoy - 5.8);
    g.fillStyle = 'rgba(8, 19, 33, 0.86)';
    const xa = px(Math.min(dip, serbest));
    const xb = px(Math.max(dip, serbest));
    g.fillRect(xa, pz(-SAHA.boyaYariEn), xb - xa, m(SAHA.boyaYariEn * 2));
  }
  g.fillStyle = 'rgba(255, 107, 36, 0.16)';
  g.beginPath();
  g.arc(px(0), pz(0), m(SAHA.ortaYuvarlakR), 0, Math.PI * 2);
  g.fill();

  // Çizgiler
  g.strokeStyle = RENK.krem;
  g.lineWidth = cizgi;
  g.lineJoin = 'round';
  const yarim = SAHA.cizgiGenisligi / 2;
  g.strokeRect(px(-SAHA.yariBoy + yarim), pz(-SAHA.yariEn + yarim), m(SAHA.yariBoy * 2 - SAHA.cizgiGenisligi), m(SAHA.yariEn * 2 - SAHA.cizgiGenisligi));
  g.beginPath();
  g.moveTo(px(0), pz(-SAHA.yariEn));
  g.lineTo(px(0), pz(SAHA.yariEn));
  g.stroke();
  g.beginPath();
  g.arc(px(0), pz(0), m(SAHA.ortaYuvarlakR - yarim), 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = RENK.turuncu;
  g.lineWidth = cizgi * 1.6;
  g.beginPath();
  g.arc(px(0), pz(0), m(0.6), 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = RENK.krem;
  g.lineWidth = cizgi;

  for (const s of [1, -1]) {
    const potaX = s * SAHA.potaX;
    const dip = s * SAHA.yariBoy;
    const R = SAHA.ucR - yarim;
    const koseZ = SAHA.koseZ - yarim;
    const koseX = potaX - s * Math.sqrt(R * R - koseZ * koseZ);
    // Köşe çizgileri ve yay
    g.beginPath();
    g.moveTo(px(dip), pz(koseZ));
    g.lineTo(px(koseX), pz(koseZ));
    const a = Math.atan2(koseZ, koseX - potaX);
    const b = Math.atan2(-koseZ, koseX - potaX);
    g.arc(px(potaX), pz(0), m(R), a, b, s < 0);
    g.lineTo(px(dip), pz(-koseZ));
    g.stroke();
    // Boya alanı ve serbest atış yuvarlağı
    const serbest = s * (SAHA.yariBoy - 5.8);
    g.strokeRect(px(Math.min(dip, serbest)), pz(-SAHA.boyaYariEn), m(5.8), m(SAHA.boyaYariEn * 2));
    g.beginPath();
    g.arc(px(serbest), pz(0), m(SAHA.ortaYuvarlakR - yarim), 0, Math.PI * 2);
    g.stroke();
    // Hücum yapılamaz yarım dairesi
    g.beginPath();
    g.arc(px(potaX), pz(0), m(1.25), s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? -Math.PI / 2 : Math.PI / 2, false);
    g.stroke();
    // Boya alanı kenar işaretleri
    for (const d of [1.75, 2.6, 3.45]) {
      for (const k of [-1, 1]) {
        g.fillStyle = RENK.krem;
        g.fillRect(px(dip - s * d) - cizgi / 2, pz(k * (SAHA.boyaYariEn + 0.1)) - m(0.1), cizgi, m(0.2));
      }
    }
  }

  // Saha dışı bantta salon adı: kırık beyaz ve turkuaz
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = DAR_YAZI.replace('{b}', String(Math.round(m(1.05))));
  g.fillStyle = 'rgba(244, 241, 232, 0.9)';
  // Kamera hep +z tarafından baktığı için yazılar o yönden okunacak biçimde durur
  for (const [x, z] of [[-7, SAHA.yariEn + 1.55], [7, SAHA.yariEn + 1.55], [-7, -SAHA.yariEn - 1.4], [7, -SAHA.yariEn - 1.4]]) {
    g.fillText('KIYI ARENA', px(x), pz(z));
  }
  g.font = DAR_YAZI.replace('{b}', String(Math.round(m(0.7))));
  g.fillStyle = RENK.turkuaz;
  g.fillText('ŞİLE', px(0), pz(SAHA.yariEn + 1.55));
  g.fillText('ŞİLE', px(0), pz(-SAHA.yariEn - 1.4));
  return c;
}

/**
 * Forma gövdesi: tuval yatayı gövdenin çevresidir (u = 0,25 ön, 0,75 arka).
 * Açık takım çizgili, koyu takım düz. Pozisyon deseni ve numara kodla çizilir.
 */
export function formaTuvali(poz, takim) {
  const W = 512;
  const H = 256;
  const c = tuval(W, H);
  const g = c.getContext('2d');
  const acik = takim === 'acik';
  const zemin = acik ? RENK.krem : '#132C4A';
  const vurgu = acik ? RENK.lacivert : RENK.turuncu;
  g.fillStyle = zemin;
  g.fillRect(0, 0, W, H);
  if (acik) {
    g.fillStyle = 'rgba(36, 214, 199, 0.8)';
    for (let x = 0; x < W; x += 16) g.fillRect(x, 0, 4, H);
  }
  const desen = GOVDE[poz].desen;
  g.fillStyle = vurgu;
  g.strokeStyle = vurgu;
  const on = W * 0.25;
  const arka = W * 0.75;
  switch (desen) {
    case 'v':
      g.lineWidth = 16;
      for (const merkez of [on, arka]) {
        g.beginPath();
        g.moveTo(merkez - 58, 0);
        g.lineTo(merkez, 62);
        g.lineTo(merkez + 58, 0);
        g.stroke();
      }
      break;
    case 'yanSerit':
      g.fillRect(W * 0.5 - 12, 0, 24, H);
      g.fillRect(0, 0, 12, H);
      g.fillRect(W - 12, 0, 12, H);
      break;
    case 'kusak':
      g.save();
      g.translate(on, H / 2);
      g.rotate(-0.55);
      g.fillRect(-140, -18, 280, 36);
      g.restore();
      break;
    case 'omuz':
      g.fillRect(0, 0, W, 34);
      break;
    case 'bant':
      g.fillRect(0, H * 0.58, W, 28);
      break;
    default:
      break;
  }
  // Yaka ve kol ağzı
  g.fillStyle = vurgu;
  g.fillRect(0, 0, W, 8);
  const no = String(pozisyonBilgisi(poz)?.no ?? '');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = DAR_YAZI.replace('{b}', '118');
  g.lineWidth = 8;
  g.strokeStyle = zemin;
  for (const [x, olcek] of [[on, 0.78], [arka, 1]]) {
    g.save();
    g.translate(x, desen === 'bant' ? H * 0.4 : H * 0.52);
    g.scale(olcek, olcek);
    g.strokeText(no, 0, 0);
    g.fillStyle = vurgu;
    g.fillText(no, 0, 0);
    g.restore();
  }
  // Alt kenar
  g.fillStyle = 'rgba(0, 0, 0, 0.14)';
  g.fillRect(0, H - 10, W, 10);
  return c;
}

export function formaDokusu(poz, takim) {
  return dokuYap(formaTuvali(poz, takim));
}

// ------------------------------------------------------------------ iskeletli sporcu giysileri

/**
 * Takım renkleri. takim 'acik' | 'koyu' (Beşini Seç, Son 8 Saniye: açık takım çizgili, koyu takım düz)
 * ya da Hızlı Maç forma nesnesi (js/veri/takimRenkleri.js: { zemin, vurgu, ikinci, desen, numara, acik }).
 * Forma nesnesinde desen takımdan gelir, pozisyon deseni çizilmez.
 */
export function takimRenkleri(takim) {
  if (takim && typeof takim === 'object') {
    const f = takim;
    const [r, g, b] = hexRgb(f.vurgu);
    const koyuZemin = parlaklik(f.zemin) < 0.2;
    // PROMPT-09 §12: 3B'de çok koyu zemin saf siyah, kırık beyaz zemin patlamış beyaz okunmasın (ton sınırı)
    const zemin = gorunurZemin(f.zemin);
    return {
      acik: !!f.acik,
      kit: true,
      desen: f.desen,
      zemin,
      vurgu: f.vurgu,
      ikinci: f.ikinci,
      numara: f.numara,
      // Numara kenarları: dış kenar zemine yakın (numara kumaştan kesilmiş gibi), iç kenar ikinci renk
      numaraDis: koyuZemin ? karistir(zemin, '#000000', 0.35) : karistir(zemin, '#FFFFFF', 0.4),
      numaraIc: f.ikinci,
      cizgi: `rgba(${r}, ${g}, ${b}, ${f.acik ? 0.3 : 0.26})`,
      sortZemin: f.acik ? karistir(zemin, '#D9C9A3', 0.25) : karistir(zemin, '#000000', 0.1),
      seritAcik: f.acik ? f.ikinci : karistir(zemin, '#FFFFFF', 0.82),
      dikis: koyuZemin ? 'rgba(244, 241, 232, 0.35)' : 'rgba(8, 19, 33, 0.3)',
    };
  }
  const acik = takim === 'acik';
  return {
    acik,
    zemin: acik ? RENK.krem : '#132C4A',
    vurgu: acik ? RENK.lacivert : RENK.turuncu,
    ikinci: acik ? RENK.turkuaz : '#0B1D33',
    // Uzakta titreşmesin diye ince çizgi yerine düşük karşıtlıklı, biraz daha kalın çizgi
    cizgi: 'rgba(36, 214, 199, 0.5)',
  };
}

/**
 * Atlet forma: tuval yatayı gövde çevresi (u = 0,25 ön, 0,75 arka, 0 ve 0,5 yan dikişler),
 * dikeyi boy oranı (FORMA_V). Kol oyukları ve yaka saydam kesilir; altta ten görünür.
 */
export function sporFormaTuvali(poz, takim, { soyad = '', dikeyYatay = 0.56, numara = null } = {}) {
  const W = 512;
  const H = 512;
  const c = tuval(W, H);
  const g = c.getContext('2d');
  const r = takimRenkleri(takim);
  const vOran = (yOran) => (yOran - FORMA_V.alt) / (FORMA_V.ust - FORMA_V.alt);
  const py = (yOran) => (1 - vOran(yOran)) * H;
  g.fillStyle = r.zemin;
  g.fillRect(0, 0, W, H);
  if (r.kit ? r.desen === 'cizgili' : r.acik) {
    g.fillStyle = r.cizgi;
    for (let x = 0; x < W; x += 16) g.fillRect(x, 0, 4, H);
  }
  kumasKirisigi(g, W, H, py);
  // Yan paneller (dikiş boyunca)
  g.fillStyle = r.acik ? r.ikinci : r.vurgu;
  for (const x of [0, W / 2, W]) g.fillRect(x - 16, py(0.735), 32, H);
  g.fillStyle = r.vurgu;
  for (const x of [0, W / 2, W]) {
    g.fillRect(x - 19, py(0.735), 3, H);
    g.fillRect(x + 16, py(0.735), 3, H);
  }
  const on = W * 0.25;
  const arka = W * 0.75;
  if (r.kit) {
    takimDeseni(g, r, W, H, py, on);
  }
  // Pozisyon deseni (yalnız Beşini Seç / Son 8 Saniye formaları)
  const desen = r.kit ? null : GOVDE[poz].desen;
  g.fillStyle = r.vurgu;
  g.strokeStyle = r.vurgu;
  switch (desen) {
    case 'v':
      g.lineWidth = 13;
      // QA (3. tur): sırtta V şeridi soyadının üstüne biniyordu; V yalnız önde, sırt yuvarlak yakalı
      for (const m of [on]) {
        g.beginPath();
        g.moveTo(m - 70, py(0.83));
        g.lineTo(m, py(0.76));
        g.lineTo(m + 70, py(0.83));
        g.stroke();
      }
      break;
    case 'yanSerit':
      for (const x of [0, W / 2, W]) g.fillRect(x - 8, 0, 16, H);
      break;
    case 'kusak':
      g.save();
      g.translate(on, py(0.6));
      g.rotate(-0.32);
      g.fillRect(-150, -11, 300, 22);
      g.restore();
      break;
    case 'omuz':
      g.fillRect(0, py(0.848), W, py(0.805) - py(0.848));
      break;
    case 'bant':
      g.fillRect(0, py(0.62), W, 24);
      break;
    default:
      break;
  }
  // Numaralar: önde göğüste, arkada daha büyük. PROMPT-05: doku yatayı gövde çevresine, dikeyi
  // forma boyuna yayıldığı için yazılar yatayda dikeyYatay oranında sıkıştırılarak çizilir; gövdede
  // doğal en/boy oranıyla görünür (önceden ~1,8 kat yatay gerilip ezik duruyordu).
  // Hızlı Maç: oyuncunun gerçek forma numarası (metin olarak; numarası bilinmeyen oyuncuda pozisyon numarası)
  const no = numara != null && numara !== '' ? String(numara) : String(pozisyonBilgisi(poz)?.no ?? '');
  const sx = Math.min(1, Math.max(0.3, dikeyYatay));
  const yaz = (metin, x, y, boy, kalin = 9, ince = 4, enCokGenislik = Infinity) => {
    g.save();
    g.font = DAR_YAZI.replace('{b}', String(boy));
    const gen = g.measureText(metin).width * sx;
    const sigdir = gen > enCokGenislik ? enCokGenislik / gen : 1;
    g.translate(x, y);
    g.scale(sx * sigdir, 1);
    g.lineJoin = 'round';
    g.lineWidth = kalin;
    g.strokeStyle = r.kit ? r.numaraDis : r.acik ? RENK.krem : '#0B1D33';
    g.strokeText(metin, 0, 0);
    g.lineWidth = ince;
    g.strokeStyle = r.kit ? r.numaraIc : r.acik ? RENK.turkuaz : RENK.krem;
    g.strokeText(metin, 0, 0);
    g.fillStyle = r.kit ? r.numara : r.vurgu;
    g.fillText(metin, 0, 0);
    g.restore();
  };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // İki haneli numaralar göğüs ve sırt genişliğine sığdırılır
  yaz(no, on, py(0.705), 150, 9, 4, W * 0.3);
  // Sırt: soyadı kol oyuklarının en geniş yerinin altında ve sabit genişliğe sığdırılır (uzun adlar
  // kol biyesine taşmaz); numara biraz aşağıda
  yaz(no, arka, py(0.683), 176, 9, 4, W * 0.34);
  if (soyad) yaz(soyad, arka, py(0.762), 42, 6, 2.5, W * 0.24);
  // Etek dikişi
  g.fillStyle = 'rgba(0, 0, 0, 0.16)';
  g.fillRect(0, H - 9, W, 9);
  // Kol oyukları ve yaka: önce kenar şeridi, sonra iç kısım kesilir
  const kesik = (cx, cy, rx, ry, serit) => {
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = r.vurgu;
    g.beginPath();
    g.ellipse(cx, cy, rx + serit, ry + serit, 0, 0, Math.PI * 2);
    g.fill();
  };
  const kes = (cx, cy, rx, ry) => {
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'source-over';
  };
  const oyukY = py(0.786);
  const oyukRy = (py(0.742) - py(0.83)) / 2;
  const oyuklar = [0, W / 2, W];
  for (const x of oyuklar) kesik(x, oyukY, W * 0.13, oyukRy, 9);
  kesik(on, 0, W * 0.085, py(0.8), 9);
  kesik(arka, 0, W * 0.07, py(0.836), 8);
  for (const x of oyuklar) kes(x, oyukY, W * 0.13, oyukRy);
  kes(on, 0, W * 0.085, py(0.8));
  kes(arka, 0, W * 0.07, py(0.836));
  // Yaka ve kol biyelerinde ince çift dikiş
  g.save();
  g.strokeStyle = r.kit ? r.dikis : r.acik ? 'rgba(244, 241, 232, 0.55)' : 'rgba(244, 241, 232, 0.35)';
  g.lineWidth = 1.5;
  g.setLineDash([4, 3]);
  const dikis = (cx, cy, rx, ry) => {
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    g.stroke();
  };
  for (const x of oyuklar) dikis(x, oyukY, W * 0.13 + 5, oyukRy + 5);
  dikis(on, 0, W * 0.085 + 5, py(0.8) + 5);
  dikis(arka, 0, W * 0.07 + 4.5, py(0.836) + 4.5);
  g.restore();
  return c;
}

/**
 * Hızlı Maç takım deseni (takimRenkleri.js FORMA_DESENLERI). Özgün geometrik desenlerdir; gerçek bir
 * takımın forma tasarımı kopyalanmaz. 'cizgili' ince çizgileri zemin çiziminde yapılır.
 */
function takimDeseni(g, r, W, H, py, on) {
  g.save();
  switch (r.desen) {
    case 'yanBant':
      // Yan dikişlerde geniş ikinci renk bant, iki yanında vurgu çizgisi
      for (const x of [0, W / 2, W]) {
        g.fillStyle = r.vurgu;
        g.fillRect(x - 30, py(0.735), 60, H);
        g.fillStyle = r.ikinci;
        g.fillRect(x - 24, py(0.735), 48, H);
      }
      break;
    case 'gogusBant':
      // Numaranın üstünde göğüs ve sırt boyunca yatay bant
      g.fillStyle = r.vurgu;
      g.fillRect(0, py(0.79), W, 30);
      g.fillStyle = r.ikinci;
      g.fillRect(0, py(0.79) + 9, W, 12);
      break;
    case 'capraz':
      // Önde omuzdan bele çapraz kuşak (sırtta yok: numara ve soyad açık kalır)
      g.translate(on, py(0.66));
      g.rotate(-0.42);
      g.fillStyle = r.ikinci;
      g.fillRect(-190, -19, 380, 38);
      g.fillStyle = r.vurgu;
      g.fillRect(-190, -25, 380, 6);
      g.fillRect(-190, 19, 380, 6);
      break;
    case 'omuz':
      // Omuz boyunduruğu: üst kısım vurgu, altında ince ikinci renk çizgi
      g.fillStyle = r.vurgu;
      g.fillRect(0, 0, W, py(0.805));
      g.fillStyle = r.ikinci;
      g.fillRect(0, py(0.805), W, 7);
      break;
    default:
      break;
  }
  // Etek bandı: bütün takım formalarında ince ikinci renk şerit
  g.restore();
  g.fillStyle = r.ikinci;
  g.fillRect(0, H - 22, W, 6);
}

/** Formada ince kumaş kırışıkları: koltuk altından bele inen ve etekte toplanan yumuşak gölgeler */
function kumasKirisigi(g, W, H, py) {
  const rr = tohumlu(77);
  g.save();
  g.filter = 'blur(3px)';
  g.lineCap = 'round';
  for (const yan of [0, W / 2, W]) {
    for (let i = 0; i < 4; i++) {
      const y0 = py(0.73) + i * 18 + rr() * 10;
      g.strokeStyle = `rgba(0, 0, 0, ${0.05 + rr() * 0.04})`;
      g.lineWidth = 5 + rr() * 4;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(yan + s * 6, y0);
        g.quadraticCurveTo(yan + s * (30 + rr() * 20), y0 + 26, yan + s * (55 + rr() * 30), y0 + 60 + rr() * 30);
        g.stroke();
      }
    }
  }
  for (let i = 0; i < 18; i++) {
    const x = rr() * W;
    g.strokeStyle = `rgba(0, 0, 0, ${0.04 + rr() * 0.04})`;
    g.lineWidth = 4 + rr() * 5;
    g.beginPath();
    g.moveTo(x, H - 4);
    g.quadraticCurveTo(x + (rr() - 0.5) * 20, H - 40, x + (rr() - 0.5) * 30, H - 70 - rr() * 60);
    g.stroke();
  }
  g.restore();
}

/** Şort: üst yarı bel ve kalça (yan şeritler u = 0 ve 0,5), alt yarı paçalar (dış şerit u = 0) */
export function sortTuvali(takim) {
  const W = 256;
  const H = 256;
  const c = tuval(W, H);
  const g = c.getContext('2d');
  const r = takimRenkleri(takim);
  g.fillStyle = r.kit ? r.sortZemin : r.acik ? '#F3E6C6' : '#0F2440';
  g.fillRect(0, 0, W, H);
  if (r.kit ? r.desen === 'cizgili' : r.acik) {
    g.fillStyle = r.cizgi;
    for (let x = 0; x < W; x += 8) g.fillRect(x, 0, 2, H);
  }
  const ustBas = 0;
  const ustSon = H * 0.45;
  const altBas = H * 0.5;
  // Bel lastiği
  g.fillStyle = r.vurgu;
  g.fillRect(0, ustBas, W, H * 0.045);
  // Lastik altı ince gölge çizgisi (QA 3. tur: koyu şerit forma eteğinin altından yarık gibi görünüyordu)
  g.fillStyle = 'rgba(0, 0, 0, 0.12)';
  g.fillRect(0, ustBas + H * 0.045, W, H * 0.012);
  // Yan şeritler (bel bölümü)
  const serit = r.kit ? r.seritAcik : r.acik ? r.ikinci : RENK.krem;
  for (const x of [0, W / 2, W]) {
    g.fillStyle = r.vurgu;
    g.fillRect(x - 12, ustBas, 24, ustSon);
    g.fillStyle = serit;
    g.fillRect(x - 3, ustBas, 6, ustSon);
  }
  // Paça: dış şerit ve paça bandı
  for (const x of [0, W]) {
    g.fillStyle = r.vurgu;
    g.fillRect(x - 13, altBas, 26, H - altBas);
    g.fillStyle = serit;
    g.fillRect(x - 3, altBas, 6, H - altBas);
  }
  g.fillStyle = r.vurgu;
  g.fillRect(0, H - 14, W, 14);
  // Dikişler: ön ve arka orta dikiş, paça içi dikişi ve etek çift dikişi
  g.fillStyle = r.kit ? r.dikis : r.acik ? 'rgba(8, 19, 33, 0.22)' : 'rgba(244, 241, 232, 0.16)';
  for (const x of [W * 0.25, W * 0.75]) g.fillRect(x - 1, ustBas + H * 0.06, 2, ustSon - H * 0.06);
  g.fillRect(W * 0.5 - 1, altBas, 2, H - altBas - 14);
  for (const yy of [H - 19, H - 23]) for (let x = 0; x < W; x += 6) g.fillRect(x, yy, 3, 1);
  for (let x = 0; x < W; x += 6) g.fillRect(x, ustBas + H * 0.064, 3, 1);
  // Küçük takım ayrıntısı (PROMPT-05): sol paça önünde özgün çift köşeli işaret (logo değil)
  g.save();
  g.translate(W * 0.25, H * 0.8);
  g.fillStyle = r.vurgu;
  for (const dy of [0, 9]) {
    g.beginPath();
    g.moveTo(-9, dy - 4);
    g.lineTo(0, dy + 3);
    g.lineTo(9, dy - 4);
    g.lineTo(9, dy);
    g.lineTo(0, dy + 7);
    g.lineTo(-9, dy);
    g.closePath();
    g.fill();
  }
  g.restore();
  // Kumaş kıvrım gölgeleri
  const rr = tohumlu(31);
  for (let i = 0; i < 26; i++) {
    const x = rr() * W;
    const y = altBas + rr() * (H - altBas - 20);
    const gr = g.createLinearGradient(x - 6, 0, x + 6, 0);
    gr.addColorStop(0, 'rgba(0, 0, 0, 0)');
    gr.addColorStop(0.5, 'rgba(0, 0, 0, 0.07)');
    gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = gr;
    g.fillRect(x - 6, y, 12, 30 + rr() * 40);
  }
  return c;
}

/**
 * Basketbol ayakkabısı üstü: u = 0,25 üst (bağcıklar), 0 ve 0,5 yanlar; v topuktan burna.
 * Marka işareti yoktur; yanlarda özgün iki şeritli kesim.
 */
export function ayakkabiTuvali(takim, desen = 0) {
  const W = 256;
  const H = 128;
  const c = tuval(W, H);
  const g = c.getContext('2d');
  // Hızlı Maç: ayakkabı formanın vurgu rengindedir; ayrıntılar zemine göre koyu ya da açık
  const kit = takim && typeof takim === 'object' ? takim : null;
  const acik = kit ? parlaklik(kit.vurgu) > 0.35 : takim === 'acik';
  const zemin = kit ? kit.vurgu : acik ? RENK.turkuaz : RENK.turuncu;
  const koyu = kit ? karistir(kit.vurgu, '#000000', 0.3) : acik ? '#1F8F84' : '#B8501F';
  const vurgu = kit ? (parlaklik(kit.vurgu) > 0.25 ? RENK.lacivert : RENK.krem) : RENK.lacivert;
  // Doku: yatay u (çevre), dikey v (0 topuk alt satırda)
  const x = (u) => u * W;
  const y = (v) => (1 - v) * H;
  g.fillStyle = zemin;
  g.fillRect(0, 0, W, H);
  // Burun ve topuk takviyesi
  g.fillStyle = koyu;
  g.fillRect(0, y(1), W, y(0.84) - y(1));
  g.fillRect(0, y(0.14), W, y(0) - y(0.14));
  // Yan desen (PROMPT-05: üç özgün desen; marka işareti yok)
  for (const u of [0, 0.5, 1]) {
    g.fillStyle = vurgu;
    if (desen === 1) {
      // Tek geniş yatay bant ve renkli topuk
      g.fillRect(x(u) - 34, y(0.5), 68, y(0.3) - y(0.5));
      g.fillStyle = RENK.krem;
      g.fillRect(x(u) - 34, y(0.5), 68, 3);
    } else if (desen === 2) {
      // İki renkli: koyu burun ve açık orta panel
      g.fillStyle = RENK.krem;
      g.fillRect(x(u) - 36, y(0.66), 72, y(0.22) - y(0.66));
      g.fillStyle = vurgu;
      g.beginPath();
      g.moveTo(x(u) - 36, y(0.24));
      g.quadraticCurveTo(x(u), y(0.5), x(u) + 36, y(0.62));
      g.lineTo(x(u) + 36, y(0.66));
      g.quadraticCurveTo(x(u), y(0.56), x(u) - 36, y(0.3));
      g.closePath();
      g.fill();
    } else {
      g.beginPath();
      g.moveTo(x(u) - 30, y(0.18));
      g.lineTo(x(u) + 30, y(0.18));
      g.lineTo(x(u) + 22, y(0.7));
      g.lineTo(x(u) + 6, y(0.7));
      g.closePath();
      g.fill();
      g.fillStyle = RENK.krem;
      g.fillRect(x(u) - 30, y(0.2), 60, 3);
    }
  }
  if (desen === 1) {
    g.fillStyle = vurgu;
    g.fillRect(0, y(0.14), W, y(0) - y(0.14));
  }
  // Dil ve bağcıklar
  g.fillStyle = kit ? karistir(kit.vurgu, '#FFFFFF', 0.8) : acik ? '#E9F8F5' : '#FFE3D3';
  g.fillRect(x(0.17), y(0.66), x(0.33) - x(0.17), y(0.26) - y(0.66));
  g.strokeStyle = vurgu;
  g.lineWidth = 3;
  for (let v = 0.3; v < 0.64; v += 0.055) {
    g.beginPath();
    g.moveTo(x(0.18), y(v));
    g.lineTo(x(0.32), y(v + 0.04));
    g.moveTo(x(0.32), y(v));
    g.lineTo(x(0.18), y(v + 0.04));
    g.stroke();
  }
  // Konç ağzı yastığı
  g.fillStyle = vurgu;
  g.fillRect(0, y(0.06), W, 4);
  return c;
}

/** Çorap: kırık beyaz, üstte iki takım şeridi (v = 1 üst kenar) */
export function corapTuvali(takim) {
  const c = tuval(64, 128);
  const g = c.getContext('2d');
  g.fillStyle = '#F4EAD4';
  g.fillRect(0, 0, 64, 128);
  g.fillStyle = takim && typeof takim === 'object' ? takim.vurgu : takim === 'acik' ? RENK.turkuaz : RENK.turuncu;
  g.fillRect(0, 10, 64, 8);
  g.fillRect(0, 24, 64, 5);
  g.fillStyle = 'rgba(0, 0, 0, 0.08)';
  for (let yy = 34; yy < 128; yy += 4) g.fillRect(0, yy, 64, 1);
  return c;
}

/** Örgü kumaş kabartısı (forma ve şort için, tekrarlanır) */
export function kumasKabartisi() {
  const c = tuval(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = (y / 8) % 2 ? 4 : 0; x < 64; x += 8) {
      const gr = g.createRadialGradient(x + 2, y + 2, 0, x + 2, y + 2, 3.2);
      gr.addColorStop(0, '#3A3A3A');
      gr.addColorStop(1, 'rgba(128, 128, 128, 0)');
      g.fillStyle = gr;
      g.fillRect(x - 2, y - 2, 8, 8);
    }
  }
  return c;
}

/** Tuvalden doku (oyuncu modeli kullanır) */
export function tuvalDokusu(c, { renkUzayi = true, tekrar = false, anizo = 4 } = {}) {
  return dokuYap(c, { renkUzayi, tekrar, anizo });
}

/** Basketbol topu: eşdikdörtgen izdüşümde turuncu yüzey ve dikiş çizgileri */
export function topDokusu() {
  const W = 512;
  const H = 256;
  const c = tuval(W, H);
  const g = c.getContext('2d');
  g.fillStyle = '#E2632C';
  g.fillRect(0, 0, W, H);
  // Hafif kabarcık dokusu
  const r = tohumlu(5);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255, 190, 140, 0.10)' : 'rgba(90, 30, 10, 0.10)';
    g.fillRect(r() * W, r() * H, 2, 2);
  }
  g.strokeStyle = '#2A1408';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(0, H / 2);
  g.lineTo(W, H / 2);
  g.stroke();
  for (const u of [0.25, 0.75]) {
    g.beginPath();
    g.moveTo(u * W, 0);
    g.lineTo(u * W, H);
    g.stroke();
  }
  for (const yon of [-1, 1]) {
    g.beginPath();
    for (let i = 0; i <= 64; i++) {
      const u = i / 64;
      const v = 0.5 + yon * (0.36 * Math.cos(2 * Math.PI * u) * 0.5 + 0.18);
      if (i === 0) g.moveTo(u * W, v * H);
      else g.lineTo(u * W, v * H);
    }
    g.stroke();
  }
  return dokuYap(c);
}

/** Fileyi oluşturan baklava örgüsü (saydam zemin) */
export function fileDokusu() {
  const c = tuval(128, 128);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(244, 241, 232, 1)';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(128, 128);
  g.moveTo(128, 0);
  g.lineTo(0, 128);
  g.stroke();
  const t = dokuYap(c, { tekrar: true });
  t.repeat.set(12, 4);
  return t;
}

/** Yumuşak ışık lekesi (iskele ışıkları, deniz pırıltısı) */
export function isikLekesi(renk = '255, 226, 170') {
  const c = tuval(64, 64);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${renk}, 1)`);
  gr.addColorStop(0.25, `rgba(${renk}, 0.55)`);
  gr.addColorStop(1, `rgba(${renk}, 0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return dokuYap(c);
}

/** Topun altındaki küçük gölge lekesi */
export function golgeLekesi() {
  const c = tuval(64, 64);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0, 0, 0, 0.9)');
  gr.addColorStop(0.55, 'rgba(0, 0, 0, 0.45)');
  gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return dokuYap(c, { renkUzayi: false });
}

/** Akşam göğü: tepede lacivert, ufukta turuncuya dönen ışık; deniz tarafında güneş izi */
export function gokTuvali() {
  const W = 1024;
  const H = 512;
  const c = tuval(W, H);
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#060F1D');
  gr.addColorStop(0.3, '#0B1E36');
  gr.addColorStop(0.46, '#1B3557');
  gr.addColorStop(0.495, '#7A5A6A');
  gr.addColorStop(0.5, '#E58A5A');
  gr.addColorStop(0.505, '#3A3F57');
  gr.addColorStop(1, '#060F1D');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  // Ufuktaki sıcak ışıma. Eşdikdörtgen izdüşümde u = 0,25 dünyada −z yönüdür (deniz tarafı).
  const isima = g.createRadialGradient(W * 0.3, H * 0.5, 0, W * 0.3, H * 0.5, W * 0.3);
  isima.addColorStop(0, 'rgba(255, 140, 80, 0.75)');
  isima.addColorStop(0.35, 'rgba(255, 107, 36, 0.25)');
  isima.addColorStop(1, 'rgba(255, 107, 36, 0)');
  g.fillStyle = isima;
  g.fillRect(0, 0, W, H * 0.5);
  // Seyrek yıldızlar
  const r = tohumlu(9);
  for (let i = 0; i < 220; i++) {
    const y = r() * H * 0.36;
    g.fillStyle = `rgba(244, 241, 232, ${0.15 + r() * 0.5})`;
    g.fillRect(r() * W, y, 1.2, 1.2);
  }
  // İnce bulut şeritleri
  for (let i = 0; i < 9; i++) {
    const y = H * (0.36 + r() * 0.11);
    const x = r() * W;
    const w = W * (0.08 + r() * 0.16);
    const bg = g.createLinearGradient(x, 0, x + w, 0);
    bg.addColorStop(0, 'rgba(255, 150, 110, 0)');
    bg.addColorStop(0.5, `rgba(255, 150, 110, ${0.12 + r() * 0.16})`);
    bg.addColorStop(1, 'rgba(255, 150, 110, 0)');
    g.fillStyle = bg;
    g.fillRect(x, y, w, 2 + r() * 3);
  }
  return c;
}

export function gokDokusu() {
  const t = dokuYap(gokTuvali(), { anizo: 1 });
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

/** Deniz yüzeyi: ufka doğru açılan lacivert, ışık yolunda turuncu pırıltı şeritleri */
export function denizDokusu() {
  const W = 512;
  const H = 512;
  const c = tuval(W, H);
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  // Üst kenar ufuk: gökyüzünün sıcak tonunu yansıtır, kıyıya doğru koyulaşır.
  // Kamera denizin çoğunu 20–300 m uzaktan gördüğü için açık ton geniş bir alana yayılır.
  gr.addColorStop(0, '#5E4C5F');
  gr.addColorStop(0.25, '#433F5A');
  gr.addColorStop(0.55, '#26324E');
  gr.addColorStop(0.85, '#111F35');
  gr.addColorStop(1, '#07121F');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  const r = tohumlu(21);
  for (let i = 0; i < 1100; i++) {
    const y = Math.pow(r(), 1.3) * H * 0.9;
    const merkez = W * 0.56 + (r() - 0.5) * W * (0.08 + (y / H) * 0.3);
    const w = 3 + r() * 16 * (1 - y / H);
    const a = (1 - y / H) * (0.15 + r() * 0.4);
    g.fillStyle = `rgba(255, ${120 + Math.round(r() * 60)}, 80, ${a})`;
    g.fillRect(merkez, y, w, 1.2);
  }
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(160, 190, 220, ${0.03 + r() * 0.06})`;
    g.fillRect(r() * W, r() * H, 6 + r() * 20, 1);
  }
  return dokuYap(c, { anizo: 4 });
}

/** Tribündeki seyirci renk paleti: dört ana rengin karışımları */
export const SEYIRCI_RENKLERI = ['#F4F1E8', '#24D6C7', '#FF6B24', '#1E3A5F', '#2C5A7A', '#E8D6B0', '#C65A2E', '#2A8F86', '#3B4F6B', '#D9C39A'];

/** Skor tabelası: SEN – RAKİP ve saat */
export class TabelaDokusu {
  constructor() {
    this.c = tuval(512, 256);
    this.g = this.c.getContext('2d');
    this.doku = dokuYap(this.c, { anizo: 4 });
    this.son = null;
    this.ciz({ ben: 48, rakip: 50, saat: '0:08.0', alt: 'SON HÜCUM' });
  }

  ciz({ ben, rakip, saat, alt }) {
    // Değişmeyen tabela yeniden çizilmez (her karede çağrılır; karşılaştırma yeni dizgi üretmez)
    const s = (this.son ??= { ben: null, rakip: null, saat: null, alt: null });
    if (s.ben === ben && s.rakip === rakip && s.saat === saat && s.alt === alt) return;
    s.ben = ben;
    s.rakip = rakip;
    s.saat = saat;
    s.alt = alt;
    const { g } = this;
    g.fillStyle = '#060F1D';
    g.fillRect(0, 0, 512, 256);
    g.strokeStyle = 'rgba(244, 241, 232, 0.5)';
    g.lineWidth = 4;
    g.strokeRect(6, 6, 500, 244);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = DAR_YAZI.replace('{b}', '34');
    g.fillStyle = RENK.turkuaz;
    g.fillText('SEN', 110, 44);
    g.fillStyle = RENK.turuncu;
    g.fillText('RAKİP', 402, 44);
    g.font = DAR_YAZI.replace('{b}', '108');
    g.fillStyle = RENK.krem;
    g.fillText(String(ben), 110, 128);
    g.fillText(String(rakip), 402, 128);
    g.font = DAR_YAZI.replace('{b}', '58');
    g.fillStyle = RENK.turuncu;
    g.fillText(saat, 256, 110);
    g.font = DAR_YAZI.replace('{b}', '26');
    g.fillStyle = 'rgba(244, 241, 232, 0.8)';
    g.fillText(alt, 256, 160);
    g.font = DAR_YAZI.replace('{b}', '24');
    g.fillStyle = 'rgba(244, 241, 232, 0.55)';
    g.fillText('KIYI ARENA', 256, 216);
    this.doku.needsUpdate = true;
  }
}
