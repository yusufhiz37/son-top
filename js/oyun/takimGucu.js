// Takım gücü ve oyun tarzı (PROMPT-07 §4, §14). Saf mantık; DOM ve Three.js kullanmaz.
// Hiçbir değer takım adına bağlı değildir: hepsi seçilen oyuncuların puanlarından hesaplanır.

const ort = (l, f) => (l.length ? l.reduce((t, o) => t + f(o), 0) / l.length : 0);

/**
 * @param {object[]} ilkBes  sahadaki beş oyuncu kaydı
 * @param {object[]} yedekler
 * @returns {{ hucum, savunma, genel, tarz: { kod, ad, aciklama }, egilim: { dis, ic, ribaund, tempo } }}
 *   GENEL = 0,75 × ilk beş ortalaması + 0,25 × en iyi dört yedeğin ortalaması (yedek yoksa ilk beş)
 *   HÜCUM / SAVUNMA = aynı ağırlıkla oyuncuların hücum / savunma puanları
 */
export function takimGucu(ilkBes, yedekler = []) {
  const yedek = [...yedekler].sort((a, b) => b.genel - a.genel).slice(0, 4);
  const karis = (f) => Math.round(0.75 * ort(ilkBes, f) + 0.25 * (yedek.length ? ort(yedek, f) : ort(ilkBes, f)));
  const egilim = oyunEgilimi(ilkBes);
  return {
    hucum: karis((o) => o.hucum),
    savunma: karis((o) => o.savunma),
    genel: karis((o) => o.genel),
    tarz: tarzAdi(egilim),
    egilim,
  };
}

/**
 * Oyun eğilimi (−1 … +1, 0 = lig ortası). Yapay zekâ bunu kullanır (yapayZeka.js):
 *   dis: ilk beşin üçlük ortalaması → daha çok üçlük arar, şutörler dışarıda bekler
 *   ic: en iyi iki uzunun yakın + güç + hücum ribaundu → içeri pas ve post daha sık
 *   ribaund: ilk beşin hücum ribaundu → hücum ribaunduna giren kişi sayısı
 *   tempo: ilk beşin hızı → hızlı hücum isteği
 */
export function oyunEgilimi(ilkBes) {
  const b = (o) => o.beceri;
  const kes = (v) => Math.max(-1, Math.min(1, Math.round(v * 100) / 100));
  const uzunlar = [...ilkBes].sort((a, c) => (b(c).yakin + b(c).guc) - (b(a).yakin + b(a).guc)).slice(0, 2);
  return {
    dis: kes((ort(ilkBes, (o) => b(o).ucluk) - 60) / 14),
    ic: kes((ort(uzunlar, (o) => (b(o).yakin + b(o).guc + b(o).hucumRibaund) / 3) - 64) / 12),
    ribaund: kes((ort(ilkBes, (o) => b(o).hucumRibaund) - 48) / 14),
    tempo: kes((ort(ilkBes, (o) => b(o).hiz) - 72) / 10),
  };
}

export function tarzAdi(e) {
  const l = [
    ['dis', e.dis, 'Dış şut ağırlıklı', 'Şutörler çizgi gerisinde bekler, uygun üçlük aranır.'],
    ['ic', e.ic, 'İçeri oyun', 'Uzunlara içeri pas ve post oyunu, hücum ribaunduna güçlü giriş.'],
    ['tempo', e.tempo, 'Hızlı tempo', 'Top kazanılınca hızlı hücum koridorları koşulur.'],
  ].sort((a, c) => c[1] - a[1]);
  if (l[0][1] < 0.25) return { kod: 'dengeli', ad: 'Dengeli', aciklama: 'İçeri ve dışarı dengeli hücum.' };
  return { kod: l[0][0], ad: l[0][2], aciklama: l[0][3] };
}
