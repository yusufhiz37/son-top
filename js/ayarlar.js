// Ses ve görüntü tercihleri cihazda saklanır. Depolama kapalıysa
// (gizli sekme, izin yok) geçici ayarlarla devam edilir.
// Saf modül: Node testlerinde window olmadan da içe aktarılabilir.
const ANAHTAR = 'sontop.ayarlar.v1';

/** Ses kategorileri: ayar anahtarı → ekrandaki ad (Ayarlar > Ses) */
export const SES_KATEGORILERI = [
  ['sesAna', 'Genel ses'],
  ['sesSpiker', 'Spiker'],
  ['sesTribun', 'Tribün'],
  ['sesEfekt', 'Saha efektleri'],
  ['sesMuzik', 'Menü müziği'],
  ['sesArayuz', 'Arayüz sesleri'],
];

export const VARSAYILAN_AYARLAR = Object.freeze({
  sesAna: 0.9,
  sesSpiker: 0.9,
  sesTribun: 0.7,
  sesEfekt: 0.8,
  sesMuzik: 0.4,
  sesArayuz: 0.6,
  altyazi: true,        // spiker altyazısı
  tarayiciSesi: false,  // kaydı olmayan cümlede tarayıcının konuşma sentezi (isteğe bağlı)
  spikerPaketi: '',     // spiker ses paketi kimliği; '' → sesler/spiker/paketler.json içindeki "etkin"
  sessiz: false,
  kalite: 'otomatik', // otomatik | dusuk | orta | yuksek | ultra
  hareketAzalt: 'sistem', // sistem | acik | kapali
  dokunmatik: 'otomatik', // otomatik | acik | kapali (sanal kol ve düğmeler)
  kamera: 'yayin', // yayin | takip | genis (maç kamerası, js/grafik/kamera.js KAMERA_MODLARI)
});

/** Maç kamerası seçenekleri (Ayarlar > Görüntü > Kamera) */
export const KAMERA_AYARLARI = Object.freeze(['yayin', 'takip', 'genis']);

let depolamaCalisiyor = null;

export function depolamaVarMi() {
  if (depolamaCalisiyor !== null) return depolamaCalisiyor;
  try {
    const k = '__sontop_deneme__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    depolamaCalisiyor = true;
  } catch {
    depolamaCalisiyor = false;
  }
  return depolamaCalisiyor;
}

const oran = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

/** Kayıtlı (ya da eski sürümden kalan) ayarları doğrular; bilinmeyen değerler varsayılana döner. */
export function dogrula(ham) {
  const a = { ...VARSAYILAN_AYARLAR };
  if (!ham || typeof ham !== 'object') return a;
  // Eski sürüm (spiker / efekt anahtarları ve tek efekt düzeyi) yeni kategorilere taşınır
  if (oran(ham.efektSes)) a.sesEfekt = ham.efektSes;
  if (ham.efekt === false) {
    a.sesEfekt = 0;
    a.sesTribun = 0;
  }
  if (ham.spiker === false) a.sesSpiker = 0;
  for (const [k] of SES_KATEGORILERI) if (oran(ham[k])) a[k] = ham[k];
  for (const k of ['sessiz', 'altyazi', 'tarayiciSesi']) if (typeof ham[k] === 'boolean') a[k] = ham[k];
  if (typeof ham.spikerPaketi === 'string' && /^([a-z0-9][a-z0-9-]{0,39})?$/.test(ham.spikerPaketi)) a.spikerPaketi = ham.spikerPaketi;
  if (['otomatik', 'dusuk', 'orta', 'yuksek', 'ultra'].includes(ham.kalite)) a.kalite = ham.kalite;
  if (['sistem', 'acik', 'kapali'].includes(ham.hareketAzalt)) a.hareketAzalt = ham.hareketAzalt;
  if (['otomatik', 'acik', 'kapali'].includes(ham.dokunmatik)) a.dokunmatik = ham.dokunmatik;
  if (KAMERA_AYARLARI.includes(ham.kamera)) a.kamera = ham.kamera;
  return a;
}

/** Ses ayarlarını varsayılana döndürür; görüntü ve kontrol ayarlarına dokunmaz */
export function sesAyarlariniSifirla(ayarlar) {
  for (const [k] of SES_KATEGORILERI) ayarlar[k] = VARSAYILAN_AYARLAR[k];
  ayarlar.altyazi = VARSAYILAN_AYARLAR.altyazi;
  ayarlar.tarayiciSesi = VARSAYILAN_AYARLAR.tarayiciSesi;
  ayarlar.spikerPaketi = VARSAYILAN_AYARLAR.spikerPaketi;
  ayarlar.sessiz = VARSAYILAN_AYARLAR.sessiz;
  return ayarlar;
}

export function ayarlariYukle() {
  if (!depolamaVarMi()) return { ...VARSAYILAN_AYARLAR };
  try {
    return dogrula(JSON.parse(window.localStorage.getItem(ANAHTAR) || 'null'));
  } catch {
    return { ...VARSAYILAN_AYARLAR };
  }
}

export function ayarlariKaydet(ayarlar) {
  if (!depolamaVarMi()) return false;
  try {
    window.localStorage.setItem(ANAHTAR, JSON.stringify(dogrula(ayarlar)));
    return true;
  } catch {
    return false;
  }
}

export function hareketAzaltilsinMi(ayarlar) {
  if (ayarlar.hareketAzalt === 'acik') return true;
  if (ayarlar.hareketAzalt === 'kapali') return false;
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}
