// Grafik kalite seviyeleri ve otomatik (adaptif) kalite denetleyicisi.
// Three.js ve DOM kullanmaz: Node'da test edilir. Değerler PROMPT-03 ölçümlerine göre seçildi
// (Intel UHD, 1366×768): MSAA ~13 ms, oyuncu üçgenleri ~10 ms, seyirci ~6 ms, gölge ~6 ms,
// ortam haritası ~4 ms. Ayrıntı: README ve notlar/prompt-03.

export const SEVIYELER = ['dusuk', 'orta', 'yuksek', 'ultra'];

/**
 * Her seviyenin ayarları.
 * cozunurluk: sahnenin çizildiği ara görüntünün CSS pikseline oranı (arayüz HTML olduğu için etkilenmez)
 * pikselTavan: devicePixelRatio üst sınırı
 * msaa: ara görüntünün örnek sayısı (0 = kapalı); fxaa: çıkış geçişinde ucuz kenar yumuşatma
 * golge: gölge haritası kenarı (0 = dinamik gölge kapalı, temas lekesi açık)
 * yansima: 'tam' (bütün PBR malzemeler), 'zemin' (yalnız parke), 'yok'
 * seyirciDoluluk: dolu koltuk oranı; seyirciYakinLod: bu uzaklığa kadar ayrıntılı seyirci (m)
 * seyirciHz: uzak seyirci animasyon saatinin güncelleme sıklığı
 * oyuncuDetay: maçta yakın sporcu geometrisinin ayrıntı oranı (1 = menü/portre kalitesi)
 * oyuncuUzakDetay / oyuncuLodUzaklik: uzak sporcu ayrıntısı ve geçiş uzaklığı (m)
 * efekt: 'tam' | 'azaltilmis' (fener huzmesi ve uzak ışık sayısı)
 * isik: 'tam' (projektör + kenar + birleşik dolgu) | 'temel' (projektör + kenar)
 */
export const KALITE = Object.freeze({
  dusuk: Object.freeze({
    cozunurluk: 0.75, pikselTavan: 1, msaa: 0, fxaa: true, golge: 0, yansima: 'yok',
    seyirciDoluluk: 0.6, seyirciYakinLod: 0, seyirciHz: 15,
    oyuncuDetay: 0.45, oyuncuUzakDetay: 0.35, oyuncuLodUzaklik: 14, efekt: 'azaltilmis', isik: 'temel',
  }),
  orta: Object.freeze({
    cozunurluk: 0.9, pikselTavan: 1.25, msaa: 0, fxaa: true, golge: 1024, yansima: 'zemin',
    seyirciDoluluk: 0.75, seyirciYakinLod: 13, seyirciHz: 30,
    oyuncuDetay: 0.55, oyuncuUzakDetay: 0.4, oyuncuLodUzaklik: 16, efekt: 'tam', isik: 'tam',
  }),
  yuksek: Object.freeze({
    cozunurluk: 1, pikselTavan: 1.5, msaa: 0, fxaa: true, golge: 2048, yansima: 'tam',
    seyirciDoluluk: 0.86, seyirciYakinLod: 18, seyirciHz: 30,
    oyuncuDetay: 0.7, oyuncuUzakDetay: 0.5, oyuncuLodUzaklik: 18, efekt: 'tam', isik: 'tam',
  }),
  ultra: Object.freeze({
    cozunurluk: 1, pikselTavan: 2, msaa: 4, fxaa: false, golge: 4096, yansima: 'tam',
    seyirciDoluluk: 1, seyirciYakinLod: 60, seyirciHz: 60,
    oyuncuDetay: 1, oyuncuUzakDetay: 1, oyuncuLodUzaklik: 99, efekt: 'tam', isik: 'tam',
  }),
});

/**
 * Otomatik modda başlangıç seviyesi: GPU adı, dokunmatik ekran, çekirdek ve bellek.
 * Tümleşik ve mobil GPU'lar ortadan başlar; yazılım çizici düşükten.
 * @param {{ gpu?: string, kaba?: boolean, cekirdek?: number, bellek?: number }} c
 */
export function baslangicSeviyesi({ gpu = '', kaba = false, cekirdek = 4, bellek = 4 } = {}) {
  const g = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) return 'dusuk';
  const mobilGpu = /mali|adreno|powervr|apple gpu|videocore/.test(g);
  if (kaba && (cekirdek <= 4 || bellek <= 3)) return 'dusuk';
  if (mobilGpu || kaba) return 'orta';
  const tumlesik = /intel|uhd|iris|hd graphics|vega \d+ graphics|radeon\(tm\) graphics/.test(g);
  if (tumlesik || cekirdek <= 4 || bellek <= 4) return 'orta';
  return 'yuksek';
}

/**
 * Adaptif kalite: gerçek kare sürelerini pencere pencere ölçer.
 * - Düşürme: pencere medyanı dusEsigi'nden (ms) uzunsa (30 kare/sn altı) ya da en yavaş %10 kuyrukEsigi'ni\n *   aşıyorsa (sık takılma) bir seviye iner. Dikey eşitlemede kareler 16,7 / 33,3 / 50 ms'ye oturduğu için\n *   sabit 30 kare/sn (medyan 33,3 ms) düşürme sebebi değildir: hedef kararlı 30+ kare/sn.
 * - Yükseltme: art arda yukselPencere boyunca p90 yukselEsigi'nden kısaysa bir seviye çıkar.
 * - Her değişiklikten sonra bekleme süresi boyunca karar verilmez.
 * - Yükseltmeden kısa süre sonra yine düşürülürse o seviyeye uzun süre yeniden çıkılmaz (gidip gelme yok).
 * - (PROMPT-07) Geri alma: başlangıç seviyesinin ÜSTÜNE yükseltmeyle çıkılmışsa ve art arda geriPencere boyunca p90
 *   geriEsigi'ni aşıyorsa (karelerin %10'undan fazlası dikey eşitlemeyi kaçırıyor: 16,7 / 33,3 ms gidip gelme,
 *   ~52 kare/sn ve sarsıntı), seviye geri alınır ve bu oturumda (sayfa yenilenene dek) yeniden denenmez; cihaz oturum
 *   içinde hızlanmaz, her denemede bir maç sarsıntılı geçerdi. Bu yumuşak düşüştür (`sonNeden = 'geri al'`):
 *   motor maç içinde bunu maç sonuna erteleyebilir. Başlangıç seviyesinde bu kural yoktur (kararlı 30+ ilkesi sürer).
 * Süreler saniye, kare süreleri milisaniyedir.
 */
export class AdaptifKalite {
  constructor({
    seviye = 'orta', enAlt = 'dusuk', enUst = 'ultra', pencere = 3,
    dusEsigi = 34, kuyrukEsigi = 50, yukselEsigi = 17.5, yukselPencere = 4, bekleme = 6, yasakSuresi = 90,
    geriEsigi = 20, geriPencere = 3, geriYasak = Infinity,
  } = {}) {
    this.seviye = seviye;
    this.baslangic = SEVIYELER.indexOf(seviye);
    this.enAlt = SEVIYELER.indexOf(enAlt);
    this.enUst = SEVIYELER.indexOf(enUst);
    Object.assign(this, { pencere, dusEsigi, kuyrukEsigi, yukselEsigi, yukselPencere, bekleme, yasakSuresi, geriEsigi, geriPencere, geriYasak });
    this.kotuPencere = 0;
    this.sonNeden = null;
    this.zaman = 0;
    this.sonDegisim = -Infinity;
    this.sonYukselis = -Infinity;
    this.yasak = new Map(); // seviye → bu zamana kadar yükseltme yok
    this.kareler = [];
    this.pencereT = 0;
    this.iyiPencere = 0;
    this.gecmis = [];
  }

  /**
   * Bir kare süresi ekler. Seviye değişirse yeni seviyeyi, değişmezse null döndürür.
   * @param {number} dtSn Kare süresi (saniye)
   */
  kare(dtSn) {
    if (!(dtSn > 0) || dtSn > 0.5) return null; // sekme arka plandaydı ya da donma: ölçüme katma
    this.zaman += dtSn;
    this.kareler.push(dtSn * 1000);
    this.pencereT += dtSn;
    if (this.pencereT < this.pencere) return null;
    const l = this.kareler.sort((a, b) => a - b);
    const medyan = l[Math.floor(l.length / 2)];
    const p90 = l[Math.min(l.length - 1, Math.floor(l.length * 0.9))];
    this.kareler = [];
    this.pencereT = 0;
    if (this.zaman - this.sonDegisim < this.bekleme) return null;
    const i = SEVIYELER.indexOf(this.seviye);
    if ((medyan > this.dusEsigi || p90 > this.kuyrukEsigi) && i > this.enAlt) {
      this.iyiPencere = 0;
      // Yükselişten hemen sonra düşüş: üst seviye bu cihazda kaldırılamıyor, bir süre deneme
      if (this.zaman - this.sonYukselis < this.bekleme * 3) this.yasak.set(this.seviye, this.zaman + this.yasakSuresi);
      return this._degis(i - 1, 'düşür', medyan > this.dusEsigi ? medyan : p90);
    }
    if (i > this.baslangic && i > this.enAlt && p90 > this.geriEsigi) {
      this.iyiPencere = 0;
      this.kotuPencere++;
      if (this.kotuPencere >= this.geriPencere) {
        this.kotuPencere = 0;
        this.yasak.set(this.seviye, this.zaman + this.geriYasak);
        return this._degis(i - 1, 'geri al', p90);
      }
      return null;
    }
    this.kotuPencere = 0;
    if (p90 < this.yukselEsigi && i < this.enUst) {
      this.iyiPencere++;
      const hedef = SEVIYELER[i + 1];
      if (this.iyiPencere >= this.yukselPencere && !((this.yasak.get(hedef) ?? -1) > this.zaman)) {
        this.iyiPencere = 0;
        this.sonYukselis = this.zaman;
        return this._degis(i + 1, 'yükselt', p90);
      }
    } else {
      this.iyiPencere = 0;
    }
    return null;
  }

  _degis(i, neden, ms) {
    this.seviye = SEVIYELER[i];
    this.sonDegisim = this.zaman;
    this.sonNeden = neden;
    this.kotuPencere = 0;
    this.gecmis.push({ zaman: +this.zaman.toFixed(1), seviye: this.seviye, neden, ms: +ms.toFixed(1) });
    return this.seviye;
  }
}
