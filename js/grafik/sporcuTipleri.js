// On özgün ve kurgusal sporcu tasarımı (PROMPT-05). Her pozisyonun iki tasarımı vardır; tasarım
// kadrodaki aday sırasına (1. ya da 2. aday) sabit bağlıdır, takıma değil. Takım değişince yalnızca
// forma ve takım renkleri değişir; rövanşta ya da taraf değiştirmede yüz ve beden aynı kalır.
//
// Tasarımlar adı geçen gerçek kişilerin görünüşüne bakılarak seçilmedi: aday sırasına tablo
// sırasıyla atanmış özgün arketiplerdir ve hiçbir gerçek kişiye benzetilmez. Görsel QA'da (3. tur)
// birkaç ten/saç/sakal/bant birleşiminin forma sırtındaki adla birlikte okununca bir gerçek kişiyi
// çağrıştırabileceği not edildi; bu birleşimler yalnız çağrışımı kırmak için değiştirildi.
// Pozisyonlar arası beden farkı (PG ince, C iri) görsel olarak belirginleştirildi.
//
// Görsel özellikler simülasyonu değiştirmez: çarpışma, erişim ve maç dengesi kadro.js'deki
// GOVDE ve nitelik değerlerinden gelir. Görsel boy, pozisyon boyundan en çok ±%2 sapar.
import { GOVDE, pozisyonAdaylari } from '../veri/kadro.js';

/** Ten tonları: açıktan koyuya altı doğal ton */
export const TEN_TONLARI = ['#EDC6A2', '#D6A27A', '#B98058', '#966040', '#714630', '#4F3123'];

/** Saç renkleri */
const SAC = { siyah: '#15100D', koyuKahve: '#2C1C13', kahve: '#4A3020', kumral: '#6E4B2D', kizil: '#7A3A1E' };

/** En az altı saç modeli */
export const SAC_MODELLERI = ['cokKisa', 'kisaDalgali', 'kivircik', 'ortaUzun', 'yanKisaHacim', 'sacsiz'];
/** En az dört sakal stili (null: sakalsız) */
export const SAKAL_STILLERI = [null, 'kirli', 'kisa', 'cene'];
/** Ayakkabı modelleri: bilek yüksekliği ve taban çizgisi farklı */
export const AYAKKABI_MODELLERI = ['alcak', 'orta', 'yuksek'];

/**
 * Alanlar (çarpanlar 1 civarı):
 * boy: görsel boy (GOVDE[poz].boy ile çarpılır), omuz: omuz genişliği, govde: gövde uzunluğu,
 * kol: kol uzunluğu, bacak: bacak uzunluğu, kas: kas yoğunluğu, bel, kalca,
 * ten: TEN_TONLARI sırası, sac / sacRenk / sakal,
 * yuz: gen (yüz genişliği), cene (çene genişliği), ceneUcu (çene çıkıntısı), elmacik, burun (boy ve
 *   çıkıntı), burunGen, dudak, kas (kaş kemeri), goz (göz büyüklüğü), basBoy (kafa uzunluğu),
 * ayakkabi: { model, desen }, aksesuar: kolluk, bileklik[], dizlik, tayt, bant, corap ('kisa'|'orta'|'uzun').
 */
export const SPORCULAR = [
  // PG — çevik oyun kurucu: kompakt beden, kısa gövde, hızlı hareket
  { id: 'PG1', poz: 'PG', ad: 'Çevik kurucu', boy: 0.99, omuz: 0.93, govde: 0.98, kol: 1.0, bacak: 1.01, kas: 0.86, bel: 0.96, kalca: 0.95,
    ten: 1, sac: 'yanKisaHacim', sacRenk: SAC.siyah, sakal: null,
    yuz: { gen: 0.97, cene: 0.95, ceneUcu: 1.0, elmacik: 1.05, burun: 0.95, burunGen: 0.95, dudak: 0.95, kas: 0.95, goz: 1.04, basBoy: 1.0 },
    ayakkabi: { model: 'alcak', desen: 0 },
    aksesuar: { kolluk: 'sag', bileklik: ['sol'], dizlik: null, tayt: null, bant: false, corap: 'kisa' } },
  { id: 'PG2', poz: 'PG', ad: 'Hızlı kurucu', boy: 1.01, omuz: 0.95, govde: 1.0, kol: 1.02, bacak: 1.0, kas: 0.9, bel: 0.97, kalca: 0.96,
    ten: 4, sac: 'cokKisa', sacRenk: SAC.siyah, sakal: 'cene',
    yuz: { gen: 1.02, cene: 1.0, ceneUcu: 1.06, elmacik: 1.08, burun: 1.0, burunGen: 1.08, dudak: 1.08, kas: 1.0, goz: 0.98, basBoy: 1.01 },
    ayakkabi: { model: 'orta', desen: 1 },
    aksesuar: { kolluk: null, bileklik: ['sag'], dizlik: null, tayt: null, bant: true, corap: 'orta' } },
  // SG — atletik skorer: dengeli beden, sportif omuz ve kol
  { id: 'SG1', poz: 'SG', ad: 'Atletik skorer', boy: 1.0, omuz: 1.0, govde: 1.01, kol: 1.0, bacak: 1.02, kas: 0.98, bel: 0.98, kalca: 0.98,
    ten: 2, sac: 'kisaDalgali', sacRenk: SAC.koyuKahve, sakal: 'kirli',
    yuz: { gen: 0.98, cene: 0.98, ceneUcu: 0.98, elmacik: 1.0, burun: 1.06, burunGen: 0.96, dudak: 0.98, kas: 1.0, goz: 1.0, basBoy: 1.02 },
    ayakkabi: { model: 'orta', desen: 0 },
    aksesuar: { kolluk: 'sol', bileklik: [], dizlik: null, tayt: null, bant: false, corap: 'uzun' } },
  { id: 'SG2', poz: 'SG', ad: 'Patlayıcı skorer', boy: 1.005, omuz: 1.02, govde: 0.99, kol: 1.03, bacak: 1.0, kas: 1.02, bel: 0.99, kalca: 0.99,
    ten: 5, sac: 'kivircik', sacRenk: SAC.siyah, sakal: 'kisa',
    yuz: { gen: 1.0, cene: 1.04, ceneUcu: 1.0, elmacik: 1.1, burun: 0.98, burunGen: 1.1, dudak: 1.1, kas: 1.05, goz: 0.98, basBoy: 0.99 },
    ayakkabi: { model: 'yuksek', desen: 2 },
    aksesuar: { kolluk: null, bileklik: ['sol', 'sag'], dizlik: null, tayt: 'sag', bant: false, corap: 'kisa' } },
  // SF — güçlü kanat: geniş omuz, dengeli kas
  { id: 'SF1', poz: 'SF', ad: 'Güçlü kanat', boy: 1.0, omuz: 1.06, govde: 1.0, kol: 1.0, bacak: 1.0, kas: 1.08, bel: 1.02, kalca: 1.0,
    ten: 2, sac: 'kivircik', sacRenk: SAC.siyah, sakal: 'kirli',
    yuz: { gen: 1.04, cene: 1.06, ceneUcu: 1.02, elmacik: 0.98, burun: 1.04, burunGen: 1.02, dudak: 1.0, kas: 1.08, goz: 0.97, basBoy: 1.0 },
    ayakkabi: { model: 'yuksek', desen: 1 },
    aksesuar: { kolluk: null, bileklik: ['sag'], dizlik: 'sol', tayt: null, bant: false, corap: 'orta' } },
  { id: 'SF2', poz: 'SF', ad: 'Çok yönlü kanat', boy: 0.995, omuz: 1.02, govde: 1.02, kol: 1.01, bacak: 0.99, kas: 1.03, bel: 1.0, kalca: 1.0,
    ten: 0, sac: 'cokKisa', sacRenk: SAC.kahve, sakal: 'kirli',
    yuz: { gen: 0.96, cene: 1.02, ceneUcu: 1.08, elmacik: 0.95, burun: 1.1, burunGen: 0.94, dudak: 0.92, kas: 0.96, goz: 1.0, basBoy: 1.03 },
    ayakkabi: { model: 'alcak', desen: 2 },
    aksesuar: { kolluk: 'sag', bileklik: [], dizlik: null, tayt: null, bant: false, corap: 'kisa' } },
  // PF — uzun forvet: uzun uzuvlar, yüksek erişim
  { id: 'PF1', poz: 'PF', ad: 'Uzun kollu forvet', boy: 1.01, omuz: 1.03, govde: 0.98, kol: 1.04, bacak: 1.02, kas: 1.06, bel: 1.0, kalca: 1.0,
    ten: 4, sac: 'sacsiz', sacRenk: SAC.siyah, sakal: 'cene',
    yuz: { gen: 0.98, cene: 1.04, ceneUcu: 1.04, elmacik: 1.04, burun: 1.02, burunGen: 1.06, dudak: 1.06, kas: 1.04, goz: 0.98, basBoy: 1.02 },
    ayakkabi: { model: 'orta', desen: 2 },
    aksesuar: { kolluk: null, bileklik: ['sag'], dizlik: null, tayt: 'iki', bant: false, corap: 'kisa' } },
  { id: 'PF2', poz: 'PF', ad: 'Esnek forvet', boy: 0.99, omuz: 1.04, govde: 1.01, kol: 1.02, bacak: 1.0, kas: 1.1, bel: 1.03, kalca: 1.02,
    ten: 1, sac: 'yanKisaHacim', sacRenk: SAC.kizil, sakal: null,
    yuz: { gen: 1.02, cene: 0.98, ceneUcu: 0.96, elmacik: 0.98, burun: 0.96, burunGen: 0.98, dudak: 0.96, kas: 0.98, goz: 1.04, basBoy: 0.99 },
    ayakkabi: { model: 'yuksek', desen: 0 },
    aksesuar: { kolluk: 'sol', bileklik: [], dizlik: 'sag', tayt: null, bant: true, corap: 'uzun' } },
  // C — pivot: büyük gövde, güçlü bacaklar, ağır hareket
  { id: 'C1', poz: 'C', ad: 'Güçlü pivot', boy: 1.0, omuz: 1.08, govde: 1.02, kol: 1.0, bacak: 0.99, kas: 1.22, bel: 1.12, kalca: 1.08,
    ten: 5, sac: 'kisaDalgali', sacRenk: SAC.siyah, sakal: 'kisa',
    yuz: { gen: 1.06, cene: 1.1, ceneUcu: 1.0, elmacik: 1.0, burun: 1.08, burunGen: 1.12, dudak: 1.08, kas: 1.1, goz: 0.96, basBoy: 1.0 },
    ayakkabi: { model: 'yuksek', desen: 1 },
    aksesuar: { kolluk: null, bileklik: ['sol'], dizlik: 'iki', tayt: null, bant: false, corap: 'kisa' } },
  { id: 'C2', poz: 'C', ad: 'Uzun pivot', boy: 1.015, omuz: 1.05, govde: 1.0, kol: 1.02, bacak: 1.01, kas: 1.16, bel: 1.08, kalca: 1.06,
    ten: 3, sac: 'ortaUzun', sacRenk: SAC.siyah, sakal: 'cene',
    yuz: { gen: 1.0, cene: 1.06, ceneUcu: 1.1, elmacik: 0.96, burun: 1.12, burunGen: 1.0, dudak: 0.94, kas: 1.06, goz: 1.0, basBoy: 1.03 },
    ayakkabi: { model: 'orta', desen: 0 },
    aksesuar: { kolluk: 'sol', bileklik: ['sag'], dizlik: null, tayt: 'sag', bant: false, corap: 'orta' } },
];

const KIMLIK = new Map(SPORCULAR.map((s) => [s.id, s]));
export const SPORCU_KIMLIKLERI = SPORCULAR.map((s) => s.id);

/** Pozisyon ve aday sırası (0 ya da 1) → sporcu kimliği */
export function sporcuKimligi(poz, aday) {
  return `${poz}${aday === 1 ? 2 : 1}`;
}

/** Kadrodaki oyuncu kimliğinden aday sırasına göre sporcu kimliği; bulunamazsa yedek sıra */
export function oyuncuSporcusu(poz, oyuncuId, yedekAday = 0) {
  const i = pozisyonAdaylari(poz).findIndex((a) => a.id === oyuncuId);
  return sporcuKimligi(poz, i >= 0 ? i : yedekAday);
}

/** Sporcu kimliğindeki adaya göre kadro kaydı (forma sırtındaki soyadı için); yoksa null */
export function sporcuAdayi(kimlik) {
  const s = KIMLIK.get(kimlik);
  if (!s) return null;
  return pozisyonAdaylari(s.poz)[kimlik.endsWith('2') ? 1 : 0] ?? null;
}

export function sporcuTipi(kimlik) {
  const s = KIMLIK.get(kimlik);
  if (!s) throw new Error(`Bilinmeyen sporcu: ${kimlik}`);
  return s;
}

const YUZ_VARSAYILAN = { gen: 1, cene: 1, ceneUcu: 1, elmacik: 1, burun: 1, burunGen: 1, dudak: 1, kas: 1, goz: 1, basBoy: 1 };

/**
 * Bütün iskelet ve beden ölçüleri (metre). Oranlar boy (H) cinsindendir. Taban boy pozisyondan
 * (GOVDE[poz].boy) gelir; sporcunun görsel boy çarpanı en çok ±%2'dir. Baş uzunluğu boyun yaklaşık
 * 1/8'i (7,5–8,5 baş oranı).
 */
export function olcuHesapla(poz, tip) {
  const g = GOVDE[poz];
  const H = g.boy * Math.min(1.02, Math.max(0.98, tip.boy ?? 1));
  const kalin = g.kalinlik;
  const kutle = (0.62 + 0.38 * kalin) * (0.74 + 0.26 * tip.kas);
  const ayakY = 0.045 * H;
  const bacak = 0.488 * H * (tip.bacak ?? 1);
  const uyluk = bacak * 0.515;
  const baldir = bacak * 0.485;
  const kalcaEklemY = ayakY + bacak;
  // Gövde uzunluğu: göğüs ve bel çizgisi omuza göre biraz kayar (omuz ve baş boyla sabit)
  const gv = (tip.govde ?? 1) - 1;
  const yuz = { ...YUZ_VARSAYILAN, ...(tip.yuz || {}) };
  const kol = g.kol * (tip.kol ?? 1);
  return {
    b: H,
    H,
    poz,
    kalin,
    kutle,
    kas: tip.kas,
    ayakY,
    bacak,
    uyluk,
    baldir,
    kalcaEklemY,
    kalcaYari: 0.047 * H * (0.9 + 0.1 * kalin) * (tip.kalca ?? 1),
    kalcaY: kalcaEklemY + 0.025 * H,
    belY: kalcaEklemY + 0.1 * H - gv * 0.04 * H,
    gogusY: (0.705 - gv * 0.03) * H,
    omuzY: 0.808 * H,
    // PROMPT-05: omuz kuşağı biraz daha geniş, bel biraz daha ince: sporcu V gövdesi (göğüs/bel ≈ 1,2)
    omuzYari: g.omuz * 0.46 * tip.omuz,
    kurekY: 0.82 * H,
    boyunY: 0.835 * H,
    basY: 0.876 * H,
    pazu: 0.186 * H * kol,
    onkol: 0.15 * H * kol,
    elBoy: 0.105 * H,
    kolAci: 0.16,
    belYari: 0.085 * H * (tip.bel ?? 1) * (0.9 + 0.1 * kalin),
    govdeOran: 1 + gv,
    cene: yuz.cene,
    basBoy: yuz.basBoy,
    yuz,
    sakal: tip.sakal || null,
    ayakkabiModel: tip.ayakkabi?.model ?? 'orta',
    // Ayak: topuktan parmak ucuna (ayakkabıyla)
    topukX: -0.05 * H,
    tabanX: 0.075 * H,
    burunX: 0.117 * H,
  };
}
