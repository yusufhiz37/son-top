// Bilgisayarın yönettiği oyuncular. Her iki takım aynı şut, hız ve savunma kurallarına uyar;
// yapay zekâ yalnızca hedef nokta ve karar üretir (fizik ve kurallar mac.js'te).
//
// PROMPT-06 revizyonu:
// - Hücum: 13 yer arasından aralıklı yer paylaşımı (iki oyuncu aynı noktayı seçemez, en az 3,4 m),
//   top sahibine ve sürüş koridoruna yaklaşılmaz, boyalı alanda en çok bir oyuncu. Yer seçimi
//   yeteneğe göre (iyi şutör dışarıda, uzun içeride) ve yapışkandır (her karede değişmez).
// - Perde: uzun oyuncu top sahibinin savunmacısına perde kurar; ardından potaya döner (pick and roll)
//   ya da şut yerine açılır (pick and pop). Pas sonrası kesme, hızlı hücum koridorları, hücum ribaundu
//   ve geri dönüş güvenliği.
// - Savunma: algı gecikmeli adam adama (savunmacı rakibin girdisini değil, gecikmeli konumunu görür),
//   pas kanalı kapatma, tek yardımcı, şutöre çıkış, perde sonrası eşleşme değişimi, kutu dışı ve
//   hızlı hücuma karşı geri koşma. Kararlar zamanlayıcıyla verilir; oyuncular arasında tepki farkı var.
//
// PROMPT-08 (yalnız Hızlı Maç; yonetim yoksa taktik okunmaz, 'dengeli' / 'adam' önceki davranışın aynısıdır):
// - Hücum taktikleri: hızlı (top kazanılınca ve oyuna sokunca tempo), dış şut (geniş yerleşim, sür ve dışarı ver,
//   şutöre top dışı perde), pota altı (iki uzun içeride, içeri pas, hücum ribaunduna daha çok kişi), pick and roll
//   (sık top perdesi, potaya dönüş; savunma okuyup daha kolay değişir).
// - Savunma taktikleri: alan 2-3 / 3-2 (topa göre kayan bölgeler, bölgesindeki şutöre çıkış), tam saha baskı
//   (geri sahada tuzak, pas yolu kapama; arkada boşluk), boyalı alanı koru (içeri çökme, dışarıya boş şut).
// - Yorgunluk savunma algısını yavaşlatır (tepki × (1 + 0,45 × yorgunluk)); koç saat yönetimini açabilir.
// Taktik yalnız hedef noktayı ve karar ağırlığını değiştirir; hız, isabet ve çalma olasılığı mac.js'tedir.
import { SAHA, potaMerkezi, potayaMesafe, yerel, dunya, sinirla, sayiDegeri } from './saha.js';
import { baskiHesapla, sutSigmasi, isabetTahmini } from './sut.js';
import { yoluTahminEt } from './fizik.js';
import { YORGUNLUK_ETKISI } from './kondisyon.js';

/** Hücum yerleri (u: potadan saha ortasına, v: yana) */
export const YERLER = [
  { u: 7.6, v: 0, tip: 'dis' }, // tepe
  { u: 6.6, v: 3.4, tip: 'dis' }, // sağ yarı kanat
  { u: 6.6, v: -3.4, tip: 'dis' },
  { u: 4.3, v: 5.9, tip: 'dis' }, // kanat
  { u: 4.3, v: -5.9, tip: 'dis' },
  { u: 0.6, v: 6.95, tip: 'kose' },
  { u: 0.6, v: -6.95, tip: 'kose' },
  { u: 4.3, v: 2.3, tip: 'orta' }, // dirsek
  { u: 4.3, v: -2.3, tip: 'orta' },
  { u: 1.4, v: 2.3, tip: 'ic' }, // blok
  { u: 1.4, v: -2.3, tip: 'ic' },
  { u: 0.35, v: 3.5, tip: 'dip' }, // dip çizgi (kısa köşe)
  { u: 0.35, v: -3.5, tip: 'dip' },
];
const YER_SAYISI = YERLER.length;
const ICERI = { ic: 1, dip: 1, orta: 0, dis: 0, kose: 0 };
// Pozisyona göre yer tercihi (düşük = istekli); yetenek ile düzeltilir
const TERCIH = {
  PG: { dis: 0, kose: 2, orta: 2.5, ic: 6, dip: 7 },
  SG: { dis: 0.2, kose: 0, orta: 2, ic: 5.5, dip: 5 },
  SF: { kose: 0, dis: 0.3, orta: 1.4, dip: 2.5, ic: 3 },
  PF: { orta: 0.4, ic: 0.6, dip: 0.8, kose: 1.6, dis: 1.8 },
  C: { ic: 0, dip: 0.2, orta: 1.0, dis: 6, kose: 6 },
};
/** Yerler arası en az uzaklık (m) */
const ARALIK = 3.4;
/** Atanmamış oyuncunun varsayılan yeri (sıra: PG tepe, SG/SF kanatlar, PF dirsek, C blok) */
const VARSAYILAN_YER = [0, 3, 4, 7, 9];
const TAM = { sinif: 'tam', sapma: 0 };

/**
 * Zorluk (PROMPT-07 §12): yalnız karar verme değişir; hız, isabet ve fizik her iki takımda aynıdır,
 * yapay zekâ kullanıcının girdisini okumaz. 'normal' önceki davranışın aynısıdır (Beşini Seç, Son 8 Saniye).
 *   tepki: savunma algı gecikmesi çarpanı · T: karar seçiminde rastgelelik (düşük = en iyi seçeneği seçer)
 *   sut: şut seçeneğine eklenen istek (artı = zor şutu da atar) · yardim: top sahibi potaya bu uzaklıktan
 *   yakınken yardım gelir (m) · risk: pas riskinin ağırlığı (yüksek = kesilebilecek pası vermez) · atama: yer
 *   yeniden atama aralığı çarpanı (düşük = boş alanı daha sık arar) · kapat: pas yolu kapatma payı ·
 *   baski: top sahibine mesafe çarpanı
 * Değerler 60'ar maçlık başsız denemelerle seçildi (notlar/prompt-07/QA-BULGULARI.md): tek başına etkisi
 * ölçülemeyen ya da ters çıkan ayar (ör. daha seçici şut) kullanılmadı.
 */
export const ZORLUK = Object.freeze({
  kolay: Object.freeze({ tepki: 1.55, T: 0.2, sut: -0.06, yardim: 4.2, risk: 0.75, atama: 1.6, kapat: 0.6, baski: 1.18 }),
  normal: Object.freeze({ tepki: 1, T: 0.12, sut: 0, yardim: 5, risk: 1, atama: 1, kapat: 1, baski: 1 }),
  zor: Object.freeze({ tepki: 0.77, T: 0.08, sut: 0, yardim: 5.9, risk: 1.22, atama: 0.75, kapat: 1.3, baski: 0.93 }),
  profesyonel: Object.freeze({ tepki: 0.7, T: 0.065, sut: 0, yardim: 6.2, risk: 1.3, atama: 0.7, kapat: 1.45, baski: 0.88 }),
});
/**
 * PROMPT-08 ek zorluk parametreleri (yalnız karar; ZORLUK alanları ve 'normal' davranışı değişmedi):
 *   cikis: top sahibinin savunmacısı hedefine bu uzaklıktan fazlaysa koşar (küçük = şutöre erken ve sert çıkış)
 *   okuma: perde sonrası eşleşme değişimini görme payı (büyük = perdeye daha kolay değişir)
 * Koçun zorluğa göre kalitesi koc.js (KOC_ZORLUK) içindedir. Denenip bırakılan: "seçici şut" (baskı altında şut
 * isteğini düşürmek) 100 maçlık ölçümde zor ve profesyonelin isabetini düşürdü (şut saati sonuna kalan zor şut).
 */
export const ZORLUK_EK = Object.freeze({
  kolay: Object.freeze({ cikis: 3.4, okuma: 0.8 }),
  normal: Object.freeze({ cikis: 2.2, okuma: 1 }),
  zor: Object.freeze({ cikis: 1.55, okuma: 1.15 }),
  profesyonel: Object.freeze({ cikis: 1.2, okuma: 1.3 }),
});

/**
 * Alan savunması yerleri (u, v; savunulan potaya göre), saha yeri sırasıyla (0 PG … 4 C).
 * 2-3: iki gard tepede, iki forvet alçak kanatta, pivot ortada (boyalı alan ve köşeler güçlü, tepe zayıf).
 * 3-2: üç kişi çizgide (tepe ve iki kanat), iki uzun blokta (dış baskı güçlü, dip çizgi ve kısa köşe zayıf).
 */
const BOLGE = Object.freeze({
  alan23: Object.freeze([6.3, 2.2, 6.3, -2.2, 2.1, 4.8, 2.1, -4.8, 1.0, 0]),
  alan32: Object.freeze([7.3, 0, 5.2, 5.0, 5.2, -5.0, 1.7, 2.3, 1.7, -2.3]),
});
/** Bölge yarıçapı: bu uzaklıktaki hücumcu bölgenin sahibidir (savunmacı ona çıkar); bölgeler arası boşluk kalır */
const BOLGE_R = 2.7;

/** Takım eğilimi yoksa (Beşini Seç, Son 8 Saniye) hepsi sıfır: davranış değişmez */
const NOTR_EGILIM = Object.freeze({ dis: 0, ic: 0, ribaund: 0, tempo: 0 });
// PROMPT-10: 90 sn maçta "bekle/yokla" seçeneğinin taban değeri (daha uzun maçta 0,4). 200 maçlık ölçüm: notlar/prompt-10/DENGE.md
const BEKLE_KISA_MAC = 0.1;

// PROMPT-12 akıllı pas (kullanıcının E pası). Ağırlıkların toplamı 1; yön yokken kalanlar yeniden ölçeklenir.
export const PAS_AGIRLIK = Object.freeze({ mesafe: 0.35, yon: 0.25, yol: 0.2, bosluk: 0.15, avantaj: 0.05 });
/** Yön girdisi bu büyüklüğün altında yok sayılır; PAS_YON_TAM'da tam ağırlık (kol 0..1) */
export const PAS_YON_OLU = 0.35;
export const PAS_YON_TAM = 0.65;
/** Gösterilen hedefe verilen yapışkanlık payı (normalize puan): titremeyi önler, yön değişimini geciktirmez */
export const PAS_YAPISKAN = 0.04;

/**
 * Mesafe ölçütü 0..1: 2–5 m en iyi, 5–9 m normal, 9–14 m düşük, 14 m'den sonra ağır ceza.
 * 1,2 m'den yakın (üst üste) arkadaş pas için anlamsızdır, düşük puan alır.
 */
export function pasMesafePuani(d) {
  if (d < 1.2) return 0.25;
  if (d < 2) return 0.5 + 0.5 * ((d - 1.2) / 0.8);
  if (d <= 5) return 1;
  if (d <= 9) return 1 - 0.2 * ((d - 5) / 4);
  if (d <= 14) return 0.8 - 0.5 * ((d - 9) / 5);
  if (d <= 22) return 0.3 - 0.3 * ((d - 14) / 8);
  return 0;
}

function uzaklik(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** p1→p2 ve q1→q2 doğru parçaları kesişiyor mu? */
function kesisir(p1x, p1z, p2x, p2z, q1x, q1z, q2x, q2z) {
  const d1 = (q2x - q1x) * (p1z - q1z) - (q2z - q1z) * (p1x - q1x);
  const d2 = (q2x - q1x) * (p2z - q1z) - (q2z - q1z) * (p2x - q1x);
  const d3 = (p2x - p1x) * (q1z - p1z) - (p2z - p1z) * (q1x - p1x);
  const d4 = (p2x - p1x) * (q2z - p1z) - (p2z - p1z) * (q2x - p1x);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Noktanın a→b doğru parçasına uzaklığı */
function dogruyaUzaklik(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const L2 = dx * dx + dz * dz || 1;
  const k = sinirla(((px - ax) * dx + (pz - az) * dz) / L2, 0, 1);
  return Math.hypot(px - (ax + dx * k), pz - (az + dz * k));
}

export class YapayZeka {
  constructor(mac) {
    this.mac = mac;
    const r = mac.r;
    // Takım başına zorluk ve oyun eğilimi (takım gücü oyunculardan hesaplanır, takım adına bağlı değildir)
    this.zorluk = [0, 1].map((t) => ZORLUK[mac.zorluk?.[t]] || ZORLUK.normal);
    this.egilim = [0, 1].map((t) => mac.egilimler?.[t] || NOTR_EGILIM);
    // Takım düzeyinde durum (dizi indisi takım numarası)
    this.atamaT = [0, 0];
    this.atamaSahip = [null, null];
    this.atamaKonum = new Float64Array(4);
    this.kesici = [null, null];
    this.kesmeT = [2.5, 2.5];
    this.perde = [null, null];
    this.perdeT = [3, 3];
    this.yardimci = [null, null];
    this.yardimNoktasi = { x: 0, z: 0 };
    /** Hızlı hücum (kamera da okur): [takım0, takım1] */
    this.hizliHucum = [false, false];
    this.hizliT = [0, 0];
    /** Geri dönüş (savunmaya geçen takım) süresi */
    this.geriT = [0, 0];
    this.surusT = [0, 0];
    this.ribaundNoktasi = null;
    this.ribaundT = 0;
    this.pivotDevrildi = false;
    // Savunma eşleşmeleri: esle[t][i] = takım t'nin i. savunmacısının adamı (rakip oyuncu nesnesi)
    this.esle = [[], []];
    // Yer ataması için yeniden kullanılan diziler (kare içinde dizi üretilmez)
    this._maliyet = new Float64Array(4 * YER_SAYISI);
    // PROMPT-12 akıllı pas: aday başına ölçütler (adımda nesne üretilmez)
    this._pasPuan = { d: 0, mesafe: 0, yon: 0, yol: 0, bosluk: 0, avantaj: 0, kesilme: 0, engel: 0 };
    this._secim = new Int8Array(4);
    this._enIyi = new Int8Array(4);
    this._kullanildi = new Uint8Array(YER_SAYISI);
    this._adaylar = [null, null, null, null];
    this._adayXZ = new Float64Array(8);
    this._yerXZ = [new Float64Array(YER_SAYISI * 2), new Float64Array(YER_SAYISI * 2)];
    for (const t of [0, 1]) {
      const s = mac.takimlar[t].isaret;
      for (let j = 0; j < YER_SAYISI; j++) {
        const p = dunya(YERLER[j].u, YERLER[j].v, s);
        this._yerXZ[t][j * 2] = p.x;
        this._yerXZ[t][j * 2 + 1] = p.z;
      }
    }
    for (const o of mac.oyuncular) {
      // Oyuncuya özgü tepki süresi ve algı (savunma niteliği + küçük doğal fark)
      o.ai.tepki = (0.1 + 0.2 * (1 - o.nit.savunma / 100) + r() * 0.06) * this.zorluk[o.takim].tepki;
      o.ai.algiX = 0;
      o.ai.algiZ = 0;
      o.ai.algiVar = false;
      o.ai.yer = -1;
      o.ai.serbestT = 0;
      o.ai.yeniYer = false;
      // PROMPT-08: alan savunmasında tepkiyle yumuşatılan bölge hedefi
      o.ai.bX = 0;
      o.ai.bZ = 0;
      o.ai.bVar = false;
    }
    for (const t of [0, 1]) {
      const sav = mac.takimlar[t].oyuncular;
      const rak = mac.takimlar[1 - t].oyuncular;
      for (let i = 0; i < sav.length; i++) this.esle[t][i] = rak[i];
    }
    // PROMPT-08: taktik durumu (kurucuda rastgele sayı çekilmez: eski modların akışı değişmez)
    this.zorlukEk = [0, 1].map((t) => ZORLUK_EK[mac.zorluk?.[t]] || ZORLUK_EK.normal);
    /** Koçun açtığı saat yönetimi: öndeyken hücum saatini kullan (yavaş hücum, geç şut) */
    this.saatYonetimi = [false, false];
    /** Tam saha baskı: savunmaya geçtikten sonra geçen oyun süresi (takım başına) */
    this.baskiT = [0, 0];
    this.tuzakci = [null, null];
    this.presGuvenlik = [null, null];
    this._sokmaVardi = [false, false];
    /** Dış şut: şutör için top dışı perde { perdeci, sutcu, nokta, hedef, evre, t } */
    this.sutcuPerde = [null, null];
    this.sutcuPerdeT = [2.5, 2.5];
    this._bolgeXZ = [new Float64Array(10), new Float64Array(10)];
    this._topBolge = [-1, -1];
    this._iceriMax = 1;
  }

  /** Takımın hücum taktiği (yalnız Hızlı Maç'ta okunur; yoksa 'dengeli') */
  _hT(t) {
    const m = this.mac;
    return m.yonetim && m.taktik ? m.taktik[t].hucum : 'dengeli';
  }

  /** Takımın savunma taktiği (yalnız Hızlı Maç'ta okunur; yoksa 'adam') */
  _sT(t) {
    const m = this.mac;
    return m.yonetim && m.taktik ? m.taktik[t].savunma : 'adam';
  }

  /** Etkin algı gecikmesi: yorgun savunmacı geç görür (YORGUNLUK_ETKISI.tepki); yorgunluk yoksa aynı değer */
  _tepki(o) {
    return o.yorgunluk > 0 ? o.ai.tepki * (1 + YORGUNLUK_ETKISI.tepki * o.yorgunluk) : o.ai.tepki;
  }

  /**
   * PROMPT-08: saha yerindeki oyuncu değişti (aynı nesne, yeni nitelikler). Tepki süresi yeni oyuncunun
   * savunmasından; eşleşmeler nesneye bağlı olduğu için kendiliğinden doğru kalır.
   */
  oyuncuDegisti(o) {
    const m = this.mac;
    o.ai.tepki = (0.1 + 0.2 * (1 - o.nit.savunma / 100) + m.r() * 0.06) * this.zorluk[o.takim].tepki;
    o.ai.kararT = 0;
    o.ai.mod = null;
    o.ai.yer = -1;
    o.ai.bVar = false;
    o.perde = false;
    const t = o.takim;
    if (this.perde[t] && (this.perde[t].perdeci === o || this.perde[t].sahip === o)) this.perde[t] = null;
    if (this.kesici[t] && this.kesici[t].oyuncu === o) this.kesici[t] = null;
    const sp = this.sutcuPerde[t];
    if (sp && (sp.perdeci === o || sp.sutcu === o)) this._sutcuPerdeBitir(t);
  }

  /**
   * PROMPT-08: takımın taktiği değişti. Hücumcular yeni yerlerini hemen yeniden seçer, alan savunmacıları
   * yeni bölgelerine; herkes oraya koşar (hedef verilir, ışınlama yok). Top dışı perde biter.
   */
  taktikDegisti(t) {
    this.atamaT[t] = 0;
    for (const o of this.mac.takimlar[t].oyuncular) {
      o.ai.yer = -1;
      o.ai.bVar = false;
    }
    if (this.sutcuPerde[t]) this._sutcuPerdeBitir(t);
    this.tuzakci[t] = null;
    this.presGuvenlik[t] = null;
  }

  hucumDegisti(yeni) {
    const m = this.mac;
    this.atamaT = [0, 0];
    this.kesici = [null, null];
    this.perde = [null, null];
    this.perdeT = [1 + m.r() * 1.5, 1 + m.r() * 1.5];
    for (const o of m.oyuncular) {
      o.ai.kararT = 0.2 + m.r() * 0.25;
      o.ai.mod = null;
      o.ai.yer = -1;
      o.perde = false;
    }
    // Hızlı hücum: top geri sahada kazanıldıysa (ribaund, top çalma, pas arası)
    const top = m.top;
    const s = m.takimlar[yeni].isaret;
    const topU = yerel(top.x, top.z, s).u;
    const savunanlarOnde = m.takimlar[1 - yeni].oyuncular.filter((d) => yerel(d.x, d.z, s).u < topU - 1).length;
    this.hizliHucum[1 - yeni] = false;
    // Hızlı oyuncuları olan takım (tempo eğilimi) hızlı hücuma daha erken ve daha sık çıkar
    const tempo = this.egilim[yeni].tempo;
    let hizli = m.durum === 'oyun' && topU > 11 - 1.5 * tempo && savunanlarOnde < (tempo > 0.4 ? 5 : 4);
    // PROMPT-08 hızlı hücum taktiği: top geri sahada kazanıldıysa savunma dizilmiş olsa da tempo zorlanır.
    // Saat yönetimi açıkken (öndeyken süre kullanmak) hızlı hücuma çıkılmaz.
    if (m.yonetim) {
      if (this._hT(yeni) === 'hizli') hizli = m.durum === 'oyun' && topU > 7;
      if (this.saatYonetimi[yeni]) hizli = false;
      this.baskiT[0] = this.baskiT[1] = 0;
      this._sokmaVardi[0] = this._sokmaVardi[1] = false;
      for (let t = 0; t < 2; t++) {
        if (this.sutcuPerde[t]) this._sutcuPerdeBitir(t);
        this.tuzakci[t] = null;
        this.presGuvenlik[t] = null;
      }
      for (const o of m.oyuncular) o.ai.bVar = false;
    }
    this.hizliHucum[yeni] = hizli;
    this.hizliT[yeni] = 0;
    // Savunmaya geçen takım geri koşar; eşleşmeler yakınlığa göre yeniden kurulur
    this.geriT[1 - yeni] = 2.6;
    this.geriT[yeni] = 0;
    this._eslestir(1 - yeni);
  }

  guncelle(dt) {
    const m = this.mac;
    this._ribaundTahmini(dt);
    for (let t = 0; t < 2; t++) {
      this._algiGuncelle(t, dt);
      // Ölü top (basket, saha dışı): topu alacak takım ileri, diğeri savunmaya koşar. Kimse beklemez.
      if (m.durum === 'olu' && m.olu && m.olu.sonraki !== undefined && m.olu.sonraki !== null) {
        this._oluTop(t, m.olu.sonraki);
        continue;
      }
      if (m.hucumTakimi === t) this._hucum(t, dt);
      else this._savunma(t, dt);
    }
  }

  _oluTop(t, sonraki) {
    const m = this.mac;
    const rakipIsaret = m.takimlar[1 - t].isaret;
    for (const o of m.takimlar[t].oyuncular) {
      o.perde = false;
      // Ölü topta kullanıcı girdisi işlenmez; kendi oyuncusu da yerine koşar (eski davranışla aynı)
      if (t === sonraki) this._ilerle(o, t);
      else this._geriKos(o, t, rakipIsaret, this.esle[t][o.sira], false);
    }
  }

  // ------------------------------------------------------------ yardımcılar

  _hedef(o, x, z, kos = false, hizOrani = 1) {
    o.hedefVar = true;
    o.hedefX = sinirla(x, -13.6, 13.6);
    o.hedefZ = sinirla(z, -7.15, 7.15);
    o.kos = kos;
    o.hizOrani = hizOrani;
  }

  /** Takımda noktaya en yakın oyuncu (dışlanan hariç) */
  _enYakin(t, nokta, haric = null) {
    let en = null;
    let enD = Infinity;
    for (const o of this.mac.takimlar[t].oyuncular) {
      if (o === haric) continue;
      const d = uzaklik(o, nokta);
      if (d < enD) {
        enD = d;
        en = o;
      }
    }
    return en;
  }

  /** Oyuncu, takımında noktaya en yakın n kişiden biri mi? (dizi üretmeden) */
  _enYakinlardan(t, nokta, o, n) {
    const d = uzaklik(o, nokta);
    let once = 0;
    for (const a of this.mac.takimlar[t].oyuncular) {
      if (a !== o && uzaklik(a, nokta) < d) once++;
    }
    return once < n;
  }

  /** Takımda noktaya o'dan daha yakın kaç kişi var (0 = en yakın; dizi üretmeden) */
  _yakinlikSirasi(t, nokta, o) {
    const d = uzaklik(o, nokta);
    let once = 0;
    for (const a of this.mac.takimlar[t].oyuncular) if (a !== o && uzaklik(a, nokta) < d) once++;
    return once;
  }

  /**
   * Savunmacının adamını algılaması: gerçek konum değil, tepki süresiyle gecikmiş konum.
   * Böylece savunma kullanıcının tuşlarını okumaz; ani yön değişimi gerçekten boşluk açar.
   */
  _algiGuncelle(t, dt) {
    const sav = this.mac.takimlar[t].oyuncular;
    for (let i = 0; i < sav.length; i++) {
      const d = sav[i];
      const adam = this.esle[t][i];
      if (!adam) continue;
      if (!d.ai.algiVar || d.ai.algiAdam !== adam) {
        d.ai.algiX = adam.x;
        d.ai.algiZ = adam.z;
        d.ai.algiVar = true;
        d.ai.algiAdam = adam;
        continue;
      }
      // PROMPT-08: yorgun savunmacı adamını daha geç algılar (yorgunluk yoksa eski değer)
      const k = 1 - Math.exp(-dt / this._tepki(d));
      d.ai.algiX += (adam.x - d.ai.algiX) * k;
      d.ai.algiZ += (adam.z - d.ai.algiZ) * k;
    }
  }

  /** Savunma eşleşmeleri: yakınlık + pozisyon uyumu (120 permütasyon; yalnızca hücum değişince) */
  _eslestir(t) {
    const m = this.mac;
    const sav = m.takimlar[t].oyuncular;
    const rak = m.takimlar[1 - t].oyuncular;
    const n = sav.length;
    const perm = [0, 1, 2, 3, 4].slice(0, n);
    let enIyi = perm.slice();
    let enMaliyet = Infinity;
    const yer = (k) => {
      if (k === n) {
        let c = 0;
        for (let i = 0; i < n; i++) c += uzaklik(sav[i], rak[perm[i]]) * 0.6 + Math.abs(i - perm[i]) * 1.4;
        if (c < enMaliyet) {
          enMaliyet = c;
          enIyi = perm.slice();
        }
        return;
      }
      for (let i = k; i < n; i++) {
        [perm[k], perm[i]] = [perm[i], perm[k]];
        yer(k + 1);
        [perm[k], perm[i]] = [perm[i], perm[k]];
      }
    };
    yer(0);
    for (let i = 0; i < n; i++) this.esle[t][i] = rak[enIyi[i]];
  }

  /** Savunmacının adamı */
  adami(o) {
    return this.esle[o.takim][o.sira];
  }

  /** Bu oyuncuyu savunan */
  savunani(o) {
    const sav = this.mac.takimlar[1 - o.takim].oyuncular;
    const e = this.esle[1 - o.takim];
    for (let i = 0; i < sav.length; i++) if (e[i] === o) return sav[i];
    return sav[o.sira];
  }

  _ribaundTahmini(dt) {
    const top = this.mac.top;
    if (top.durum !== 'sut' && top.durum !== 'serbest') {
      this.ribaundNoktasi = null;
      return;
    }
    this.ribaundT -= dt;
    if (this.ribaundT > 0 && this.ribaundNoktasi) {
      this.ribaundNoktasi.t = Math.max(0, this.ribaundNoktasi.t - dt);
      return;
    }
    this.ribaundT = 0.12;
    const t = yoluTahminEt(top, 2.5, 1 / 120, (k, zaman) => (k.vy < 0 && k.y < 2.5 && zaman > 0.04 ? 'in' : null));
    this.ribaundNoktasi = t ? { x: t.x, z: t.z, t: t.t } : { x: top.x, z: top.z, t: 0 };
  }

  _ribaundSicramasi(o) {
    const top = this.mac.top;
    if (o.ziplama || top.vy > 0) return;
    const yatay = Math.hypot(top.x - o.x, top.z - o.z);
    const uzanma = o.govde.boy * 1.22;
    if (yatay < 0.95 && top.y > uzanma - 0.15 && top.y < uzanma + 0.65) this.mac.blokZipla(o);
  }

  /** Pas hattının riski 0..1 (savunmacı hatta ne kadar yakın) */
  pasRiski(veren, alan) {
    const ax = alan.x - veren.x;
    const az = alan.z - veren.z;
    const L2 = ax * ax + az * az || 1;
    let enYakin = 9;
    for (const s of this.mac.rakipleri(veren)) {
      let k = ((s.x - veren.x) * ax + (s.z - veren.z) * az) / L2;
      k = sinirla(k, 0.1, 0.95);
      const d = Math.hypot(s.x - (veren.x + ax * k), s.z - (veren.z + az * k));
      enYakin = Math.min(enYakin, d);
    }
    return sinirla((1.4 - enYakin) / 1.4, 0, 1);
  }

  bosluk(o) {
    let d = 5;
    for (const s of this.mac.rakipleri(o)) d = Math.min(d, uzaklik(o, s));
    return d;
  }

  /**
   * Kullanıcının akıllı pası (PROMPT-12). Sahadaki bütün takım arkadaşları normalize edilmiş beş ölçütle
   * puanlanır (PAS_AGIRLIK): mesafe %35, kullanıcının yönü %25, pas yolu güvenliği %20, alıcının boşluğu %15,
   * hücum avantajı %5. Ölçütlerin hepsi 0..1'dir. Yön girdisi ölü bölgenin (PAS_YON_OLU) altındaysa yön ölçütü
   * kapanır, kalan ağırlıklar yeniden ölçeklenir; yön tek başına karar vermez.
   * Mesafe ve pas yolu, alıcının topu karşılayacağı tahmini noktaya göre (alıcı hızı × uçuş süresi) hesaplanır.
   * Gösterge ile E'nin gerçek hedefi bu işlevden gelir; `onceki` (gösterilen hedef) küçük bir yapışkanlık
   * payı alır, böylece puanlar birbirine çok yakınken hedef her adımda değişmez. Yön değişince yön ölçütünün
   * farkı bu payı hemen aşar (gecikme yok).
   * Yön yokken, yakında güvenli bir arkadaş varsa 12 m'den uzak bir arkadaş seçilmez (hızlı hücumdaki tamamen
   * boş, avantajlı koşucu dışında).
   * @param {object} veren top sahibi
   * @param {{x:number,z:number}} [girdi] ekran eşlemeli yön (sağ +x, yukarı −z)
   * @param {object} [onceki] önceki adımda seçilen (gösterilen) hedef
   * @returns {object|null}
   */
  pasHedefiSec(veren, girdi, onceki = null) {
    const gl = girdi ? Math.hypot(girdi.x, girdi.z) : 0;
    // Yön ağırlığı ölü bölgeden sonra yumuşakça açılır: hafif kol itişi uzun pas getirmez
    const yonK = sinirla((gl - PAS_YON_OLU) / (PAS_YON_TAM - PAS_YON_OLU), 0, 1);
    const ux = gl > 0 ? girdi.x / gl : 0;
    const uz = gl > 0 ? girdi.z / gl : 0;
    const W = PAS_AGIRLIK;
    const wYon = W.yon * yonK;
    const olcek = 1 / (W.mesafe + W.yol + W.bosluk + W.avantaj + wYon);
    const P = this._pasPuan;
    let en = null;
    let enPuan = -Infinity;
    let guvenliYakin = null;
    let guvenliYakinPuan = -Infinity;
    for (const a of this.mac.arkadaslari(veren)) {
      if (a === veren || a.inbound) continue;
      if (!this._pasAdayiPuanla(veren, a, ux, uz)) continue;
      let puan = (W.mesafe * P.mesafe + wYon * P.yon + W.yol * P.yol + W.bosluk * P.bosluk + W.avantaj * P.avantaj) * olcek;
      // Pas yolunda kesin kesecek bir savunmacı ya da yolun üstünde duran savunmacı varsa diğer ölçütler (yön dahil)
      // bunu telafi etmesin: savunmacının içinden geçen pas %40'a kadar cezalanır
      if (P.kesilme > 0.55) puan *= 1 - 0.6 * (P.kesilme - 0.55) / 0.45;
      if (P.engel > 0) puan *= 1 - 0.4 * P.engel;
      if (a === onceki) puan += PAS_YAPISKAN;
      a._pasPuani = puan;
      a._pasMesafe = P.d;
      if (puan > enPuan) {
        enPuan = puan;
        en = a;
      }
      if (P.d <= 9 && P.yol >= 0.6 && P.bosluk >= 0.35 && puan > guvenliYakinPuan) {
        guvenliYakinPuan = puan;
        guvenliYakin = a;
      }
    }
    // D senaryosu: yön yokken gereksiz uzun pas yok. Yalnız tamamen boş hızlı hücum koşucusu istisnadır.
    if (en && yonK === 0 && en._pasMesafe > 12 && guvenliYakin && guvenliYakin !== en && !en._hizliKosucu) en = guvenliYakin;
    return en;
  }

  /**
   * Bilgisayarın yönettiği oyuna sokan oyuncunun hedefi. PROMPT-12 öncesindeki seçimin aynısıdır (yön yok):
   * akıllı pas yalnız kullanıcının pasıdır; yapay zekânın kararları ve taktik dengesi değişmesin.
   */
  oyunaSokmaHedefi(veren) {
    let en = null;
    let enPuan = -Infinity;
    for (const a of this.mac.arkadaslari(veren)) {
      if (a === veren) continue;
      const d = Math.hypot(a.x - veren.x, a.z - veren.z);
      if (d < 0.9) continue;
      const puan = this.bosluk(a) * 0.55 - this.pasRiski(veren, a) * 1.6 - d * 0.05;
      if (puan > enPuan) {
        enPuan = puan;
        en = a;
      }
    }
    return en;
  }

  /**
   * Tek aday için normalize ölçütler (this._pasPuan içine yazar, nesne üretmez).
   * @returns {boolean} aday geçerli mi (üst üste duran arkadaş da değerlendirilir, ama düşük mesafe puanıyla)
   */
  _pasAdayiPuanla(veren, a, ux, uz) {
    const m = this.mac;
    const P = this._pasPuan;
    // Uçuş süresi ve karşılama noktası: pasVer ile aynı hız (göğüs ya da uzun), alıcı hızının %80'i kadar önde
    const pasHiz = m.pasHizi(veren, 'gogus');
    let hx = a.x;
    let hz = a.z;
    let t = 0.2;
    for (let i = 0; i < 2; i++) {
      const dd = Math.hypot(hx - veren.x, hz - veren.z);
      t = Math.max(0.2, dd / (dd > 10.5 ? pasHiz * 0.85 : pasHiz));
      hx = sinirla(a.x + a.vx * t * 0.8, -13.6, 13.6);
      hz = sinirla(a.z + a.vz * t * 0.8, -7.2, 7.2);
    }
    const dx = hx - veren.x;
    const dz = hz - veren.z;
    const d = Math.hypot(dx, dz);
    P.d = d;
    P.mesafe = pasMesafePuani(d);
    // Yön: ±30° tam puan, 90°'de sıfır (sekiz yönlü klavyede 45° sapma hâlâ güçlü; arkadakiler puan almaz)
    if (ux !== 0 || uz !== 0) {
      const cos = d > 0.01 ? (dx * ux + dz * uz) / d : 0;
      const aci = Math.acos(sinirla(cos, -1, 1));
      P.yon = sinirla((Math.PI / 2 - aci) / (Math.PI / 3), 0, 1);
    } else P.yon = 0;
    // Pas yolu: mac.pasVer'deki kesme modeliyle aynı mantık (savunmacının topa yetişme süresi ve erişimi)
    const L2 = dx * dx + dz * dz || 1;
    let gecme = 1;
    let yolYakin = 9;
    let engel = 0;
    for (const s of m.rakipleri(veren)) {
      let k = ((s.x - veren.x) * dx + (s.z - veren.z) * dz) / L2;
      k = sinirla(k, 0.15, 0.88);
      const px = veren.x + dx * k;
      const pz = veren.z + dz * k;
      const dd = Math.hypot(s.x - px, s.z - pz);
      if (dd < yolYakin) yolYakin = dd;
      if (dd > 2.6) continue;
      const uzanma = 0.55 + 0.3 * (s.nit.erisim / 100);
      // Savunmacının içinden geçen pas: kol menzilindeyse tam engel, 0,8 m ötesinde sıfır
      const e = sinirla((uzanma + 0.8 - dd) / 0.6, 0, 1);
      if (e > engel) engel = e;
      const tb = k * t;
      const gerek = Math.max(0, dd - uzanma) / m.deparHizi(s) + (dd < uzanma ? 0.06 : 0.18);
      if (gerek >= tb) continue;
      const pay = 1 - gerek / tb;
      const p = sinirla(0.12 + 0.5 * pay + 0.18 * ((s.nit.savunma - 60) / 40), 0, 0.75);
      gecme *= 1 - p;
    }
    P.kesilme = 1 - gecme;
    P.engel = engel;
    // Yolun 1,2 m yakınında duran savunmacı kesemese bile pası riskli gösterir
    P.yol = sinirla(gecme - (yolYakin < 1.2 ? 0.25 * (1.2 - yolYakin) / 1.2 : 0), 0, 1);
    // Boşluk: alıcıya en yakın rakip (karşılama noktasında); 0,6 m sıkı markaj, 4 m tamamen boş
    let bos = 9;
    let onde = 0;
    const isaret = m.takimIsareti(a.takim);
    const potaA = potayaMesafe(hx, hz, isaret);
    for (const s of m.rakipleri(veren)) {
      const db = Math.hypot(s.x - hx, s.z - hz);
      if (db < bos) bos = db;
      if (potayaMesafe(s.x, s.z, isaret) < potaA + 0.8) onde++;
    }
    P.bosluk = sinirla((bos - 0.6) / 3.4, 0, 1);
    // Hücum avantajı: boş turnike, hızlı hücumda önünde kimse olmayan koşucu, boş üçlük
    a._hizliKosucu = onde === 0 && potaA < 13 && bos > 3;
    let av = 0;
    if (a._hizliKosucu) av = 1;
    else if (potaA < 3 && bos > 1.8) av = 0.9;
    else if (sayiDegeri(hx, hz, isaret) === 3 && bos > 2.6 && potaA < 8.2) av = 0.5;
    P.avantaj = av;
    return true;
  }

  /** Bu noktadan atılacak şutun beklenen değeri */
  sutDegeri(o, x, z) {
    const m = this.mac;
    const s = m.takimIsareti(o.takim);
    const pota = potaMerkezi(s);
    const mes = potayaMesafe(x, z, s);
    const deger = sayiDegeri(x, z, s);
    const tur = mes < 3.1 ? 'turnike' : 'sut';
    const savunmacilar = m.rakipleri(o).map((d) => ({ x: d.x, z: d.z, erisim: d.nit.erisim, blokErisim: d.ozel === 'blokErisim' }));
    const baski = baskiHesapla({ x, z }, pota, savunmacilar);
    const sigma = sutSigmasi({
      tur, mesafe: mes, deger, nitelik: o.nit, ozel: o.ozel, zamanlama: TAM, baski,
      hiz: 0, geriAdim: false, donus: false, yanMesafe: Math.abs(z),
    });
    const p = isabetTahmini(sigma, tur);
    return { p, deger, ev: p * deger, baski, mesafe: mes };
  }

  _surusDegeri(o, s) {
    const pota = potaMerkezi(s);
    const d = potayaMesafe(o.x, o.z, s);
    if (d < 2.3 || d > 9.5) return { ev: -1 };
    const ux = (pota.x - o.x) / d;
    const uz = (pota.z - o.z) / d;
    let enYakin = 9;
    for (const s2 of this.mac.rakipleri(o)) {
      const px = s2.x - o.x;
      const pz = s2.z - o.z;
      const ileri = px * ux + pz * uz;
      if (ileri < -0.3 || ileri > Math.min(d, 4.5)) continue;
      const yan = Math.abs(px * uz - pz * ux);
      enYakin = Math.min(enYakin, yan + Math.max(0, ileri) * 0.08);
    }
    const acik = sinirla((enYakin - 0.5) / 1.0, 0, 1);
    const guc = (o.ozel === 'gucluGiris' ? 1.2 : 1) * (0.7 + 0.3 * (o.nit.hiz / 100));
    return { ev: (0.42 + 1.1 * acik) * guc };
  }

  _enIyiPas(o) {
    let en = null;
    const t = o.takim;
    const p = this.perde[t];
    const hT = this._hT(t);
    // Hızlı hücum taktiği riskli pası daha kolay verir (tempo karşılığında daha çok top kaybı)
    let risk = this.zorluk[t].risk;
    if (hT === 'hizli') risk *= 0.72;
    for (const a of this.mac.arkadaslari(o)) {
      if (a === o) continue;
      const d = uzaklik(o, a);
      // Çok kısa pas yok: iki oyuncu yan yana kalıp yığılmasın (el ele verme yerine aralıklı pas)
      if (d < 3) continue;
      const deg = this.sutDegeri(a, a.x, a.z);
      let ev = deg.ev * 0.85 - this.pasRiski(o, a) * 1.3 * risk - (d > 12 ? 0.3 : 0);
      if (hT !== 'dengeli') ev += this._pasTaktikEki(hT, t, o, a, deg, p);
      // İçeri oyun eğilimi: potaya yakın uzuna pas daha değerli
      const eg = this.egilim[t];
      if (eg.ic !== 0 && (a.poz === 'C' || a.poz === 'PF') && deg.mesafe < 3.6) ev += 0.1 * eg.ic;
      // Perdeden sonra potaya dönen ya da açılan oyuncu: savunma değişirken boşta kalabilir
      if (p && p.perdeci === a && (p.evre === 'don' || p.evre === 'acil')) ev += 0.15;
      // Kesen oyuncu potaya giderken
      if (this.kesici[t] && this.kesici[t].oyuncu === a) ev += 0.1;
      if (!en || ev > en.ev) en = { hedef: a, ev };
    }
    return en;
  }

  /** PROMPT-08: hücum taktiğine göre pas değerine eklenen pay (dengeli taktikte çağrılmaz) */
  _pasTaktikEki(hT, t, o, a, deg, p) {
    const uzun = a.poz === 'C' || a.poz === 'PF';
    switch (hT) {
      case 'pota':
        // İçeri pas: potaya yakın uzun (post) en değerli seçenek
        return uzun && deg.mesafe < 3.9 ? 0.2 : 0;
      case 'dis':
        // Sür ve dışarı ver: çizgi gerisindeki boş şutör; içeri (post) pas istenmez
        if (deg.deger === 3) return 0.1 + (this.bosluk(a) > 2.2 ? 0.12 : 0);
        return deg.mesafe < 3.6 ? -0.12 : 0;
      case 'pickroll': {
        if (!p || p.sahip !== o) return 0;
        // Perde değiştirildiyse (savunma okudu) potaya dönen artık boş değil
        if (p.perdeci === a) return p.degisti ? -0.2 : p.evre === 'don' || p.evre === 'acil' ? 0.14 : 0;
        // Yardım perdeciye gelirse boşalan şutöre çıkış
        return (p.evre === 'don' || p.evre === 'acil') && deg.deger === 3 && this.bosluk(a) > 2 ? 0.09 : 0;
      }
      case 'hizli': {
        // İleri pas: topu taşımak yerine öndeki arkadaşa
        const s = this.mac.takimlar[t].isaret;
        return s * (a.x - o.x) > 3 ? 0.08 : 0;
      }
      default:
        return 0;
    }
  }

  // ------------------------------------------------------------ hücum: yer paylaşımı

  /**
   * Top sahibi dışındaki (kullanıcı, kesen ve perdeci hariç) oyunculara 13 yerden birini atar.
   * Kısıtlar: yerler arası ≥ 3,4 m, top sahibinden ≥ 3,6 m, boyalı alanda (ic/dip) en çok bir kişi.
   * Mevcut yerde kalmak ödüllendirilir (yapışkanlık): küçük farkla yer değiştirilmez.
   */
  _yerAta(t, sahip) {
    const m = this.mac;
    const XZ = this._yerXZ[t];
    const s = m.takimlar[t].isaret;
    const pota = potaMerkezi(s);
    const kesici = this.kesici[t] ? this.kesici[t].oyuncu : null;
    const perdeci = this.perde[t] ? this.perde[t].perdeci : null;
    const sp = this.sutcuPerde[t];
    const top = sahip || m.top;
    const adaylar = this._adaylar;
    const hT = this._hT(t);
    // Pota altı taktiğinde boyalı alanda iki kişi olabilir (iki uzun içeride; kalabalık boyalı alan)
    this._iceriMax = hT === 'pota' ? 2 : 1;
    let n = 0;
    // Kullanıcının oyuncusu yer tutar (atanmaz) ama başkaları onun yanına konmaz
    let kullanici = null;
    for (const o of m.takimlar[t].oyuncular) {
      if (o !== sahip && m.kullaniciMi(o)) {
        kullanici = o;
        continue;
      }
      if (o === sahip || o === kesici || o === perdeci) continue;
      if (sp && (o === sp.perdeci || o === sp.sutcu)) continue;
      adaylar[n++] = o;
    }
    const surus = this.surusT[t] > 0;
    const C = this._maliyet;
    for (let i = 0; i < n; i++) {
      this._adayXZ[i * 2] = adaylar[i].x;
      this._adayXZ[i * 2 + 1] = adaylar[i].z;
    }
    const disEgilim = this.egilim[t].dis;
    for (let i = 0; i < n; i++) {
      const o = adaylar[i];
      const tr = TERCIH[o.poz];
      // Yetenek: iyi şutör dışarıyı, zayıf şutör içeriyi daha çok ister; şutör takımı (dış eğilim)
      // oyuncularını çizgi gerisine daha çok yayar
      const sutcu = (o.nit.uzak - 70) / 30 + 0.35 * disEgilim;
      for (let j = 0; j < YER_SAYISI; j++) {
        const y = YERLER[j];
        const x = XZ[j * 2];
        const z = XZ[j * 2 + 1];
        let c = tr[y.tip];
        if (y.tip === 'dis' || y.tip === 'kose') c -= 0.8 * sutcu;
        else if (y.tip === 'ic' || y.tip === 'dip') c += 0.6 * sutcu;
        c += 0.22 * Math.hypot(o.x - x, o.z - z);
        const dTop = Math.hypot(top.x - x, top.z - z);
        if (dTop < 3.6) c += 9;
        // Sürüş koridoru (top sahibi → pota) boş bırakılır; sürüş varken köşeler ve dip ödüllenir (kayma)
        const kor = dogruyaUzaklik(x, z, top.x, top.z, pota.x, pota.z);
        if (kor < 1.7) c += surus ? 6 : 3;
        if (surus && (y.tip === 'kose' || y.tip === 'dip')) c -= 0.8;
        if (kullanici && Math.hypot(kullanici.x - x, kullanici.z - z) < ARALIK) c += 8;
        if (kesici && this.kesici[t].hedef && Math.hypot(this.kesici[t].hedef.x - x, this.kesici[t].hedef.z - z) < 2.5) c += 4;
        if (perdeci && Math.hypot(perdeci.x - x, perdeci.z - z) < 2.8) c += 3;
        if (o.ai.yer === j) c -= o.ai.yeniYer ? -2 : 1.1; // yapışkanlık (yeni yer istenmişse eski yer cezalı)
        if (hT !== 'dengeli') c += this._yerTaktikEki(hT, o.poz, y.tip);
        C[i * YER_SAYISI + j] = c;
      }
    }
    // Arama (en çok 13·12·11·10 yaprak, budamalı)
    this._enMaliyet = Infinity;
    this._n = n;
    this._enIyi.fill(-1);
    this._kullanildi.fill(0);
    this._ara(0, 0, 0, t);
    for (let i = 0; i < n; i++) {
      const o = adaylar[i];
      const j = this._enIyi[i];
      o.ai.yer = j;
      o.ai.yeniYer = false;
    }
  }

  /** PROMPT-08: hücum taktiğine göre yer maliyeti eki (düşük = istekli) */
  _yerTaktikEki(hT, poz, tip) {
    const iceri = tip === 'ic' || tip === 'dip';
    const disari = tip === 'dis' || tip === 'kose';
    const uzun = poz === 'C' || poz === 'PF';
    switch (hT) {
      case 'dis':
        // Geniş yerleşim: dört kişi çizgi gerisinde, pivot dirsekte (yüksek post); boyalı alan boş kalır
        if (iceri) return poz === 'C' ? 2.2 : 2.8;
        if (disari) return -0.9;
        return poz === 'C' ? -0.6 : 0.9;
      case 'pota':
        // Uzunlar blokta ve dip çizgide; gardlar çizgi gerisinde pas açısı verir
        if (uzun) return iceri ? -1.6 : disari ? 1.2 : 0;
        return iceri ? 0.8 : 0;
      case 'pickroll':
        // Perde için pivot dirsekte/tepeye yakın, kanatlar açık
        if (poz === 'C') return tip === 'orta' ? -0.8 : 0;
        return disari ? -0.3 : 0;
      default:
        return 0;
    }
  }

  // ------------------------------------------------------------ hücum: şutöre top dışı perde (dış şut)

  _sutcuPerdeBitir(t) {
    const sp = this.sutcuPerde[t];
    if (!sp) return;
    sp.perdeci.perde = false;
    sp.perdeci.ai.yeniYer = true;
    sp.sutcu.ai.yeniYer = true;
    this.sutcuPerde[t] = null;
    this.atamaT[t] = 0;
  }

  /**
   * Dış şut taktiği: en iyi şutör, bir arkadaşının (önce uzunlar) kendi savunmacısına kurduğu perdeden
   * yararlanıp boş bir üçlük yerine koşar. Perdeci savunmacının yoluna durur (o.perde: çarpışmada sabit).
   */
  _sutcuPerdeYonet(t, dt, sahip) {
    const m = this.mac;
    const sp = this.sutcuPerde[t];
    if (sp) {
      sp.t += dt;
      const bitti = !sahip || m.durum !== 'oyun' || sahip === sp.sutcu || sahip === sp.perdeci || sp.t > 3.4
        || (sp.evre === 'kos' && uzaklik(sp.sutcu, sp.hedef) < 0.45) || (this.kesici[t] && (this.kesici[t].oyuncu === sp.sutcu || this.kesici[t].oyuncu === sp.perdeci));
      if (bitti) {
        this._sutcuPerdeBitir(t);
        return;
      }
      const d = this.savunani(sp.sutcu);
      if (sp.evre === 'git') {
        // Perde noktası: şutörün savunmacısının, şutörün koşacağı yöndeki yanı
        const hx = sp.hedef.x - d.x;
        const hz = sp.hedef.z - d.z;
        const hl = Math.hypot(hx, hz) || 1;
        sp.nokta.x = d.x + (hx / hl) * 0.75;
        sp.nokta.z = d.z + (hz / hl) * 0.75;
        if (uzaklik(sp.perdeci, sp.nokta) < 0.45 || sp.t > 2) {
          sp.evre = 'kos';
          sp.t = 0.0001;
        }
      }
      return;
    }
    this.sutcuPerdeT[t] -= dt;
    if (this.sutcuPerdeT[t] > 0 || !sahip || m.durum !== 'oyun' || this.hizliHucum[t]) return;
    this.sutcuPerdeT[t] = 2.2 + m.r() * 2;
    const hs = m.hucumSaati ?? 99;
    if (hs < 4) return;
    const p = this.perde[t];
    const kesici = this.kesici[t] ? this.kesici[t].oyuncu : null;
    // Şutör: top sahibi dışında en iyi uzak şutçu
    let sutcu = null;
    for (const o of m.takimlar[t].oyuncular) {
      if (o === sahip || m.kullaniciMi(o) || o === kesici || (p && p.perdeci === o)) continue;
      if (!sutcu || o.nit.uzak > sutcu.nit.uzak) sutcu = o;
    }
    if (!sutcu) return;
    // Hedef: şutöre 3,5–9 m uzaklıkta, arkadaşlardan ve top sahibinden uzak üçlük yeri
    const XZ = this._yerXZ[t];
    let hedefJ = -1;
    let enPuan = -Infinity;
    for (let j = 0; j < 7; j++) {
      const x = XZ[j * 2];
      const z = XZ[j * 2 + 1];
      const ds = Math.hypot(sutcu.x - x, sutcu.z - z);
      if (ds < 3.5 || ds > 9 || Math.hypot(sahip.x - x, sahip.z - z) < 3.6) continue;
      let ara = 9;
      for (const a of m.takimlar[t].oyuncular) if (a !== sutcu) ara = Math.min(ara, Math.hypot(a.x - x, a.z - z));
      const puan = ara - Math.abs(ds - 6) * 0.3;
      if (puan > enPuan) {
        enPuan = puan;
        hedefJ = j;
      }
    }
    if (hedefJ < 0 || enPuan < 2.2) return;
    // Perdeci: şutöre yakın, önce uzunlar
    let perdeci = null;
    let enD = Infinity;
    for (const o of m.takimlar[t].oyuncular) {
      if (o === sahip || o === sutcu || m.kullaniciMi(o) || o === kesici || (p && p.perdeci === o)) continue;
      const dd = uzaklik(o, sutcu) + (o.poz === 'C' || o.poz === 'PF' ? 0 : 2.5);
      if (dd < enD) {
        enD = dd;
        perdeci = o;
      }
    }
    if (!perdeci || enD > 10) return;
    this.sutcuPerde[t] = {
      perdeci, sutcu, evre: 'git', t: 0, nokta: { x: perdeci.x, z: perdeci.z }, hedef: { x: XZ[hedefJ * 2], z: XZ[hedefJ * 2 + 1] },
    };
    this.atamaT[t] = 0;
  }

  _sutcuPerdeHareketi(o, sp) {
    if (o === sp.perdeci) {
      if (sp.evre === 'git') {
        this._hedef(o, sp.nokta.x, sp.nokta.z, uzaklik(o, sp.nokta) > 2.5);
      } else {
        // Perde kuruldu: yerinde durur (çarpışmada itilmez), şutör geçince açılır
        this._hedef(o, o.x, o.z);
        o.perde = sp.t < 1.1;
      }
      o.bakis = sp.sutcu;
      return;
    }
    if (sp.evre === 'git') {
      // Şutör perdeyi bekler: savunmacısını perdeye doğru çeker (yerinde küçük adım)
      this._hedef(o, o.x + (sp.nokta.x - o.x) * 0.25, o.z + (sp.nokta.z - o.z) * 0.25, false, 0.6);
    } else {
      this._hedef(o, sp.hedef.x, sp.hedef.z, true);
    }
    o.bakis = this.mac.top;
  }

  _ara(i, toplam, iceri, t) {
    if (toplam >= this._enMaliyet) return;
    if (i === this._n) {
      this._enMaliyet = toplam;
      for (let k = 0; k < this._n; k++) this._enIyi[k] = this._secim[k];
      return;
    }
    const XZ = this._yerXZ[t];
    const C = this._maliyet;
    for (let j = 0; j < YER_SAYISI; j++) {
      if (this._kullanildi[j]) continue;
      const ic = ICERI[YERLER[j].tip];
      if (iceri + ic > this._iceriMax) continue;
      // Aralık kısıtı: seçilmiş yerlere en az ARALIK
      let yakin = false;
      for (let k = 0; k < i; k++) {
        const q = this._secim[k];
        if (Math.hypot(XZ[q * 2] - XZ[j * 2], XZ[q * 2 + 1] - XZ[j * 2 + 1]) < ARALIK) {
          yakin = true;
          break;
        }
      }
      if (yakin) continue;
      // Yol cezası: iki oyuncunun yolları kesişiyorsa ya da biri ötekinin yerinin yanından geçiyorsa
      // (yer değiştirirken birbirinin içinden geçip yığılmasınlar)
      const A = this._adayXZ;
      const px = A[i * 2];
      const pz = A[i * 2 + 1];
      const sx = XZ[j * 2];
      const sz = XZ[j * 2 + 1];
      let yol = 0;
      for (let k = 0; k < i; k++) {
        const q = this._secim[k];
        const qx = A[k * 2];
        const qz = A[k * 2 + 1];
        const tx = XZ[q * 2];
        const tz = XZ[q * 2 + 1];
        if (kesisir(px, pz, sx, sz, qx, qz, tx, tz)) yol += 2.5;
        if (dogruyaUzaklik(tx, tz, px, pz, sx, sz) < 1.6) yol += 1.5;
        if (dogruyaUzaklik(sx, sz, qx, qz, tx, tz) < 1.6) yol += 1.5;
      }
      this._kullanildi[j] = 1;
      this._secim[i] = j;
      this._ara(i + 1, toplam + C[i * YER_SAYISI + j] + yol, iceri + ic, t);
      this._kullanildi[j] = 0;
    }
  }

  // ------------------------------------------------------------ hücum

  _hucum(t, dt) {
    const m = this.mac;
    const takim = m.takimlar[t];
    const s = takim.isaret;
    const top = m.top;
    const sahip = top.sahip && top.sahip.takim === t ? top.sahip : null;
    const oyunda = m.durum === 'oyun';
    const hT = this._hT(t);
    if (hT === 'hizli') this._hizliSokma(t, sahip, oyunda);

    // Sürüş algısı (yapay zekâ ya da kullanıcı potaya hızla giderken kenardakiler kayar)
    this.surusT[t] = Math.max(0, this.surusT[t] - dt);
    if (sahip && oyunda) {
      const pota = potaMerkezi(s);
      const d = potayaMesafe(sahip.x, sahip.z, s) || 1;
      const potayaHiz = (sahip.vx * (pota.x - sahip.x) + sahip.vz * (pota.z - sahip.z)) / d;
      if (potayaHiz > 2.4 && d < 8.5) {
        if (this.surusT[t] === 0) this.atamaT[t] = 0;
        this.surusT[t] = 0.7;
      }
    }
    // Hızlı hücum süresi
    if (this.hizliHucum[t]) {
      this.hizliT[t] += dt;
      const ref = sahip || top;
      const u = yerel(ref.x, ref.z, s).u;
      let geride = 0;
      for (const d of m.takimlar[1 - t].oyuncular) if (yerel(d.x, d.z, s).u < u - 0.5) geride++;
      // Hızlı hücum taktiği: dört savunmacı geri dönmüş olsa da tempo bir süre daha zorlanır
      const hz = hT === 'hizli';
      if (this.hizliT[t] > (hz ? 6 : 5) || (u < 6.5 && this.hizliT[t] > 1.2) || geride >= (hz ? 5 : 4) || !oyunda) {
        this.hizliHucum[t] = false;
        this.atamaT[t] = 0;
      }
    }

    this.atamaT[t] -= dt;
    // Top sahibi atamadan bu yana 2,5 m'den fazla yer değiştirdiyse yerler yeniden dağıtılır
    const kaydi = sahip && Math.hypot(sahip.x - this.atamaKonum[t * 2], sahip.z - this.atamaKonum[t * 2 + 1]) > 2.5;
    if (sahip && (this.atamaT[t] <= 0 || this.atamaSahip[t] !== sahip || kaydi)) {
      this.atamaT[t] = (1.3 + m.r() * 0.5) * this.zorluk[t].atama;
      this.atamaSahip[t] = sahip;
      this.atamaKonum[t * 2] = sahip.x;
      this.atamaKonum[t * 2 + 1] = sahip.z;
      this._yerAta(t, sahip);
    }
    this._kesmeYonet(t, dt, sahip);
    this._perdeYonet(t, dt, sahip);
    if (hT === 'dis' || this.sutcuPerde[t]) this._sutcuPerdeYonet(t, dt, sahip);
    const sp = this.sutcuPerde[t];

    for (const o of takim.oyuncular) {
      if (m.kullaniciMi(o) && m.durum === 'oyun') continue;
      o.bakis = null;
      o.perde = false;
      if (m.oyunaSokma && m.oyunaSokma.oyuncu === o) continue;
      if (o === sahip) {
        this._topSahibi(o, dt);
        continue;
      }
      if (m.durum === 'oyunaSokma' && m.oyunaSokma && m.oyunaSokma.takim === t) {
        // Oyuna sokarken bir gard yaklaşıp pas alır
        const ok = m.oyunaSokma;
        const alici = ok.oyuncu.sira === 0 ? takim.oyuncular[1] : takim.oyuncular[0];
        if (o === alici) {
          const ix = sinirla(ok.x, -12.5, 12.5) - Math.sign(ok.x) * (Math.abs(ok.x) > 14 ? 3.2 : 0);
          const iz = Math.abs(ok.x) > 14 ? sinirla(ok.z * 0.5, -3, 3) : Math.sign(ok.z) * 4.6;
          this._hedef(o, ix, iz, true);
          o.bakis = ok;
          continue;
        }
        // Diğerleri ileri koşar: oyuna sokulunca hücum hemen kurulur (tempo)
        this._ilerle(o, t, s);
        continue;
      }
      if (top.durum === 'pas' && top.pas && top.pas.alan === o) {
        this._hedef(o, top.pas.hedef.x, top.pas.hedef.z, true);
        o.bakis = top;
        continue;
      }
      const sutHavada = top.durum === 'sut' && top.sut && top.sut.takim === t && !top.sut.sayildi;
      if (oyunda && (sutHavada || (top.durum === 'serbest' && !sahip))) {
        this._hucumRibaund(o, t, s);
        continue;
      }
      // Basketten sonra (ölü top): hücuma geçecek takım ileri koşar
      if (!oyunda && m.durum === 'olu') {
        this._ilerle(o, t, s);
        continue;
      }
      // Son 8 senaryosu: savunma yaklaşırken pivot potaya devrilir
      if (m.mod === 'son8' && m.evre === 'normal' && t === 0 && o.sira === 4 && m.baslamaZamani !== null) {
        const gecen = m.zaman - m.baslamaZamani;
        if (gecen > 0.25 && gecen < 4.5) {
          const p = dunya(1.4, 1.5, s);
          this._hedef(o, p.x, p.z, true);
          o.bakis = sahip || top;
          if (!this.pivotDevrildi) {
            this.pivotDevrildi = true;
            m.yay('pivotDevrildi', { oyuncu: o.id });
          }
          continue;
        }
      }
      // Hızlı hücum koridorları
      if (this.hizliHucum[t] && sahip) {
        this._hizliKoridor(o, t, s, sahip);
        continue;
      }
      const kesme = this.kesici[t];
      if (kesme && kesme.oyuncu === o) {
        this._hedef(o, kesme.hedef.x, kesme.hedef.z, true);
        o.bakis = sahip || top;
        continue;
      }
      const p = this.perde[t];
      if (p && p.perdeci === o) {
        this._perdeciHareketi(o, p, t, s);
        continue;
      }
      if (sp && (sp.perdeci === o || sp.sutcu === o)) {
        this._sutcuPerdeHareketi(o, sp);
        continue;
      }
      if (o.ai.yer >= 0) {
        const XZ = this._yerXZ[t];
        let x = XZ[o.ai.yer * 2];
        let z = XZ[o.ai.yer * 2 + 1];
        // Top sahibi yerime yaklaştıysa yer açarım: hedef top sahibinden en az 3,6 m uzağa kayar
        if (sahip) {
          const ax = x - sahip.x;
          const az = z - sahip.z;
          const ad = Math.hypot(ax, az);
          if (ad < 3.6) {
            const k = ad > 0.2 ? 3.6 / ad : 0;
            if (k > 0) {
              x = sahip.x + ax * k;
              z = sahip.z + az * k;
            } else {
              x += 3.6;
            }
          }
        }
        const d = Math.hypot(o.x - x, o.z - z);
        this._hedef(o, x, z, d > 4, d > 1.5 ? 1 : 0.6);
      } else {
        this._ilerle(o, t, s);
      }
      o.bakis = sahip || top;
    }
  }

  /** Hücum yönünde kendi yerine (atanmamışsa pozisyonuna uygun bir yere) koşar */
  _ilerle(o, t) {
    const XZ = this._yerXZ[t];
    let j = o.ai.yer;
    if (j < 0) j = VARSAYILAN_YER[o.sira] ?? 0;
    this._hedef(o, XZ[j * 2], XZ[j * 2 + 1], true);
    o.bakis = this.mac.top;
  }

  /**
   * Hızlı hücum taktiği: basket ya da saha dışından sonra oyuna sokulan top tutulunca, top geri sahadaysa
   * hızlı hücum koridorları yeniden koşulur (rakip dizilmeden).
   */
  _hizliSokma(t, sahip, oyunda) {
    const m = this.mac;
    if (m.durum === 'oyunaSokma' && m.oyunaSokma && m.oyunaSokma.takim === t) {
      this._sokmaVardi[t] = true;
      return;
    }
    if (!this._sokmaVardi[t] || !oyunda || !sahip) return;
    this._sokmaVardi[t] = false;
    const u = SAHA.potaX - m.takimlar[t].isaret * sahip.x;
    if (u > 10 && !this.saatYonetimi[t]) {
      this.hizliHucum[t] = true;
      this.hizliT[t] = 0;
      this.atamaT[t] = 0;
    }
  }

  /** Hızlı hücum: iki kanat geniş koridorlardan, bir uzun potaya, biri arkadan izler */
  _hizliKoridor(o, t, s, sahip) {
    const m = this.mac;
    // Sıra: potaya (hücum yönüne) en yakın olanlar önde koşar
    let onde = 0;
    const u = yerel(o.x, o.z, s).u;
    for (const a of m.takimlar[t].oyuncular) {
      if (a === o || a === sahip || m.kullaniciMi(a)) continue;
      if (yerel(a.x, a.z, s).u < u) onde++;
    }
    const v = yerel(o.x, o.z, s).v;
    let p;
    if (onde <= 1) p = dunya(1.3, (v >= 0 ? 1 : -1) * 6.3, s); // kanat koridorları
    else if (onde === 2) p = dunya(1.0, (v >= 0 ? 1 : -1) * 1.6, s); // potaya koşan
    else p = dunya(7.3, (v >= 0 ? 1 : -1) * 1.8, s); // arkadan gelen
    this._hedef(o, p.x, p.z, true);
    o.bakis = sahip;
  }

  _kesmeYonet(t, dt, sahip) {
    const m = this.mac;
    const k = this.kesici[t];
    if (k && (m.zaman > k.bitis || !sahip || sahip === k.oyuncu)) {
      // Kesme bitti: kesen boş bir yere çıkar (yeniden atama)
      k.oyuncu.ai.yeniYer = true;
      this.kesici[t] = null;
      this.atamaT[t] = 0;
    }
    this.kesmeT[t] -= dt;
    if (this.kesici[t] || this.kesmeT[t] > 0 || !sahip || m.durum !== 'oyun' || this.hizliHucum[t]) return;
    this.kesmeT[t] = 2.0 + m.r() * 1.6;
    const s = m.takimlar[t].isaret;
    const p = this.perde[t];
    const sp = this.sutcuPerde[t];
    let aday = null;
    let enPuan = 0;
    for (const o of m.takimlar[t].oyuncular) {
      if (o === sahip || m.kullaniciMi(o) || (p && p.perdeci === o)) continue;
      if (sp && (sp.sutcu === o || sp.perdeci === o)) continue;
      const { u } = yerel(o.x, o.z, s);
      if (u < 3) continue;
      const d = this.savunani(o);
      // Arka kapı: savunmacı pas yolunu kapatıyorsa (topa adamından daha yakın) ya da adamından uzaksa
      const topaYakin = uzaklik(d, sahip) < uzaklik(o, sahip) - 0.4;
      const bos = uzaklik(o, d) > 1.8;
      const puan = (topaYakin ? 1 : 0) + (bos ? 0.6 : 0) + m.r() * 0.5;
      if ((topaYakin || bos) && puan > enPuan) {
        enPuan = puan;
        aday = o;
      }
    }
    if (!aday || m.r() > 0.5) return;
    this._kesmeBaslat(t, aday);
  }

  _kesmeBaslat(t, o) {
    const m = this.mac;
    const s = m.takimlar[t].isaret;
    const { v } = yerel(o.x, o.z, s);
    const hedef = dunya(0.95, Math.sign(v || 1) * 0.7, s);
    this.kesici[t] = { oyuncu: o, bitis: m.zaman + 1.6, hedef };
    this.atamaT[t] = 0; // bir oyuncu içeri kat edince diğerleri yeniden yayılır
  }

  /** Pas sonrası hareket (mac.js pas olayından çağrılır gibi: pasVer'den sonra hücum güncellemesinde) */
  pasSonrasi(veren) {
    const m = this.mac;
    if (m.kullaniciMi(veren) || m.durum !== 'oyun') return;
    const t = veren.takim;
    if (this.kesici[t] || this.hizliHucum[t]) {
      veren.ai.yeniYer = true;
      this.atamaT[t] = Math.min(this.atamaT[t], 0.25);
      return;
    }
    const s = m.takimlar[t].isaret;
    const { u } = yerel(veren.x, veren.z, s);
    // Ver ve kes: yol açıksa potaya keser; değilse yeni bir yere açılır
    const d = this.savunani(veren);
    const acik = uzaklik(veren, d) > 1.2 || potayaMesafe(d.x, d.z, s) > potayaMesafe(veren.x, veren.z, s);
    if (u > 3.5 && acik && m.r() < 0.45) {
      this._kesmeBaslat(t, veren);
    } else {
      veren.ai.yeniYer = true;
      this.atamaT[t] = Math.min(this.atamaT[t], 0.25);
    }
  }

  // ------------------------------------------------------------ hücum: perde (pick and roll / pop)

  _perdeYonet(t, dt, sahip) {
    const m = this.mac;
    const s = m.takimlar[t].isaret;
    const p = this.perde[t];
    if (p) {
      p.t += dt;
      const bitti = !sahip || sahip !== p.sahip || m.durum !== 'oyun'
        || (p.evre === 'git' && p.t > 2.4) || (p.evre === 'kur' && p.t > 1.5) || ((p.evre === 'don' || p.evre === 'acil') && p.t > 1.6);
      if (bitti) {
        p.perdeci.perde = false;
        p.perdeci.ai.yeniYer = true;
        this.perde[t] = null;
        this.atamaT[t] = 0;
      } else if (p.evre === 'git') {
        // Perde noktası savunmacıyla birlikte güncellenir
        this._perdeNoktasi(p, s);
        if (uzaklik(p.perdeci, p.nokta) < 0.35) {
          p.evre = 'kur';
          p.t = 0;
          m.yay('perde', { oyuncu: p.perdeci.id, sahip: p.sahip.id, takim: t });
        }
      } else if (p.evre === 'kur') {
        // Top sahibi perdenin yanından geçti mi? (perdeciyle aynı hizaya geldi)
        const gecti = uzaklik(sahip, p.perdeci) < 1.25 && p.t > 0.35;
        if (!p.degisti) this._perdeDegisimi(t, p);
        if (gecti || p.t > 1.3) {
          p.evre = p.pop ? 'acil' : 'don';
          p.t = 0;
        }
      }
      return;
    }
    this.perdeT[t] -= dt;
    // Kesme sürerken de perde kurulabilir (perdeci kesen oyuncu olmaz)
    if (this.perdeT[t] > 0 || !sahip || m.durum !== 'oyun' || this.hizliHucum[t]) return;
    // PROMPT-08: pick and roll taktiğinde top perdesi çok daha sık; dış şut taktiğinde daha seyrek (top dışı
    // perde ağırlıklı). Diğer taktiklerde eski sıklık.
    const hT = this._hT(t);
    const pr = hT === 'pickroll';
    this.perdeT[t] = pr ? 0.6 + m.r() * 0.8 : 1.6 + m.r() * 2.2;
    const hs = m.hucumSaati ?? 99;
    const gs = m.oyunSaati ?? 99;
    const { u } = yerel(sahip.x, sahip.z, s);
    const esik = pr ? 0.96 : hT === 'dis' ? 0.4 : 0.75;
    // Sürüş sürerken perde başlamaz (top sahibi zaten potaya gidiyor)
    if (hs < 3.5 || gs < 3.5 || u < (pr ? 4.6 : 5) || u > (pr ? 11.8 : 11) || sahip.ai.mod === 'surus' || m.r() > esik) return;
    const def = this.savunani(sahip);
    if (!def || uzaklik(def, sahip) > 3) return;
    // Perdeci: önce uzunlar, kullanıcının oyuncusu değil
    let perdeci = null;
    let enD = Infinity;
    const sp = this.sutcuPerde[t];
    for (const o of m.takimlar[t].oyuncular) {
      if (o === sahip || m.kullaniciMi(o) || (this.kesici[t] && this.kesici[t].oyuncu === o)) continue;
      if (sp && (sp.sutcu === o || sp.perdeci === o)) continue;
      const uzun = o.poz === 'C' || o.poz === 'PF' ? 0 : o.poz === 'SF' ? 3 : 6;
      const d = uzaklik(o, sahip) + uzun;
      if (d < enD) {
        enD = d;
        perdeci = o;
      }
    }
    if (!perdeci || enD > 11) return;
    const v = yerel(sahip.x, sahip.z, s).v;
    // Taraf: kanattan ortaya doğru; tepeden rastgele
    const taraf = Math.abs(v) > 1.5 ? -Math.sign(v) : (m.r() < 0.5 ? -1 : 1);
    const p2 = {
      perdeci, sahip, savunmaci: def, taraf, evre: 'git', t: 0, nokta: { x: 0, z: 0 },
      // Pick and roll taktiğinde perdeci çoğunlukla potaya döner (roll); diğerlerinde şutörse açılır (pop)
      pop: perdeci.nit.uzak >= 68 && m.r() < (pr ? 0.3 : 0.7),
    };
    this._perdeNoktasi(p2, s);
    this.perde[t] = p2;
    this.atamaT[t] = 0;
  }

  /** Perde noktası: top sahibinin savunmacısının, sürüş tarafındaki yanı */
  _perdeNoktasi(p, s) {
    const d = p.savunmaci;
    const pota = potaMerkezi(s);
    // Savunmacıdan potaya yön ve ona dik (saha içi v ekseninde taraf)
    const dx = pota.x - d.x;
    const dz = pota.z - d.z;
    const l = Math.hypot(dx, dz) || 1;
    const yx = -dz / l;
    const yz = dx / l;
    // Dik yönün v bileşeni taraf ile aynı işaretli olsun
    const isaretDuz = yz * p.taraf >= 0 ? 1 : -1;
    p.nokta.x = d.x + yx * 0.78 * isaretDuz - (dx / l) * 0.15;
    p.nokta.z = d.z + yz * 0.78 * isaretDuz - (dz / l) * 0.15;
  }

  _perdeciHareketi(o, p, t, s) {
    const m = this.mac;
    if (p.evre === 'git') {
      this._hedef(o, p.nokta.x, p.nokta.z, uzaklik(o, p.nokta) > 3);
      o.bakis = p.savunmaci;
    } else if (p.evre === 'kur') {
      this._hedef(o, o.x, o.z);
      o.perde = true;
      o.bakis = p.sahip;
    } else if (p.evre === 'don') {
      // Pick and roll: potaya döner (topun ters tarafından)
      const v = yerel(p.sahip.x, p.sahip.z, s).v;
      const h = dunya(1.1, -Math.sign(v || p.taraf) * 1.1, s);
      this._hedef(o, h.x, h.z, true);
      o.bakis = p.sahip;
    } else {
      // Pick and pop: en yakın boş şut yerine açılır
      const XZ = this._yerXZ[t];
      let en = 0;
      let enD = Infinity;
      for (let j = 0; j < 7; j++) {
        const x = XZ[j * 2];
        const z = XZ[j * 2 + 1];
        let d = Math.hypot(o.x - x, o.z - z);
        if (Math.hypot(p.sahip.x - x, p.sahip.z - z) < 3.6) d += 9;
        for (const a of m.takimlar[t].oyuncular) if (a !== o && a !== p.sahip && Math.hypot(a.x - x, a.z - z) < 2.5) d += 6;
        if (d < enD) {
          enD = d;
          en = j;
        }
      }
      this._hedef(o, XZ[en * 2], XZ[en * 2 + 1], true);
      o.bakis = p.sahip;
    }
  }

  /**
   * Perde sonrası savunma: top sahibinin savunmacısı perdeye takıldıysa (perdeciye yakın, top sahibine
   * uzak) ve perdecinin savunmacısı top sahibine daha yakınsa, iki savunmacı adam değiştirir.
   */
  _perdeDegisimi(t, p) {
    const m = this.mac;
    const st = 1 - t;
    const sav = m.takimlar[st].oyuncular;
    const e = this.esle[st];
    let iSahip = -1;
    let iPerdeci = -1;
    for (let i = 0; i < sav.length; i++) {
      if (e[i] === p.sahip) iSahip = i;
      if (e[i] === p.perdeci) iPerdeci = i;
    }
    if (iSahip < 0 || iPerdeci < 0) return;
    const dS = sav[iSahip];
    const dP = sav[iPerdeci];
    // Takılma: savunmacı perdeciye yaslanmış ve top sahibinden kopmuş; perdecinin savunmacısı daha yakın
    let yasla = 1.5;
    let kop = 1.3;
    let pay = 0.3;
    if (m.yonetim) {
      // PROMPT-08: sürekli pick and roll oynayan takım okunur (savunma perdeye hazır, daha kolay değişir);
      // okuma payı zorluğa göre (ZORLUK_EK.okuma; 'normal' = 1)
      const ok = this.zorlukEk[st].okuma * (this._hT(t) === 'pickroll' ? 1.3 : 1);
      yasla *= ok;
      kop /= ok;
      pay *= ok;
    }
    const takildi = uzaklik(dS, p.perdeci) < yasla && uzaklik(dS, p.sahip) > kop;
    if (takildi && uzaklik(dP, p.sahip) < uzaklik(dS, p.sahip) + pay) {
      e[iSahip] = p.perdeci;
      e[iPerdeci] = p.sahip;
      p.degisti = true;
      m.yay('savunmaDegisti', { takim: st, a: dS.id, b: dP.id });
    }
  }

  _hucumRibaund(o, t, s) {
    const m = this.mac;
    const top = m.top;
    const rn = this.ribaundNoktasi || top;
    const sutCozulmedi = top.sut && !top.sut.cozuldu;
    if (top.durum === 'serbest' && !sutCozulmedi) {
      // Boşta top: takımdan en yakın kişi kovalar, ikinci kişi yalnızca çok yakınsa
      const birinci = this._enYakinlardan(t, top, o, 1);
      if (birinci || (this._enYakinlardan(t, top, o, 2) && uzaklik(o, top) < 2.5)) {
        this._hedef(o, top.x + top.vx * 0.25, top.z + top.vz * 0.25, true);
        o.bakis = top;
        return;
      }
    }
    // Güvenlik: takımın oyun kurucusu (ya da potaya en uzak gard) geri döner
    if (o.poz === 'PG') {
      const p = dunya(10.2, 0, s);
      this._hedef(o, p.x, p.z, false, 0.85);
      o.bakis = top;
      return;
    }
    const d = uzaklik(o, rn);
    const uzun = o.poz === 'C' || o.poz === 'PF';
    // Ribaund rolleri (PROMPT-07 §2): PG güvenlik, SG denge (yarı kanatta geri dönüşe hazır), uzunlar ve
    // yakındaki kanat ribaunda girer. Hücum ribaundu güçlü takım (eğilim) daha uzaktan ve SG ile de girer.
    const eg = this.egilim[t].ribaund;
    let sgDenge = o.poz === 'SG' && eg < 0.35 && d > 2.2;
    let uzunGirer = uzun;
    let uzunR = 7.5 + 1.5 * eg;
    let digerR = Math.max(2, 3.2 + 1.2 * eg);
    // PROMPT-08 taktikleri: dış şutta yalnız pivot (ve çok yakındaki) ribaunda girer, diğerleri geri dönüşe
    // hazırdır; pota altında uzunlar daha uzaktan, kanat ve SG de girer (geri dönüş zayıflar); hızlı hücumda
    // kanatlar ribaund yerine koridora hazırlanır.
    const hT = this._hT(t);
    if (hT === 'dis') {
      uzunGirer = o.poz === 'C';
      uzunR = 3;
      digerR = 1.8;
      sgDenge = o.poz === 'SG' && d > 2;
    } else if (hT === 'pota') {
      uzunR += 3;
      digerR = Math.max(digerR, 6);
      sgDenge = o.poz === 'SG' && d > 6;
    } else if (hT === 'hizli') {
      digerR = Math.min(digerR, 2.4);
      sgDenge = o.poz === 'SG' && d > 1.8;
    }
    if (sgDenge) {
      const { v } = yerel(o.x, o.z, s);
      const p = dunya(7.2, v >= 0 ? 4.2 : -4.2, s);
      this._hedef(o, p.x, p.z, false, 0.8);
      o.bakis = top;
      return;
    }
    if ((uzunGirer && d < uzunR) || d < digerR) {
      // Hücum ribaunduna gir; ama aynı noktaya yığılma: ikinci uzun çemberin öbür yanını tutar
      const pota = potaMerkezi(s);
      let x = rn.x;
      let z = rn.z;
      if (m.yonetim) {
        // PROMPT-08 §10: ribaunda girenler sıraya göre ayrı noktaları tutar (en yakın düşüş noktası, ikinci
        // çemberin öbür yanı, üçüncü çemberin önü, dördüncü uzun ribaund); hepsi aynı noktaya yığılmaz
        const sira = this._yakinlikSirasi(t, rn, o);
        if (sira === 1) {
          x = pota.x + (rn.x - pota.x) * 0.4 - Math.sign(pota.x) * 0.9;
          z = -(rn.z) * 0.6 + (rn.z >= 0 ? -1.2 : 1.2);
        } else if (sira === 2) {
          x = s * (SAHA.potaX - 2.1);
          z = sinirla(rn.z * 0.3, -1.2, 1.2);
        } else if (sira >= 3) {
          x = s * (SAHA.potaX - 4.4);
          z = sinirla(rn.z * 0.6, -3, 3);
        }
      } else if (!this._enYakinlardan(t, rn, o, 1)) {
        x = pota.x + (rn.x - pota.x) * 0.4 - Math.sign(pota.x) * 0.9;
        z = -(rn.z) * 0.6 + (rn.z >= 0 ? -1.2 : 1.2);
      }
      this._hedef(o, x, z, true);
      o.bakis = top;
      this._ribaundSicramasi(o);
    } else {
      // Dışarıda kal (uzun ribaund ya da çıkış pası için)
      if (o.ai.yer >= 0) {
        const XZ = this._yerXZ[t];
        const x = XZ[o.ai.yer * 2];
        const z = XZ[o.ai.yer * 2 + 1];
        // PROMPT-08 §10 (Hızlı Maç): ribaunda girmeyen köşe, dip ve blok oyuncusu potanın altında beklemez;
        // serbest atış çizgisinin üstüne açılıp geri dönüşe hazırlanır (uzun ribaund ve çıkış pası da burada)
        if (m.yonetim && SAHA.potaX - s * x < 5.5) {
          this._hedef(o, s * (SAHA.potaX - 6.4), z * 0.8, false, 0.8);
        } else this._hedef(o, x, z, false, 0.7);
      } else this._hedef(o, o.x, o.z);
      o.bakis = top;
    }
  }

  _topSahibi(o, dt) {
    const m = this.mac;
    const r = m.r;
    const ai = o.ai;
    if (o.inbound || o.eylem) return;
    const s = m.takimIsareti(o.takim);
    const pota = potaMerkezi(s);
    const d = potayaMesafe(o.x, o.z, s);
    const { u, v } = yerel(o.x, o.z, s);
    if (m.durum !== 'oyun') {
      this._hedef(o, o.x, o.z);
      return;
    }
    const t = o.takim;

    if (ai.mod === 'post') {
      ai.postT -= dt;
      const ux = (pota.x - o.x) / (d || 1);
      const uz = (pota.z - o.z) / (d || 1);
      this._hedef(o, o.x + ux * 0.5, o.z + uz * 0.5, false, 0.32);
      o.bakis = { x: o.x - ux * 3, z: o.z - uz * 3 }; // sırtı dönük
      if (ai.postT <= 0) {
        ai.mod = null;
        o.bakis = null;
        m.sutBaslat(o);
      }
      return;
    }
    // Perde kuruldu: perdenin yanından potaya sür
    const p = this.perde[t];
    if (p && p.sahip === o && p.evre === 'kur') {
      const px = p.perdeci.x;
      const pz = p.perdeci.z;
      const yx = px - p.savunmaci.x;
      const yz = pz - p.savunmaci.z;
      const yl = Math.hypot(yx, yz) || 1;
      const hx = px + (yx / yl) * 1.3 + (pota.x - px) * 0.25;
      const hz = pz + (yz / yl) * 1.3 + (pota.z - pz) * 0.25;
      this._hedef(o, hx, hz, true);
      ai.mod = 'perdeKullan';
      ai.kararT = Math.max(ai.kararT, 0.25);
      return;
    }
    if (ai.mod === 'surus') {
      this._hedef(o, ai.hedef.x, ai.hedef.z, true);
      if (d < 2.2) {
        ai.mod = null;
        m.sutBaslat(o);
        return;
      }
      ai.kararT -= dt;
      if (ai.kararT > 0) return;
    }
    ai.kararT -= dt;
    if (ai.kararT > 0) {
      if (ai.hedef) this._hedef(o, ai.hedef.x, ai.hedef.z, ai.mod === 'tasima', ai.mod === 'yokla' ? 0.55 : 1);
      return;
    }
    // Top sahibinin karar aralığı 0,30–0,65 sn (PROMPT-12'de korundu: kısaltmak denendi, taktik dengesini bozdu)
    ai.kararT = 0.3 + r() * 0.35;
    const hT = this._hT(t);
    // Hızlı hücum taktiği: ileri pas eşiği düşük ve daha sık (erken pas, daha çok top kaybı riski)
    const hz = hT === 'hizli';

    // Hızlı hücum: topu sür, öndeki boş arkadaşa ver ya da potaya git
    if (this.hizliHucum[t] && u > 3.2) {
      // PROMPT-12: hızlı hücum taktiğinde koşu sırasında ileri pas daha sık yoklanır (karar aralığı × 0,55)
      if (hz) ai.kararT *= 0.55;
      ai.mod = 'tasima';
      ai.hedef = dunya(Math.max(2.5, u - 5), sinirla(v * 0.6, -2, 2), s);
      this._hedef(o, ai.hedef.x, ai.hedef.z, true);
      const ileri = this._enIyiPas(o);
      // PROMPT-12: hızlı hücum taktiğinde ileri pas eşiği 1,0 → 0,85, olasılık 0,75 → 0,85 (dengeli değişmedi)
      if (ileri && ileri.ev > (hz ? 0.85 : 1.15) && yerel(ileri.hedef.x, ileri.hedef.z, s).u < u - 2 && r() < (hz ? 0.85 : 0.6)) m.pasVer(o, ileri.hedef);
      return;
    }

    // Geri sahadan topu çıkar
    if (u > SAHA.potaX - 0.6) {
      ai.mod = 'tasima';
      // PROMPT-12: hızlı hücum taktiğinde top daha derine taşınır (7,8 → 6,2 m): genel tempo artınca da taktik
      // erken şutla ayırt edilir
      ai.hedef = dunya(hz ? 6.2 : 7.8, sinirla(v, -2.5, 2.5), s);
      this._hedef(o, ai.hedef.x, ai.hedef.z, true);
      const ileri = this._enIyiPas(o);
      // PROMPT-12: hızlı hücum taktiğinde 0,95 → 0,82 ve 0,7 → 0,82 (dengeli değişmedi)
      if (ileri && ileri.ev > (hz ? 0.82 : 1.1) && yerel(ileri.hedef.x, ileri.hedef.z, s).u < 8 && r() < (hz ? 0.82 : 0.5)) m.pasVer(o, ileri.hedef);
      return;
    }

    const hs = m.hucumSaati ?? 99;
    const gs = m.oyunSaati ?? 99;
    const sutD = this.sutDegeri(o, o.x, o.z);
    if (hs < 2.6 || gs < 2.6) {
      if (d < 3 || sutD.ev > 0.3 || hs < 1.5 || gs < 1.5) {
        m.sutBaslat(o);
        return;
      }
    }
    const surus = this._surusDegeri(o, s);
    const pas = this._enIyiPas(o);
    // Sürüş sonrası yardım geldiyse (önünde yakın savunmacı) boşalan arkadaşa çıkar
    let yardimGeldi = 0;
    if (ai.mod === 'surus' || ai.mod === 'perdeKullan') {
      for (const d2 of m.rakipleri(o)) if (d2 !== this.savunani(o) && uzaklik(d2, o) < 1.6) yardimGeldi = 0.35;
    }
    const secenekler = this._secenekler ??= [['sut', 0], ['surus', 0], ['pas', 0], ['bekle', 0], ['post', -9]];
    // Perde geliyorsa (kurulana dek) top sahibi bekler: çok boş değilse şut ve pas ertelenir
    const pg = this.perde[t];
    const perdeBekle = pg && pg.sahip === o && (pg.evre === 'git' || pg.evre === 'kur') ? 1 : 0;
    const zr = this.zorluk[t];
    const eg = this.egilim[t];
    // Dış eğilimli takım açık üçlüğü, içeri eğilimli takım post oyununu biraz daha çok ister
    const ucEk = sutD.deger === 3 ? 0.06 * eg.dis : 0;
    secenekler[0][1] = sutD.ev - 0.08 + zr.sut + ucEk + (d > 8.3 ? -0.6 : 0) - 0.25 * perdeBekle;
    secenekler[1][1] = surus.ev - yardimGeldi - 0.2 * perdeBekle;
    secenekler[2][1] = (pas ? pas.ev : -1) + yardimGeldi - 0.15 * perdeBekle;
    // PROMPT-10 tempo: 90 sn maçta top sahibi daha az oyalanır; karar yine şut/sürüş/pas değerine göredir
    const bekleTaban = m.mod === 'tam' && (m.macSuresi ?? 999) <= 90 ? BEKLE_KISA_MAC : 0.4;
    secenekler[3][1] = bekleTaban + (hs > 8 ? 0.1 : hs < 5 ? -0.3 : 0) + 0.5 * perdeBekle;
    secenekler[4][1] = (o.poz === 'C' || o.poz === 'PF') && d > 1.2 && d < (hT === 'pota' ? 4.3 : 3.6) ? sutD.ev + 0.2 + 0.12 * eg.ic : -9;
    if (hT !== 'dengeli' || this.saatYonetimi[t]) this._taktikSecenek(o, t, hT, secenekler, sutD, d, hs, yardimGeldi);
    const T = zr.T;
    let enBuyuk = -Infinity;
    for (const x of secenekler) if (x[1] > enBuyuk) enBuyuk = x[1];
    let toplam = 0;
    for (const x of secenekler) toplam += Math.exp((x[1] - enBuyuk) / T);
    let zar = perdeBekle && sutD.ev < 1.05 ? -1 : r() * toplam;
    let karar = 'bekle';
    if (zar >= 0) for (const x of secenekler) {
      zar -= Math.exp((x[1] - enBuyuk) / T);
      if (zar <= 0) {
        karar = x[0];
        break;
      }
    }
    switch (karar) {
      case 'sut':
        ai.mod = null;
        m.sutBaslat(o);
        break;
      case 'surus':
        ai.mod = 'surus';
        ai.hedef = dunya(0.8, sinirla(v * 0.3, -0.9, 0.9), s);
        ai.kararT = 0.7;
        this._hedef(o, ai.hedef.x, ai.hedef.z, true);
        break;
      case 'pas':
        ai.mod = null;
        if (pas && m.pasVer(o, pas.hedef)) this.pasSonrasi(o);
        break;
      case 'post':
        ai.mod = 'post';
        ai.postT = 0.55 + r() * 0.45;
        break;
      default: {
        // Yokla: perdeyi bekler ya da topla küçük bir alan değiştirir (boyalı alana girmeden)
        ai.mod = 'yokla';
        // Dört aday nokta: takım arkadaşlarına en uzak olanı seçilir (top sahibi başkasının yerine yürümez)
        let enIyi = null;
        let enAra = -1;
        for (let k = 0; k < 4; k++) {
          const yeniU = sinirla(u + (r() - 0.5) * 3, 5.6, 9);
          const yeniV = sinirla(v + (r() - 0.5) * 3.5, -6.2, 6.2);
          const p = dunya(yeniU, yeniV, s);
          let ara = 9;
          for (const a of m.takimlar[t].oyuncular) if (a !== o) ara = Math.min(ara, Math.hypot(a.x - p.x, a.z - p.z));
          if (ara > enAra) {
            enAra = ara;
            enIyi = p;
          }
        }
        ai.hedef = enIyi;
        this._hedef(o, ai.hedef.x, ai.hedef.z, false, 0.55);
      }
    }
  }

  /**
   * PROMPT-08: top sahibinin seçenek ağırlıklarına taktik ve saat yönetimi eki.
   * S: [['sut'], ['surus'], ['pas'], ['bekle'], ['post']] (değerler yerinde değişir; nesne üretilmez)
   */
  _taktikSecenek(o, t, hT, S, sutD, d, hs, yardimGeldi) {
    const m = this.mac;
    switch (hT) {
      case 'hizli':
        // Erken şut: hücum saatinin ilk yarısında şut isteği artar, bekleme azalır (acele şut riski)
        // PROMPT-12: genel tempo arttığı için hızlı hücumun erken şut eki de arttı (0,14/0,06/−0,35 → 0,24/0,1/−0,5);
        // dengeli hücum da hızlandığından taktik ancak böyle ayırt edilebilir kalıyor
        if (hs > m.hucumSuresi * 0.4) {
          S[0][1] += 0.24;
          S[1][1] += 0.1;
          S[3][1] -= 0.5;
        }
        break;
      case 'dis':
        // Açık üçlük çok değerli; uzun iki sayı istenmez; sürüşte yardım gelince dışarı ver
        if (sutD.deger === 3) S[0][1] += 0.22 * (1 - sutD.baski);
        else if (d > 3.3) S[0][1] -= 0.15;
        // Sürüş yalnız yol çok açıkken; yardım gelince dışarı ver
        S[1][1] -= 0.28;
        if (yardimGeldi) S[2][1] += 0.22;
        break;
      case 'pota':
        if (S[4][1] > -9) S[4][1] += 0.15;
        if (sutD.deger === 3) S[0][1] -= 0.07;
        break;
      case 'pickroll': {
        // Savunma perdeye değiştiyse hücum yeniden kurulur (yavaşlar)
        const p = this.perde[t];
        if (p && p.sahip === o && p.degisti) {
          S[3][1] += 0.25;
          S[1][1] -= 0.1;
        }
        break;
      }
      default:
        break;
    }
    // Saat yönetimi (koç; öndeyken): hücum saati erimeden çok açık değilse şut atılmaz
    if (this.saatYonetimi[t] && hs > 5.5) {
      if (sutD.ev < 1.25 && d > 2.2) S[0][1] -= 0.32;
      S[1][1] -= 0.15;
      S[3][1] += 0.35;
    }
  }

  // ------------------------------------------------------------ savunma

  _yardimSec(t, sahip, pota, sT = 'adam') {
    const m = this.mac;
    this.yardimci[t] = null;
    if (!sahip) return;
    const dSahip = uzaklik(sahip, pota);
    const ustundeki = this.savunani(sahip);
    // PROMPT-08: boyalı alanı koruyan savunma erken ve uzaktan yardıma gelir; baskı savunmasında yardım zayıf
    let yr = this.zorluk[t].yardim;
    // PROMPT-12: koşu hızı %10 arttığı için boyalı alan yardım mesafesi de büyüdü (1,8 → 2,0 m)
    if (sT === 'boyali') yr += 2.0;
    else if (sT === 'baski') yr *= 0.8;
    // Yardım yalnızca top sahibi potaya yaklaşmış ve kendi savunmacısı geride kalmışken
    if (dSahip > yr || uzaklik(ustundeki, pota) < dSahip - 0.15) return;
    const nokta = this.yardimNoktasi;
    nokta.x = sahip.x + ((pota.x - sahip.x) / (dSahip || 1)) * 1.1;
    nokta.z = sahip.z + ((pota.z - sahip.z) / (dSahip || 1)) * 1.1;
    let en = null;
    let enPuan = Infinity;
    for (const o of m.takimlar[t].oyuncular) {
      if (o === ustundeki || m.kullaniciMi(o)) continue;
      // Uzunlar yardıma daha istekli; köşedeki şutörün savunmacısı daha isteksiz
      const adam = this.adami(o);
      const tercih = (o.poz === 'C' || o.poz === 'PF' ? -1 : 0) + (adam && koseMesafesi(adam, m) < 1.2 ? 1.5 : 0);
      const puan = uzaklik(o, nokta) + tercih;
      if (puan < enPuan) {
        enPuan = puan;
        en = o;
      }
    }
    if (en && enPuan < 6) this.yardimci[t] = en;
  }

  _savunma(t, dt) {
    const m = this.mac;
    const rakip = 1 - t;
    const takim = m.takimlar[t];
    const s = m.takimIsareti(rakip);
    const pota = potaMerkezi(s);
    const top = m.top;
    const sahip = top.sahip && top.sahip.takim === rakip ? top.sahip : null;
    const sT = this._sT(t);
    const bolge = sT === 'alan23' || sT === 'alan32' ? BOLGE[sT] : null;
    // Alan savunmasında tek yardımcı seçilmez (bölgeler topa göre kayarak yardım eder)
    if (bolge) this.yardimci[t] = null;
    else this._yardimSec(t, sahip, pota, sT);
    this.geriT[t] = Math.max(0, this.geriT[t] - dt);
    // Geri dönüş: top yarı sahayı geçince ya da süre dolunca normal savunmaya geçilir
    const ref = sahip || top;
    const topU = yerel(ref.x, ref.z, s).u;
    let geri = this.geriT[t] > 0 && topU > 8.5 && m.durum === 'oyun';
    // PROMPT-08 tam saha baskı: top rakibin geri sahasındayken (oyuna sokma, savunma ribaundu, top kaybı
    // sonrası) ilk 8 sn tuzak ve pas yolu kapama; top orta çizgiyi geçince adam adama (sıkı) savunma
    let pres = false;
    if (sT === 'baski') {
      const sokma = m.durum === 'oyunaSokma' && m.oyunaSokma && m.oyunaSokma.takim === rakip;
      if (m.durum === 'oyun') this.baskiT[t] += dt;
      pres = (m.durum === 'oyun' || sokma) && topU > SAHA.potaX - 3 && this.baskiT[t] < 9;
      if (pres) {
        geri = false;
        this._presRolleri(t, sahip, pota);
      } else {
        this.tuzakci[t] = null;
      }
    } else if (bolge) {
      this._bolgeKur(t, s, sahip, ref, bolge);
    }

    for (const o of takim.oyuncular) {
      if (m.kullaniciMi(o) && m.durum === 'oyun') continue;
      const adam = this.esle[t][o.sira];
      o.bakis = sahip || top;
      o.perde = false;
      const sutHavada = top.durum === 'sut' && top.sut && top.sut.takim === rakip && !top.sut.sayildi;
      if (m.durum === 'oyun' && sutHavada) {
        this._savunmaRibaund(o, t, adam, pota, bolge);
        continue;
      }
      if (m.durum === 'oyun' && top.durum === 'serbest') {
        const birinci = this._enYakinlardan(t, top, o, 1);
        if (birinci || (this._enYakinlardan(t, top, o, 2) && uzaklik(o, top) < 2.5)) {
          this._hedef(o, top.x + top.vx * 0.25, top.z + top.vz * 0.25, true);
          this._ribaundSicramasi(o);
          continue;
        }
      }
      if (top.durum === 'pas' && top.pas && top.pas.kesen === o && top.pas.kesmeNoktasi) {
        this._hedef(o, top.pas.kesmeNoktasi.x, top.pas.kesmeNoktasi.z, true);
        continue;
      }
      // Ölü topta ve oyuna sokulurken: kendi yarı sahana geri koş (baskıda: oyuna sokulacak pası kapat)
      if (m.durum === 'olu' || (m.durum === 'oyunaSokma' && m.oyunaSokma && m.oyunaSokma.takim === rakip)) {
        if (pres && m.durum === 'oyunaSokma') this._presKonum(o, t, adam, null, pota);
        else this._geriKos(o, t, s, adam, false);
        continue;
      }
      if (geri && adam !== sahip) {
        this._geriKos(o, t, s, adam, true);
        continue;
      }
      if (pres) {
        this._presKonum(o, t, adam, sahip, pota);
        continue;
      }
      if (this.yardimci[t] === o && sahip) {
        this._hedef(o, this.yardimNoktasi.x, this.yardimNoktasi.z, true);
        continue;
      }
      // Son 8 senaryosu: rakip pivot ilk anlarda oyun kurucuya yardıma çıkar (pivotu boş bırakır)
      if (m.mod === 'son8' && m.evre === 'normal' && t === 1 && o.sira === 4 && m.baslamaZamani !== null && m.zaman - m.baslamaZamani < 1.6) {
        const pg = m.takimlar[rakip].oyuncular[0];
        const dd = uzaklik(pg, pota) || 1;
        this._hedef(o, pg.x + ((pota.x - pg.x) / dd) * 1.3 - 0.5 * s, pg.z + ((pota.z - pg.z) / dd) * 1.3, true);
        continue;
      }
      if (bolge) {
        this._bolgeKonum(o, t, pota, sahip, dt);
        continue;
      }
      const ax = o.ai.algiX;
      const az = o.ai.algiZ;
      if (adam === sahip) {
        // Top sahibi: adam ile pota arasında, şutöre yakın (algılanan konuma göre)
        const dPota = Math.hypot(pota.x - ax, pota.z - az) || 1;
        let ara = adam.nit.uzak >= 85 ? 1.15 : 1.4;
        if (dPota > 9.5) ara = 2.2;
        else if (dPota < 3) ara = 0.8;
        ara *= this.zorluk[t].baski;
        // Boyalı alanı koru: çizgi gerisindeki top sahibine geriden oynanır (şut boş, sürüş kapalı);
        // baskı savunması top sahibine yapışır
        // PROMPT-12: geriden oynama payı hızla birlikte büyüdü (0,7 → 0,8 m)
        if (sT === 'boyali' && dPota > 6.2) ara += 0.8;
        else if (sT === 'baski') ara *= 0.82;
        const hx = ax + ((pota.x - ax) / dPota) * ara;
        const hz = az + ((pota.z - az) / dPota) * ara;
        const uzak = Math.hypot(o.x - hx, o.z - hz);
        // Şutöre çıkış: uzaktan koşarak gelir, yaklaşınca kısa adımlarla yavaşlar (üstünden geçmez)
        this._hedef(o, hx, hz, uzak > this.zorlukEk[t].cikis, uzak < 1.4 ? 0.75 : 1);
        o.bakis = adam;
        const e = adam.eylem;
        if (e && e.tur === 'sut' && !e.birakildi && e.t > this._tepki(o) + 0.06 && uzaklik(o, adam) < 1.55 && !o.ziplama) m.blokZipla(o);
      } else {
        const topYeri = sahip || top;
        const mx = ax;
        const mz = az;
        const dTop = Math.hypot(topYeri.x - mx, topYeri.z - mz);
        let hx;
        let hz;
        if (dTop < 7.2 && Math.hypot(pota.x - mx, pota.z - mz) > 3.2) {
          // Bir pas uzaklıkta: pas kanalını kapat (adam ile top arasında, potaya hafif yakın)
          let kapat = 0.26 * this.zorluk[t].kapat;
          if (sT === 'baski') kapat *= 1.35;
          hx = mx + (topYeri.x - mx) * kapat + (pota.x - mx) * 0.12;
          hz = mz + (topYeri.z - mz) * kapat + (pota.z - mz) * 0.12;
        } else {
          // İki pas uzaklıkta: yardım çizgisi (pota ile adam arası, topa doğru kaymış)
          hx = mx + (pota.x - mx) * 0.42 + (topYeri.x - mx) * 0.16;
          hz = mz + (pota.z - mz) * 0.42 + (topYeri.z - mz) * 0.16;
        }
        if (sT === 'boyali') {
          // Boyalı alana çökme: potaya 4,4 m'den uzak hedef potaya doğru çekilir (adamının yönünde kalır;
          // herkes aynı noktaya yığılmaz). Dışarıdaki şutör daha boş kalır.
          const px = hx - pota.x;
          const pz = hz - pota.z;
          const pd = Math.hypot(px, pz);
          // PROMPT-12: hızlanan hücuma karşı çökme biraz derinleşti (4,4 m / 0,4 → 4,2 m / 0,36)
          if (pd > 4.2) {
            const k = (4.2 + (pd - 4.2) * 0.36) / pd;
            hx = pota.x + px * k;
            hz = pota.z + pz * k;
          }
        }
        this._hedef(o, hx, hz, Math.hypot(o.x - hx, o.z - hz) > 3);
        o.bakis = topYeri;
      }
    }
  }

  // ------------------------------------------------------------ savunma: alan (2-3, 3-2)

  /**
   * Bölge merkezleri topa göre kayar (u'da %22, v'de %30). Top sahibine en yakın bölgenin savunmacısı ona
   * çıkar; diğerleri bölgelerinde kalır. Sonuçlar takım başına yeniden kullanılan dizide (nesne üretilmez).
   */
  _bolgeKur(t, s, sahip, ref, B) {
    const m = this.mac;
    const X = this._bolgeXZ[t];
    const bu = Math.min(SAHA.potaX - s * ref.x, 9);
    const bv = ref.z;
    const sav = m.takimlar[t].oyuncular;
    let en = -1;
    let enD = Infinity;
    for (let i = 0; i < 5; i++) {
      const u = sinirla(B[i * 2] + (bu - B[i * 2]) * 0.22, 0.8, 8.2);
      const v = sinirla(B[i * 2 + 1] + (bv - B[i * 2 + 1]) * 0.3, -6.5, 6.5);
      X[i * 2] = s * (SAHA.potaX - u);
      X[i * 2 + 1] = v;
      if (!sahip || !sav[i] || m.kullaniciMi(sav[i])) continue;
      const d = Math.hypot(sahip.x - X[i * 2], sahip.z - X[i * 2 + 1]);
      if (d < enD) {
        enD = d;
        en = i;
      }
    }
    this._topBolge[t] = en;
  }

  _bolgeKonum(o, t, pota, sahip, dt) {
    const m = this.mac;
    const X = this._bolgeXZ[t];
    const i = o.sira;
    const cx = X[i * 2];
    const cz = X[i * 2 + 1];
    let hx = cx;
    let hz = cz;
    if (sahip && this._topBolge[t] === i) {
      // Bölgesindeki top sahibine çıkış: adam ile pota arasında (uzaktaysa yarı yolda karşılar)
      const d = Math.hypot(pota.x - sahip.x, pota.z - sahip.z) || 1;
      const ara = d > 9 ? 2.3 : d < 3 ? 0.8 : 1.25;
      hx = sahip.x + ((pota.x - sahip.x) / d) * ara;
      hz = sahip.z + ((pota.z - sahip.z) / d) * ara;
      const e = sahip.eylem;
      if (e && e.tur === 'sut' && !e.birakildi && e.t > this._tepki(o) + 0.06 && uzaklik(o, sahip) < 1.55 && !o.ziplama) m.blokZipla(o);
    } else {
      // Bölgedeki top dışı hücumcu: bölge merkezi ile hücumcunun pota tarafı arasında (bölgeyi bırakmadan)
      let a = null;
      let aD = BOLGE_R;
      for (const r of m.takimlar[1 - t].oyuncular) {
        if (r === sahip) continue;
        const d = Math.hypot(r.x - cx, r.z - cz);
        if (d < aD) {
          aD = d;
          a = r;
        }
      }
      if (a) {
        const da = Math.hypot(pota.x - a.x, pota.z - a.z) || 1;
        const px = a.x + ((pota.x - a.x) / da) * 1.5;
        const pz = a.z + ((pota.z - a.z) / da) * 1.5;
        hx = cx + (px - cx) * 0.45;
        hz = cz + (pz - cz) * 0.45;
      }
    }
    // Tepki: bölge hedefi algı gecikmesiyle izlenir (yorgun ya da kolay savunmacı geç kayar)
    const ai = o.ai;
    if (!ai.bVar) {
      ai.bX = hx;
      ai.bZ = hz;
      ai.bVar = true;
    } else {
      const k = 1 - Math.exp(-dt / this._tepki(o));
      ai.bX += (hx - ai.bX) * k;
      ai.bZ += (hz - ai.bZ) * k;
    }
    const uz = Math.hypot(o.x - ai.bX, o.z - ai.bZ);
    this._hedef(o, ai.bX, ai.bZ, uz > 2.4, uz < 1.2 ? 0.8 : 1);
    o.bakis = sahip || m.top;
  }

  // ------------------------------------------------------------ savunma: tam saha baskı

  /** Tuzakçı (top sahibine en yakın ikinci savunmacı) ve arkadaki güvenlik (adamı potaya en yakın olan) */
  _presRolleri(t, sahip, pota) {
    const m = this.mac;
    const sav = m.takimlar[t].oyuncular;
    const e = this.esle[t];
    let tuzak = null;
    let tD = 7;
    let guv = null;
    let gD = Infinity;
    for (let i = 0; i < sav.length; i++) {
      const o = sav[i];
      if (m.kullaniciMi(o)) continue;
      const adam = e[i];
      if (sahip && adam !== sahip) {
        const d = uzaklik(o, sahip);
        if (d < tD) {
          tD = d;
          tuzak = o;
        }
      }
    }
    for (let i = 0; i < sav.length; i++) {
      const o = sav[i];
      if (o === tuzak || m.kullaniciMi(o) || (sahip && e[i] === sahip)) continue;
      const adam = e[i];
      const d = adam ? Math.hypot(adam.x - pota.x, adam.z - pota.z) : 99;
      if (d < gD) {
        gD = d;
        guv = o;
      }
    }
    this.tuzakci[t] = tuzak;
    this.presGuvenlik[t] = guv;
  }

  _presKonum(o, t, adam, sahip, pota) {
    const m = this.mac;
    const top = m.top;
    const ref = sahip || top;
    if (sahip && adam === sahip) {
      // Top sahibine yapış: önünde, potası yönünde 0,75 m (algılanan konuma göre)
      const ax = o.ai.algiX;
      const az = o.ai.algiZ;
      const d = Math.hypot(pota.x - ax, pota.z - az) || 1;
      const hx = ax + ((pota.x - ax) / d) * 0.75;
      const hz = az + ((pota.z - az) / d) * 0.75;
      this._hedef(o, hx, hz, Math.hypot(o.x - hx, o.z - hz) > 1.2);
      o.bakis = sahip;
      return;
    }
    if (sahip && this.tuzakci[t] === o) {
      // Tuzak: top sahibinin orta tarafını kapat (kenar çizgiye sıkıştır)
      const d = Math.hypot(pota.x - sahip.x, pota.z - sahip.z) || 1;
      const yan = sahip.z > 0.3 ? -1 : sahip.z < -0.3 ? 1 : o.z >= sahip.z ? 1 : -1;
      this._hedef(o, sahip.x + ((pota.x - sahip.x) / d) * 0.45, sahip.z + yan * 0.7, true);
      o.bakis = sahip;
      return;
    }
    if (this.presGuvenlik[t] === o) {
      // Güvenlik: arkada tek kişi (baskının bedeli: geride boşluk)
      const px = pota.x - Math.sign(pota.x) * 5.6;
      this._hedef(o, px, sinirla(ref.z * 0.35, -3, 3), Math.hypot(o.x - px, o.z) > 3);
      o.bakis = ref;
      return;
    }
    if (!adam) {
      this._hedef(o, o.x, o.z);
      return;
    }
    const ok = m.oyunaSokma;
    let hx;
    let hz;
    if (ok && ok.oyuncu === adam) {
      // Oyuna sokanın önünde, saha tarafında (görüş ve pas açısını daraltır); kenar ya da dip çizgi
      if (Math.abs(adam.z) > 7) {
        hx = adam.x;
        hz = adam.z - Math.sign(adam.z) * 1.4;
      } else {
        hx = adam.x - Math.sign(adam.x) * 1.4;
        hz = adam.z * 0.9;
      }
    } else {
      // Pas yolunu kapat: adamı ile top arasında, adamına yakın (en çok 1,1 m)
      const mx = o.ai.algiX;
      const mz = o.ai.algiZ;
      const bx = ref.x - mx;
      const bz = ref.z - mz;
      const bd = Math.hypot(bx, bz) || 1;
      const k = Math.min(1.1, bd * 0.3) / bd;
      hx = mx + bx * k;
      hz = mz + bz * k;
    }
    this._hedef(o, hx, hz, Math.hypot(o.x - hx, o.z - hz) > 2);
    o.bakis = ref;
  }

  /** Savunmaya dönüş: kendi potasının önüne koş, adamının tarafını tut */
  _geriKos(o, t, s, adam, kos) {
    const ref = adam || o;
    const { v } = yerel(ref.x, ref.z, s);
    const u = o.poz === 'C' ? 1.6 : o.poz === 'PF' ? 2.6 : o.poz === 'PG' ? 5.6 : 4.2;
    const p = dunya(u, sinirla(v * 0.5, -4, 4), s);
    this._hedef(o, p.x, p.z, kos || Math.hypot(o.x - p.x, o.z - p.z) > 4);
    o.bakis = this.mac.top.sahip || this.mac.top;
  }

  _savunmaRibaund(o, t, adam, pota, bolge = null) {
    const top = this.mac.top;
    const rn = this.ribaundNoktasi;
    if (rn && (rn.t < 0.65 || uzaklik(o, rn) < 1.2) && this._enYakinlardan(t, rn, o, 2)) {
      this._hedef(o, rn.x, rn.z, true);
      o.bakis = top;
      this._ribaundSicramasi(o);
      return;
    }
    if (bolge) {
      // Alan savunmasının bedeli: kutu dışı adama değil bölgeye yapılır (bölgeden potaya doğru %25);
      // ribaunda koşan hücumcu çoğu zaman önünde kimseyi bulmaz
      const X = this._bolgeXZ[t];
      const bx = X[o.sira * 2];
      const bz = X[o.sira * 2 + 1];
      this._hedef(o, bx + (pota.x - bx) * 0.25, bz + (pota.z - bz) * 0.25, true);
      o.bakis = top;
      const e = adam && adam.eylem;
      if (e && e.tur === 'sut' && !e.birakildi && uzaklik(o, adam) < 1.4) this.mac.blokZipla(o);
      return;
    }
    // Kutu dışı adamın bulunduğu yerde yapılır (adamı ile pota arasında, ona yakın). PROMPT-06'da herkes
    // potaya 2,7 m'ye çekiliyordu: dışarıda kalan şutörün savunmacısı da boyalı alana girip 8–9 kişilik
    // yığılma oluyordu. Adamı geri dönen (güvenlik) oyuncuysa savunmacı çıkış pası ve hızlı hücum için
    // serbest atış çizgisinin üstünde bekler.
    const ax = adam.x - pota.x;
    const az = adam.z - pota.z;
    const ad = Math.hypot(ax, az) || 1;
    const r = ad > 7.4 ? 5.8 : Math.max(1.6, Math.min(ad - 0.9, ad * 0.78));
    this._hedef(o, pota.x + (ax / ad) * r, pota.z + (az / ad) * r, true);
    o.bakis = top;
    // Şut bırakılırken yakındaki savunmacı blok için sıçrar
    const e = adam.eylem;
    if (e && e.tur === 'sut' && !e.birakildi && uzaklik(o, adam) < 1.4) this.mac.blokZipla(o);
  }
}

/** Köşe üçlük noktasına uzaklık (yardım tercihinde köşe şutörü bırakılmaz) */
function koseMesafesi(o, m) {
  const s = m.takimlar[o.takim].isaret;
  const { u, v } = yerel(o.x, o.z, s);
  return Math.hypot(u - 0.6, Math.abs(v) - 6.95);
}
