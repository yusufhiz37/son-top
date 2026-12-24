// Kadro için tek veri kaynağı: kartlar, yetenekler, oyun değerleri,
// anons metinleri ve okunuşlar buradan üretilir.
// Değerler gerçek istatistik değil, kurgusal oyun dengesi değerleridir.

export const POZISYONLAR = [
  { kod: 'PG', ad: 'Oyun kurucu', no: 1 },
  { kod: 'SG', ad: 'Skorer gard', no: 2 },
  { kod: 'SF', ad: 'Kısa forvet', no: 3 },
  { kod: 'PF', ad: 'Uzun forvet', no: 4 },
  { kod: 'C', ad: 'Pivot', no: 5 },
];

// Gövde biçimi kişiye değil pozisyona bağlıdır (boy metre, omuz ve kol katsayısı).
export const GOVDE = {
  PG: { boy: 1.9, omuz: 0.44, kol: 1.0, kalinlik: 0.92, desen: 'v' },
  SG: { boy: 1.97, omuz: 0.46, kol: 1.0, kalinlik: 0.95, desen: 'yanSerit' },
  SF: { boy: 2.03, omuz: 0.5, kol: 1.02, kalinlik: 1.0, desen: 'kusak' },
  PF: { boy: 2.09, omuz: 0.5, kol: 1.07, kalinlik: 0.98, desen: 'omuz' },
  C: { boy: 2.12, omuz: 0.55, kol: 1.04, kalinlik: 1.1, desen: 'bant' },
};

/**
 * Oyuncu repliklerinin türleri: hangi basketten sonra söylenebilecekleri (js/oyun/anlatim.js uygular).
 * Replik yalnızca top fileden geçtikten sonra seçilir; hiçbir tür, olmayan bir hareketi anlatmaz.
 */
export const REPLIK_TURLERI = {
  uc: 'Yalnızca üç sayılık basket',
  iki: 'İki sayılık her basket (hareket adı geçmez)',
  yakin: 'Turnike, smaç ya da 2 metre içinden iki sayı',
  smac: 'Yalnızca smaç',
  genel: 'Değer ve hareket söylemeyen her basket',
};

/** Replik ek koşulları */
export const REPLIK_KOSULLARI = {
  onceki: 'Oyuncunun bu maçta daha önce basketi var ("yine" diyen cümleler)',
  kritik: 'Son 30 saniyede fark 5 ya da daha az, Son 8 Saniye ya da uzatma',
  cevap: 'Bir önceki basketi rakip attı',
};

/**
 * Maç anlatımı. Anahtar: mac-<durum>-<sıra>. Öncelik: 5 sonuç, 4 son saniye, 3 kritik, 2 basket, 1 genel.
 * Düşük öncelikli cümle yüksek olanı kesmez; sıraya da girmez (söylenemiyorsa atılır).
 */
export const MAC_ANONSLARI = {
  basla: { oncelik: 1, metinler: ['Ve mücadele başlıyor!', 'Hakem düdüğü çaldı, maç başladı!'] },
  son8Basla: { oncelik: 3, metinler: ['Bu hücum her şeyi değiştirebilir!', 'Kritik hücum başladı!'] },
  ilkBasket: { oncelik: 1, metinler: ['Skor tabelası açıldı!', 'İlk sayı geldi!'] },
  oneGectikBiz: { oncelik: 1, metinler: ['Ve öne geçtiniz!', 'Liderlik artık sizde!'] },
  oneGectiRakip: { oncelik: 1, metinler: ['Rakip öne geçti!', 'Liderlik rakibe geçti!'] },
  esitlik: { oncelik: 1, metinler: ['Skora yeniden denge geldi!', 'Skor yeniden eşit!'] },
  son30: { oncelik: 3, metinler: ['Son otuz saniyeye giriyoruz!', 'Son otuz saniye, heyecan dorukta!'] },
  son10: { oncelik: 3, metinler: ['Son on saniyeye giriyoruz!', 'On saniye kaldı!'] },
  sonHucum: { oncelik: 3, metinler: ['Son hücum, nefesler tutuldu!', 'Her şey bu hücuma bağlı!'] },
  sonSutHavada: { oncelik: 3, metinler: ['Top havada!', 'Son şut havada!'] },
  kritikBlok: { oncelik: 3, metinler: ['Muhteşem bir blok!', 'Pota kapandı! Müthiş blok!'] },
  blok: { oncelik: 1, metinler: ['Blok!', 'Şut havada kaldı!'] },
  hucumRibaundu: { oncelik: 3, metinler: ['Hücum ribaundu, hâlâ şans var!', 'Ribaund geldi, hücum sürüyor!'] },
  uzatma: { oncelik: 5, metinler: ['Maç uzatmaya gidiyor!', 'Uzatma! İlk sayıyı atan kazanır!'] },
  galibiyet: { oncelik: 5, metinler: ['Maç bitti, galibiyet sizin!', 'Ve kazanan siz oldunuz!'] },
  galibiyetSon: { oncelik: 5, metinler: ['İnanılmaz bir son!', 'Son saniyede gelen zafer!'] },
  maglubiyet: { oncelik: 5, metinler: ['Maç bitti, bu kez rakip kazandı.', 'Rakip son sözü söyledi.'] },
  hucumSuresi: { oncelik: 1, metinler: ['Hücum süresi doldu!'] },
  // PROMPT-09 heyecan sistemi: kısa, enerjik, ad geçmeyen cümleler (her oyuncu için kullanılabilir).
  // Heyecanlı: üçlük, smaç, blok, top çalma, hızlı hücum
  ucluk: { oncelik: 2, metinler: ['Üçlük! İçeride!', 'Çizginin gerisinden, üç sayı!', 'Uzaktan bıraktı, içeride!'] },
  smac: { oncelik: 2, metinler: ['Smaç! Pota sallandı!', 'Ve smaç!', 'Yukarıdan bastı!'] },
  blokHeyecan: { oncelik: 2, metinler: ['Blok! Geri gönderdi!', 'Reddedildi! Ne blok ama!'] },
  calma: { oncelik: 2, metinler: ['Top çalındı!', 'Araya girdi, top onda!'] },
  hizliHucum: { oncelik: 2, metinler: ['Hızlı hücum, sayı geldi!', 'Kontra atak, basket!'] },
  // Kritik: son 30 saniye, eşitlik, öne geçiren basket, uzatma
  kritikEsitlik: { oncelik: 3, metinler: ['Eşitlik! Her şey yeniden başlıyor!', 'Skor eşit, nefesler tutuldu!'] },
  kritikOneBiz: { oncelik: 3, metinler: ['Ve öne geçtiniz! Kritik an!', 'Skor el değiştirdi, öndesiniz!'] },
  kritikOneRakip: { oncelik: 3, metinler: ['Rakip öne geçti! Zaman daralıyor!', 'Liderlik rakipte, süre azalıyor!'] },
  // Kazandıran: son saniye basketi, maçı bitiren uzatma sayısı
  kazandiran: { oncelik: 4, metinler: ['Kazandıran sayı! İnanılmaz!', 'Süre bitti ve sayı geçerli!'] },
  kazandiranRakip: { oncelik: 4, metinler: ['Son saniyede rakip vurdu!', 'Rakipten son saniye basketi!'] },
};

/**
 * PROMPT-09 heyecan seviyeleri (anlatım ve ses paketi): 1 normal, 2 heyecanlı, 3 kritik, 4 kazandıran.
 * Aynı öncelik içinde sıra: smaç/blok > üçlük/çalma/hızlı hücum > normal basket (anlatim.js ALT_SIRA).
 */
export const HEYECAN_SEVIYELERI = { 1: 'normal', 2: 'heyecanlı', 3: 'kritik', 4: 'kazandıran' };

/** Bütün maç anlatımı anahtarları ve metinleri */
export function macAnonsListesi() {
  const liste = [];
  for (const [durum, { oncelik, metinler }] of Object.entries(MAC_ANONSLARI)) {
    metinler.forEach((metin, i) => liste.push({ anahtar: `mac-${durum}-${i + 1}`, durum, oncelik, metin }));
  }
  return liste;
}

// Özel anons koşullarının açıklamaları (kadro ekranında ve README'de görünür).
export const OZEL_KOSUL_ACIKLAMA = {
  uzakUcluk: 'Uzak üçlük (8,2 m ve ötesi)',
  panyaliTurnike: 'Panyalı turnike',
  koseUclugu: 'Köşe üçlüğü',
  sureSonu: 'Sürenin son 2 saniyesinde isabet',
  smac: 'Smaç',
  geriAdimUcluk: 'Geri çekilerek üçlük',
  ikinciSans: 'Hücum ribaundu sonrası sayı',
  ortaMesafe: 'Orta mesafeli şut',
  donusluBitiris: 'Pota altında dönüşlü bitiriş',
  yakinIsabet: 'Yakın mesafeli isabet',
};

export const OYUNCULAR = [
  {
    id: 'curry', poz: 'PG', secenek: 0,
    ad: 'Stephen Curry', kisa: 'Curry', ilgi: 'Stephen Curry’nin',
    okunus: [['Stephen Curry', 'Stifın Köri'], ['Curry', 'Köri']],
    yetenek: {
      ad: 'Uzak şut', yalin: 'uzak şut', belirtme: 'uzak şutu', ozel: 'uzakSut',
      avantaj: '6,5 metre ötesinde mesafe kaynaklı isabet kaybı yarıya iner.',
    },
    nitelik: { hiz: 86, uzak: 97, orta: 88, yakin: 74, atletizm: 55, pas: 80, savunma: 58, erisim: 42, ribaund: 38, top: 90 },
    anons: {
      ozel: { kosul: 'uzakUcluk', metin: 'Curry! O mesafeden de üç!' },
      replikler: [
        { tur: 'uc', metin: 'Curry’den müthiş bir üçlük!' },
        { tur: 'uc', metin: 'Curry uzaklardan gönderiyor!' },
        { tur: 'uc', kosul: 'onceki', metin: 'Yine Curry, yine üç sayı!' },
        { tur: 'uc', metin: 'Curry bıraktı, file konuştu! Üç sayı!' },
        { tur: 'iki', metin: 'Curry boşluğu buldu, iki sayı yazdı!' },
        { tur: 'yakin', metin: 'Curry içeri sızdı, kolay bitirdi!' },
        { tur: 'genel', metin: 'Stephen Curry’den basket!' },
      ],
    },
  },
  {
    id: 'ball', poz: 'PG', secenek: 1,
    ad: 'LaMelo Ball', kisa: 'Ball', ilgi: 'LaMelo Ball’un',
    okunus: [['LaMelo Ball', 'La Melo Bol'], ['LaMelo', 'La Melo'], ['Ball', 'Bol']],
    yetenek: {
      ad: 'Hızlı ve isabetli pas', yalin: 'hızlı pas', belirtme: 'hızlı pası', ozel: 'hizliPas',
      avantaj: 'Pasları yüzde 20 daha hızlı gider, kesilme ihtimali yüzde 40 azalır.',
    },
    nitelik: { hiz: 91, uzak: 78, orta: 74, yakin: 81, atletizm: 74, pas: 95, savunma: 60, erisim: 55, ribaund: 55, top: 88 },
    anons: {
      ozel: { kosul: 'panyaliTurnike', metin: 'LaMelo uçtu, top camdan süzüldü!' },
      replikler: [
        { tur: 'genel', metin: 'LaMelo Ball boşluğu değerlendirdi!' },
        { tur: 'genel', metin: 'LaMelo sahneye çıkıyor!' },
        { tur: 'yakin', metin: 'Ball’dan harika bir bitiriş!' },
        { tur: 'uc', metin: 'LaMelo Ball çizginin gerisinden, üç sayı!' },
        { tur: 'iki', metin: 'LaMelo iki sayıyı tabelaya yazdırdı!' },
        { tur: 'smac', metin: 'LaMelo havalandı, smaç!' },
      ],
    },
  },
  {
    id: 'tatum', poz: 'SG', secenek: 0,
    ad: 'Jayson Tatum', kisa: 'Tatum', ilgi: 'Jayson Tatum’un',
    okunus: [['Jayson Tatum', 'Ceysın Teytım'], ['Tatum', 'Teytım']],
    yetenek: {
      ad: 'Dengeli kanat şutu', yalin: 'kanat şutu', belirtme: 'kanat şutunu', ozel: 'kanatSutu',
      avantaj: 'Kanat ve köşeden attığı şutlarda yüzde 12 daha isabetli.',
    },
    nitelik: { hiz: 80, uzak: 86, orta: 86, yakin: 80, atletizm: 72, pas: 70, savunma: 74, erisim: 66, ribaund: 62, top: 78 },
    anons: {
      ozel: { kosul: 'koseUclugu', metin: 'Tatum köşede… Üçü yazın!' },
      replikler: [
        { tur: 'genel', kosul: 'onceki', metin: 'Tatum durdurulamıyor!' },
        { tur: 'genel', kosul: 'kritik', metin: 'Tatum’dan kritik basket!' },
        { tur: 'genel', metin: 'Jayson Tatum hata yapmıyor!' },
        { tur: 'uc', metin: 'Tatum çizginin dışından, üç sayı!' },
        { tur: 'iki', metin: 'Tatum dengesini bozmadı, iki sayı!' },
        { tur: 'yakin', metin: 'Tatum potaya kadar gitti, iki sayı!' },
      ],
    },
  },
  {
    id: 'doncic', poz: 'SG', secenek: 1,
    ad: 'Luka Dončić', kisa: 'Dončić', ilgi: 'Luka Dončić’in',
    okunus: [['Luka Dončić', 'Luka Donçiç'], ['Dončić', 'Donçiç']],
    yetenek: {
      ad: 'Durarak şut ve oyun kurma', yalin: 'durarak şut', belirtme: 'durarak şutu', ozel: 'durarakSut',
      avantaj: 'Dururken attığı şutlarda yüzde 15 daha isabetli, pas kalitesi yüksek.',
    },
    nitelik: { hiz: 72, uzak: 85, orta: 87, yakin: 82, atletizm: 58, pas: 92, savunma: 58, erisim: 60, ribaund: 66, top: 92 },
    anons: {
      ozel: { kosul: 'sureSonu', metin: 'Dončić bekledi, bıraktı, bitirdi!' },
      replikler: [
        { tur: 'genel', metin: 'Luka’dan müthiş bir basket!' },
        { tur: 'yakin', metin: 'Dončić savunmayı geçti!' },
        { tur: 'genel', kosul: 'onceki', metin: 'Luka yine çözümü buldu!' },
        { tur: 'uc', metin: 'Luka Dončić acele etmedi, üç sayı!' },
        { tur: 'uc', metin: 'Luka çizginin gerisinden affetmedi!' },
        { tur: 'iki', metin: 'Dončić tempoyu düşürdü, iki sayıyı aldı!' },
      ],
    },
  },
  {
    id: 'lebron', poz: 'SF', secenek: 0,
    ad: 'LeBron James', kisa: 'LeBron', ilgi: 'LeBron James’in',
    okunus: [['LeBron James', 'Lebron Ceyms'], ['LeBron', 'Lebron'], ['James', 'Ceyms']],
    yetenek: {
      ad: 'Potaya güçlü giriş', yalin: 'güçlü giriş', belirtme: 'güçlü girişi', ozel: 'gucluGiris',
      avantaj: 'Potaya girişte savunma baskısının yarısını hisseder, smaç alanı daha geniş.',
    },
    nitelik: { hiz: 84, uzak: 76, orta: 78, yakin: 92, atletizm: 93, pas: 86, savunma: 72, erisim: 70, ribaund: 70, top: 84 },
    anons: {
      ozel: { kosul: 'smac', metin: 'LeBron yükseldi! Çember sallanıyor!' },
      replikler: [
        { tur: 'yakin', metin: 'LeBron potaya gidiyor!' },
        { tur: 'yakin', metin: 'James’ten güçlü bir bitiriş!' },
        { tur: 'smac', metin: 'LeBron’dan müthiş bir smaç!' },
        { tur: 'uc', metin: 'LeBron James üçlükte de affetmedi!' },
        { tur: 'iki', metin: 'LeBron iki sayıyı yazdırdı!' },
        { tur: 'genel', kosul: 'kritik', metin: 'LeBron sorumluluğu aldı!' },
      ],
    },
  },
  {
    id: 'harden', poz: 'SF', secenek: 1,
    ad: 'James Harden', kisa: 'Harden', ilgi: 'James Harden’ın',
    okunus: [['James Harden', 'Ceyms Hardın'], ['Harden', 'Hardın']],
    yetenek: {
      ad: 'Geri çekilip şut', yalin: 'geri adım şutu', belirtme: 'geri adım şutunu', ozel: 'geriCekilme',
      avantaj: 'Potadan uzaklaşırken attığı şutta hareket cezası almaz, yüzde 12 isabet kazanır.',
    },
    nitelik: { hiz: 76, uzak: 88, orta: 80, yakin: 78, atletizm: 60, pas: 86, savunma: 56, erisim: 56, ribaund: 52, top: 90 },
    anons: {
      ozel: { kosul: 'geriAdimUcluk', metin: 'Harden bir adım geri, üç sayı ileri!' },
      replikler: [
        { tur: 'genel', metin: 'Harden boşluğu buldu!' },
        { tur: 'uc', metin: 'Harden’dan harika bir üçlük!' },
        { tur: 'genel', metin: 'James Harden savunmayı şaşırttı!' },
        { tur: 'uc', metin: 'James Harden’dan soğukkanlı bir üçlük!' },
        { tur: 'iki', metin: 'Harden ritmi buldu, iki sayı!' },
        { tur: 'yakin', metin: 'Harden potaya kadar süzüldü!' },
      ],
    },
  },
  {
    id: 'wembanyama', poz: 'PF', secenek: 0,
    ad: 'Victor Wembanyama', kisa: 'Wembanyama', ilgi: 'Victor Wembanyama’nın',
    okunus: [['Victor Wembanyama', 'Viktor Vembanyama'], ['Wembanyama', 'Vembanyama'], ['Victor', 'Viktor']],
    yetenek: {
      ad: 'Blok ve erişim', yalin: 'blok ve erişim', belirtme: 'bloğu ve erişimi', ozel: 'blokErisim',
      avantaj: 'Şut bozma ve blok menzili yüzde 35 daha geniş.',
    },
    nitelik: { hiz: 74, uzak: 72, orta: 74, yakin: 86, atletizm: 84, pas: 60, savunma: 92, erisim: 98, ribaund: 86, top: 62 },
    anons: {
      ozel: { kosul: 'ikinciSans', metin: 'Wembanyama! İkinci şansı kaçırmadı!' },
      replikler: [
        { tur: 'yakin', metin: 'Wembanyama pota altında!' },
        { tur: 'yakin', metin: 'Victor’dan müthiş bir bitiriş!' },
        { tur: 'genel', metin: 'Wembanyama yükseliyor!' },
        { tur: 'uc', metin: 'Wembanyama dışarıdan da tehlikeli, üç sayı!' },
        { tur: 'iki', metin: 'Wembanyama uzandı, iki sayıyı koydu!' },
        { tur: 'smac', metin: 'Wembanyama yukarıdan bastırdı!' },
      ],
    },
  },
  {
    id: 'durant', poz: 'PF', secenek: 1,
    ad: 'Kevin Durant', kisa: 'Durant', ilgi: 'Kevin Durant’ın',
    okunus: [['Kevin Durant', 'Kevin Dürant'], ['Durant', 'Dürant']],
    yetenek: {
      ad: 'Orta mesafe', yalin: 'orta mesafe', belirtme: 'orta mesafeyi', ozel: 'ortaMesafe',
      avantaj: '3,5 ile 6,75 metre arasındaki şutlarda yüzde 20 daha isabetli.',
    },
    nitelik: { hiz: 76, uzak: 86, orta: 96, yakin: 84, atletizm: 70, pas: 70, savunma: 72, erisim: 84, ribaund: 68, top: 76 },
    anons: {
      ozel: { kosul: 'ortaMesafe', metin: 'Durant! Orta mesafeden tertemiz!' },
      replikler: [
        { tur: 'genel', kosul: 'onceki', metin: 'Durant yine hata yapmıyor!' },
        { tur: 'uc', metin: 'Kevin Durant uzaklardan!' },
        { tur: 'genel', kosul: 'kritik', metin: 'Durant’tan kritik bir basket!' },
        { tur: 'uc', kosul: 'cevap', metin: 'Kevin Durant’tan üç sayılık cevap!' },
        { tur: 'iki', metin: 'Durant iki sayıyı ekledi!' },
        { tur: 'yakin', metin: 'Durant potaya yürüdü, iki sayı!' },
      ],
    },
  },
  {
    id: 'sengun', poz: 'C', secenek: 0, dil: 'tr',
    ad: 'Alperen Şengün', kisa: 'Şengün', ilgi: 'Alperen Şengün’ün',
    okunus: [],
    yetenek: {
      ad: 'Sırtı dönük bitiriş', yalin: 'sırtı dönük bitiriş', belirtme: 'sırtı dönük bitirişi', ozel: 'sirtiDonuk',
      avantaj: 'Potaya sırtı dönükken dönüp attığı yakın şutlarda yüzde 25 daha isabetli.',
    },
    nitelik: { hiz: 66, uzak: 60, orta: 74, yakin: 93, atletizm: 66, pas: 84, savunma: 68, erisim: 76, ribaund: 82, top: 72 },
    anons: {
      ozel: { kosul: 'donusluBitiris', metin: 'Alperen döndü, iki sayıyı buldu!' },
      replikler: [
        { tur: 'genel', metin: 'Alperen Şengün!' },
        { tur: 'genel', metin: 'Alperen’den müthiş bir basket!' },
        { tur: 'yakin', metin: 'İşte Alperen, pota altında!' },
        { tur: 'uc', metin: 'Alperen Şengün üçlükle sürpriz yaptı!' },
        { tur: 'yakin', metin: 'Alperen pota altında affetmedi, iki sayı!' },
        { tur: 'iki', metin: 'Şengün’den iki sayı!' },
        { tur: 'smac', metin: 'Alperen çemberi sarstı!' },
      ],
    },
  },
  {
    id: 'jokic', poz: 'C', secenek: 1,
    ad: 'Nikola Jokić', kisa: 'Jokić', ilgi: 'Nikola Jokić’in',
    okunus: [['Nikola Jokić', 'Nikola Yokiç'], ['Jokić', 'Yokiç']],
    yetenek: {
      ad: 'Ribaund ve asist', yalin: 'ribaund ve asist', belirtme: 'ribaundu ve asisti', ozel: 'ribaundAsist',
      avantaj: 'Ribaundda uzanma alanı 30 cm geniş, pasları yüzde 40 daha zor kesilir.',
    },
    nitelik: { hiz: 60, uzak: 74, orta: 82, yakin: 88, atletizm: 52, pas: 96, savunma: 64, erisim: 74, ribaund: 95, top: 76 },
    anons: {
      ozel: { kosul: 'yakinIsabet', metin: 'Jokić’ten yumuşacık bir dokunuş!' },
      replikler: [
        { tur: 'genel', kosul: 'onceki', metin: 'Jokić yine doğru yerde!' },
        { tur: 'yakin', metin: 'Nikola’dan harika bir bitiriş!' },
        { tur: 'genel', metin: 'Jokić savunmayı çözdü!' },
        { tur: 'uc', metin: 'Nikola Jokić’ten üç sayı!' },
        { tur: 'uc', metin: 'Jokić dışarıdan da atıyor!' },
        { tur: 'iki', metin: 'Jokić sakin, iki sayı!' },
      ],
    },
  },
];

const OYUNCU_HARITASI = new Map(OYUNCULAR.map((o) => [o.id, o]));
/**
 * PROMPT-07: takım kadrolarındaki oyuncular (js/oyun/kadroYonetimi.js kaydeder). Arayüz, HUD, sonuç ekranı
 * ve spiker aynı oyuncuyu buradan bulur. Bu kayıtlar Beşini Seç'in on oyuncusunu değiştirmez.
 */
const EK_OYUNCULAR = new Map();

export function oyuncuBul(id) {
  return OYUNCU_HARITASI.get(id) || EK_OYUNCULAR.get(id) || null;
}

/** Ek oyuncu kayıtlarını (takım kadroları) arama tablosuna ekler */
export function oyuncuKaydet(liste) {
  for (const o of liste) {
    if (OYUNCU_HARITASI.has(o.id)) throw new Error(`Oyuncu kimliği Beşini Seç kadrosuyla çakışıyor: ${o.id}`);
    EK_OYUNCULAR.set(o.id, o);
  }
}

/** Pozisyondaki iki aday: [birinci seçenek, ikinci seçenek] */
export function pozisyonAdaylari(poz) {
  return OYUNCULAR.filter((o) => o.poz === poz).sort((a, b) => a.secenek - b.secenek);
}

export function pozisyonBilgisi(poz) {
  return POZISYONLAR.find((p) => p.kod === poz) || null;
}

/** Son 8 Saniye'nin hazır beşi: Curry, Tatum, LeBron James, Durant, Şengün */
export const HAZIR_SECIM = { PG: 0, SG: 0, SF: 0, PF: 1, C: 0 };

/** Ekran metnini okunuşa çevirir (ör. "Curry" → "Köri"). */
export function okunusaCevir(metin, oyuncu) {
  let sonuc = metin;
  for (const [yazilis, okunus] of oyuncu.okunus) {
    sonuc = sonuc.split(yazilis).join(okunus);
  }
  return sonuc;
}

/**
 * Özel isimler arayüz metninden ayrı işlenir: büyük harfe çevirmede Türkçe i → İ kuralı yalnızca
 * Türkçe isimlere uygulanır (Şengün → ŞENGÜN), diğerleri kendi yazımıyla kalır (Jokić → JOKIĆ).
 * Ekranda büyük harfle gösterilen isim öğelerine lang="isimDili(o)" verilir.
 */
export function isimDili(oyuncu) {
  return oyuncu?.dil || 'en';
}

export function isimBuyuk(oyuncu, metin = oyuncu.ad) {
  return metin.toLocaleUpperCase(isimDili(oyuncu) === 'tr' ? 'tr-TR' : 'en-US');
}

/** Kartlarda gösterilen yedi özellik (veri modelindeki değerler; yenileri üretilmez) */
export const KART_NITELIKLERI = [
  ['uzak', 'Uzak şut'],
  ['orta', 'Orta mesafe'],
  ['yakin', 'Yakın'],
  ['pas', 'Pas'],
  ['hiz', 'Hız'],
  ['savunma', 'Savunma'],
  ['ribaund', 'Ribaund'],
];

/**
 * Genel güç: kartlardaki yedi özelliğin pozisyona göre ağırlıklı ortalaması, en yakın tam sayıya
 * yuvarlanır. Her satırın ağırlıkları toplamı 1'dir. Yalnızca kartta gösterilir; maçı etkilemez.
 *   GÜÇ = yuvarla( Σ ağırlık[poz][özellik] × özellik )
 */
export const GUC_AGIRLIKLARI = {
  PG: { uzak: 0.2, orta: 0.1, yakin: 0.1, pas: 0.25, hiz: 0.2, savunma: 0.1, ribaund: 0.05 },
  SG: { uzak: 0.25, orta: 0.2, yakin: 0.1, pas: 0.1, hiz: 0.15, savunma: 0.12, ribaund: 0.08 },
  SF: { uzak: 0.15, orta: 0.15, yakin: 0.2, pas: 0.12, hiz: 0.13, savunma: 0.15, ribaund: 0.1 },
  PF: { uzak: 0.1, orta: 0.2, yakin: 0.2, pas: 0.08, hiz: 0.1, savunma: 0.17, ribaund: 0.15 },
  C: { uzak: 0.05, orta: 0.1, yakin: 0.25, pas: 0.12, hiz: 0.06, savunma: 0.2, ribaund: 0.22 },
};

export function genelGuc(oyuncu) {
  const a = GUC_AGIRLIKLARI[oyuncu.poz];
  let t = 0;
  for (const [k, w] of Object.entries(a)) t += w * oyuncu.nitelik[k];
  return Math.round(t);
}

function buyukBaslat(metin) {
  return metin.charAt(0).toLocaleUpperCase('tr-TR') + metin.slice(1);
}

/** "Uzak şutu alırsan hızlı pas rakibe kalır." */
export function takasCumlesi(secilen, diger) {
  return `${buyukBaslat(secilen.yetenek.belirtme)} alırsan ${diger.yetenek.yalin} rakibe kalır.`;
}

/**
 * Oyuncunun bütün replikleri: özel replik ve türlü replikler, kayıt anahtarlarıyla.
 * Anahtar: <id>-ozel ya da <id>-<tür>-<sıra> (spiker paketlerindeki paket.json anahtarlarıyla aynı).
 */
export function oyuncuReplikleri(oyuncu) {
  // PROMPT-07: kendi kaydı olmayan oyuncunun repliği yoktur (spiker genel maç anonsuna düşer). Takım
  // kadrosundaki bir oyuncu, Beşini Seç'teki aynı kişiyse `sesKimligi` ile o kişinin kayıtlarını kullanır;
  // anahtarlar kayıtların kimliğiyle kurulur (yanlış oyuncunun kaydı çalınmaz).
  if (!oyuncu.anons) return [];
  const on = oyuncu.sesKimligi || oyuncu.id;
  const liste = [{ anahtar: `${on}-ozel`, tur: 'ozel', kosul: oyuncu.anons.ozel.kosul, metin: oyuncu.anons.ozel.metin }];
  const sayac = {};
  for (const r of oyuncu.anons.replikler) {
    sayac[r.tur] = (sayac[r.tur] || 0) + 1;
    liste.push({ anahtar: `${on}-${r.tur}-${sayac[r.tur]}`, tur: r.tur, kosul: r.kosul || null, metin: r.metin });
  }
  return liste;
}

/**
 * PROMPT-07: kaydı olmayan oyuncunun basketinde söylenen genel cümleler (oyuncu adı geçmez).
 * PROMPT-09: bu cümleler de seslendirme listesindedir (spikerMetinleri.js); kaydı olan paket onları çalar,
 * olmayan paket altyazıyla verir.
 */
export const GENEL_BASKET_ANONSLARI = {
  2: ['İki sayı geldi!', 'Basket!', 'Potayı buldu, iki sayı!'],
  3: ['Üç sayı!', 'Çizginin gerisinden, üç sayı!'],
};

/** Ses kaydı eşleme anahtarları (spiker paketlerindeki paket.json anahtarlarıyla aynı) */
export function anonsAnahtarlari(oyuncu) {
  return oyuncuReplikleri(oyuncu).map((r) => r.anahtar);
}
