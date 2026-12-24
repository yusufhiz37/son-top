// Takım kadroları ve maç kadrosu (PROMPT-07 §6, §10, §15). Saf mantık; DOM ve Three.js kullanmaz.
//
// Kavramlar birbirinden ayrıdır (TAKIM-SISTEMI-HAZIRLIK.md):
//   oyuncu kimliği (id)  ·  takım kimliği  ·  oyuncunun pozisyonu (poz)  ·  saha yeri (slot 0–4)  ·  3B model yuvası
// Model yuvası motorun işidir: sahada 10 model vardır; oyuncu değişince yuvaya başka oyuncu verisi bağlanır.
// İstatistikler oyuncu kimliğiyle tutulur: oyundan çıkan oyuncunun istatistiği silinmez.
import { TAKIMLAR, takimBul } from '../veri/takimlar.js';
import { POZ_SIRASI, ikincilPozisyonlar, pozisyonUyumu } from '../veri/pozisyonlar.js';
import { ROLLER } from '../veri/oyuncuRolleri.js';
import { GOVDE, OYUNCULAR as BES_OYUNCULARI, oyuncuKaydet } from '../veri/kadro.js';
import { motorNitelikleri } from './oyuncuPuanlama.js';
import { varsayilanIlkBes } from './ilkBes.js';
import { takimGucu } from './takimGucu.js';
import { istatistikHesapla } from './istatistik.js';

let VERI = null;

/** Kadro verisini (js/veri/oyuncular.js) yalnız gerektiğinde yükler; ana menü bunu beklemez */
export async function kadroVerisiniYukle() {
  if (VERI) return VERI;
  const m = await import('../veri/oyuncular.js');
  return kadroVerisiniKur(m.OYUNCULAR_NBA, m.KADRO_BILGI);
}

const sade = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').toLowerCase().replace(/[^a-z ]/g, '').trim();

/** Ham kayıtları hazırlar, takım listelerini kurar ve oyuncuları kadro.js arama tablosuna ekler */
export function kadroVerisiniKur(liste, bilgi = {}) {
  if (VERI) return VERI;
  const besAdlari = new Map(BES_OYUNCULARI.map((o) => [sade(o.ad), o]));
  const oyuncular = liste.map((h) => {
    const o = {
      ...h,
      ikincil: h.ikincil || ikincilPozisyonlar(h.poz, h.boyCm),
      // HUD ve sonuç ekranı Beşini Seç kayıtlarıyla aynı biçimi bekler (yetenek.ad = görünen rol)
      yetenek: { ad: ROLLER[h.rol] || ROLLER.rotasyon, ozel: null },
      okunus: [],
      anons: null,
      sesKimligi: null,
    };
    // Aynı kişi Beşini Seç kadrosunda da varsa onun kayıtlı cümleleri kullanılabilir (adı doğru söylenir)
    const bes = besAdlari.get(sade(h.ad));
    if (bes) {
      o.sesKimligi = bes.id;
      o.anons = bes.anons;
      o.okunus = bes.okunus;
      if (bes.dil) o.dil = bes.dil;
    }
    return o;
  });
  const harita = new Map(oyuncular.map((o) => [o.id, o]));
  const takimlar = new Map(TAKIMLAR.map((t) => [t.kimlik, []]));
  for (const o of oyuncular) {
    if (!takimlar.has(o.takim)) throw new Error(`Bilinmeyen takım: ${o.takim} (${o.id})`);
    takimlar.get(o.takim).push(o);
  }
  for (const l of takimlar.values()) l.sort((a, b) => b.genel - a.genel || a.id.localeCompare(b.id));
  oyuncuKaydet(oyuncular);
  VERI = { oyuncular, harita, takimlar, bilgi };
  return VERI;
}

function veri() {
  if (!VERI) throw new Error('Kadro verisi yüklenmedi (kadroVerisiniYukle)');
  return VERI;
}

export function kadroBilgisi() {
  return veri().bilgi;
}

export function nbaOyuncu(id) {
  return veri().harita.get(id) || null;
}

/** Takımın bütün oyuncuları (genel güce göre sıralı) */
export function takimOyunculari(takimKimligi) {
  return veri().takimlar.get(takimKimligi) || [];
}

/** Takım kartı bilgisi: güç, tarz, öne çıkan üç oyuncu, varsayılan ilk beş */
export function takimOzeti(takimKimligi, ilkBesIdler = null) {
  const t = takimBul(takimKimligi);
  const l = takimOyunculari(takimKimligi);
  const ilk = ilkBesIdler || varsayilanIlkBes(l);
  const bes = ilk.map((id) => nbaOyuncu(id));
  const yedek = l.filter((o) => !ilk.includes(o.id));
  return { takim: t, ilkBes: ilk, guc: takimGucu(bes, yedek), yildizlar: l.slice(0, 3), oyuncuSayisi: l.length };
}

// ---------------------------------------------------------------- takım kadrosu (maç öncesi ve maç içi)

/**
 * Bir takımın maç kadrosu. PROMPT-08 (maç içi değişiklik, kondisyon, taktik) bu yapı üzerine kurulur.
 *   tumKadro: bütün oyuncu kimlikleri · sahada[slot]: sahadaki beş · yedekler: geri kalan
 *   kondisyon, sure, istatistik: oyuncu kimliğine göre (oyundan çıkınca silinmez)
 *   bekleyenDegisiklikler: [{ slot, cikan, giren }] (PROMPT-08 uygular) · eslesmeler[slot]: rakipte bakılan slot
 */
export class TakimKadrosu {
  constructor(takimKimligi, ilkBes = null) {
    this.takim = takimKimligi;
    const l = takimOyunculari(takimKimligi);
    if (l.length < 5) throw new Error(`${takimKimligi}: kadroda beşten az oyuncu var`);
    this.tumKadro = l.map((o) => o.id);
    this.sahada = (ilkBes && this._gecerliMi(ilkBes) ? [...ilkBes] : varsayilanIlkBes(l));
    this.kondisyon = new Map(this.tumKadro.map((id) => [id, 1]));
    this.sure = new Map(this.tumKadro.map((id) => [id, 0]));
    this.istatistik = new Map();
    this.bekleyenDegisiklikler = [];
    this.eslesmeler = [0, 1, 2, 3, 4];
  }

  _gecerliMi(bes) {
    return Array.isArray(bes) && bes.length === 5 && new Set(bes).size === 5 && bes.every((id) => this.tumKadro.includes(id));
  }

  get yedekler() {
    return this.tumKadro.filter((id) => !this.sahada.includes(id));
  }

  /**
   * Saha yerine oyuncu koyar. Oyuncu zaten sahadaysa iki yer yer değiştirir (aynı oyuncu iki yerde olamaz);
   * yedekteyse yerdeki oyuncu yedeğe iner.
   * @returns {{ uyari: string|null }}
   */
  yerlestir(slot, id) {
    if (slot < 0 || slot > 4) throw new Error('Geçersiz saha yeri');
    if (!this.tumKadro.includes(id)) throw new Error(`Oyuncu bu takımda değil: ${id}`);
    const eski = this.sahada.indexOf(id);
    if (eski === slot) return { uyari: null };
    if (eski >= 0) [this.sahada[eski], this.sahada[slot]] = [this.sahada[slot], this.sahada[eski]];
    else this.sahada[slot] = id;
    return { uyari: pozisyonUyumu(nbaOyuncu(id), POZ_SIRASI[slot]).uyari };
  }

  /** İki saha yerini değiştirir */
  yerDegistir(a, b) {
    [this.sahada[a], this.sahada[b]] = [this.sahada[b], this.sahada[a]];
  }

  varsayilana() {
    this.sahada = varsayilanIlkBes(takimOyunculari(this.takim));
  }

  dogrula() {
    const hatalar = [];
    if (this.sahada.length !== 5) hatalar.push('Sahada beş oyuncu olmalı');
    if (new Set(this.sahada).size !== this.sahada.length) hatalar.push('Bir oyuncu iki yerde olamaz');
    for (const id of this.sahada) if (!this.tumKadro.includes(id)) hatalar.push(`Kadroda olmayan oyuncu: ${id}`);
    return { gecerli: hatalar.length === 0, hatalar };
  }

  /** Pozisyon dışı yerleşim uyarıları */
  uyarilar() {
    return this.sahada.map((id, s) => pozisyonUyumu(nbaOyuncu(id), POZ_SIRASI[s]).uyari).filter(Boolean);
  }

  guc() {
    return takimGucu(this.sahada.map(nbaOyuncu), this.yedekler.map(nbaOyuncu));
  }

  /** Oyuncu değişikliği isteği (PROMPT-08 maç içinde uygular; burada yalnız sıraya alınır ve doğrulanır) */
  degisiklikIste(slot, giren) {
    if (this.sahada.includes(giren)) throw new Error('Giren oyuncu zaten sahada');
    if (!this.tumKadro.includes(giren)) throw new Error('Giren oyuncu kadroda değil');
    this.bekleyenDegisiklikler.push({ slot, cikan: this.sahada[slot], giren });
  }

  /** Maç sonunda oyuncu istatistiklerini ekler (oyuncu kimliğine göre; sahada olmayanlarınki korunur) */
  istatistikEkle(ist) {
    for (const [id, k] of Object.entries(ist)) {
      if (!this.tumKadro.includes(id)) continue;
      const t = this.istatistik.get(id) || {};
      // Süre ayrı tutulur (sureEkle)
      for (const [a, v] of Object.entries(k)) if (a !== 'sure') t[a] = (t[a] || 0) + v;
      this.istatistik.set(id, t);
    }
  }

  /** Oyuncunun sahada geçirdiği süreyi ekler (saniye; saat akarken) */
  sureEkle(id, sn) {
    if (this.sure.has(id) && Number.isFinite(sn) && sn > 0) this.sure.set(id, this.sure.get(id) + sn);
  }

  /** Kaydedilebilir biçim (yalnız ilk beş; oyuncu verisi kaydedilmez) */
  disaAktar() {
    return { takim: this.takim, sahada: [...this.sahada] };
  }
}

// ---------------------------------------------------------------- maç motoruna aktarım

/**
 * Maç motorunun beklediği oyuncu görünümü. `poz` saha yerinin rolüdür (yapay zekâ rolleri buna göre);
 * oyuncunun kendi pozisyonu `anaPoz`. Gövde ölçüsü oyuncunun gerçek boyundan (erişim, ribaund).
 * Pozisyon dışı yerleşimde savunma hafifçe düşer (uyum).
 */
export function motorKaydi(o, slot) {
  const slotPoz = POZ_SIRASI[slot];
  const { uyum } = pozisyonUyumu(o, slotPoz);
  const nit = motorNitelikleri(o.beceri, o.boyCm);
  nit.savunma = Math.round(nit.savunma * (0.85 + 0.15 * uyum));
  return {
    id: o.id,
    poz: slotPoz,
    anaPoz: o.poz,
    ad: o.ad,
    kisa: o.kisa,
    dil: o.dil,
    numara: o.numara,
    takim: o.takim,
    okunus: o.okunus,
    anons: o.anons,
    sesKimligi: o.sesKimligi,
    yetenek: { ad: o.yetenek.ad, ozel: null },
    genel: o.genel,
    nitelik: nit,
    govde: { ...GOVDE[slotPoz], boy: o.boyCm ? o.boyCm / 100 : GOVDE[slotPoz].boy },
    uyum,
  };
}

/**
 * Maç bitince iki takım kadrosuna oyuncu istatistiklerini ve süreyi işler (rövanş ve taraf değişiminde birikir).
 * İstatistik yalnız olaylardan hesaplanır (istatistik.js); kimlik takımın kadrosunda değilse yok sayılır.
 * Bugün maç içinde oyuncu değişikliği olmadığı için sahadaki beşin her biri oynanan sürenin tamamını alır;
 * PROMPT-08 değişiklik olaylarıyla süreyi oyuncu başına bölecek.
 * @param {TakimKadrosu} benim @param {TakimKadrosu} rakip
 * @param {{ olaylar: object[], oyunZamani: number, takimlar: Array<{ oyuncular: Array<{ id: string }> }> }} mac
 */
export function macSonucunuIsle(benim, rakip, mac) {
  const kadrolar = [benim, rakip];
  // PROMPT-08: maç içi değişiklikle oyuna giren ve çıkan herkes (bütün kadro); süre olaylardan oyuncu başına
  const idler = kadrolar.flatMap((k) => k.tumKadro);
  const ist = istatistikHesapla(mac.olaylar, idler);
  kadrolar.forEach((k) => {
    const kendi = {};
    for (const id of k.tumKadro) {
      const s = ist[id];
      if (!s || (s.sure <= 0 && s.deneme === 0 && s.ribaund === 0 && s.topKaybi === 0 && s.calma === 0 && s.blok === 0 && s.asist === 0)) continue;
      kendi[id] = s;
      k.sureEkle(id, s.sure);
    }
    k.istatistikEkle(kendi);
  });
}

/**
 * Hızlı Maç için Mac kurucusunun parametreleri.
 * @param {TakimKadrosu} benim @param {TakimKadrosu} rakip
 */
export function macKadrosu(benim, rakip, { taktik = null } = {}) {
  const gorunumler = new Map();
  const ekle = (k) => k.sahada.map((id, slot) => {
    gorunumler.set(id, motorKaydi(nbaOyuncu(id), slot));
    return id;
  });
  const b = ekle(benim);
  const r = ekle(rakip);
  // Oyuna sonradan giren oyuncu: kaydı girdiği saha yerine göre üretilir ve kaynakta en son hâliyle durur
  const kayit = (id, slot) => {
    const o = nbaOyuncu(id);
    if (!o) return null;
    const g = motorKaydi(o, slot);
    gorunumler.set(id, g);
    return g;
  };
  return {
    benim: b,
    rakip: r,
    oyuncuKaynagi: (id) => gorunumler.get(id) || (nbaOyuncu(id) ? kayit(id, Math.max(0, POZ_SIRASI.indexOf(nbaOyuncu(id).poz))) : null),
    takimKimlikleri: [benim.takim, rakip.takim],
    egilimler: [benim.guc().egilim, rakip.guc().egilim],
    // PROMPT-08: maç içi kadro yönetimi (Mac kurucusunun yonetim parametresi)
    yonetim: {
      yedekler: [benim.yedekler, rakip.yedekler],
      kayit,
      taktik: taktik || [{ hucum: 'dengeli', savunma: 'adam' }, { hucum: 'dengeli', savunma: 'adam' }],
    },
  };
}
