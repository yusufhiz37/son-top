// Maçın oyuncusu (MVP; PROMPT-08 §12). Saf mantık: DOM ve Three.js kullanmaz.
//
// Formül (notlar/prompt-08/MVP.md): Hollinger'in "game score" ölçüsünün serbest atışsız ve faulsüz bir uyarlaması.
// Yalnız sayıya bakmaz; isabetsiz şut, top kaybı, pas, ribaund ve savunma katkısı da sayılır.
//
//   puan = SAY + 0,4·İS − 0,7·DN          (isabetli şut net −0,3, kaçan şut −0,7)
//        + 0,8·AS
//        + 0,7·HRB + 0,4·SRB               (hücum ribaundu biraz daha değerli: yeni hücum verir)
//        + 1,0·TÇ + 0,8·BLK − 1,0·TK
//        + 0,1·(+/−)                       (sahadayken skor farkı; küçük ağırlık)
//
// Seçim: kazanan takımın oyuncularına KAZANAN_EKI (+3) eklenir. Kaybeden takımdan biri ancak kazananların
// en iyisinden 3 puandan fazla öndeyse maçın oyuncusu olur. Hiç oynamayan (süresi 0 ve istatistiği boş) aday olmaz.
// Eşitlikte sırayla: seçim puanı, ham puan, sayı, (AS + RB + TÇ + BLK), az top kaybı, kazanan takım, kimlik (alfabetik).
// Rastgelelik yoktur; aynı istatistik hep aynı oyuncuyu seçer.

export const MVP_AGIRLIK = Object.freeze({
  sayi: 1,
  isabet: 0.4,
  deneme: -0.7,
  asist: 0.8,
  hucumRibaund: 0.7,
  savunmaRibaund: 0.4,
  calma: 1,
  blok: 0.8,
  topKaybi: -1,
  artiEksi: 0.1,
});

/** Kazanan takım oyuncusuna seçimde eklenen pay */
export const KAZANAN_EKI = 3;

const say = (v) => (Number.isFinite(v) ? v : 0);

/** Bir oyuncunun MVP puanı (istatistikHesapla çıktısındaki tek oyuncu) */
export function mvpPuani(k) {
  if (!k) return 0;
  let p = 0;
  for (const [ad, a] of Object.entries(MVP_AGIRLIK)) p += a * say(k[ad]);
  return p;
}

/** Oyuncu maçta oynadı mı: sahada süresi var ya da bir istatistik yazıldı */
export function oynadiMi(k) {
  if (!k) return false;
  if (say(k.sure) > 0) return true;
  return say(k.deneme) + say(k.sayi) + say(k.asist) + say(k.ribaund) + say(k.calma) + say(k.blok) + say(k.topKaybi) > 0;
}

const katki = (k) => say(k.asist) + say(k.ribaund) + say(k.calma) + say(k.blok);

/**
 * @param {Record<string, object>} ist  istatistikHesapla çıktısı
 * @param {[string[], string[]]} takimIdleri  iki takımın oyuncu kimlikleri
 * @param {0|1|null} kazanan
 * @returns {{ id: string, takim: 0|1, puan: number, secimPuani: number, kazananTakimdan: boolean,
 *   istatistik: object } | null}
 */
export function mvpHesapla(ist, takimIdleri, kazanan) {
  const adaylar = [];
  const gorulen = new Set();
  (takimIdleri || []).forEach((idler, takim) => {
    for (const id of idler || []) {
      if (gorulen.has(id)) continue;
      gorulen.add(id);
      const k = ist?.[id];
      if (!oynadiMi(k)) continue;
      // Yüzde birlik hassasiyet: kayan nokta artığı eşitliği bozmasın (eşitlik kuralları deterministik kalsın)
      const puan = Math.round(mvpPuani(k) * 100) / 100;
      const kaz = takim === kazanan;
      adaylar.push({ id, takim, puan, secimPuani: puan + (kaz ? KAZANAN_EKI : 0), kazananTakimdan: kaz, k });
    }
  });
  if (!adaylar.length) return null;
  adaylar.sort((a, b) => (
    b.secimPuani - a.secimPuani
    || b.puan - a.puan
    || say(b.k.sayi) - say(a.k.sayi)
    || katki(b.k) - katki(a.k)
    || say(a.k.topKaybi) - say(b.k.topKaybi)
    || Number(b.kazananTakimdan) - Number(a.kazananTakimdan)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  ));
  const en = adaylar[0];
  return {
    id: en.id,
    takim: en.takim,
    puan: Math.round(en.puan * 10) / 10,
    secimPuani: Math.round(en.secimPuani * 10) / 10,
    kazananTakimdan: en.kazananTakimdan,
    istatistik: en.k,
  };
}
