// Ses dosyaları listesi: grup → dosyalar ve çalma ayarları. Dosyalar sesler/ altında, kaynakları
// ve lisansları sesler/KAYNAKLAR.md içinde. Saf veri (Node testleri de okur).
//  veriyolu: efekt | tribun | arayuz | muzik
//  on: true → kısa efekt, sayfa açıldıktan sonra arka planda önden indirilir
//  kazanc: grup düzeyi (0..2; sessiz kaydedilmiş birkaç arayüz sesi 1'in üstündedir, PROMPT-10 ölçümü), perde: rastgele perde oynaması (±oran), ses: rastgele düzey oynaması (dB)
//  esZaman: aynı gruptan aynı anda en çok kaç ses
const dizi = (on, n) => Array.from({ length: n }, (_, i) => `${on}-${i + 1}.mp3`);

export const GRUPLAR = {
  // Saha
  surme: { veriyolu: 'efekt', on: true, dosyalar: dizi('top/surme', 6), kazanc: 0.55, perde: 0.04, ses: 2, esZaman: 3 },
  tutma: { veriyolu: 'efekt', on: true, dosyalar: dizi('top/tutma', 5), kazanc: 0.5, perde: 0.05, ses: 2, esZaman: 2 },
  gicirt: { veriyolu: 'efekt', on: true, dosyalar: dizi('ayakkabi/gicirt', 6), kazanc: 0.32, perde: 0.06, ses: 3, esZaman: 2 },
  file: { veriyolu: 'efekt', on: true, dosyalar: dizi('pota/file', 5), kazanc: 0.85, perde: 0.03, ses: 1.5, esZaman: 1 },
  cemberOn: { veriyolu: 'efekt', on: true, dosyalar: ['pota/cember-1.mp3', 'pota/cember-4.mp3'], kazanc: 0.7, perde: 0.03, ses: 1.5, esZaman: 2 },
  cemberArka: { veriyolu: 'efekt', on: true, dosyalar: ['pota/cember-2.mp3', 'pota/cember-3.mp3'], kazanc: 0.75, perde: 0.03, ses: 1.5, esZaman: 2 },
  panya: { veriyolu: 'efekt', on: true, dosyalar: dizi('pota/panya', 4), kazanc: 0.7, perde: 0.03, ses: 1.5, esZaman: 2 },
  smac: { veriyolu: 'efekt', on: true, dosyalar: dizi('pota/smac', 2), kazanc: 0.95, perde: 0.02, ses: 1, esZaman: 1 },
  korna: { veriyolu: 'efekt', on: true, dosyalar: ['ortam/korna.mp3'], kazanc: 0.5, perde: 0, ses: 0, esZaman: 1 },
  hucumKornasi: { veriyolu: 'efekt', on: true, dosyalar: ['ortam/hucum-kornasi.mp3'], kazanc: 0.42, perde: 0, ses: 0, esZaman: 1 },
  duduk: { veriyolu: 'efekt', on: true, dosyalar: ['ortam/duduk.mp3'], kazanc: 0.3, perde: 0.01, ses: 0, esZaman: 1 },
  // Tribün tepkileri
  tezahurat: { veriyolu: 'tribun', on: true, dosyalar: dizi('tribun/tezahurat', 4), kazanc: 0.8, perde: 0.03, ses: 1, esZaman: 2 },
  buyukTezahurat: { veriyolu: 'tribun', on: true, dosyalar: ['tribun/buyuk-tezahurat.mp3'], kazanc: 0.95, perde: 0, ses: 0, esZaman: 1 },
  ooh: { veriyolu: 'tribun', on: true, dosyalar: dizi('tribun/ooh', 2), kazanc: 0.75, perde: 0.03, ses: 1, esZaman: 1 },
  hayal: { veriyolu: 'tribun', on: true, dosyalar: dizi('tribun/hayal', 2), kazanc: 0.75, perde: 0.03, ses: 1, esZaman: 1 },
  // Tribün uğultusu (uzun döngüler: maç açılınca yüklenir)
  ugultu: { veriyolu: 'tribun', on: false, dosyalar: dizi('tribun/ugultu', 2), kazanc: 1, perde: 0, ses: 0, esZaman: 2 },
  // Menü müziği (uzun: ilk etkileşimden sonra yüklenir)
  muzik: { veriyolu: 'muzik', on: false, dosyalar: dizi('muzik/menu', 2), kazanc: 1, perde: 0, ses: 0, esZaman: 1 },
  // Arayüz
  gezinme: { veriyolu: 'arayuz', on: true, dosyalar: ['arayuz/gezinme.mp3'], kazanc: 0.35, perde: 0.04, ses: 1, esZaman: 2 },
  tik: { veriyolu: 'arayuz', on: true, dosyalar: ['arayuz/tik.mp3'], kazanc: 0.5, perde: 0.03, ses: 1, esZaman: 2 },
  onay: { veriyolu: 'arayuz', on: true, dosyalar: ['arayuz/onay.mp3'], kazanc: 1.2, perde: 0, ses: 0, esZaman: 1 },
  geri: { veriyolu: 'arayuz', on: true, dosyalar: ['arayuz/geri.mp3'], kazanc: 0.45, perde: 0, ses: 0, esZaman: 1 },
  kart: { veriyolu: 'arayuz', on: true, dosyalar: ['arayuz/kart.mp3'], kazanc: 1.8, perde: 0.05, ses: 1, esZaman: 2 },
  besliTamam: { veriyolu: 'arayuz', on: true, dosyalar: ['arayuz/besli-tamam.mp3'], kazanc: 0.55, perde: 0, ses: 0, esZaman: 1 },
  galibiyet: { veriyolu: 'arayuz', on: false, dosyalar: ['arayuz/galibiyet.mp3'], kazanc: 0.5, perde: 0, ses: 0, esZaman: 1 },
};

/** Bütün dosya yolları (sesler/ altına göre) */
export function tumDosyalar() {
  const s = new Set();
  for (const g of Object.values(GRUPLAR)) for (const d of g.dosyalar) s.add(d);
  return [...s];
}
