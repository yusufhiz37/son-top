// Maç geçmişi (PROMPT-08 §13): tamamlanan son 10 maç cihazda saklanır. Saf mantık: DOM ve Three.js kullanmaz.
// Depo dışarıdan verilir ({ getItem, setItem } — tarayıcıda localStorage, testte sahte depo). Depo yoksa, hata
// verirse (gizli sekme, kota) ya da bozuk veri tutuyorsa işlemler sessizce başarısız olur; bozuk kayıtlar yok sayılır.
//
// Kayıt biçimi (sürüm 1), en yeni başta:
//   { tarih: ISO metin, tur: 'hizli'|'besiniSec'|'son8', takimlar: [kimlik0, kimlik1] (0 = kullanıcı),
//     skor: [a, b], kazanan: 0|1, zorluk, sure (seçilen süre, sn), oynanan (oyun saatiyle geçen sn), uzatma,
//     mvp: { id, ad, dil, takim: 0|1 } | null,
//     istatistik: [{ isabet, ucluk (yüzde ya da null), ribaund, asist, topKaybi }, { … }] }
// Takım adı saklanmaz: ekranda takimAdi() ile o anki marka kipine göre yazılır.

export const ANAHTAR_GECMIS = 'sonTop.macGecmisi.v1';
export const GECMIS_SINIRI = 10;
const SURUM = 1;
const TURLER = ['hizli', 'besiniSec', 'son8'];

function oku(depo) {
  try {
    const ham = depo?.getItem?.(ANAHTAR_GECMIS);
    if (typeof ham !== 'string' || !ham) return null;
    return JSON.parse(ham);
  } catch {
    return null;
  }
}

function yaz(depo, kayitlar) {
  try {
    if (!depo?.setItem) return false;
    depo.setItem(ANAHTAR_GECMIS, JSON.stringify({ surum: SURUM, kayitlar }));
    return true;
  } catch {
    return false;
  }
}

const sayiMi = (v) => typeof v === 'number' && Number.isFinite(v);
const negatifOlmayan = (v) => sayiMi(v) && v >= 0;
const yuzdeMi = (v) => v === null || (sayiMi(v) && v >= 0 && v <= 100);
const metinMi = (v, enCok = 80) => typeof v === 'string' && v.length > 0 && v.length <= enCok;

function istatistikGecerli(s) {
  return !!s && typeof s === 'object' && yuzdeMi(s.isabet) && yuzdeMi(s.ucluk)
    && negatifOlmayan(s.ribaund) && negatifOlmayan(s.asist) && negatifOlmayan(s.topKaybi);
}

/** Bir geçmiş kaydı biçime uyuyor mu (yükleme ve eklemede) */
export function kayitGecerli(k) {
  if (!k || typeof k !== 'object' || Array.isArray(k)) return false;
  if (!metinMi(k.tarih, 40) || Number.isNaN(Date.parse(k.tarih))) return false;
  if (!TURLER.includes(k.tur)) return false;
  if (!Array.isArray(k.takimlar) || k.takimlar.length !== 2 || !k.takimlar.every((t) => metinMi(t, 40))) return false;
  if (!Array.isArray(k.skor) || k.skor.length !== 2 || !k.skor.every(negatifOlmayan)) return false;
  if (k.kazanan !== 0 && k.kazanan !== 1) return false;
  if (!metinMi(k.zorluk, 20) || !negatifOlmayan(k.sure) || !negatifOlmayan(k.oynanan) || typeof k.uzatma !== 'boolean') return false;
  if (k.mvp !== null) {
    const m = k.mvp;
    if (!m || typeof m !== 'object' || !metinMi(m.id) || !metinMi(m.ad, 120) || (m.takim !== 0 && m.takim !== 1)) return false;
    if (m.dil !== undefined && !metinMi(m.dil, 10)) return false;
  }
  if (!Array.isArray(k.istatistik) || k.istatistik.length !== 2 || !k.istatistik.every(istatistikGecerli)) return false;
  return true;
}

/** Saklanan kayıtlar (en yeni başta, en çok 10). Bozuk veri boş liste, bozuk kayıt atlanır. */
export function gecmisYukle(depo) {
  const v = oku(depo);
  const liste = Array.isArray(v) ? v : Array.isArray(v?.kayitlar) ? v.kayitlar : [];
  return liste.filter(kayitGecerli).slice(0, GECMIS_SINIRI);
}

/**
 * Maç sonu özetinden (macOzeti.js) geçmiş kaydı. Yalnız biten maç kaydedilir: mac.durum 'bitti' ve sonucu var.
 * @param {object} mac
 * @param {object} ozet macOzeti(mac) çıktısı
 * @param {Date|string} [tarih]
 * @returns {object|null} geçerli kayıt ya da null (maç tamamlanmamış)
 */
export function gecmisKaydi(mac, ozet, tarih = new Date()) {
  if (!mac || mac.durum !== 'bitti' || !mac.sonuc || !ozet) return null;
  const iso = tarih instanceof Date ? tarih.toISOString() : String(tarih);
  const takimIst = (t) => {
    const x = t.toplam;
    return { isabet: x.isabetYuzde ?? null, ucluk: x.ucYuzde ?? null, ribaund: x.ribaund, asist: x.asist, topKaybi: x.topKaybi };
  };
  const k = {
    tarih: iso,
    tur: ozet.tur,
    takimlar: ozet.takimlar.map((t) => String(t.kimlik)),
    skor: [...ozet.skor],
    kazanan: ozet.kazanan,
    zorluk: ozet.zorluk,
    sure: ozet.macSuresi,
    oynanan: Math.round(ozet.oynananSure),
    uzatma: !!ozet.uzatma,
    // MVP sonuç ekranındaki gibi yalnız tam maçta ve uzatmada (Son 8 Saniye'nin tek hücumunda yok)
    mvp: ozet.mvp && (ozet.mod === 'tam' || ozet.uzatma) ? { id: ozet.mvp.id, ad: ozet.mvp.ad, dil: ozet.mvp.dil || 'en', takim: ozet.mvp.takim } : null,
    istatistik: ozet.takimlar.map(takimIst),
  };
  return kayitGecerli(k) ? k : null;
}

/**
 * Kaydı geçmişin başına ekler; en eski kayıtlar 10'u aşınca düşer. Kota dolarsa daha kısa liste denenir.
 * @returns {boolean} yazıldı mı
 */
export function gecmiseEkle(depo, kayit) {
  if (!kayitGecerli(kayit)) return false;
  const liste = [kayit, ...gecmisYukle(depo)].slice(0, GECMIS_SINIRI);
  if (yaz(depo, liste)) return true;
  return yaz(depo, liste.slice(0, 3));
}

/** Geçmişi siler */
export function gecmisiTemizle(depo) {
  try {
    depo?.removeItem?.(ANAHTAR_GECMIS);
    return true;
  } catch {
    return false;
  }
}
