// Maç sonu özeti (PROMPT-08 §12): sonuç ekranının ve maç geçmişinin verisi tek yerde, maç olaylarından üretilir.
// Saf mantık: DOM ve Three.js kullanmaz (Node'da sınanır, tests/sonuc.test.js).
import { istatistikHesapla, takimToplami, yuzde } from './istatistik.js';
import { mvpHesapla, oynadiMi } from './mvp.js';
import { takimBul } from '../veri/takimlar.js';
import { oyuncuBul, POZISYONLAR } from '../veri/kadro.js';

const POZ_NO = Object.fromEntries(POZISYONLAR.map((p) => [p.kod, p.no]));

/** Son 8 Saniye görev süresi (mac.js GOREV_SURESI ile aynı) */
const SON8_SURESI = 8;

export const MAC_TURU_ADLARI = Object.freeze({ hizli: 'Hızlı Maç', besiniSec: 'Beşini Seç', son8: 'Son 8 Saniye' });

/** 'hizli' (iki gerçek takım kimliği), 'son8' ya da 'besiniSec' (tam maç, kurgusal kadro) */
export function macTuru(mac) {
  if (mac?.mod === 'son8') return 'son8';
  const [a, b] = mac?.takimlar || [];
  return a && b && takimBul(a.kimlik) && takimBul(b.kimlik) ? 'hizli' : 'besiniSec';
}

/**
 * İki takımın bütün oyuncu kimlikleri: maç başındaki beşler, kadro kayıtları (Hızlı Maç'ta yedekler dahil) ve
 * oyuna giren herkes. Sıra: ilk beş (saha yeri sırasıyla), sonra öteki oyuncular kayıt sırasıyla.
 */
export function takimIdleri(mac, benim = [], rakip = []) {
  const L = [[], []];
  const gorulen = new Set();
  const ekle = (t, id) => {
    if ((t !== 0 && t !== 1) || typeof id !== 'string' || !id || gorulen.has(id)) return;
    gorulen.add(id);
    L[t].push(id);
  };
  const olaylar = mac?.olaylar || [];
  const basla = olaylar.find((o) => o.tur === 'basladi' && Array.isArray(o.sahada));
  if (basla) basla.sahada.forEach((liste, t) => (liste || []).forEach((id) => ekle(t, id)));
  (benim || []).forEach((id) => ekle(0, id));
  (rakip || []).forEach((id) => ekle(1, id));
  if (mac?.kayitlar && typeof mac.kayitlar.values === 'function') for (const k of mac.kayitlar.values()) ekle(k.takim, k.id);
  for (const o of olaylar) if (o.tur === 'degisiklik') ekle(o.takim, o.giren);
  return L;
}

/** Pota altı sayı: turnike, smaç ya da 3,1 m içinden (sut.js turnike sınırı) atılan iki sayılık basketler */
export function potaAltiMi(o) {
  const s = o?.sut;
  if (!s || o.deger !== 2) return false;
  return s.tur === 'turnike' || s.tur === 'smac' || (Number.isFinite(s.mesafe) && s.mesafe <= 3.1);
}

const tamsayi = (v) => (Number.isFinite(v) ? v : 0);

/**
 * @param {object} mac  biten maç (js/oyun/mac.js)
 * @param {{ benim?: string[], rakip?: string[] }} [p]  maç başındaki beşler (sonucGoster'a gelenler)
 */
export function macOzeti(mac, { benim = [], rakip = [] } = {}) {
  const tur = macTuru(mac);
  const s = mac.sonuc || {};
  const kaynak = (id) => (typeof mac.oyuncuKaynagi === 'function' ? mac.oyuncuKaynagi(id) : null) || oyuncuBul(id);
  const idler = takimIdleri(mac, benim, rakip);
  const olaylar = mac.olaylar || [];
  const ist = istatistikHesapla(olaylar, [...idler[0], ...idler[1]]);
  const ilkBes = [new Set(), new Set()];
  const basla = olaylar.find((o) => o.tur === 'basladi' && Array.isArray(o.sahada));
  if (basla) basla.sahada.forEach((l, t) => (l || []).forEach((id) => ilkBes[t]?.add(id)));
  else [benim, rakip].forEach((l, t) => (l || []).forEach((id) => ilkBes[t].add(id)));

  const satir = (id, t) => {
    const v = kaynak(id) || {};
    const k = ist[id];
    return {
      id,
      ad: v.ad || id,
      kisa: v.kisa || v.ad || id,
      // Beşini Seç / Son 8 kadrosunda forma numarası pozisyondan gelir (PG 1 … C 5)
      numara: v.numara ?? (tur === 'hizli' ? null : POZ_NO[v.poz] ?? null),
      poz: v.anaPoz || v.poz || '',
      dil: v.dil || 'en',
      ilkBes: ilkBes[t].has(id),
      oynadi: oynadiMi(k),
      ...k,
      isabetYuzde: yuzde(k.isabet, k.deneme),
      ucYuzde: yuzde(k.ucIsabet, k.ucDeneme),
    };
  };

  const takimlar = [0, 1].map((t) => {
    const kimlik = mac.takimlar?.[t]?.kimlik ?? (t === 0 ? 'benim' : 'rakip');
    const tum = idler[t].map((id) => satir(id, t));
    // İlk beş saha yeri sırasıyla, sonra oyuna girenler süreye göre; hiç oynamayanlar ayrı listede
    const oynayan = tum.filter((r) => r.oynadi);
    const ilk = oynayan.filter((r) => r.ilkBes);
    const yedek = oynayan.filter((r) => !r.ilkBes).sort((a, b) => b.sure - a.sure);
    const toplam = takimToplami(ist, idler[t]);
    const bas = olaylar.filter((o) => o.tur === 'basket');
    toplam.potaAlti = bas.filter((o) => o.takim === t && potaAltiMi(o)).reduce((x, o) => x + o.deger, 0);
    toplam.artiEksi = bas.reduce((x, o) => x + (o.takim === t ? o.deger : -o.deger), 0);
    toplam.isabetYuzde = yuzde(toplam.isabet, toplam.deneme);
    toplam.ucYuzde = yuzde(toplam.ucIsabet, toplam.ucDeneme);
    return {
      no: t,
      kimlik,
      takim: tur === 'hizli' ? takimBul(kimlik) : null,
      skor: tamsayi(s.skor?.[t] ?? mac.takimlar?.[t]?.skor),
      oyuncular: [...ilk, ...yedek],
      oynamayanlar: tum.filter((r) => !r.oynadi),
      toplam,
    };
  });

  const kazanan = s.kazanan === 0 || s.kazanan === 1 ? s.kazanan : null;
  const m = mvpHesapla(ist, idler, kazanan);
  let mvp = null;
  if (m) {
    const r = takimlar[m.takim].oyuncular.find((x) => x.id === m.id) || satir(m.id, m.takim);
    mvp = { ...r, takim: m.takim, puan: m.puan, kazananTakimdan: m.kazananTakimdan };
  }

  return {
    tur,
    mod: mac.mod,
    skor: [takimlar[0].skor, takimlar[1].skor],
    baslangicSkoru: Array.isArray(mac.baslangicSkoru) ? [...mac.baslangicSkoru] : [0, 0],
    kazanan,
    neden: s.neden ?? null,
    cumle: s.cumle || '',
    evre: s.evre || mac.evre || 'normal',
    uzatma: (s.evre || mac.evre) === 'uzatma',
    macSuresi: tur === 'son8' ? SON8_SURESI : tamsayi(mac.macSuresi),
    oynananSure: tamsayi(mac.oyunZamani),
    zorluk: (Array.isArray(mac.zorluk) ? mac.zorluk[1] : mac.zorluk) || 'normal',
    takimlar,
    mvp,
    ist,
  };
}
