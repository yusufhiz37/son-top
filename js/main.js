// SON TOP • 5’e 5 — uygulama denetleyicisi.
// Ekranlar, ayarlar, ses, kadro ve TEK oyun döngüsü burada yönetilir.
// Simülasyon 1/120 s sabit adımla ilerler; kare süresi 0,25 s ile sınırlanır.
import { ayarlariYukle, ayarlariKaydet, depolamaVarMi, hareketAzaltilsinMi, SES_KATEGORILERI, sesAyarlariniSifirla } from './ayarlar.js';
import { SesMotoru } from './ses/sesMotoru.js';
import { Spiker } from './ses/spiker.js';
import { KadroEkrani } from './arayuz/kadroEkrani.js';
import { Hud, saatYaz } from './arayuz/hud.js';
import { sonucGoster } from './arayuz/sonucEkrani.js';
import { Girdi } from './kontrol/girdi.js';
import { onizlemeAnonsu } from './oyun/anonsSecici.js';
import { Anlatim } from './oyun/anlatim.js';
import { Tribun } from './oyun/tribun.js';
import { GicirtiAlgilayici } from './oyun/gicirti.js';
import { bosSecim, secimdenDurum, takimlar, tarafDegistir } from './oyun/kadroSecim.js';
import { HAZIR_SECIM, oyuncuBul, isimDili, anonsAnahtarlari, macAnonsListesi, GENEL_BASKET_ANONSLARI } from './veri/kadro.js';
import { Mac, ADIM } from './oyun/mac.js';
import { sabitAdimla, kareSuresi } from './oyun/dongu.js';
// PROMPT-07: Hızlı Maç akışı (takım, rakip, forma, kadro, ayarlar, sunum) ve takım kadroları.
// Kadro verisi (js/veri/oyuncular.js) yalnız Hızlı Maç ya da Takımlar açılınca dinamik yüklenir.
import { HizliMacAkisi } from './arayuz/hizliMac/akis.js';
import { macSunumuGoster } from './arayuz/hizliMac/sunum.js';
import { kadroVerisiniYukle, TakimKadrosu, macKadrosu, macSonucunuIsle } from './oyun/kadroYonetimi.js';
import { hucumSuresi } from './oyun/macAyarlari.js';
import { takimBul, takimKisaltmasi } from './veri/takimlar.js';
// PROMPT-08: maç içi menü (duraklat, değişiklik, taktik, istatistik, mola)
import { MacMenusu } from './arayuz/macMenusu.js';
import { VARSAYILAN_TAKTIK, taktikGecerli, hucumTaktigi, savunmaTaktigi } from './arayuz/taktikler.js';

const $ = (s) => document.querySelector(s);
const PARAM = new URLSearchParams(location.search);
// PROMPT-10: geliştirme kancaları (?test=1, ?kart=1, ?debug=players) yalnız yerel sunucuda açılır.
// Yayındaki sürümde (ör. GitHub Pages) bu adresler sıradan oyunu açar; normal kullanıcı test araçlarına ulaşamaz.
const YEREL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const TEST = YEREL && PARAM.get('test') === '1';
const KART = YEREL && PARAM.get('kart') === '1';
// Geliştirme ekranı: ?debug=players (sporcu modeli ve animasyon incelemesi)
const INCELEME = YEREL && PARAM.get('debug') === 'players';
let inceleme = null;

const uyg = {
  ekran: 'giris',
  ayarlar: ayarlariYukle(),
  kadro: bosSecim(),
  motor: null,
  motorYukleniyor: null,
  motorHatasi: null,
  webgl: webglVarMi(),
  yuklemeDenemesi: 0,
};

// Etkin maç durumu
const oyun = {
  mac: null,
  mod: null,
  benim: null,
  rakip: null,
  kadroDurumu: null,
  birikim: 0,
  duraklatildi: false,
  bitisSayac: 0,
  sonucAcildi: false,
  tohum: null,
  kornaZamani: -1,
  sonBasketSut: null,
  sonBasketZaman: -1e9,
  /** Mac kurucusuna eklenen Hızlı Maç parametreleri (rövanş ve "yeniden başlat" aynısını kullanır) */
  ek: null,
  /** Hızlı Maç: { secim, benim: TakimKadrosu, rakip: TakimKadrosu } */
  hizli: null,
  /** Karşılaşma sunumu oynarken simülasyon ilerlemez */
  sunum: false,
};

// Tek ses motoru (tek AudioContext) bütün oturum boyunca kullanılır; maç başına yenisi açılmaz.
const ses = new SesMotoru(uyg.ayarlar);
const spiker = new Spiker(ses, { altyazi: altyaziGoster });
const anlatim = new Anlatim();
const tribun = new Tribun();
const gicirti = new GicirtiAlgilayici();
// Kare döngüsünde yeni işlev üretilmesin diye gıcırtı geri çağrısı bir kez tanımlanır
const gicirtiCal = (o, guc) => ses.gicirt(guc, o.x);
const hud = new Hud();

// --- Yardımcılar -----------------------------------------------------------

function webglVarMi() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function hareketAzalt() {
  return hareketAzaltilsinMi(uyg.ayarlar);
}

let altyaziZamanlayici = 0;
function altyaziGoster(metin, oyuncu, sure = 2.5, rakip = false) {
  const kutu = $('#altyazi');
  $('#altyazi-isim').textContent = oyuncu ? oyuncu.ad : 'Spiker';
  $('#altyazi-isim').lang = oyuncu ? isimDili(oyuncu) : 'tr';
  $('#altyazi-metin').textContent = metin;
  kutu.classList.toggle('rakip', !!rakip);
  kutu.hidden = false;
  clearTimeout(altyaziZamanlayici);
  altyaziZamanlayici = setTimeout(() => (kutu.hidden = true), Math.max(1800, sure * 1000));
}

function ayarlariUygula() {
  ses.ayarlariUygula(uyg.ayarlar);
  spiker.ayarlariUygula(uyg.ayarlar);
  document.body.classList.toggle('hareket-azalt', hareketAzalt());
  const sesDugme = $('#dugme-ses');
  sesDugme.setAttribute('aria-pressed', String(uyg.ayarlar.sessiz));
  sesDugme.setAttribute('aria-label', uyg.ayarlar.sessiz ? 'Sesi aç' : 'Sesi kapat');
  sesDugme.querySelector('.ikon-etiket').textContent = uyg.ayarlar.sessiz ? 'Sessiz' : 'Ses';
  uyg.motor?.ayarlariUygula?.(uyg.ayarlar, hareketAzalt());
  dokunmatikUygula();
}

function ayarDegistir(degisiklik) {
  Object.assign(uyg.ayarlar, degisiklik);
  ayarlariKaydet(uyg.ayarlar);
  ayarlariUygula();
}

// --- Ekranlar --------------------------------------------------------------

function ekranGoster(ad) {
  for (const e of ['giris', 'kadro', 'hizli', 'oyun', 'sonuc']) {
    const el = $(`#ekran-${e}`);
    if (el) el.hidden = e !== ad;
  }
  if (ad !== 'hizli') hizliAkis?.kapat?.();
  for (const c of [...document.body.classList]) if (c.startsWith('ekran-')) document.body.classList.remove(c);
  document.body.classList.add(`ekran-${ad}`);
  uyg.ekran = ad;
  uyg.motor?.ekranDegisti?.(ad);
  if (ad !== 'oyun') window.scrollTo({ top: 0 });
  if (ad !== 'oyun') girdi.temizle();
  // Menü müziği yalnızca ana menüde ve kadro ekranında; maç başlarken yumuşakça susar
  if (ad === 'giris' || ad === 'kadro' || ad === 'hizli') ses.muzikBaslat();
  else ses.muzikDurdur(ad === 'oyun' ? 1.2 : 0.8);
}

// --- 3B motor yükleme ------------------------------------------------------

function yuklemeDurumu(metin) {
  $('#yukleme-durumu').textContent = metin;
}

function sahneHatasiGoster(metin, yenidenDenenebilir) {
  $('#sahne-hata').hidden = false;
  $('#sahne-hata-metin').textContent = metin;
  $('#sahne-yeniden').hidden = !yenidenDenenebilir;
  yuklemeDurumu('');
}

async function motoruYukle() {
  if (uyg.motor) return uyg.motor;
  if (uyg.motorYukleniyor) return uyg.motorYukleniyor;
  if (!uyg.webgl) {
    uyg.motorHatasi = 'webgl';
    sahneHatasiGoster('Bu tarayıcıda WebGL kapalı ya da desteklenmiyor. 3B maç için WebGL destekleyen güncel bir tarayıcı gerekir (Chrome, Edge, Firefox, Safari). Kadro ekranı ve anons önizlemesi yine kullanılabilir.', false);
    return null;
  }
  $('#sahne-hata').hidden = true;
  yuklemeDurumu('3B sahne hazırlanıyor…');
  uyg.motorYukleniyor = (async () => {
    try {
      const ek = uyg.yuklemeDenemesi > 0 ? `?yeniden=${uyg.yuklemeDenemesi}` : '';
      const mod = await import(`./grafik/motor.js${ek}`);
      const motor = new mod.Motor($('#sahne'), { ayarlar: uyg.ayarlar, hareketAzalt: hareketAzalt() });
      await motor.hazirla();
      motor.kayipDinleyici = () => {
        duraklat();
        sahneHatasiGoster('Grafik bağlamı kaybedildi (çok fazla sekme ya da sürücü sorunu). Tarayıcı bağlamı geri verirse sahne kendiliğinden yeniden kurulur; olmazsa sayfayı yenile.', false);
      };
      // Bağlam geri geldi: sahne yeniden kuruldu, oyun duraklatılmış hâlde kaldığı yerden sürer
      motor.geriDinleyici = () => {
        $('#sahne-hata').hidden = true;
      };
      uyg.motor = motor;
      uyg.motorHatasi = null;
      motor.ekranDegisti(uyg.ekran);
      if (KART) motor.kartModunuAc();
      kadroEkrani.portreleriYenile();
      yuklemeDurumu('');
      document.body.classList.add('sahne-hazir');
      return motor;
    } catch (e) {
      console.warn('3B sahne yüklenemedi:', e);
      uyg.motorHatasi = 'yukleme';
      sahneHatasiGoster('3B sahne yüklenemedi. Bağlantını kontrol edip yeniden dene. Kadro ekranı ve anons önizlemesi çalışmaya devam ediyor.', true);
      return null;
    } finally {
      uyg.motorYukleniyor = null;
    }
  })();
  return uyg.motorYukleniyor;
}

// --- Kadro ekranı ----------------------------------------------------------

const kadroEkrani = new KadroEkrani($('#ekran-kadro'), {
  durumAl: () => uyg.kadro,
  durumAyarla: (d) => (uyg.kadro = d),
  ses,
  dinle: async (id) => {
    ses.baslat();
    const r = await spiker.onizle(onizlemeAnonsu(id));
    // Kayıt yoksa ya da ses kapalıysa kullanıcıya doğru bilgi verilir (cümle altyazıda kalır)
    const not = {
      kayitYok: 'Bu cümlenin ses kaydı yok; yalnızca yazıyla gösteriliyor.',
      sesKapali: 'Ses ya da spiker düzeyi kapalı; cümle yalnızca yazıyla gösteriliyor.',
      yuklenemedi: 'Ses kaydı yüklenemedi; cümle yalnızca yazıyla gösteriliyor.',
    }[r.durum];
    if (not) {
      altyaziGoster(`${r.metin} — ${not}`, oyuncuBul(id), 4);
      kadroEkrani.duyur?.(not);
    }
  },
  basla: (mod) => macBaslat(mod, uyg.kadro),
  anaMenu: () => anaMenuyeDon(),
  hareketAzalt,
  // 3B portreler motorun tek renderer'ıyla çizilir; motor yoksa kart çizgi görsele düşer
  portre: (stil, poz, aci) => (uyg.motor ? uyg.motor.portreAl(stil, poz, aci) : Promise.resolve(null)),
});

function kadroAc() {
  macBirak();
  ekranGoster('kadro');
  kadroEkrani.goster();
  $('#kadro-baslik').focus?.();
}

// --- Hızlı Maç ve Takımlar (PROMPT-07) ---------------------------------------

function yerelDepo() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const hizliAkis = new HizliMacAkisi($('#ekran-hizli'), {
  veriYukle: () => kadroVerisiniYukle(),
  motor: () => uyg.motor,
  ayarlar: () => uyg.ayarlar,
  ayarDegistir,
  depo: yerelDepo(),
  basla: (secim) => hizliMacBaslat(secim),
  anaMenu: () => anaMenuyeDon(),
  hareketAzalt,
});

/** Ana menü 1: Hızlı Maç akışı (takım → rakip → forma → kadro → ayarlar → sunum → maç) */
function hizliMac(takim = null) {
  macBirak();
  ekranGoster('hizli');
  return hizliAkis.ac({ kip: 'hizli', takim });
}

/** Ana menü 4: Takımlar (30 takım, kadrolar, oyuncu detayı) */
function takimlarAc() {
  macBirak();
  ekranGoster('hizli');
  return hizliAkis.ac({ kip: 'takimlar' });
}

/** Akıştan gelen seçimle maç: iki TakimKadrosu kurulur, maç önce karşılaşma sunumuyla açılır */
async function hizliMacBaslat(secim) {
  const motor = await motoruYukle();
  if (!motor) {
    altyaziGoster('3B maç bu tarayıcıda açılamıyor. Takımlar ve kadrolar yine incelenebilir.', null, 4);
    return;
  }
  await kadroVerisiniYukle();
  oyun.hizli = {
    secim: { ...secim, benim: { ...secim.benim }, rakip: { ...secim.rakip } },
    benim: new TakimKadrosu(secim.benim.takim, secim.benim.sahada),
    rakip: new TakimKadrosu(secim.rakip.takim, secim.rakip.sahada),
  };
  hizliMacKur(true);
}

/** oyun.hizli'deki iki kadrodan maç kurar (ilk maç, rövanş, taraf değişimi) */
function hizliMacKur(sunumlu) {
  const h = oyun.hizli;
  // PROMPT-08: maç öncesi taktik (ayarlar adımı); rakip dengeli / adam adama başlar, koçu maç içinde değiştirir
  const mk = macKadrosu(h.benim, h.rakip, { taktik: [taktikGecerli(h.secim.taktik), { ...VARSAYILAN_TAKTIK }] });
  const forma = (taraf) => {
    const t = takimBul(h[taraf].takim);
    const tur = h.secim[taraf].forma;
    return { anahtar: `${t.kimlik}-${tur}`, forma: t.formalar[tur] };
  };
  oyun.ek = {
    oyuncuKaynagi: mk.oyuncuKaynagi,
    takimKimlikleri: mk.takimKimlikleri,
    egilimler: mk.egilimler,
    macSuresi: h.secim.sure,
    hucumSuresi: hucumSuresi(h.secim.sure),
    zorluk: h.secim.zorluk,
    formalar: [forma('benim'), forma('rakip')],
    // PROMPT-08: kondisyon, oyuncu değişikliği, mola, taktik ve yapay zekâ koçu (yalnız Hızlı Maç)
    yonetim: mk.yonetim,
  };
  oyun.kadroDurumu = null;
  yeniMac('tam', mk.benim, mk.rakip, { sunum: sunumlu });
}

/** Sonuç ekranından "Kadroyu düzenle": akış, son maçın takımları, formaları ve ilk beşleriyle kadro adımında açılır */
async function hizliKadroDuzenle() {
  const h = oyun.hizli;
  macBirak();
  ekranGoster('hizli');
  await hizliAkis.ac({ kip: 'hizli' });
  if (h) hizliAkis.secimiAl({
    ...h.secim,
    benim: { ...h.secim.benim, sahada: [...h.benim.sahada] },
    rakip: { ...h.secim.rakip, sahada: [...h.rakip.sahada] },
  });
  hizliAkis.adimaGit('kadro');
}

/** Karşılaşma sunumu (3–5 sn, atlanabilir); bu sürede simülasyon ve girdi beklemededir */
function sunumBaslat(mac) {
  const h = oyun.hizli;
  const SURE = 4;
  oyun.sunum = true;
  document.body.classList.add('sunum-acik');
  uyg.motor?.sunumBaslat(SURE);
  const p = macSunumuGoster($('#mac-sunumu'), {
    benim: { takim: h.benim.takim, forma: h.secim.benim.forma, sahada: [...h.benim.sahada] },
    rakip: { takim: h.rakip.takim, forma: h.secim.rakip.forma, sahada: [...h.rakip.sahada] },
    sure: h.secim.sure,
  }, { hareketAzalt: hareketAzalt(), sure: SURE });
  oyun.sunumSozu = p;
  p.then(() => {
    if (oyun.mac !== mac) return;
    oyun.sunum = false;
    oyun.sunumSozu = null;
    document.body.classList.remove('sunum-acik');
    oyun.birikim = 0;
    girdi.temizle();
    uyg.motor?.sunumBitir();
    $('#ekran-oyun').focus?.({ preventScroll: true });
  });
}

function sunumuKapat() {
  const p = oyun.sunumSozu;
  oyun.sunum = false;
  oyun.sunumSozu = null;
  document.body.classList.remove('sunum-acik');
  p?.atla();
  uyg.motor?.sunumBitir();
}

// --- Maç -------------------------------------------------------------------

async function macBaslat(mod, kadroDurumu) {
  const motor = await motoruYukle();
  if (!motor) {
    altyaziGoster('3B maç bu tarayıcıda açılamıyor. Kadro ve anons önizlemesi kullanılabilir.', null, 4);
    return;
  }
  const durum = kadroDurumu || secimdenDurum(HAZIR_SECIM);
  const t = takimlar(durum);
  oyun.kadroDurumu = durum;
  // Beşini Seç ve Son 8 Saniye: kuralları ve kadroları değişmez (Hızlı Maç parametreleri kullanılmaz)
  oyun.ek = null;
  oyun.hizli = null;
  yeniMac(mod, t.benim, t.rakip);
}

/**
 * @param {{ sunum?: boolean }} [s] sunum: önce karşılaşma sunumu (yalnız Hızlı Maç)
 * Hızlı Maç parametreleri (oyun.ek) rövanşta ve "yeniden başlat"ta aynen kullanılır.
 */
function yeniMac(mod, benim, rakip, { sunum = false } = {}) {
  macBirak();
  const tohum = oyun.tohum ?? ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
  const { formalar = null, ...ek } = oyun.ek || {};
  const mac = new Mac({ mod, benim, rakip, tohum, ...ek });
  mac.dinle(macOlayi);
  Object.assign(oyun, {
    mac, mod, benim, rakip, birikim: 0, duraklatildi: false, bitisSayac: 0, sonucAcildi: false, kornaZamani: -1, sonBasketSut: null, sonBasketZaman: -1e9,
  });
  uyg.motor.macBagla(mac, { formalar });
  hud.sifirla(mac);
  girdi.temizle();
  // Ses: önceki maçtan hiçbir şey kalmaz; anlatım, tribün ve gıcırtı sayaçları sıfırlanır
  spiker.sustur();
  anlatim.sifirla();
  tribun.sifirla();
  gicirti.sifirla();
  ses.macSesleriniTemizle();
  // Bu maçın on oyuncusunun ve maç anlatımının kayıtları arka planda hazırlanır
  // PROMPT-09: ad geçmeyen genel basket cümleleri de (kaydı olmayan oyuncular için)
  spiker.onYukle([...benim, ...rakip].flatMap((id) => anonsAnahtarlari(oyuncuBul(id))).concat(
    macAnonsListesi().map((r) => r.anahtar),
    Object.entries(GENEL_BASKET_ANONSLARI).flatMap(([d, l]) => l.map((_, i) => `genel-${d}-${i + 1}`)),
  ));
  $('#altyazi').hidden = true;
  // QA-008: önceki maçtan ya da taraf değişiminden kalan kadro ve sonuç bilgisi temizlenir
  for (const s of ['#sonuc-detay', '#sonuc-eylemler']) { const el = document.querySelector(s); if (el) el.replaceChildren(); }
  $('#aktif-oyuncu')?.replaceChildren();
  ekranGoster('oyun');
  ses.tribunBaslat();
  $('#ekran-oyun').focus?.({ preventScroll: true });
  if (sunum && oyun.hizli) sunumBaslat(mac);
}

/** Etkin maçı bırakır: olay dinleyicisi kopar, artık adım atılmaz */
function macBirak() {
  if (oyun.sunum || oyun.sunumSozu) sunumuKapat();
  if (oyun.mac) {
    oyun.mac.dinleyiciler.clear();
    oyun.mac = null;
  }
  uyg.motor?.macCoz();
  spiker.sustur();
  ses.macSesleriniTemizle();
}

function macOlayi(o, mac) {
  if (mac !== oyun.mac) return;
  uyg.motor?.olay(o);
  if (o.tur === 'degisiklik') {
    // Aynı model yuvası yeni oyuncunun numarası ve soyadıyla giyinir; yeni oyuncunun anons kayıtları hazırlanır
    const yuva = mac.takimlar[o.takim].oyuncular[o.slot];
    uyg.motor?.oyuncuGuncelle(yuva);
    spiker.onYukle(anonsAnahtarlari(oyuncuBul(o.giren)));
    degisiklikBildirimi(o, mac);
  }
  // PROMPT-08: maç menüsü açıksa görünümü yenilenir (değişiklik uygulandı, mola başladı …)
  if (o.tur === 'degisiklik' || o.tur === 'degisiklikIptal' || o.tur === 'mola' || o.tur === 'molaBitti' || o.tur === 'molaIptal') macMenusu.olay(o);
  // Spiker ve tribün kararları (saf mantık: js/oyun/anlatim.js, js/oyun/tribun.js)
  const karar = anlatim.olay(o, mac);
  if (karar) spiker.soyle(karar);
  const tepki = tribun.olay(o, mac);
  if (tepki) ses.tribunTepki(tepki);
  const x = mac.top.x;
  switch (o.tur) {
    case 'basladi': if (mac.mod === 'tam') ses.duduk(); break;
    case 'topSurme': ses.topSurme(o.guc, x); break;
    case 'cember': ses.cember(o.guc, o.yer, o.x ?? x); break;
    case 'panya': ses.panya(o.guc, o.x ?? x); break;
    case 'file': {
      // Temiz file mi, çembere değerek mi girdi? (basket olayı file olayından hemen önce gelir)
      const s = oyun.sonBasketSut;
      oyun.sonBasketSut = null;
      // PROMPT-09 §7: file sesi yalnız geçerli basketin ardından (aynı adımda gelir). Basketsiz file teması
      // (süre bittikten sonra düşen top, alttan sekip fileye giren top) ıskada file sesi çaldırmaz.
      if (mac.zaman - oyun.sonBasketZaman > 0.25) break;
      ses.file(!(s && (s.cemberDegdi || s.panya)), o.x ?? x);
      break;
    }
    case 'zemin': ses.zemin(o.guc, x); break;
    case 'pasAtildi': ses.tutma(0.25, x); break;
    case 'pas': ses.tutma(0.65, x); break;
    case 'ribaund': ses.tutma(0.85, x); break;
    case 'blok': ses.cal('tutma', { kazanc: 1.1, perde: 0.88 }); break;
    case 'sutBirakildi':
      if (o.kullanici) {
        hud.sutGeriBildirimi(o);
        // QA-004: şut bırakılınca eski pas önerisi (ipucu) ekranda kalmaz
        hud.ipucu('', 0.01);
      }
      break;
    case 'basket': {
      // Tek basket olayı: skor duyurusu, spiker, altyazı ve tribün bunu dinler (yukarıda)
      oyun.sonBasketSut = o.sut;
      oyun.sonBasketZaman = mac.zaman;
      if (o.sut && o.sut.tur === 'smac') ses.smac(x);
      const ad = oyuncuBul(o.oyuncu)?.ad || '';
      hud.skorDuyur(`${ad} ${o.deger} sayı. Sen ${o.skor[0]}, Rakip ${o.skor[1]}.`, o);
      break;
    }
    case 'hucumSaatiBip': ses.bip(o.kalan <= 1); break;
    case 'hucumSaatiKornasi':
      ses.hucumKornasi();
      oyun.kornaZamani = mac.zaman;
      break;
    case 'sureBitti':
      ses.korna();
      oyun.kornaZamani = mac.zaman;
      break;
    case 'sonSutHavada': hud.ipucu('Süre bitti, top havada…', 2.2); break;
    case 'uzatma': hud.ipucu('Uzatma: ilk sayıyı atan kazanır.', 3.5); break;
    case 'hucumSuresiIhlali': hud.ipucu('Hücum süresi doldu: top rakibe geçti.', 2.4); break;
    case 'topKaybi':
      if (o.takim === 0 && o.neden === 'pasKesme') hud.ipucu('Pas arası!', 1.8);
      else if (o.takim === 0 && o.neden === 'calma') hud.ipucu('Top kaptırıldı!', 1.8);
      else if (o.takim === 0 && o.neden === 'sahaDisi') hud.ipucu('Top dışarıda: rakibin topu.', 2);
      break;
    case 'pivotDevrildi':
      // Şut başlamışsa pas önerme (QA-004): öneri yalnızca top elde ve şut eylemi yokken çıkar
      if (mac.kontrolEdilen && mac.top.sahip === mac.kontrolEdilen && mac.kontrolEdilen.eylem?.tur !== 'sut') {
        const tus = document.body.classList.contains('dokunmatik-acik') ? 'Pas düğmesiyle' : 'E ile';
        hud.ipucu(`Pivot potaya dönüyor: ${tus} içeri ver.`, 2.4);
      }
      break;
    case 'macSonu':
      if (mac.zaman - oyun.kornaZamani > 0.3) ses.korna();
      break;
    // PROMPT-08: mola, yorgunluk uyarısı, top çalma ve rakibin taktik değişikliği
    case 'mola':
      if (o.takim === 0) {
        // Kullanıcının molası menüde geçer: menü açık değilse (sıraya alınmış istek şimdi başladı) açılır
        if (!mac.otomatikPilot && !macMenusu.acikMi) duraklat();
      } else {
        hud.bildirim('RAKİP MOLA ALDI', { tur: 'rakip', sure: 2.6 });
      }
      break;
    case 'kondisyonUyari': {
      if (mac.otomatikPilot) break;
      const v = oyuncuBul(o.oyuncu) || mac.oyuncuKaynagi(o.oyuncu);
      const yol = document.body.classList.contains('dokunmatik-acik') ? 'duraklat' : 'Esc';
      hud.bildirim([adDugumu(v), document.createTextNode(` çok yorgun (%${o.kondisyon}) · değişiklik için ${yol}`)], { tur: 'uyari', sure: 4.5 });
      break;
    }
    case 'calmaDenemesi':
      if (o.basarili && o.takim === 0) {
        const v = oyuncuBul(o.oyuncu) || mac.oyuncuKaynagi(o.oyuncu);
        hud.bildirim([document.createTextNode('ÇALMA · '), adDugumu(v)], { tur: 'iyi', sure: 1.8 });
      }
      break;
    case 'taktikDegisti':
      if (o.takim === 1 && mac.durum !== 'hazir') hud.bildirim(`Rakip taktik değiştirdi: ${hucumTaktigi(o.hucum).ad} · ${savunmaTaktigi(o.savunma).ad}`, { tur: 'rakip', kucuk: true, sure: 3 });
      break;
    default:
      break;
  }
}

/** Oyuncu adı (kendi dilinde, lang ile) */
function adDugumu(v) {
  const s = document.createElement('span');
  s.lang = isimDili(v);
  s.textContent = v?.ad || '';
  return s;
}

/** Uygulanan oyuncu değişikliği: senin takımında belirgin, rakipte küçük bildirim */
function degisiklikBildirimi(o, mac) {
  const g = oyuncuBul(o.giren) || mac.oyuncuKaynagi(o.giren);
  const c = oyuncuBul(o.cikan) || mac.oyuncuKaynagi(o.cikan);
  const b = (m) => Object.assign(document.createElement('b'), { textContent: m });
  if (o.takim === 0) {
    hud.bildirim([b('GİREN — '), adDugumu(g), document.createTextNode(' / '), b('ÇIKAN — '), adDugumu(c)], { tur: 'iyi', sure: 3.4 });
  } else {
    hud.bildirim([document.createTextNode('Rakip değişiklik: '), adDugumu(g), document.createTextNode(' girdi, '), adDugumu(c), document.createTextNode(' çıktı')], { tur: 'rakip', kucuk: true, sure: 3 });
  }
}

function sonucEkraniAc() {
  const mac = oyun.mac;
  if (!mac || oyun.sonucAcildi) return;
  oyun.sonucAcildi = true;
  const h = oyun.hizli;
  // PROMPT-07 §15: oyuncu istatistiği ve süresi takım kadrosunda oyuncu kimliğiyle birikir (rövanşta da sürer)
  if (h && mac.takimlar[0].kimlik === h.benim.takim && mac.takimlar[1].kimlik === h.rakip.takim) macSonucunuIsle(h.benim, h.rakip, mac);
  const eylemler = h
    ? [
      { ad: 'Rövanş', birincil: true, fn: () => hizliMacKur(false) },
      {
        ad: 'Tarafları değiştir',
        fn: () => {
          // Rakip takımı sen yönetirsin: takımlar, formalar ve ilk beşler yer değiştirir
          [h.benim, h.rakip] = [h.rakip, h.benim];
          [h.secim.benim, h.secim.rakip] = [h.secim.rakip, h.secim.benim];
          hizliMacKur(true);
        },
      },
      { ad: 'Kadroyu düzenle', fn: () => hizliKadroDuzenle() },
      { ad: 'Yeni maç', fn: () => hizliMac() },
      { ad: 'Ana menü', fn: () => anaMenuyeDon() },
    ]
    : mac.mod === 'son8'
    ? [
      { ad: 'Tekrar dene', birincil: true, fn: () => yeniMac('son8', oyun.benim, oyun.rakip) },
      { ad: 'Beşini seç', fn: () => kadroAc() },
      { ad: 'Ana menü', fn: () => anaMenuyeDon() },
    ]
    : [
      { ad: 'Rövanş', birincil: true, fn: () => yeniMac('tam', oyun.benim, oyun.rakip) },
      {
        ad: 'Tarafları değiştir',
        fn: () => {
          // Rakibe bıraktığın beşle oyna
          const yeni = tarafDegistir(oyun.kadroDurumu || secimdenDurum(HAZIR_SECIM));
          oyun.kadroDurumu = yeni;
          uyg.kadro = yeni;
          const t = takimlar(yeni);
          yeniMac('tam', t.benim, t.rakip);
        },
      },
      { ad: 'Beşini seç', fn: () => kadroAc() },
      { ad: 'Ana menü', fn: () => anaMenuyeDon() },
    ];
  sonucGoster({ mac, benim: oyun.benim, rakip: oyun.rakip, eylemler });
  ekranGoster('sonuc');
  // Sonuç ekranı sesi: galibiyette kısa bir kapanış, yenilgide yumuşak bir onay sesi
  ses.arayuz(mac.sonuc?.kazanan === 0 ? 'galibiyet' : 'onay');
}

function anaMenuyeDon() {
  macBirak();
  spiker.sustur();
  ekranGoster('giris');
  $('#dugme-hizli').focus({ preventScroll: true });
}

// --- Duraklatma ------------------------------------------------------------

/** Menü başlığının altındaki skor ve saat özeti (Hızlı Maç'ta takım kısaltmalarıyla) */
function duraklatOzeti() {
  const mac = oyun.mac;
  if (!mac) return '';
  const [a, b] = mac.skor;
  const saat = mac.evre === 'uzatma' ? 'uzatma' : saatYaz(mac.oyunSaati);
  const [t0, t1] = [0, 1].map((i) => takimBul(mac.takimlar[i].kimlik));
  const ad0 = t0 ? `Sen (${takimKisaltmasi(t0)})` : 'Sen';
  const ad1 = t1 ? `${takimKisaltmasi(t1)}` : 'Rakip';
  return `${ad0} ${a} – ${b} ${ad1} · ${saat}`;
}

const macMenusu = new MacMenusu($('#diyalog-duraklat'), {
  mac: () => oyun.mac,
  ozet: duraklatOzeti,
  kapandi: (neden) => duraklatKapandi(neden),
  ses: (ad) => ses.arayuz(ad),
  // Maç içinde seçilen taktik rövanşta da kullanılır
  taktikDegisti: (t) => { if (oyun.hizli) oyun.hizli.secim.taktik = t; },
});

function duraklat() {
  const mac = oyun.mac;
  if (!mac || uyg.ekran !== 'oyun' || oyun.duraklatildi || mac.durum === 'bitti') return;
  // Sunum sırasında Escape ya da sekme değişimi: sunum biter, maç duraklatılmış başlar
  if (oyun.sunum) sunumuKapat();
  oyun.duraklatildi = true;
  girdi.temizle();
  spiker.sustur();
  ses.macSustur(true);
  macMenusu.ac();
}

function devamEt() {
  // Molada "devam": mola kısa bir geçişle biter (mac.js), oyun kaldığı yerden sürer
  if (oyun.mac?.mola && oyun.mac.mola.takim === 0) oyun.mac.molayiBitir();
  oyun.duraklatildi = false;
  oyun.birikim = 0;
  girdi.temizle();
  ses.macSustur(false);
  $('#ekran-oyun').focus?.({ preventScroll: true });
}

function duraklatKapandi(neden) {
  if (!oyun.mac) return;
  if (neden === 'yeniden') {
    // Hızlı Maç: kadro, kondisyon ve taktik aynı seçimden yeniden kurulur
    if (oyun.hizli) hizliMacKur(false);
    else yeniMac(oyun.mod, oyun.benim, oyun.rakip);
  } else if (neden === 'menu') {
    anaMenuyeDon();
  } else if (neden === 'ayarlar' || neden === 'yardim') {
    const ikinci = neden === 'ayarlar' ? ayarlarAc() : yardimAc();
    ikinci.addEventListener('close', () => {
      if (oyun.mac && oyun.duraklatildi) macMenusu.ac();
    }, { once: true });
  } else {
    devamEt();
  }
}

// --- Girdi -----------------------------------------------------------------

const girdi = new Girdi({
  kolAlani: $('#kol-alani'),
  kolTaban: $('#kol-taban'),
  kolTopuz: $('#kol-topuz'),
  sutDugme: $('#dokun-sut'),
  pasDugme: $('#dokun-pas'),
  pasSecDugme: $('#dokun-pas-sec'),
  pasSecimKutu: $('#dokun-pas-secim'),
  ozelDugme: $('#dokun-ozel'),
  duraklat,
  etkinMi: () => uyg.ekran === 'oyun' && !!oyun.mac && !oyun.duraklatildi && !oyun.sunum,
});

// --- Tek oyun döngüsü ------------------------------------------------------

let sonZaman = performance.now();
let testGirdisi = null;
const kareVerisi = { alfa: 1, kontrolEdilen: null, pasHedefi: null, saat: '', evre: '', pasNumaralari: null };

/** Dokunmatik doğrudan pas düğmelerine arkadaşın pozisyonu yazılır (yalnızca değişince) */
const dokunNoDugmeleri = [...document.querySelectorAll('#dokun-pas-secim [data-no]')];
const dokunNoSon = ['', '', '', ''];
function dokunNumaralariYaz(liste) {
  for (let i = 0; i < 4; i++) {
    const o = liste[i];
    const poz = o ? o.poz : '';
    if (dokunNoSon[i] === poz) continue;
    dokunNoSon[i] = poz;
    const b = dokunNoDugmeleri[i];
    if (!b) continue;
    b.replaceChildren(String(i + 1), Object.assign(document.createElement('small'), { textContent: poz }));
    b.setAttribute('aria-label', o ? `${i + 1}: ${oyuncuBul(o.id)?.ad || poz} (${poz})` : `${i + 1}`);
    b.disabled = !o;
  }
}
/** Kare profili (yalnızca ?test=1 ile, sonTopTest.profilBaslat) */
let profil = null;

// Sabit adım işlevi bir kez tanımlanır (kare başına kapanış üretilmez)
let simMac = null;
function simAdimi() {
  simMac.adim(ADIM, testGirdisi ? testGirdisi() : girdi.oku());
  // Adım içinde menü açıldıysa (kullanıcının sıradaki molası başladı) karenin kalan adımları atılmaz
  return oyun.mac === simMac && !oyun.duraklatildi;
}

// Kare adımlı kayıt (yalnız ?test=1): açıkken döngü rAF yerine sonTopTest.kareIlerlet ile ilerler
let elleKare = false;

function dongu(zaman) {
  if (!elleKare) requestAnimationFrame(dongu);
  const dt = kareSuresi(zaman, sonZaman);
  sonZaman = zaman;
  if (INCELEME) {
    inceleme?.kare(dt);
    return;
  }

  const mac = oyun.mac;
  const P = profil;
  let t0 = P ? performance.now() : 0;
  let alfa = 1;
  if (mac && uyg.ekran === 'oyun' && !oyun.duraklatildi && !oyun.sunum) {
    simMac = mac;
    alfa = sabitAdimla(oyun, dt, simAdimi);
    if (P) {
      const t = performance.now();
      P.ekle('sim', t - t0);
      t0 = t;
    }
    if (oyun.mac === mac) {
      // Ses kararları: saat eşiği anonsları, tribün gerilimi, ayakkabı gıcırtıları (nesne üretmez)
      const k = anlatim.guncelle(mac);
      if (k) spiker.soyle(k);
      ses.tribunGerilim(tribun.guncelle(mac));
      gicirti.guncelle(mac, dt, gicirtiCal);
      hud.guncelle(dt, mac, uyg.motor);
      if (P) {
        const t = performance.now();
        P.ekle('hud', t - t0);
        t0 = t;
      }
      if (mac.durum === 'bitti') {
        oyun.bitisSayac += dt;
        if (oyun.bitisSayac > 2.0) sonucEkraniAc();
      }
    }
  } else if (mac && uyg.ekran === 'oyun' && oyun.sunum) {
    // Sunum sırasında saatler durur; skor bandı yeni maçın saatini gösterir (dt = 0: zamanlayıcılar ilerlemez)
    hud.guncelle(0, mac, uyg.motor);
  } else if (mac && uyg.ekran === 'sonuc') {
    // Sonuç ekranının arkasında sahne yaşamaya devam eder (kutlama); yeni olay üretmez
    oyun.birikim += dt;
    while (oyun.birikim >= ADIM) {
      mac.adim(ADIM);
      oyun.birikim -= ADIM;
    }
    ses.tribunGerilim(tribun.guncelle(mac));
  }
  if (P) {
    const t = performance.now();
    P.ekle('sim', t - t0);
    t0 = t;
  }
  const m = oyun.mac;
  // Doğrudan pas göstergeleri (Q basılı ya da dokunmatik "Seç" açık; top kullanıcıdayken)
  let pasNumaralari = null;
  if (m && girdi.pasSecimAcik && uyg.ekran === 'oyun') {
    const k = m.kontrolEdilen;
    if (k && m.top.sahip === k && (!k.eylem || k.eylem.tur !== 'sut')) {
      pasNumaralari = m.pasListesiGuncelle(k);
      if (girdi.dokunSecim) dokunNumaralariYaz(pasNumaralari);
    }
  }
  // Kare verisi tek nesnede yeniden kullanılır (kare başına nesne üretilmez)
  const kv = kareVerisi;
  kv.alfa = alfa;
  kv.kontrolEdilen = m?.kontrolEdilen;
  kv.pasHedefi = m?.pasHedefi;
  kv.saat = hud.saatMetni;
  kv.evre = hud.evreMetni;
  kv.pasNumaralari = pasNumaralari;
  uyg.motor?.kare(dt, kv);
  if (P) {
    P.ekle('motor', performance.now() - t0);
    P.kareBitti(zaman);
  }
}

// --- Pencereler ------------------------------------------------------------

function sesAyarlariniGoster() {
  for (const [k] of SES_KATEGORILERI) {
    const g = $(`#ayar-${k}`);
    g.value = String(Math.round(uyg.ayarlar[k] * 100));
    g.nextElementSibling.textContent = `${g.value}%`;
    g.setAttribute('aria-valuetext', `yüzde ${g.value}`);
  }
  $('#ayar-sessiz').checked = uyg.ayarlar.sessiz;
  $('#ayar-altyazi').checked = uyg.ayarlar.altyazi;
  $('#ayar-tarayici-sesi').checked = uyg.ayarlar.tarayiciSesi;
  spikerPaketleriniGoster();
  $('#ayar-ses-durum').textContent = spiker.durumMetni() + (ses.hata ? ` ${ses.hata}` : '');
}

/** Ayarlar > Ses > Spiker sesi: sesler/spiker/paketler.json içindeki paketler (yüklenince doldurulur) */
function spikerPaketleriniGoster() {
  const s = $('#ayar-spiker-paketi');
  const pk = spiker.paketler;
  const liste = pk.hazir ? pk.liste() : [];
  const varsayilan = liste.find((p) => p.kimlik === pk.varsayilan);
  const secenekler = [['', varsayilan ? `Varsayılan (${varsayilan.ad})` : 'Varsayılan']].concat(liste.map((p) => [p.kimlik, p.ad]));
  if (s.options.length !== secenekler.length || [...s.options].some((o, i) => o.value !== secenekler[i][0] || o.textContent !== secenekler[i][1])) {
    s.replaceChildren(...secenekler.map(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; }));
  }
  s.value = liste.some((p) => p.kimlik === uyg.ayarlar.spikerPaketi) ? uyg.ayarlar.spikerPaketi : '';
  s.disabled = liste.length < 2;
  if (!pk.hazir) pk.hazirla().then(() => { if ($('#diyalog-ayarlar').open) sesAyarlariniGoster(); });
}

function ayarlarAc() {
  sesAyarlariniGoster();
  $('#ayar-kalite').value = uyg.ayarlar.kalite;
  $('#ayar-kamera').value = uyg.ayarlar.kamera;
  $('#ayar-hareket').value = uyg.ayarlar.hareketAzalt;
  $('#ayar-dokunmatik').value = uyg.ayarlar.dokunmatik;
  $('#ayar-depolama').textContent = depolamaVarMi()
    ? 'Tercihlerin bu cihazda saklanır.'
    : 'Tarayıcı depolamayı kapattığı için tercihler yalnızca bu oturumda geçerli.';
  const d = $('#diyalog-ayarlar');
  d.showModal();
  return d;
}

function baglantilariKur() {
  // Ses motoru ilk kullanıcı etkileşiminde başlar (otomatik oynatma kuralı).
  // Dokunmatik ekranda tarayıcı izni dokunuş bitince (touchend / click) verir: bağlam pointerdown'da
  // açılıp askıda kalırsa bu olaylarda sürdürülür.
  const sesiBaslat = () => ses.baslat();
  for (const olay of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(olay, sesiBaslat, { capture: true, passive: true });
  }

  $('#dugme-hizli').addEventListener('click', () => {
    ses.arayuz('onay');
    hizliMac();
  });
  $('#dugme-son8').addEventListener('click', () => {
    ses.arayuz('onay');
    macBaslat('son8', null);
  });
  $('#dugme-besini-sec').addEventListener('click', () => {
    ses.arayuz('onay');
    kadroAc();
  });
  $('#dugme-takimlar').addEventListener('click', () => {
    ses.arayuz('onay');
    takimlarAc();
  });
  $('#dugme-ses').addEventListener('click', () => {
    ayarDegistir({ sessiz: !uyg.ayarlar.sessiz });
    if (!uyg.ayarlar.sessiz) ses.arayuz('tik');
  });
  // Pencere kapanınca "geri" sesi (Tamam ve kapat düğmeleri, Escape)
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('close', () => ses.arayuz('geri'));
  // Kısa efektler menüyü bekletmeden arka planda iner (bağlam açılınca çözülür)
  // (3B sahne yüklemesiyle yarışmasın diye kısa bir gecikmeyle)
  setTimeout(() => ses.onYukle(), 1200);
  $('#dugme-yardim').addEventListener('click', yardimAc);
  $('#dugme-ayarlar').addEventListener('click', ayarlarAc);
  $('#dugme-menu-ayarlar').addEventListener('click', ayarlarAc);
  menuKlavyesiKur();
  tamEkranKur();
  sekmeleriKur('#diyalog-yardim');
  $('#ayar-dokunmatik').addEventListener('change', (e) => ayarDegistir({ dokunmatik: e.target.value }));
  // Escape ile geri dönüş: kadro → ana menü (maçta Escape duraklatır, girdi.js)
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (uyg.ekran === 'kadro') {
      e.preventDefault();
      kadroEkrani.geri();
    }
  });
  $('#sahne-yeniden').addEventListener('click', () => {
    uyg.yuklemeDenemesi++;
    motoruYukle();
  });
  $('#dugme-duraklat').addEventListener('click', duraklat);

  // Ses sekmesi: her kategori bağımsız; değişiklik hemen uygulanır ve cihazda saklanır
  for (const [k] of SES_KATEGORILERI) {
    const g = $(`#ayar-${k}`);
    g.addEventListener('input', () => {
      ayarDegistir({ [k]: Number(g.value) / 100 });
      g.nextElementSibling.textContent = `${g.value}%`;
      g.setAttribute('aria-valuetext', `yüzde ${g.value}`);
    });
    // Bırakınca o kanalın örnek sesi: kullanıcı düzeyi duyarak ayarlar
    g.addEventListener('change', () => {
      if (k === 'sesArayuz' || k === 'sesAna') ses.arayuz('tik');
      else if (k === 'sesEfekt') ses.cal('surme', { kazanc: 0.9 });
      else if (k === 'sesTribun') ses.cal('tezahurat', { kazanc: 0.5 });
    });
  }
  $('#ayar-sessiz').addEventListener('change', (e) => ayarDegistir({ sessiz: e.target.checked }));
  $('#ayar-altyazi').addEventListener('change', (e) => ayarDegistir({ altyazi: e.target.checked }));
  $('#ayar-tarayici-sesi').addEventListener('change', (e) => ayarDegistir({ tarayiciSesi: e.target.checked }));
  $('#ayar-spiker-paketi').addEventListener('change', (e) => {
    ayarDegistir({ spikerPaketi: e.target.value });
    $('#ayar-ses-durum').textContent = spiker.durumMetni();
  });
  $('#ayar-ses-sifirla').addEventListener('click', () => {
    sesAyarlariniSifirla(uyg.ayarlar);
    ayarlariKaydet(uyg.ayarlar);
    ayarlariUygula();
    sesAyarlariniGoster();
    ses.arayuz('onay');
  });
  sekmeleriKur('#diyalog-ayarlar');
  $('#ayar-kalite').addEventListener('change', (e) => ayarDegistir({ kalite: e.target.value }));
  $('#ayar-kamera').addEventListener('change', (e) => ayarDegistir({ kamera: e.target.value }));
  $('#ayar-hareket').addEventListener('change', (e) => ayarDegistir({ hareketAzalt: e.target.value }));

  window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', ayarlariUygula);

  // Sekme arka plana geçince maç kendiliğinden durur
  // Sekme arka plandayken ses bağlamı da askıya alınır; öne gelince sürer
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) duraklat();
    ses.gorunurluk(document.hidden);
  });

  // Dokunmatik cihazda sanal kontrolleri göster (Ayarlar > Kontroller ile değiştirilebilir)
  if (window.matchMedia?.('(pointer: coarse)').matches) dokunmatikVar = true;
  window.addEventListener('touchstart', () => {
    dokunmatikVar = true;
    dokunmatikUygula();
  }, { passive: true, once: true });
  dokunmatikUygula();
}

let dokunmatikVar = false;
function dokunmatikUygula() {
  const a = uyg.ayarlar.dokunmatik;
  document.body.classList.toggle('dokunmatik-acik', a === 'acik' || (a === 'otomatik' && dokunmatikVar));
}

function yardimAc() {
  const d = $('#diyalog-yardim');
  if (!d.open) d.showModal();
  return d;
}

/** Ana menü: yukarı/aşağı ile gezinme, Enter ile seçim; üzerine gelinen ya da odaklanan seçenek vurgulanır */
function menuKlavyesiKur() {
  const ogeler = [...document.querySelectorAll('.lobi-menu .menu-oge')];
  let son = null;
  const vurgula = (hedef, sesli = false) => {
    // Gezinme sesi yalnızca vurgu gerçekten başka seçeneğe geçince çalar
    if (sesli && hedef !== son) ses.arayuz('gezinme');
    son = hedef;
    ogeler.forEach((o) => o.classList.toggle('aktif', o === hedef));
  };
  ogeler.forEach((o) => {
    o.addEventListener('pointerenter', () => vurgula(o, true));
    o.addEventListener('focus', () => vurgula(o, true));
  });
  vurgula(ogeler[0]);
  $('.lobi-menu').addEventListener('keydown', (e) => {
    const i = ogeler.indexOf(document.activeElement);
    if (i < 0) return;
    let j = null;
    if (e.key === 'ArrowDown') j = (i + 1) % ogeler.length;
    else if (e.key === 'ArrowUp') j = (i - 1 + ogeler.length) % ogeler.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = ogeler.length - 1;
    if (j === null) return;
    e.preventDefault();
    ogeler[j].focus();
  });
  // Ana menüdeyken, odak menüde değilse ilk yön tuşu menüye girer
  window.addEventListener('keydown', (e) => {
    if (uyg.ekran !== 'giris' || document.querySelector('dialog[open]')) return;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !ogeler.includes(document.activeElement)) {
      e.preventDefault();
      (ogeler.find((o) => o.classList.contains('aktif')) || ogeler[0]).focus();
    }
  });
}

/** Tam ekran düğmesi: desteklenmiyorsa gizlenir (çalışmayan düğme bırakılmaz) */
function tamEkranKur() {
  const d = $('#dugme-tam-ekran');
  if (!document.fullscreenEnabled) {
    d.hidden = true;
    return;
  }
  d.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      /* izin verilmedi: sessizce yoksay */
    }
  });
  document.addEventListener('fullscreenchange', () => {
    const acik = !!document.fullscreenElement;
    d.setAttribute('aria-pressed', String(acik));
    d.setAttribute('aria-label', acik ? 'Tam ekrandan çık' : 'Tam ekran');
  });
}

/** Yardım ve Ayarlar pencerelerindeki sekmeler (ok tuşlarıyla da gezilir) */
function sekmeleriKur(kok) {
  const sekmeler = [...document.querySelectorAll(`${kok} [role="tab"]`)];
  const sec = (s) => {
    for (const t of sekmeler) {
      const secili = t === s;
      t.setAttribute('aria-selected', String(secili));
      t.tabIndex = secili ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !secili;
    }
  };
  sekmeler.forEach((s, i) => {
    s.addEventListener('click', () => sec(s));
    s.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const j = (i + (e.key === 'ArrowRight' ? 1 : -1) + sekmeler.length) % sekmeler.length;
      sekmeler[j].focus();
      sec(sekmeler[j]);
    });
  });
}

// --- Otomatik tarayıcı testleri için kanca (yalnızca ?test=1) ----------------

if (TEST) {
  window.sonTopTest = {
    durum: () => ({
      ekran: uyg.ekran,
      motor: !!uyg.motor,
      motorHatasi: uyg.motorHatasi,
      mac: oyun.mac ? {
        mod: oyun.mac.mod, durum: oyun.mac.durum, evre: oyun.mac.evre, skor: oyun.mac.skor,
        oyunSaati: oyun.mac.oyunSaati, hucumSaati: oyun.mac.hucumSaati, sonuc: oyun.mac.sonuc,
        basketler: oyun.mac.olaylar.filter((o) => o.tur === 'basket').length,
        kontrol: oyun.mac.kontrolEdilen?.id, sahip: oyun.mac.top.sahip?.id ?? null,
      } : null,
      duraklatildi: oyun.duraklatildi,
      spikerGunlugu: spiker.gunluk.slice(-10),
      altyazi: $('#altyazi').hidden ? null : $('#altyazi-metin').textContent,
    }),
    /** Ses durumu: bağlam, kanal düzeyleri, etkin sesler, banka, anlatım ve tribün */
    ses: () => ({
      ...ses.durum(),
      spikerGunlugu: spiker.gunluk.slice(-30),
      kararlar: anlatim.sonKararlar.slice(-30),
      tribun: { durum: tribun.durum, gerilim: +tribun.gerilim.toFixed(3) },
      gicirti: gicirti.sayac,
      ayarlar: { ...uyg.ayarlar },
    }),
    /** Eksik dosya denemesi: var olmayan bir ses istenir, oyun sürmelidir */
    sesEksikDene: async () => {
      const b = await ses.banka.coz('yok/olmayan-dosya.mp3');
      return { buffer: !!b, eksik: [...ses.banka.eksik] };
    },
    sesMotoru: () => ses,
    spiker: () => spiker,
    tohum: (n) => { oyun.tohum = n; },
    girdiVer: (fn) => { testGirdisi = fn; },
    // Video kaydı: oyun sabit kare süresiyle elle ilerletilir (kayıt maliyeti oyunu yavaşlatmaz, kare yinelenmez)
    elleKareAc: (acik) => {
      const once = elleKare;
      elleKare = !!acik;
      if (once && !elleKare) { sonZaman = performance.now(); requestAnimationFrame(dongu); }
    },
    kareIlerlet: (ms) => { dongu(sonZaman + ms); },
    macBaslat: (mod, kod) => macBaslat(mod, kod ? secimdenDurum(kod) : null),
    // PROMPT-07: Hızlı Maç akışı ve Takımlar
    hizliAc: (takim = null) => hizliMac(takim),
    takimlarAc: () => takimlarAc(),
    hizli: () => ({ ...hizliAkis.testDurumu(), sunum: oyun.sunum, hizliMac: !!oyun.hizli }),
    hizliAdim: (ad) => hizliAkis.testAdim(ad),
    hizliSec: (s) => hizliAkis.testSec(s),
    hizliAkis: () => hizliAkis,
    /** Doğrudan Hızlı Maç: { benim: {takim, forma?, sahada?}, rakip: {...}, sure?, zorluk?, sunum? } */
    hizliBaslat: async (s) => {
      await kadroVerisiniYukle();
      const { varsayilanFormalar } = await import('./veri/takimRenkleri.js');
      const v = varsayilanFormalar(takimBul(s.benim.takim), takimBul(s.rakip.takim));
      const motor = await motoruYukle();
      if (!motor) return false;
      oyun.hizli = {
        secim: { sure: s.sure ?? 120, zorluk: s.zorluk ?? 'normal', taktik: s.taktik || null, benim: { takim: s.benim.takim, forma: s.benim.forma || v.benim }, rakip: { takim: s.rakip.takim, forma: s.rakip.forma || v.rakip } },
        benim: new TakimKadrosu(s.benim.takim, s.benim.sahada || null),
        rakip: new TakimKadrosu(s.rakip.takim, s.rakip.sahada || null),
      };
      hizliMacKur(s.sunum !== false);
      return true;
    },
    // PROMPT-08: maç menüsü (arayüzle aynı kod yolu); maçı bitiren ya da saati ilerleten kanca yoktur
    menuAc: (gorunum = 'ana') => {
      if (!oyun.mac) return false;
      if (!macMenusu.acikMi) duraklat();
      if (macMenusu.acikMi && gorunum !== 'ana') macMenusu.git(gorunum);
      return macMenusu.acikMi;
    },
    menuKapat: () => macMenusu.kapat('devam'),
    menuDurumu: () => ({ ...macMenusu.testDurumu(), duraklatildi: oyun.duraklatildi }),
    degisiklikYap: (slot, girenId) => macMenusu.degisiklikYap(slot, girenId),
    degisiklikIptal: (slot) => macMenusu._iptal(slot),
    taktikSec: (hucum, savunma) => macMenusu.taktikUygula({ hucum, savunma }),
    molaAl: () => macMenusu.molaIste(),
    /** F / C girdisi elle (ör. { calma: true } bir adım, sonra { calma: false }) */
    girdiAyarla: ({ calma, capraz } = {}) => {
      if (calma !== undefined) { girdi.calmaTus = !!calma; if (calma) girdi.calmaKilit = true; }
      if (capraz !== undefined) { girdi.caprazTus = !!capraz; if (capraz) girdi.caprazKilit = true; }
      return { calma: girdi.calmaTus, capraz: girdi.caprazTus };
    },
    bildirimler: () => [...document.querySelectorAll('#mac-bildirimler .mac-bildirim')].map((p) => p.textContent),
    sunumAtla: () => oyun.sunumSozu?.atla(),
    hizliKadro: () => (oyun.hizli ? { benim: oyun.hizli.benim, rakip: oyun.hizli.rakip, secim: oyun.hizli.secim } : null),
    olaylar: () => (oyun.mac ? oyun.mac.olaylar.map((o) => ({ ...o })) : []),
    mac: () => oyun.mac,
    motor: () => uyg.motor,
    /** Kare profili: başlat, sonra profilBitir() ile özet al */
    profilBaslat: async (secenek = {}) => {
      const { Profil } = await import('./gelistirme/profil.js');
      profil = new Profil(secenek);
      if (uyg.motor) uyg.motor.profil = profil;
    },
    profilBitir: () => {
      const p = profil;
      profil = null;
      if (uyg.motor) uyg.motor.profil = null;
      return p ? p.ozet() : null;
    },
  };
}

// --- Sporcu inceleme ekranı (?debug=players) --------------------------------

function incelemeHatasi(metin) {
  const kutu = document.createElement('p');
  kutu.className = 'inc-hata';
  kutu.setAttribute('role', 'alert');
  kutu.textContent = metin;
  document.body.append(kutu);
}

async function incelemeAc() {
  document.body.classList.add('inceleme-modu');
  if (!uyg.webgl) {
    incelemeHatasi('Sporcu incelemesi için WebGL gerekir. WebGL destekleyen güncel bir tarayıcıyla açın.');
    return;
  }
  try {
    const mod = await import('./gelistirme/oyuncuInceleme.js');
    const i = new mod.OyuncuInceleme($('#sahne'));
    await i.hazirla();
    inceleme = i;
    window.sonTopInceleme = {
      nesne: i,
      durum: () => i.durum(),
      sec: (a) => i.sec(a),
      animasyon: (id) => i.animasyon(id),
      forma: (s) => i.formaSec(s),
      hiz: (h) => { i.hiz = h; },
      duraklat: (d) => i.duraklat(d),
      kamera: (aci, yukseklik, uzaklik, hedefY) => {
        Object.assign(i.kameraHedef, { aci, yukseklik, uzaklik });
        Object.assign(i.kamera, { aci, yukseklik, uzaklik });
        if (hedefY !== undefined) {
          i.kameraHedef.hedef.y = hedefY;
          i.kamera.hedef.y = hedefY;
        }
      },
      gorunum: (ayar) => {
        Object.assign(i, ayar);
        i._gorunumKur();
      },
    };
  } catch (e) {
    console.warn('Sporcu incelemesi açılamadı:', e);
    incelemeHatasi('Sporcu incelemesi yüklenemedi. Sayfayı yenileyip yeniden deneyin.');
  }
}

// --- Başlangıç ---------------------------------------------------------------

if (INCELEME) {
  incelemeAc();
} else {
  baglantilariKur();
  ayarlariUygula();
  if (KART) document.body.classList.add('kart-modu');
  ekranGoster('giris');
  motoruYukle();
}
requestAnimationFrame(dongu);
