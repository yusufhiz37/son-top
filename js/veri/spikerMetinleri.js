// Spiker kayıt bilgisi (PROMPT-04-R1): her cümlenin dosya adı, telaffuz metni, oyun olayı, duygu seviyesi ve
// önerilen anlatım tarzı. Cümle metinlerinin tek kaynağı kadro.js'dir; bu dosya yalnızca seslendirme için
// betimleme ekler. Yeni bir spiker ses paketi (sesler/spiker/<paket>/) bu listeye göre kaydedilir ve
// araclar/spiker-paketi.mjs ile tanıtılır. Saf veri ve mantık: DOM ve Web Audio kullanmaz, Node'da test edilir.
import { OYUNCULAR, oyuncuReplikleri, macAnonsListesi, okunusaCevir, OZEL_KOSUL_ACIKLAMA, GENEL_BASKET_ANONSLARI } from './kadro.js';

/** Duygu seviyeleri: kaydın taşıması gereken coşku */
export const DUYGU_SEVIYELERI = {
  1: 'Sakin maç anlatımı',
  2: 'Normal basket',
  3: 'Heyecanlı basket',
  4: 'Kritik basket',
  5: 'Son saniye galibiyeti',
};

/** Seviyeye göre varsayılan anlatım tarzı (seslendiren kişi ya da TTS ayarı için) */
export const DUYGU_TARZI = {
  1: 'Sakin, net, orta tempo. Bilgi veren yayın sesi; bağırma yok, cümle sonu düz.',
  2: 'Canlı ama ölçülü. Oyuncu adını hafifçe vurgula, cümle sonunda kısa bir yükseliş.',
  3: 'Heyecanlı, yükselen ton, tempo hızlı. Oyuncunun adını ve cümledeki hareketi vurgula.',
  4: 'Gergin ve hızlı, nefes duyulabilir. Ses yüksek ama kontrollü; cümle sonu yukarıda kalsın.',
  5: 'Doruk coşku: tam sesle, ilk sözcükte patlama, son heceyi uzat. Bağırış doğal, cızırtısız.',
};

/** Dosya ve paket adlarında izin verilen uzantılar (tarayıcıların çoğu MP3 ve M4A/AAC çalar; OGG Safari 17+) */
export const SPIKER_UZANTILARI = ['mp3', 'm4a', 'ogg', 'wav'];

/** Anahtardan dosya adı: büyük harf tireye döner, hepsi küçük harf (ör. mac-son8Basla-1 → mac-son8-basla-1.mp3) */
export function spikerDosyaAdi(anahtar, uzanti = 'mp3') {
  return `${anahtar.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}.${uzanti}`;
}

const TUR_OLAY = {
  uc: 'üç sayılık basket attığında',
  iki: 'iki sayılık basket attığında (hareket adı geçmez)',
  yakin: 'turnike, smaç ya da 2 metre içinden iki sayı attığında',
  smac: 'smaç yaptığında',
  genel: 'herhangi bir basket attığında (değer ve hareket söylenmez)',
};
const KOSUL_OLAY = {
  onceki: 'yalnızca bu maçta daha önce basketi varsa (“yine”)',
  kritik: 'yalnızca kritik anda: son 30 sn ve fark 5 ya da az, Son 8 Saniye, uzatma',
  cevap: 'yalnızca bir önceki basketi rakip attıysa',
};
const TUR_DUYGU = { uc: 3, smac: 3, yakin: 2, iki: 2, genel: 2 };
const TUR_TARZ = {
  uc: 'Uzaktan gelen sayının şaşkınlığı; “üç” sözcüğünü vurgula.',
  smac: 'Fiziksel güç: kısa ve sert patlama.',
  yakin: 'Akıcı bitirişi anlatan rahat bir yükseliş.',
  iki: 'Temiz ve kısa; aceleye getirmeden.',
  genel: 'Oyuncunun adını öne çıkaran sıcak bir ton.',
};

/**
 * Maç anlatımı olayları: js/oyun/anlatim.js içindeki tetikleyicilerle aynı.
 * oncelik kadro.js MAC_ANONSLARI'ndan gelir; burada yalnız olay, duygu ve tarz vardır.
 */
export const MAC_OLAYLARI = {
  basla: { olay: 'Tam maç başladığında (ilk hareket)', duygu: 1, tarz: 'Davetkâr açılış, enerjik ama sakin.' },
  son8Basla: { olay: 'Son 8 Saniye görevinde ilk hareketle', duygu: 4, tarz: 'Gerilimi kur: alçak başla, sonda yüksel.' },
  ilkBasket: { olay: 'Tam maçın ilk basketinde (basket cümlesi yerine, arada bir)', duygu: 2, tarz: 'Hafif ve canlı.' },
  oneGectikBiz: { olay: 'Senin takımın öne geçtiği basketten sonra (arada bir)', duygu: 3, tarz: 'Sevinçli, sana dönük.' },
  oneGectiRakip: { olay: 'Rakip öne geçtiğinde (arada bir)', duygu: 2, tarz: 'Endişeli, ciddi; coşku yok.' },
  esitlik: { olay: 'Basketle skor eşitlendiğinde (arada bir)', duygu: 2, tarz: 'Dengeyi anlatan, ilgi çeken ton.' },
  son30: { olay: 'Tam maçta saat 30 saniyeye indiğinde', duygu: 4, tarz: 'Uyarıcı, hızlanan tempo.' },
  son10: { olay: 'Tam maçta saat 10 saniyeye indiğinde', duygu: 4, tarz: 'Kısa, nefesli, acil.' },
  sonHucum: { olay: 'Tam maçın son hücumu başladığında (fark 3 ya da az)', duygu: 4, tarz: 'Nefes tutulmuş gerilim; fısıltıdan yükselen.' },
  sonSutHavada: { olay: 'Süre biterken son şut havadayken', duygu: 4, tarz: 'Askıda kalan cümle; sonu yukarıda, sonucu bilmeden.' },
  kritikBlok: { olay: 'Kritik anda blok yapıldığında', duygu: 4, tarz: 'Sert patlama, şaşkınlık.' },
  blok: { olay: 'Sıradan anda blok yapıldığında (arada bir)', duygu: 2, tarz: 'Kısa, sert tek vuruş.' },
  hucumRibaundu: { olay: 'Son anlarda senin takımın hücum ribaundu aldığında', duygu: 4, tarz: 'Umut veren, hızlı.' },
  uzatma: { olay: 'Maç uzatmaya gittiğinde (basket cümlesinden sonra)', duygu: 4, tarz: 'Dramatik duyuru; “uzatma” sözcüğünü uzat.' },
  galibiyet: { olay: 'Maç kazanıldığında (son an değilse)', duygu: 3, tarz: 'Kutlayan, sıcak kapanış.' },
  galibiyetSon: { olay: 'Maç son saniyede, son şutla ya da Son 8 üçlüğüyle kazanıldığında', duygu: 5, tarz: 'En yüksek coşku; çığlık atar gibi, uzun final.' },
  maglubiyet: { olay: 'Maç kaybedildiğinde', duygu: 1, tarz: 'Alçalan ton, saygılı hayal kırıklığı; bağırma yok.' },
  hucumSuresi: { olay: 'Hücum süresi dolduğunda', duygu: 1, tarz: 'Bilgi veren, kısa.' },
  // PROMPT-09 heyecan sistemi (ad geçmez; kaydı olmayan oyuncular dahil herkes için)
  ucluk: { olay: 'Üç sayılık basket (oyuncunun kendi üçlük cümlesi yoksa ya da arada bir)', duygu: 3, tarz: 'İlk sözcükte patlama, “üç” vurgulu.' },
  smac: { olay: 'Smaç (oyuncunun kendi smaç cümlesi yoksa ya da arada bir)', duygu: 3, tarz: 'Kısa ve sert, fiziksel güç.' },
  blokHeyecan: { olay: 'Sıradan anda blok', duygu: 3, tarz: 'Sert tek vuruş, şaşkınlık.' },
  calma: { olay: 'Top çalındığında (araya girme ya da elden alma)', duygu: 3, tarz: 'Ani, hızlı; fırsatı anlatan.' },
  hizliHucum: { olay: 'Top kazanıldıktan hemen sonra gelen hızlı hücum basketi', duygu: 3, tarz: 'Akan tempo, yükselen ton.' },
  kritikEsitlik: { olay: 'Son 30 saniyede ya da uzatmada skoru eşitleyen basket', duygu: 4, tarz: 'Gergin, yüksek; nefes duyulur.' },
  kritikOneBiz: { olay: 'Son 30 saniyede senin takımını öne geçiren basket', duygu: 4, tarz: 'Coşkulu ve acil.' },
  kritikOneRakip: { olay: 'Son 30 saniyede rakibi öne geçiren basket', duygu: 4, tarz: 'Endişeli ama hızlı; gerilim.' },
  kazandiran: { olay: 'Senin takımının son saniye basketi ya da uzatmayı bitiren sayısı', duygu: 5, tarz: 'Doruk coşku, uzun son hece.' },
  kazandiranRakip: { olay: 'Rakibin son saniye basketi', duygu: 4, tarz: 'Şaşkın, yüksek; coşku değil yıkım.' },
};

/** Ad geçmeyen genel basket cümleleri (kadro.js GENEL_BASKET_ANONSLARI): anahtar genel-<değer>-<sıra> */
const GENEL_OLAY = {
  2: { olay: 'Kaydı olmayan oyuncunun iki sayılık basketi', duygu: 2, tarz: 'Canlı ve kısa.' },
  3: { olay: 'Kaydı olmayan oyuncunun üç sayılık basketi', duygu: 3, tarz: 'Uzaktan gelen sayının şaşkınlığı.' },
};

function oyuncuSatiri(o, r) {
  let olay; let duygu; let tarz;
  if (r.tur === 'ozel') {
    olay = `İmza anı: ${OZEL_KOSUL_ACIKLAMA[r.kosul] || r.kosul} (${o.ad} attığında, koşul sağlanırsa öncelikli)`;
    duygu = r.kosul === 'sureSonu' ? 4 : 3;
    tarz = 'Oyuncunun imza cümlesi: en karakterli okuma, adı uzat.';
  } else {
    olay = `${o.ad} ${TUR_OLAY[r.tur]}`;
    if (r.kosul) olay += `; ${KOSUL_OLAY[r.kosul]}`;
    duygu = r.kosul === 'kritik' ? 4 : TUR_DUYGU[r.tur];
    tarz = TUR_TARZ[r.tur];
  }
  return {
    anahtar: r.anahtar,
    dosya: spikerDosyaAdi(r.anahtar),
    oyuncu: o.ad,
    oyuncuId: o.id,
    metin: r.metin,
    telaffuz: okunusaCevir(r.metin, o),
    olay,
    tur: r.tur,
    kosul: r.kosul || null,
    duygu,
    duyguAdi: DUYGU_SEVIYELERI[duygu],
    tarz: `${DUYGU_TARZI[duygu]} ${tarz}`,
  };
}

/** Bütün spiker cümleleri (oyuncu sırasıyla, ardından maç anlatımı) */
export function spikerKayitListesi() {
  const liste = [];
  for (const o of OYUNCULAR) for (const r of oyuncuReplikleri(o)) liste.push(oyuncuSatiri(o, r));
  for (const m of macAnonsListesi()) {
    const b = MAC_OLAYLARI[m.durum];
    liste.push({
      anahtar: m.anahtar,
      dosya: spikerDosyaAdi(m.anahtar),
      oyuncu: null,
      oyuncuId: null,
      metin: m.metin,
      telaffuz: m.metin,
      olay: b.olay,
      tur: `mac:${m.durum}`,
      kosul: null,
      oncelik: m.oncelik,
      duygu: b.duygu,
      duyguAdi: DUYGU_SEVIYELERI[b.duygu],
      tarz: `${DUYGU_TARZI[b.duygu]} ${b.tarz}`,
    });
  }
  for (const [deger, metinler] of Object.entries(GENEL_BASKET_ANONSLARI)) {
    const b = GENEL_OLAY[deger];
    metinler.forEach((metin, i) => {
      const anahtar = `genel-${deger}-${i + 1}`;
      liste.push({
        anahtar,
        dosya: spikerDosyaAdi(anahtar),
        oyuncu: null,
        oyuncuId: null,
        metin,
        telaffuz: metin,
        olay: b.olay,
        tur: 'genel',
        kosul: null,
        duygu: b.duygu,
        duyguAdi: DUYGU_SEVIYELERI[b.duygu],
        tarz: `${DUYGU_TARZI[b.duygu]} ${b.tarz}`,
      });
    });
  }
  return liste;
}

/** Anahtar → kayıt bilgisi */
let _harita = null;
export function spikerKaydi(anahtar) {
  if (!_harita) _harita = new Map(spikerKayitListesi().map((k) => [k.anahtar, k]));
  return _harita.get(anahtar) || null;
}

/**
 * Anlatım önceliğinden istenen duygu: bir paket aynı cümlenin farklı duygu seviyesinde birden çok çekimini
 * içeriyorsa, o anki duruma en yakın çekim seçilir. Öncelik: 5 sonuç, 4 son saniye, 3 kritik, 2 basket, 1 genel.
 */
export function istenenDuygu(anahtar, oncelik) {
  const k = spikerKaydi(anahtar);
  if (!k) return 2;
  if (k.oyuncuId === null) return k.duygu; // maç anlatımı: duygu cümleye bağlıdır (mağlubiyet hep sakin)
  if (oncelik >= 4) return 5;
  if (oncelik === 3) return Math.max(k.duygu, 4);
  return k.duygu;
}
