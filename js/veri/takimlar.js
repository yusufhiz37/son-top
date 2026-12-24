// 30 NBA takımı: metinsel takım verisi (PROMPT-07 §4). Saf veri; DOM ve Three.js kullanmaz.
// - Ad, şehir, konferans ve grup 2026-12-23'te resmî kaynaklardan doğrulandı (notlar/prompt-07/KADRO-KAYNAKLARI.md).
// - Renkler takımın renk ailesini temsil eden tonlardır; logo, resmî forma grafiği ve lisanslı görsel YOKTUR.
//   Amblemler bu oyuna özgü geometrik biçim + tipografik kısaltmadır (js/arayuz/amblem.js çizer).
// - Hücum, savunma, genel güç ve oyun tarzı sabit yazılmaz: kadrodaki oyuncuların değerlerinden hesaplanır
//   (js/oyun/takimGucu.js). Takım adına bağlı davranış yoktur.
// - Kurgusal kip (js/veri/marka.js): markasız adlar `kurgusal` alanındadır.
import { formalariUret } from './takimRenkleri.js';
import { markaKipi } from './marka.js';

export const KONFERANSLAR = { dogu: 'Doğu Konferansı', bati: 'Batı Konferansı' };
export const GRUPLAR = {
  atlantik: 'Atlantik', merkez: 'Merkez', guneydogu: 'Güneydoğu',
  kuzeybati: 'Kuzeybatı', pasifik: 'Pasifik', guneybati: 'Güneybatı',
};

// [kimlik, kısa, şehir, ad, konferans, grup, [ana, ikinci, üçüncü], [iç, dep, alt desen], [amblem biçimi, motif], kurgusal lakap]
const HAM = [
  ['atl', 'ATL', 'Atlanta', 'Hawks', 'dogu', 'guneydogu', ['#E03A3E', '#C1D32F', '#26282A'], ['cizgili', 'yanBant', 'capraz'], ['altigen', 'chevron'], 'Kıvılcım'],
  ['bos', 'BOS', 'Boston', 'Celtics', 'dogu', 'atlantik', ['#007A33', '#BA9653', '#0B2A1A'], ['duz', 'gogusBant', 'omuz'], ['daire', 'halka'], 'Liman'],
  ['bkn', 'BKN', 'Brooklyn', 'Nets', 'dogu', 'atlantik', ['#141414', '#F4F1E8', '#707372'], ['cizgili', 'duz', 'capraz'], ['kare', 'yatay'], 'Köprü'],
  ['cha', 'CHA', 'Charlotte', 'Hornets', 'dogu', 'guneydogu', ['#1D1160', '#00788C', '#A1A1A4'], ['cizgili', 'yanBant', 'gogusBant'], ['altigen', 'capraz'], 'Fırtına'],
  ['chi', 'CHI', 'Chicago', 'Bulls', 'dogu', 'merkez', ['#CE1141', '#141414', '#F4F1E8'], ['duz', 'omuz', 'cizgili'], ['elmas', 'yatay'], 'Rüzgâr'],
  ['cle', 'CLE', 'Cleveland', 'Cavaliers', 'dogu', 'merkez', ['#860038', '#FDBB30', '#041E42'], ['yanBant', 'duz', 'capraz'], ['kalkan', 'chevron'], 'Demir'],
  ['det', 'DET', 'Detroit', 'Pistons', 'dogu', 'merkez', ['#C8102E', '#1D42BA', '#BEC0C2'], ['gogusBant', 'yanBant', 'duz'], ['daire', 'yatay'], 'Örs'],
  ['ind', 'IND', 'Indiana', 'Pacers', 'dogu', 'merkez', ['#002D62', '#FDBB30', '#BEC0C2'], ['duz', 'capraz', 'omuz'], ['sekizgen', 'capraz'], 'Pist'],
  ['mia', 'MIA', 'Miami', 'Heat', 'dogu', 'guneydogu', ['#98002E', '#F9A01B', '#141414'], ['omuz', 'yanBant', 'cizgili'], ['eskenar', 'dalga'], 'Mercan'],
  ['mil', 'MIL', 'Milwaukee', 'Bucks', 'dogu', 'merkez', ['#00471B', '#EEE1C6', '#0077C0'], ['duz', 'cizgili', 'gogusBant'], ['kalkan', 'yatay'], 'Orman'],
  ['nyk', 'NYK', 'New York', 'Knicks', 'dogu', 'atlantik', ['#006BB6', '#F58426', '#BEC0C2'], ['yanBant', 'duz', 'capraz'], ['daire', 'capraz'], 'Gökdelen'],
  ['orl', 'ORL', 'Orlando', 'Magic', 'dogu', 'guneydogu', ['#0077C0', '#C4CED4', '#141414'], ['cizgili', 'yanBant', 'duz'], ['elmas', 'halka'], 'Güneş'],
  ['phi', 'PHI', 'Philadelphia', '76ers', 'dogu', 'atlantik', ['#006BB6', '#ED174C', '#002B5C'], ['gogusBant', 'duz', 'omuz'], ['daire', 'nokta'], 'Çan'],
  ['tor', 'TOR', 'Toronto', 'Raptors', 'dogu', 'atlantik', ['#CE1141', '#141414', '#A1A1A4'], ['capraz', 'duz', 'yanBant'], ['altigen', 'yatay'], 'Kuzey'],
  ['was', 'WAS', 'Washington', 'Wizards', 'dogu', 'guneydogu', ['#002B5C', '#E31837', '#C4CED4'], ['yanBant', 'gogusBant', 'capraz'], ['kalkan', 'nokta'], 'Anıt'],
  ['dal', 'DAL', 'Dallas', 'Mavericks', 'bati', 'guneybati', ['#00538C', '#B8C4CA', '#002B5E'], ['duz', 'yanBant', 'omuz'], ['eskenar', 'yatay'], 'Bozkır'],
  ['den', 'DEN', 'Denver', 'Nuggets', 'bati', 'kuzeybati', ['#0E2240', '#FEC524', '#8B2131'], ['omuz', 'gogusBant', 'cizgili'], ['eskenar', 'chevron'], 'Zirve'],
  ['gsw', 'GSW', 'San Francisco', 'Warriors', 'bati', 'pasifik', ['#1D428A', '#FFC72C', '#26282A'], ['yanBant', 'duz', 'capraz'], ['daire', 'dalga'], 'Sis'],
  ['hou', 'HOU', 'Houston', 'Rockets', 'bati', 'guneybati', ['#CE1141', '#141414', '#C4CED4'], ['duz', 'capraz', 'gogusBant'], ['elmas', 'chevron'], 'Volkan'],
  ['lac', 'LAC', 'Los Angeles', 'Clippers', 'bati', 'pasifik', ['#C8102E', '#1D428A', '#BEC0C2'], ['gogusBant', 'yanBant', 'cizgili'], ['kare', 'dalga'], 'Martı'],
  ['lal', 'LAL', 'Los Angeles', 'Lakers', 'bati', 'pasifik', ['#552583', '#FDB927', '#141414'], ['yanBant', 'duz', 'omuz'], ['sekizgen', 'yatay'], 'Altın'],
  ['mem', 'MEM', 'Memphis', 'Grizzlies', 'bati', 'guneybati', ['#5D76A9', '#12173F', '#F5B112'], ['duz', 'omuz', 'capraz'], ['kalkan', 'capraz'], 'Nehir'],
  ['min', 'MIN', 'Minneapolis', 'Timberwolves', 'bati', 'kuzeybati', ['#0C2340', '#236192', '#78BE20'], ['capraz', 'yanBant', 'duz'], ['altigen', 'dalga'], 'Göl'],
  ['nop', 'NOP', 'New Orleans', 'Pelicans', 'bati', 'guneybati', ['#0C2340', '#C8102E', '#85714D'], ['gogusBant', 'duz', 'yanBant'], ['daire', 'chevron'], 'Delta'],
  ['okc', 'OKC', 'Oklahoma City', 'Thunder', 'bati', 'kuzeybati', ['#007AC1', '#EF3B24', '#002D62'], ['yanBant', 'capraz', 'duz'], ['elmas', 'capraz'], 'Ova'],
  ['phx', 'PHX', 'Phoenix', 'Suns', 'bati', 'pasifik', ['#1D1160', '#E56020', '#63727A'], ['omuz', 'gogusBant', 'cizgili'], ['sekizgen', 'halka'], 'Kaktüs'],
  ['por', 'POR', 'Portland', 'Trail Blazers', 'bati', 'kuzeybati', ['#E03A3E', '#141414', '#F4F1E8'], ['capraz', 'duz', 'omuz'], ['kare', 'chevron'], 'Çam'],
  ['sac', 'SAC', 'Sacramento', 'Kings', 'bati', 'pasifik', ['#5A2D81', '#63727A', '#141414'], ['duz', 'yanBant', 'gogusBant'], ['kalkan', 'halka'], 'Vadi'],
  ['sas', 'SAS', 'San Antonio', 'Spurs', 'bati', 'guneybati', ['#C4CED4', '#141414', '#8A8D8F'], ['cizgili', 'duz', 'capraz'], ['altigen', 'nokta'], 'Kale'],
  ['uta', 'UTA', 'Salt Lake City', 'Jazz', 'bati', 'kuzeybati', ['#3E2680', '#141414', '#F4F1E8'], ['yanBant', 'omuz', 'duz'], ['eskenar', 'dalga'], 'Kanyon'],
];

function kur([kimlik, kisa, sehir, ad, konferans, grup, renk, desenler, [sekil, motif], lakap]) {
  const t = {
    kimlik, kisa, sehir, ad,
    tamAd: `${kimlik === 'gsw' ? 'Golden State' : kimlik === 'lac' ? 'LA' : kimlik === 'min' ? 'Minnesota' : kimlik === 'uta' ? 'Utah' : sehir} ${ad}`,
    konferans, grup,
    renk: { ana: renk[0], ikinci: renk[1], ucuncu: renk[2] },
    desenler,
    amblem: { sekil, motif },
    kurgusal: { ad: lakap, tamAd: `${sehir} ${lakap}` },
  };
  t.formalar = formalariUret(t);
  return Object.freeze(t);
}

/** Bütün takımlar (gerçek adlarla; görünen ad için takimAdi() kullanılır) */
export const TAKIMLAR = Object.freeze(HAM.map(kur));
const HARITA = new Map(TAKIMLAR.map((t) => [t.kimlik, t]));

export function takimBul(kimlik) {
  return HARITA.get(kimlik) || null;
}

/** Görünen takım adı (marka kipine göre) */
export function takimAdi(t, uzun = true) {
  if (markaKipi() === 'kurgusal') return uzun ? t.kurgusal.tamAd : t.kurgusal.ad;
  return uzun ? t.tamAd : t.ad;
}

/**
 * Skor tabelası ve HUD kısaltması (BOS). Kurgusal kipte kurgusal adın baş harfleri (en çok üç;
 * js/arayuz/amblem.js kurgusalKisaltma ile aynı kural).
 */
export function takimKisaltmasi(t) {
  if (markaKipi() !== 'kurgusal') return t.kisa;
  return t.kurgusal.tamAd.split(/\s+/).filter(Boolean).map((k) => k[0]).join('').slice(0, 3).toLocaleUpperCase('tr-TR');
}

/** Konferans ya da aramaya göre süz (arama: ad, şehir, kısa, kurgusal ad; büyük-küçük harf duyarsız) */
export function takimlariSuz({ konferans = 'hepsi', arama = '' } = {}) {
  const a = arama.trim().toLocaleLowerCase('tr-TR');
  return TAKIMLAR.filter((t) => {
    if (konferans !== 'hepsi' && t.konferans !== konferans) return false;
    if (!a) return true;
    return [t.tamAd, t.sehir, t.kisa, t.ad, t.kurgusal.tamAd].some((s) => s.toLocaleLowerCase('tr-TR').includes(a));
  });
}
