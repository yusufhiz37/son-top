// Taktik adları ve açıklamaları (PROMPT-08 §5–6). Maç öncesi ayarlar adımı ve maç içi menü aynı listeyi kullanır.
// Davranışın kendisi js/oyun/yapayZeka.js içindedir; burada yalnız görünen ad, kısa artı/eksi ve cihazda saklama vardır.

export const HUCUM_TAKTIK_LISTESI = Object.freeze([
  { kod: 'dengeli', ad: 'Dengeli', aciklama: 'Yerleşik hücum, şutu boş oyuncu alır; belirgin bir zaafı yok.' },
  { kod: 'hizli', ad: 'Hızlı hücum', aciklama: 'Erken pas ve koşu; daha çok enerji harcar, aceleci şut riski.' },
  { kod: 'dis', ad: 'Dış şut', aciklama: 'Geniş yerleşim, açık üçlük; hücum ribaundu azalır.' },
  { kod: 'pota', ad: 'Pota altı', aciklama: 'Uzunlara içeri pas, hücum ribaundu; boyalı alan kalabalık, geri dönüş yavaş.' },
  // İngilizce terim: büyük harfe Türkçe kuralla çevrilmesin ("PİCK" olmasın)
  { kod: 'pickroll', ad: 'Pick and roll', dil: 'en', aciklama: 'Perde, potaya dönüş, açık şutçuya pas; değişmeli savunmaya karşı yavaşlar.' },
]);

export const SAVUNMA_TAKTIK_LISTESI = Object.freeze([
  { kod: 'adam', ad: 'Adam adama', aciklama: 'Herkes kendi adamını tutar, yardım dengeli; belirgin bir zaafı yok.' },
  { kod: 'alan23', ad: 'Alan 2-3', aciklama: 'Boyalı alan ve köşeler korunur; tepe açık kalır.' },
  { kod: 'alan32', ad: 'Alan 3-2', aciklama: 'Çevre baskısı; pota altı ve kısa köşe zayıf.' },
  { kod: 'baski', ad: 'Tam saha baskı', aciklama: 'Top kaybı zorlar; çok yorar, arkada boşluk bırakır.' },
  { kod: 'boyali', ad: 'Boyalı alanı koru', aciklama: 'Pota altını kapatır; dışarıda açık şut verir.' },
]);

export const VARSAYILAN_TAKTIK = Object.freeze({ hucum: 'dengeli', savunma: 'adam' });

export const hucumTaktigi = (kod) => HUCUM_TAKTIK_LISTESI.find((t) => t.kod === kod) || HUCUM_TAKTIK_LISTESI[0];
export const savunmaTaktigi = (kod) => SAVUNMA_TAKTIK_LISTESI.find((t) => t.kod === kod) || SAVUNMA_TAKTIK_LISTESI[0];

/** Geçersiz kodlar varsayılana döner */
export function taktikGecerli(t) {
  return {
    hucum: HUCUM_TAKTIK_LISTESI.some((x) => x.kod === t?.hucum) ? t.hucum : VARSAYILAN_TAKTIK.hucum,
    savunma: SAVUNMA_TAKTIK_LISTESI.some((x) => x.kod === t?.savunma) ? t.savunma : VARSAYILAN_TAKTIK.savunma,
  };
}

const ANAHTAR = 'sontop.hizliMac.taktik';

/** Son maç öncesi taktik seçimi (depo yoksa ya da bozuksa varsayılan) */
export function taktikYukle(depo) {
  try {
    const ham = depo?.getItem?.(ANAHTAR);
    return taktikGecerli(ham ? JSON.parse(ham) : null);
  } catch {
    return { ...VARSAYILAN_TAKTIK };
  }
}

export function taktikKaydet(depo, t) {
  try {
    depo?.setItem?.(ANAHTAR, JSON.stringify(taktikGecerli(t)));
  } catch {
    /* depo kapalı: yalnız bu oturumda geçerli */
  }
}
