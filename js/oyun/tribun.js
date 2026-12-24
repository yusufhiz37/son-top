// Dinamik tribün: maç durumundan seyirci gerilimini ve olaylara verilecek tepkiyi hesaplar. Saf mantık.
// Seyirci ev sahibidir: senin takımının (takım 0) sayısına coşkuyla, rakibin sayısına hayal kırıklığıyla
// tepki verir. Ses motoru bu kararları uygular (js/ses/sesMotoru.js).

/** Tribün durumları (PROMPT-04 §5, PROMPT-09 §6: şut, ıska, galibiyet ve yenilgi ayrıldı) */
export const TRIBUN_DURUMLARI = [
  'oncesi',          // maç öncesi uğultu
  'normalHucum',     // normal hücum
  'tehlikeliHucum',  // potaya yaklaşan tehlikeli hücum
  'sut',             // top havada: seyirci nefesini tutar
  'iska',            // kaçan şut (bizimki iç çekiş, rakibinki kısa alkış)
  'basket2',         // iki sayılık basket
  'basket3',         // üç sayılık basket
  'smac',            // smaç
  'blok',            // blok
  'son10',           // son saniyeler
  'kazandiran',      // son saniye / maçı kazandıran basket
  'galibiyet',       // maç sonu, kazandık
  'maglubiyet',      // maç sonu, kaybettik
];

/** Sıradan ıska tepkileri arasında en az bu kadar oyun saniyesi (tribün her ıskaya bağırmaz) */
const ISKA_ARALIK = 6;

const sinirla = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Tribun {
  constructor() {
    this.sifirla();
  }

  sifirla() {
    this.durum = 'oncesi';
    this.gerilim = 0.15;     // 0..1, uğultu katmanlarının hedef düzeyi
    this.tepkiSonu = 0;      // tepki durumunun bitiş zamanı (oyun zamanı)
    this.son8Baslangic = null;
    this.bitti = false;
    this.sonIska = -1e9;
  }

  /**
   * Her kare: sürekli gerilim (nesne üretmez). Tepki durumundayken tepki süresince durum korunur.
   * @returns {number} hedef gerilim 0..1
   */
  guncelle(mac) {
    if (this.bitti) return this.gerilim;
    const z = mac.zaman;
    const tepkide = z < this.tepkiSonu;
    let g;
    let durum;
    if (mac.durum === 'hazir') {
      durum = 'oncesi';
      g = mac.mod === 'son8' ? 0.22 : 0.15;
    } else {
      const top = mac.top;
      const sahip = top.sahip;
      // Hücum tehlikesi: top sende ve potaya 7,5 m'den yakın
      let tehlike = false;
      if (sahip) {
        const pota = mac.pota(sahip.takim);
        tehlike = Math.hypot(sahip.x - pota.x, sahip.z - pota.z) < 7.5;
      }
      const bizimHucum = mac.hucumTakimi === 0;
      durum = tehlike ? 'tehlikeliHucum' : 'normalHucum';
      g = bizimHucum ? (tehlike ? 0.55 : 0.36) : (tehlike ? 0.42 : 0.3);
      // Son saniyeler: Son 8'de son 5 saniye boyunca yükselir; tam maçta son 10 saniye ve yakın skor
      const t = mac.oyunSaati;
      if (mac.mod === 'son8' && t !== null) {
        g = 0.34 + 0.5 * sinirla((5 - t) / 5, 0, 1);
        if (t <= 5) durum = 'son10';
      } else if (t !== null && t <= 10 && mac.evre === 'normal') {
        const [a, b] = mac.skor;
        if (Math.abs(a - b) <= 6) {
          g = Math.max(g, 0.6 + 0.25 * (1 - t / 10));
          durum = 'son10';
        }
      } else if (mac.evre === 'uzatma') {
        g = Math.max(g, 0.62);
      }
      // Top elden çıkınca seyirci bir an nefesini tutar
      if (top.durum === 'sut' && top.sut && !top.sut.cozuldu) {
        g *= 0.72;
        if (durum !== 'son10') durum = 'sut';
      }
    }
    if (!tepkide) this.durum = durum;
    this.gerilim = g;
    return g;
  }

  /**
   * Olay tepkisi: çalınacak katmanlar (ses grubu, kazanç 0..1, gecikme s).
   * @returns {{ durum: string, katmanlar: {ses: string, kazanc: number, gecikme: number}[], sure: number } | null}
   */
  olay(o, mac) {
    const z = mac.zaman;
    let sonuc = null;
    switch (o.tur) {
      case 'basket': {
        const biz = o.takim === 0;
        const s = o.sut || {};
        const kazandiran = mac.mod === 'son8' || mac.evre === 'uzatma' || !!s.sonSut;
        if (biz) {
          if (kazandiran && (mac.mod !== 'son8' || o.deger === 3 || mac.evre === 'uzatma')) {
            sonuc = { durum: 'kazandiran', sure: 6, katmanlar: [
              { ses: 'buyukTezahurat', kazanc: 1, gecikme: 0.05 },
              { ses: 'tezahurat', kazanc: 0.75, gecikme: 0.2 },
            ] };
          } else if (s.tur === 'smac') {
            sonuc = { durum: 'smac', sure: 3.5, katmanlar: [
              { ses: 'tezahurat', kazanc: 0.95, gecikme: 0.04 },
              { ses: 'ooh', kazanc: 0.45, gecikme: 0 },
            ] };
          } else if (o.deger === 3) {
            sonuc = { durum: 'basket3', sure: 3.5, katmanlar: [{ ses: 'tezahurat', kazanc: 0.9, gecikme: 0.08 }] };
          } else {
            sonuc = { durum: 'basket2', sure: 2.5, katmanlar: [{ ses: 'tezahurat', kazanc: kazandiran ? 0.85 : 0.5, gecikme: 0.12 }] };
          }
        } else {
          // Rakibin sayısı: ev sahibi seyirci iç çeker; kritik anda daha belirgin
          const kritik = kazandiran || (mac.oyunSaati !== null && mac.oyunSaati <= 30);
          sonuc = { durum: o.deger === 3 ? 'basket3' : 'basket2', sure: 2, katmanlar: [
            { ses: 'hayal', kazanc: kritik ? 0.7 : 0.38, gecikme: 0.15 },
          ] };
        }
        break;
      }
      case 'blok':
        sonuc = { durum: 'blok', sure: 2.5, katmanlar: o.takim === 0
          ? [{ ses: 'ooh', kazanc: 0.8, gecikme: 0.05 }, { ses: 'tezahurat', kazanc: 0.35, gecikme: 0.45 }]
          : [{ ses: 'ooh', kazanc: 0.5, gecikme: 0.05 }] };
        break;
      case 'iska': {
        if (o.bloklandi) break; // blok tepkisi zaten çaldı
        const kritikIska = mac.mod === 'son8' || (mac.oyunSaati !== null && mac.oyunSaati <= 20) || mac.evre === 'uzatma';
        if (o.takim === 0 && kritikIska) {
          // Kritik anda senin kaçırdığın şut: hayal kırıklığı (oyun bitmediyse hafif)
          sonuc = { durum: 'iska', sure: 1.5, katmanlar: [{ ses: 'hayal', kazanc: mac.durum === 'bitti' ? 0.85 : 0.45, gecikme: 0.1 }] };
          this.sonIska = z;
        } else if (z - this.sonIska >= ISKA_ARALIK) {
          // Sıradan ıska: bizimki çembere değdiyse kısa “ooh”, rakibinki savunma alkışı. Seyrek ve alçak.
          if (o.takim === 0 && o.cemberDegdi) sonuc = { durum: 'iska', sure: 1.2, katmanlar: [{ ses: 'ooh', kazanc: 0.3, gecikme: 0.05 }] };
          else if (o.takim === 1) sonuc = { durum: 'iska', sure: 1.4, katmanlar: [{ ses: 'tezahurat', kazanc: 0.26, gecikme: 0.15 }] };
          if (sonuc) this.sonIska = z;
        }
        break;
      }
      case 'ribaund':
        if (o.takim === 0 && o.cesit === 'hucum' && mac.mod === 'son8') {
          sonuc = { durum: this.durum, sure: 1.2, katmanlar: [{ ses: 'ooh', kazanc: 0.35, gecikme: 0 }] };
        }
        break;
      case 'macSonu': {
        this.bitti = true;
        const kazandik = o.kazanan === 0;
        this.gerilim = kazandik ? 0.55 : 0.12;
        // Kazandıran basketin coşkusu zaten çalıyorsa ikinci büyük tezahürat eklenmez
        const coskuSuruyor = this.durum === 'kazandiran' && z < this.tepkiSonu;
        sonuc = { durum: kazandik ? 'galibiyet' : 'maglubiyet', sure: 8, katmanlar: kazandik
          ? (coskuSuruyor ? [] : [{ ses: 'buyukTezahurat', kazanc: 0.85, gecikme: 0.3 }])
          : [{ ses: 'hayal', kazanc: 0.8, gecikme: 0.2 }] };
        break;
      }
      default: return null;
    }
    if (!sonuc) return null;
    this.durum = sonuc.durum;
    this.tepkiSonu = z + sonuc.sure;
    return sonuc;
  }
}
