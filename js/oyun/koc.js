// Yapay zekâ koçu (PROMPT-08 §7). Saf mantık; DOM ve Three.js kullanmaz.
// Koç yalnız kullanıcının da kullandığı maç API'sini çağırır (degisiklikIste, molaIste, taktikSec) ve herkesin
// görebildiği bilgiyi okur (skor, saat, kondisyon, sahadaki oyuncular, maç olayları). Gizli hız, şut ya da fizik
// avantajı yoktur ve kullanıcı girdisini okumaz. Tek ek kanal saat yönetimi bayrağıdır (mac.ai.saatYonetimi):
// öndeyken hücum saatini kullanmak, kullanıcının da yapabildiği bir oyun kararıdır.
//
// Kararlar aralıklıdır (her adımda yalnız sayaç ilerler): kontrol aralığı ve taktik değişikliği arası en kısa süre
// zorluğa göre (KOC_ZORLUK). Kolay koç geç ve az karar verir, profesyonel koç zamanında ve rakibi okuyarak.
import { POZ_SIRASI, pozUzakligi } from '../veri/pozisyonlar.js';
import { yorgunluk } from './kondisyon.js';

/**
 * Koç kalitesi (yalnız karar sıklığı ve eşikler):
 *   aralik: kontrol aralığı (sn) · taktikAralik: iki taktik değişikliği arası en kısa oyun süresi (sn)
 *   esik: bu kondisyonun altındaki oyuncu çıkarılır · donus: dinlenen (ilk beş) oyuncu bu kondisyonda geri girer
 *   okuma: rakibin şut eğilimini ve isabetini okur · mola: seriye ve yorgunluğa mola alır
 *   gecMola: son anlarda yakın maçta mola alır · maksDegisim: bir kontrolde en çok değişiklik
 */
export const KOC_ZORLUK = Object.freeze({
  kolay: Object.freeze({ aralik: 5, taktikAralik: 24, esik: 34, donus: 94, okuma: false, mola: false, gecMola: false, maksDegisim: 1 }),
  normal: Object.freeze({ aralik: 2.5, taktikAralik: 12, esik: 50, donus: 88, okuma: true, mola: true, gecMola: true, maksDegisim: 2 }),
  zor: Object.freeze({ aralik: 2, taktikAralik: 9, esik: 54, donus: 86, okuma: true, mola: true, gecMola: true, maksDegisim: 2 }),
  profesyonel: Object.freeze({ aralik: 1.5, taktikAralik: 7, esik: 58, donus: 84, okuma: true, mola: true, gecMola: true, maksDegisim: 3 }),
});

/** Aynı saha yerinde iki değişiklik arası en kısa oyun süresi (sn): sürekli giriş-çıkış olmaz */
const YER_ARALIK = 12;
/** İki mola arası en kısa oyun süresi (sn) */
const MOLA_ARALIK = 20;

function bosIstatistik() {
  return { fga: 0, fgm: 0, tpa: 0, tpm: 0, ica: 0, icm: 0, sayi: 0, sonIc: false };
}

/** Pozisyon uyumu (pozisyonlar.js ölçeğiyle): ana 1 · komşu 0,8 · iki uzak 0,62 · daha uzak 0,45 */
function uyum(anaPoz, slot) {
  const d = pozUzakligi(anaPoz || POZ_SIRASI[slot], POZ_SIRASI[slot]);
  return d === 0 ? 1 : d === 1 ? 0.8 : d === 2 ? 0.62 : 0.45;
}

export class Koc {
  /** @param {import('./mac.js').Mac} mac @param {0|1} takim */
  constructor(mac, takim) {
    this.mac = mac;
    this.takim = takim;
    this.t = 0;
    this.k = KOC_ZORLUK[mac.zorluk?.[takim]] || KOC_ZORLUK.normal;
    this._kontrol = this.k.aralik;
    this._sonTaktik = 0;
    this._sonMola = -MOLA_ARALIK;
    this._gecMolaAlindi = false;
    this._oneriH = null;
    this._oneriHZ = 0;
    this._oneriS = null;
    this._oneriSZ = 0;
    this._sonDegisim = new Float64Array(5).fill(-YER_ARALIK);
    this._olayI = 0;
    /** Takım başına şut özeti (olaylardan): [takım0, takım1] */
    this.ist = [bosIstatistik(), bosIstatistik()];
    /** Seri: diğer takım sayı atmadan üst üste atılan sayı */
    this.seri = [0, 0];
    /** İlk beş (saha yeri sırasıyla): dinlenince geri girerler */
    this.ilkBes = mac.takimlar[takim].oyuncular.map((o) => o.id);
    this._bilgi = new Map();
    this._secilen = [];
    /** Karar günlüğü (test ve inceleme için; kısa) */
    this.kararlar = [];
  }

  /** Her simülasyon adımında çağrılır; kararlar aralıklıdır (adımda nesne üretilmez) */
  guncelle(dt) {
    this.t += dt;
    if (this.t < this._kontrol) return;
    this._kontrol = this.t + this.k.aralik;
    const m = this.mac;
    if (m.durum === 'bitti' || m.durum === 'hazir') return;
    this._olaylariOku();
    this._saatYonetimi();
    this._degisiklikler();
    this._molaKarari();
    if (m.oyunZamani - this._sonTaktik >= this.k.taktikAralik) this._taktikKarari();
  }

  // ---------------------------------------------------------------- bilgi

  _olaylariOku() {
    const L = this.mac.olaylar;
    for (; this._olayI < L.length; this._olayI++) {
      const o = L[this._olayI];
      const t = o.takim;
      if (t !== 0 && t !== 1) continue;
      const s = this.ist[t];
      if (o.tur === 'sutGirisimi') {
        s.fga++;
        if (o.deger === 3) s.tpa++;
        s.sonIc = o.mesafe < 3.1;
        if (s.sonIc) s.ica++;
      } else if (o.tur === 'basket') {
        s.fgm++;
        s.sayi += o.deger;
        if (o.deger === 3) s.tpm++;
        else if (s.sonIc) s.icm++;
        this.seri[t] += o.deger;
        this.seri[1 - t] = 0;
      }
    }
  }

  /** Oyuncu bilgisi (genel güç ve ana pozisyon); sahadaki oyuncunun verisinden, yedekte kaynaktan (önbellekli) */
  _bilgisi(id) {
    let b = this._bilgi.get(id);
    if (!b) {
      const v = this.mac.oyuncuKaynagi(id);
      b = { genel: v?.genel ?? 70, anaPoz: v?.anaPoz ?? v?.poz ?? null };
      this._bilgi.set(id, b);
    }
    return b;
  }

  /** Oyuncunun o saha yerindeki değeri: genel güç × pozisyon uyumu × yorgunluk payı */
  _deger(id, kond, slot) {
    const b = this._bilgisi(id);
    return b.genel * uyum(b.anaPoz, slot) * (1 - 0.4 * yorgunluk(kond));
  }

  _kalanOran() {
    const m = this.mac;
    if (m.evre === 'uzatma' || m.oyunSaati === null) return 0.05;
    return m.oyunSaati / (m.macSuresi || 90);
  }

  _fark() {
    const s = this.mac.skor;
    return s[this.takim] - s[1 - this.takim];
  }

  _kondOrtalama() {
    let k = 0;
    const L = this.mac.takimlar[this.takim].oyuncular;
    for (const o of L) k += o.kayit ? o.kayit.kond : 100;
    return k / L.length;
  }

  _kaydet(tur, ayrinti) {
    if (this.kararlar.length > 60) this.kararlar.shift();
    this.kararlar.push({ tur, zaman: this.mac.oyunZamani, ...ayrinti });
  }

  // ---------------------------------------------------------------- oyuncu değişikliği

  /**
   * Yorgun oyuncu (kondisyon < eşik) en iyi dinlenmiş yedekle değişir (değer: genel × pozisyon uyumu ×
   * yorgunluk). Dinlenen ilk beş oyuncusu, yerindeki oyuncudan belirgin değerliyse geri girer. Son anlarda
   * yakın maçta yıldızlar sahada tutulur (eşik düşer). Aynı yerde iki değişiklik arası en az 12 sn.
   */
  _degisiklikler() {
    const m = this.mac;
    const t = this.takim;
    const k = this.k;
    const durum = m.kadroDurumu(t);
    if (!durum.yedek.length) return;
    const kalan = this._kalanOran();
    const yakinSon = kalan < 0.15 && Math.abs(this._fark()) <= 6;
    const esik = yakinSon ? k.esik - 14 : k.esik;
    const secilen = this._secilen;
    secilen.length = 0;
    let n = 0;
    const saha = m.takimlar[t].oyuncular;
    for (let slot = 0; slot < saha.length && n < k.maksDegisim; slot++) {
      const o = saha[slot];
      if (!o.kayit) continue;
      if (m.oyunZamani - this._sonDegisim[slot] < YER_ARALIK) continue;
      let bekliyor = false;
      for (const b of durum.bekleyen) if (b.slot === slot) bekliyor = true;
      if (bekliyor) continue;
      const kond = o.kayit.kond;
      const simdiki = this._deger(o.id, kond, slot);
      const yorgun = kond < esik;
      let en = null;
      let enDeger = -Infinity;
      for (const y of durum.yedek) {
        if (secilen.includes(y.id)) continue;
        let beklemede = false;
        for (const b of durum.bekleyen) if (b.giren === y.id) beklemede = true;
        if (beklemede) continue;
        // Giren dinlenmiş olmalı: yorgun çıkanın yerine en az eşik + 22, geri dönüşte "donus"
        const ilk = this.ilkBes.includes(y.id);
        if (yorgun ? y.kond < esik + 22 : !(ilk && y.kond >= k.donus)) continue;
        const d = this._deger(y.id, y.kond, slot);
        if (d > enDeger) {
          enDeger = d;
          en = y;
        }
      }
      if (!en) continue;
      // Yorgunsa yerine çok zayıf biri girmez (çok yorgunsa daha zayıf yedek de olur: dinlenmesi şart);
      // dinlenen ilk beş ancak belirgin değerliyse döner
      const oran = kond < esik - 12 ? 0.62 : 0.8;
      const uygun = yorgun ? enDeger >= simdiki * oran : enDeger > simdiki * 1.07;
      if (!uygun) continue;
      const r = m.degisiklikIste(t, slot, en.id);
      if (r.tamam) {
        secilen.push(en.id);
        this._sonDegisim[slot] = m.oyunZamani;
        n++;
        this._kaydet('degisiklik', { slot, giren: en.id, cikan: o.id, neden: yorgun ? 'yorgun' : 'donus' });
      }
    }
  }

  // ---------------------------------------------------------------- mola

  /**
   * Mola: rakibin serisi (bizim sayımız yokken), sahada üç yorgun oyuncu, son anlarda yakın maç. Hakkı
   * korur: son mola, maçın son dörtte birinden önce yalnız uzun seride kullanılır.
   */
  _molaKarari() {
    const m = this.mac;
    const t = this.takim;
    const k = this.k;
    if (m.molaHakki[t] <= 0 || m.molaBekleyen?.[t] || m.mola) return;
    if (m.oyunZamani - this._sonMola < MOLA_ARALIK) return;
    const kalan = this._kalanOran();
    const fark = this._fark();
    const seriEsik = Math.round(5 + (m.macSuresi || 90) / 150);
    let neden = null;
    if (k.gecMola && !this._gecMolaAlindi && kalan < 0.1 && Math.abs(fark) <= 3) {
      // Son hücum için: top bizdeyken ya da gerideyken
      const sahip = m.top.sahip;
      if ((sahip && sahip.takim === t) || fark < 0) neden = 'son';
    }
    if (!neden && k.mola) {
      const sonHak = m.molaHakki[t] === 1 && kalan > 0.25;
      const seri = this.seri[1 - t];
      if (this.seri[t] === 0 && seri >= seriEsik + (sonHak ? 3 : 0)) neden = 'seri';
      else if (!sonHak) {
        let yorgun = 0;
        for (const o of m.takimlar[t].oyuncular) if (o.kayit && o.kayit.kond < k.esik - 4) yorgun++;
        if (yorgun >= 3) neden = 'yorgunluk';
      }
    }
    if (!neden) return;
    const r = m.molaIste(t);
    if (r.tamam) {
      this._sonMola = m.oyunZamani;
      if (neden === 'son') this._gecMolaAlindi = true;
      // Seri molası seriyi keser (aynı seriye ikinci mola alınmaz)
      if (neden === 'seri') this.seri[1 - t] = 0;
      this._kaydet('mola', { neden, hemen: r.hemen });
    }
  }

  // ---------------------------------------------------------------- taktik

  /** Öndeyken son dörtte birde saat yönetimi (hücum saatini kullan); gerideyken ya da başabaşta kapalı */
  _saatYonetimi() {
    const ai = this.mac.ai;
    if (!ai || !ai.saatYonetimi) return;
    const kalan = this._kalanOran();
    const fark = this._fark();
    const ac = this.k.okuma ? kalan < 0.25 && fark >= 3 : kalan < 0.12 && fark >= 4;
    ai.saatYonetimi[this.takim] = ac;
  }

  _taktikKarari() {
    const m = this.mac;
    const t = this.takim;
    const simdiki = m.taktik[t];
    const kalan = this._kalanOran();
    const fark = this._fark();
    const kond = this._kondOrtalama();
    let hucum = simdiki.hucum;
    let savunma = simdiki.savunma;
    const gec = kalan < 0.25;
    if (gec && fark <= -6) {
      // Çok gerideyken: tempo ve tam saha baskı (top kazanıp hızlı sayı)
      hucum = 'hizli';
      savunma = kond > 35 ? 'baski' : 'adam';
    } else if (gec && fark < 0) {
      hucum = this._sutcuGucu() >= 72 ? 'dis' : 'pickroll';
      savunma = fark <= -3 && kalan < 0.15 && kond > 35 ? 'baski' : this._savunmaOku(simdiki.savunma);
    } else if (gec && fark >= 3) {
      // Öndeyken: dengeli hücum + saat yönetimi; baskı yok (yorgunluk ve arkada boşluk riski)
      hucum = 'dengeli';
      savunma = this._savunmaOku(simdiki.savunma);
      if (savunma === 'baski') savunma = 'adam';
    } else if (this.k.okuma) {
      hucum = this._hucumOku(simdiki.hucum, kond);
      savunma = this._savunmaOku(simdiki.savunma);
      // Acil olmayan değişiklik, aynı öneri en az 5 sn sürerse yapılır (iki taktik arasında gidip gelmez)
      const z = m.oyunZamani;
      if (hucum !== simdiki.hucum) {
        if (this._oneriH !== hucum) {
          this._oneriH = hucum;
          this._oneriHZ = z;
        }
        if (z - this._oneriHZ < 5) hucum = simdiki.hucum;
      } else this._oneriH = null;
      if (savunma !== simdiki.savunma) {
        if (this._oneriS !== savunma) {
          this._oneriS = savunma;
          this._oneriSZ = z;
        }
        if (z - this._oneriSZ < 5) savunma = simdiki.savunma;
      } else this._oneriS = null;
    } else if (!gec) {
      return; // kolay koç maçın ortasında taktik değiştirmez
    }
    // Yorgun takım tempo ve baskıyı sürdüremez (geride kapanış dışında)
    if (kond < 50 && !(gec && fark < 0)) {
      if (hucum === 'hizli') hucum = 'dengeli';
      if (savunma === 'baski') savunma = 'adam';
    }
    if (hucum === simdiki.hucum && savunma === simdiki.savunma) return;
    if (m.taktikSec(t, { hucum, savunma })) {
      this._sonTaktik = m.oyunZamani;
      this._kaydet('taktik', { hucum, savunma });
    }
  }

  /** Sahadaki dört en iyi şutörün ortalama uzak şut becerisi */
  _sutcuGucu() {
    const L = this.mac.takimlar[this.takim].oyuncular;
    let toplam = 0;
    let enKotu = Infinity;
    for (const o of L) {
      toplam += o.nit.uzak;
      if (o.nit.uzak < enKotu) enKotu = o.nit.uzak;
    }
    return (toplam - enKotu) / (L.length - 1);
  }

  /**
   * Hücum taktiği: sahadaki beşin güçleri (şutörler, uzunlar, oyun kurucu + pivot, hız) ve takımın maçtaki
   * isabeti. Mevcut taktik küçük bir pay alır (sık değişmez); hiçbiri belirgin değilse dengeli.
   */
  _hucumOku(simdiki, kond) {
    const m = this.mac;
    const t = this.takim;
    const L = m.takimlar[t].oyuncular;
    const eg = m.egilimler?.[t] || null;
    const s = this.ist[t];
    let uzun = 0;
    let pg = L[0];
    let c = L[L.length - 1];
    let hiz = 0;
    for (const o of L) {
      if (o.poz === 'C' || o.poz === 'PF') uzun = Math.max(uzun, (o.nit.yakin + (o.nit.hRib ?? o.nit.ribaund)) / 2);
      if (o.poz === 'PG') pg = o;
      if (o.poz === 'C') c = o;
      hiz += o.nit.hiz / L.length;
    }
    const puan = {
      dengeli: 3,
      dis: this._sutcuGucu() - 70 + 8 * (eg?.dis ?? 0),
      pota: uzun - 72 + 6 * (eg?.ic ?? 0),
      pickroll: (pg.nit.pas + c.nit.yakin) / 2 - 74,
      hizli: kond > 65 ? hiz - 74 + 8 * (eg?.tempo ?? 0) : -99,
    };
    // Maç içi isabet: tutmayan silah bırakılır
    if (s.tpa >= 6 && s.tpm / s.tpa < 0.28) puan.dis -= 8;
    if (s.tpa >= 6 && s.tpm / s.tpa > 0.42) puan.dis += 4;
    if (s.ica >= 6 && s.icm / s.ica < 0.4) puan.pota -= 8;
    if (s.ica >= 6 && s.icm / s.ica > 0.6) puan.pota += 4;
    puan[simdiki] = (puan[simdiki] ?? 0) + 2;
    let en = 'dengeli';
    for (const a of Object.keys(puan)) if (puan[a] > puan[en]) en = a;
    return en;
  }

  /**
   * Savunma taktiği: rakibin şut eğilimi (üçlük ve içeri payı, isabet) ve içerideki eşleşme. Rakip içeriden
   * isabetliyse boyalı alan korunur, dışarıdan isabetliyse 3-2 ile çizgi baskılanır; rakibin uzunları bizimkilerden
   * belirgin güçlüyse 2-3. Yeterli veri yoksa (ya da kolay koçta) yalnız eşleşmeye bakılır.
   */
  _savunmaOku(simdiki) {
    const m = this.mac;
    const t = this.takim;
    const o = this.ist[1 - t];
    let rakipIc = 0;
    let bizimIc = 0;
    for (const a of m.takimlar[1 - t].oyuncular) if (a.poz === 'C' || a.poz === 'PF') rakipIc = Math.max(rakipIc, a.nit.yakin);
    for (const a of m.takimlar[t].oyuncular) {
      if (a.poz === 'C' || a.poz === 'PF') bizimIc = Math.max(bizimIc, (a.nit.savunma + (a.nit.blok ?? a.nit.savunma)) / 2);
    }
    const eslesme = rakipIc - bizimIc;
    if (this.k.okuma && o.fga >= 6) {
      const ucPay = o.tpa / o.fga;
      const icPay = o.ica / o.fga;
      const ucIsabet = o.tpa ? o.tpm / o.tpa : 0;
      const icIsabet = o.ica ? o.icm / o.ica : 0;
      if (icPay >= 0.42 && icIsabet >= 0.5) return eslesme > 8 ? 'alan23' : 'boyali';
      if (ucPay >= 0.45 && ucIsabet >= 0.36) return 'alan32';
      if (ucIsabet < 0.25 && o.tpa >= 4) return 'boyali';
    }
    if (eslesme > 12) return 'alan23';
    return simdiki === 'baski' ? 'adam' : simdiki;
  }
}
