// Sonuç ekranı (PROMPT-08 §12): galibiyet/mağlubiyet, iki takım ve skor, süre ve zorluk, maçın oyuncusu kartı,
// takım karşılaştırması, iki takımın tam oyuncu istatistiği, eylemler ve son şutun küçük saha çizimi.
// Bütün sayılar maç olaylarından hesaplanır (js/oyun/macOzeti.js). Biten maç bir kez maç geçmişine yazılır.
import { sureYaz } from '../oyun/istatistik.js';
import { macOzeti, MAC_TURU_ADLARI } from '../oyun/macOzeti.js';
import { gecmisKaydi, gecmiseEkle } from '../oyun/macGecmisi.js';
import { SURELER, ZORLUKLAR } from '../oyun/macAyarlari.js';
import { oyuncuBul, isimDili } from '../veri/kadro.js';
import { takimAdi } from '../veri/takimlar.js';
import { amblemEleman } from './amblem.js';
import { takimDili } from './hizliMac/ortak.js';
import { SAHA } from '../oyun/saha.js';

const $ = (s) => document.querySelector(s);

function el(ad, ozellik = {}, ...cocuklar) {
  const e = document.createElement(ad);
  for (const [k, v] of Object.entries(ozellik)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'sinif') e.className = v;
    else if (k === 'metin') e.textContent = v;
    else e.setAttribute(k, v);
  }
  for (const c of cocuklar) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}

/** Biten maçlar bir kez kaydedilir (sonuç ekranı aynı maç için yeniden çizilse bile) */
const kaydedilen = new WeakSet();

function yerelDepo() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const yuzdeMetni = (v) => (v === null || v === undefined ? '–' : `%${v}`);
const artiEksi = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');
const sureAdi = (sn) => SURELER.find((s) => s.saniye === sn)?.ad || `${sureYaz(sn)} dakika`;
const zorlukAdi = (kod) => ZORLUKLAR.find((z) => z.kod === kod)?.ad || kod;

/** Takımın görünen adı ve dili (Hızlı Maç'ta marka kipine göre; öteki kiplerde "Senin beşin" / "Rakip beş") */
function takimEtiketi(t) {
  if (t.takim) return { ad: takimAdi(t.takim), dil: takimDili() };
  return { ad: t.no === 0 ? 'Senin beşin' : 'Rakip beş', dil: 'tr' };
}

function adEl(etiket, sinif = '') {
  return el('span', { sinif, lang: etiket.dil, metin: etiket.ad });
}

// ---------------------------------------------------------------- üst bölüm

function tabelaCiz(oz) {
  const kap = $('#sonuc-skor');
  kap.textContent = '';
  const taraf = (t) => {
    const e = takimEtiketi(t);
    const kutu = el('div', { sinif: `sonuc-takim ${t.no === 0 ? 'benim' : 'rakip'}` });
    if (t.takim) {
      kutu.style.setProperty('--takim-ana', t.takim.renk.ana);
      kutu.append(amblemEleman(t.takim, { dekoratif: true }));
    }
    kutu.append(el('span', { sinif: 'sonuc-takim-metin' },
      adEl(e, 'sonuc-takim-ad'),
      el('span', { sinif: 'sonuc-taraf', metin: t.no === 0 ? 'Sen' : 'Rakip' })));
    return kutu;
  };
  const [a, b] = oz.takimlar;
  const skor = el('div', { sinif: 'sonuc-skorlar', 'aria-hidden': 'true' },
    el('span', { sinif: `sonuc-sayi${oz.kazanan === 0 ? ' kazanan' : ''}`, metin: String(a.skor) }),
    el('span', { sinif: 'ayrac', metin: '–' }),
    el('span', { sinif: `sonuc-sayi${oz.kazanan === 1 ? ' kazanan' : ''}`, metin: String(b.skor) }));
  const ea = takimEtiketi(a);
  const eb = takimEtiketi(b);
  const okunus = el('span', { sinif: 'gorunmez' }, 'Skor: ', adEl(ea), ` (sen) ${a.skor}, `, adEl(eb), ` ${b.skor}.`);
  kap.append(okunus, el('div', { sinif: 'sonuc-tabela', 'aria-hidden': 'true' }, taraf(a), skor, taraf(b)));
}

function bilgiMetni(oz) {
  if (oz.tur === 'son8') {
    const [x, y] = oz.baslangicSkoru;
    const p = [`Son hücum: ${oz.macSuresi} saniye`, `başlangıç ${x}–${y}`];
    if (oz.uzatma) p.push(`uzatmayla (toplam ${sureYaz(oz.oynananSure)})`);
    return p.join(' · ');
  }
  const p = [`Süre: ${sureAdi(oz.macSuresi)}`];
  if (oz.uzatma) p.push(`uzatmayla bitti (oynanan ${sureYaz(oz.oynananSure)})`);
  p.push(`Zorluk: ${zorlukAdi(oz.zorluk)}`);
  return p.join(' · ');
}

// ---------------------------------------------------------------- maçın oyuncusu

const FORMA_YOLU = 'M31 6 C35 17 65 17 69 6 L86 12 C84 28 88 38 96 42 L96 112 L4 112 L4 42 C12 38 16 28 14 12 Z';

function formaCizimi(mvp, takim) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 118');
  svg.setAttribute('class', 'mvp-forma');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const ana = takim?.renk?.ana || (mvp.takim === 0 ? '#24D6C7' : '#FF6B24');
  const kenar = takim?.renk?.ikinci || '#F4F1E8';
  const ekle = (ad, oz, metin) => {
    const e = document.createElementNS(ns, ad);
    for (const [k, v] of Object.entries(oz)) e.setAttribute(k, v);
    if (metin) e.textContent = metin;
    svg.append(e);
  };
  ekle('path', { d: FORMA_YOLU, fill: ana, stroke: kenar, 'stroke-width': 4, 'stroke-linejoin': 'round' });
  ekle('path', { d: 'M31 6 C35 17 65 17 69 6', fill: 'none', stroke: kenar, 'stroke-width': 6 });
  const no = mvp.numara != null && mvp.numara !== '' ? String(mvp.numara) : mvp.poz || '';
  ekle('text', {
    x: 50, y: 84, 'text-anchor': 'middle', 'font-family': "'Barlow Condensed','Arial Narrow',sans-serif", 'font-weight': 800,
    'font-size': no.length > 2 ? 34 : 46, fill: '#F4F1E8', stroke: '#081321', 'stroke-width': 5, 'paint-order': 'stroke',
  }, no);
  return svg;
}

function mvpKarti(oz) {
  const m = oz.mvp;
  const t = oz.takimlar[m.takim];
  const e = takimEtiketi(t);
  const kutu = el('section', { sinif: `mvp-kart ${m.takim === 0 ? 'benim' : 'rakip'}`, 'aria-labelledby': 'mvp-baslik' });
  if (t.takim) kutu.style.setProperty('--takim-ana', t.takim.renk.ana);
  const takimSatiri = el('p', { sinif: 'mvp-takim' });
  if (t.takim) takimSatiri.append(amblemEleman(t.takim, { dekoratif: true }));
  takimSatiri.append(adEl(e));
  const ek = [m.numara != null && m.numara !== '' ? `No ${m.numara}` : null, m.poz || null].filter(Boolean).join(' · ');
  // Ayraç ayrı öğede: dar ekranda numara satırı alta iner ve satır "·" ile başlamaz (menuSon.css)
  if (ek) takimSatiri.append(el('span', { sinif: 'mvp-no' }, el('span', { sinif: 'mvp-ayrac', 'aria-hidden': 'true', metin: '· ' }), ek));
  const deger = (ad, kisa, v) => el('div', {}, el('dt', { title: ad }, el('span', { 'aria-hidden': 'true', metin: kisa }), el('span', { sinif: 'gorunmez', metin: ad })), el('dd', { metin: v }));
  const dl = el('dl', { sinif: 'mvp-degerler' },
    deger('Sayı', 'SAY', String(m.sayi)),
    deger('Asist', 'AS', String(m.asist)),
    deger('Ribaund', 'RB', String(m.ribaund)),
    deger('Blok', 'BLK', String(m.blok)),
    deger('Top çalma', 'TÇ', String(m.calma)),
    deger('Şut isabet yüzdesi', 'İS%', yuzdeMetni(m.isabetYuzde)));
  kutu.append(formaCizimi(m, t.takim), el('div', { sinif: 'mvp-govde' },
    el('h3', { sinif: 'mvp-etiket', id: 'mvp-baslik', metin: 'Maçın oyuncusu' }),
    el('p', { sinif: 'mvp-ad', lang: m.dil || 'en', metin: m.ad }),
    takimSatiri,
    dl,
    el('p', { sinif: 'mvp-aciklama', metin: `${m.isabet}-${m.deneme} şut · ${artiEksi(m.artiEksi)} sahadayken skor farkı${m.kazananTakimdan ? '' : ' · kaybeden takımdan'}` })));
  return kutu;
}

// ---------------------------------------------------------------- takım karşılaştırması

function karsilastirma(oz) {
  const [a, b] = oz.takimlar.map((t) => t.toplam);
  const ea = takimEtiketi(oz.takimlar[0]);
  const eb = takimEtiketi(oz.takimlar[1]);
  const satirlar = [
    ['Şut', (x) => `${x.isabet}-${x.deneme}`, (x) => yuzdeMetni(x.isabetYuzde), (x) => x.isabetYuzde ?? 0],
    ['Üçlük', (x) => `${x.ucIsabet}-${x.ucDeneme}`, (x) => yuzdeMetni(x.ucYuzde), (x) => x.ucYuzde ?? 0],
    ['Ribaund', (x) => String(x.ribaund), (x) => `${x.hucumRibaund} hücum`, (x) => x.ribaund],
    ['Asist', (x) => String(x.asist), null, (x) => x.asist],
    ['Top çalma', (x) => String(x.calma), null, (x) => x.calma],
    ['Blok', (x) => String(x.blok), null, (x) => x.blok],
    ['Top kaybı', (x) => String(x.topKaybi), null, (x) => x.topKaybi],
    ['Pota altı sayı', (x) => String(x.potaAlti), null, (x) => x.potaAlti],
  ];
  const tablo = el('table', { sinif: 'kars-tablo' });
  tablo.append(el('caption', { sinif: 'gorunmez', metin: 'Takım karşılaştırması' }));
  tablo.append(el('thead', {}, el('tr', {},
    el('th', { scope: 'col', sinif: 'sol' }, adEl(ea)),
    el('th', { scope: 'col', sinif: 'orta', metin: 'İstatistik' }),
    el('th', { scope: 'col', sinif: 'sag' }, adEl(eb)))));
  const govde = el('tbody');
  for (const [ad, deger, ek, olcu] of satirlar) {
    const va = olcu(a);
    const vb = olcu(b);
    const toplam = va + vb;
    const pay = (v) => (toplam > 0 ? `${Math.round((100 * v) / toplam)}%` : '0%');
    const hucre = (x, v, sinif) => el('td', { sinif },
      el('span', { sinif: 'kars-deger' }, el('b', { metin: deger(x) }), ek ? el('small', { metin: ` ${ek(x)}` }) : null),
      el('span', { sinif: 'kars-cubuk', 'aria-hidden': 'true' }, el('i', { style: `--pay:${pay(v)}` })));
    govde.append(el('tr', {}, hucre(a, va, 'sol'), el('th', { scope: 'row', sinif: 'orta', metin: ad }), hucre(b, vb, 'sag')));
  }
  tablo.append(govde);
  return el('section', { sinif: 'sonuc-bolum sonuc-karsilastirma', 'aria-labelledby': 'kars-baslik' },
    el('h3', { sinif: 'sonuc-bolum-baslik', id: 'kars-baslik', metin: 'Takım karşılaştırması' }),
    tablo,
    el('p', { sinif: 'sonuc-dipnot', metin: 'Pota altı sayı: turnike, smaç ve 3,1 metre içinden atılan iki sayılıklar.' }));
}

// ---------------------------------------------------------------- oyuncu tabloları

const SUTUNLAR = [
  ['DK', 'Dakika', (r) => sureYaz(r.sure)],
  ['SAY', 'Sayı', (r) => r.sayi],
  ['AS', 'Asist', (r) => r.asist],
  ['HRB', 'Hücum ribaundu', (r) => r.hucumRibaund],
  ['SRB', 'Savunma ribaundu', (r) => r.savunmaRibaund],
  ['RB', 'Ribaund', (r) => r.ribaund],
  ['BLK', 'Blok', (r) => r.blok],
  ['TÇ', 'Top çalma', (r) => r.calma],
  ['TK', 'Top kaybı', (r) => r.topKaybi],
  ['ŞUT', 'Şut: isabet-deneme', (r) => `${r.isabet}-${r.deneme}`],
  ['3SY', 'Üçlük: isabet-deneme', (r) => `${r.ucIsabet}-${r.ucDeneme}`],
  ['İS%', 'Şut isabet yüzdesi', (r) => yuzdeMetni(r.isabetYuzde)],
  ['+/−', 'Artı eksi: sahadayken skor farkı', (r) => artiEksi(r.artiEksi)],
];

function oyuncuTablosu(oz, t) {
  const e = takimEtiketi(t);
  const sinif = t.no === 0 ? 'benim' : 'rakip';
  const baslikId = `sonuc-tablo-${sinif}`;
  const baslik = el('h3', { sinif: `sonuc-bolum-baslik tablo-baslik ${sinif}`, id: baslikId });
  if (t.takim) baslik.append(amblemEleman(t.takim, { dekoratif: true }));
  baslik.append(adEl(e), el('span', { sinif: 'tablo-taraf', metin: t.no === 0 ? ' (sen)' : ' (rakip)' }));
  const tablo = el('table', { sinif: `istatistik oyuncu-tablosu ${sinif}`, 'aria-labelledby': baslikId });
  const bas = el('tr', {}, el('th', { scope: 'col', sinif: 'ad-sutun', metin: 'Oyuncu' }));
  for (const [k, tam] of SUTUNLAR) bas.append(el('th', { scope: 'col', title: tam }, el('span', { 'aria-hidden': 'true', metin: k }), el('span', { sinif: 'gorunmez', metin: tam })));
  tablo.append(el('thead', {}, bas));
  const govde = el('tbody');
  let yedekBasladi = false;
  for (const r of t.oyuncular) {
    const tr = el('tr', { sinif: r.ilkBes ? 'ilk-bes' : `yedek${yedekBasladi ? '' : ' yedek-ilk'}` });
    if (!r.ilkBes) yedekBasladi = true;
    const v = { dil: r.dil };
    const ad = el('th', { scope: 'row', sinif: 'ad-sutun' },
      r.numara != null && r.numara !== '' ? el('span', { sinif: 'no', metin: String(r.numara) }) : null,
      el('span', { sinif: 'ad-uzun', lang: isimDili(v), metin: r.ad }),
      el('span', { sinif: 'ad-kisa', lang: isimDili(v), 'aria-hidden': 'true', metin: r.kisa }),
      el('span', { sinif: 'poz', metin: r.poz }),
      r.ilkBes ? null : el('span', { sinif: 'gorunmez', metin: ', yedekten' }));
    tr.append(ad);
    for (const [, , f] of SUTUNLAR) tr.append(el('td', { metin: String(f(r)) }));
    govde.append(tr);
  }
  const x = t.toplam;
  const tr = el('tr', { sinif: 'toplam' }, el('th', { scope: 'row', sinif: 'ad-sutun', metin: 'Takım' }));
  for (const [k, , f] of SUTUNLAR) tr.append(el('td', { metin: k === 'DK' ? '' : String(f(x)) }));
  govde.append(tr);
  tablo.append(govde);
  const kap = el('div', { sinif: 'sonuc-tablo-kap', role: 'region', tabindex: '0', 'aria-labelledby': baslikId }, tablo);
  const bolum = el('section', { sinif: `sonuc-bolum sonuc-oyuncular ${sinif}` }, baslik, kap);
  if (t.oynamayanlar.length) {
    const p = el('p', { sinif: 'sonuc-oynamadi' }, el('span', { sinif: 'etiket', metin: 'Oynamadı: ' }));
    t.oynamayanlar.forEach((r, i) => {
      if (i) p.append(', ');
      p.append(el('span', { lang: r.dil, metin: r.ad }));
    });
    bolum.append(p);
  }
  return bolum;
}

function kisaltmalar() {
  return el('p', { sinif: 'sonuc-dipnot sonuc-kisaltmalar' },
    SUTUNLAR.map(([k, tam]) => `${k} ${tam.toLocaleLowerCase('tr-TR')}`).join(' · '));
}

// ---------------------------------------------------------------- son şut

const ZAMANLAMA_AD = { erken: 'erken', tam: 'tam zamanında', kusursuz: 'kusursuz', gec: 'geç' };
const SONUC_AD = { isabet: 'isabet', iska: 'ıska', blok: 'blok', havada: 'sonuçlanmadı' };

/**
 * Son şutun küçük saha çizimi: yer, savunma baskısı ve bırakma zamanı.
 * QA-009: şutun hangi takıma ait olduğu yazılır; zamanlama çubuğu ve tavsiyesi yalnızca
 * kullanıcının kendi şutunda gösterilir (rakibin ya da yapay zekâ takım arkadaşının şutunda değil).
 */
function sonSutCizimi(s, kaynak) {
  const rakipSutu = s.takim === 1;
  const zamanlamaGoster = s.kullanici === true;
  const kap = el('div', { sinif: `son-sut ${rakipSutu ? 'rakip' : 'benim'}` });
  const X = (x) => 1 + 10 * (SAHA.yariBoy - s.isaret * x);
  const Y = (z) => 75 - 10 * z * s.isaret;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 143 168');
  svg.setAttribute('role', 'img');
  const baskiMetin = s.baski >= 0.45 ? 'yüksek' : s.baski >= 0.2 ? 'orta' : 'düşük';
  svg.setAttribute('aria-label', `Son şut çizimi (${rakipSutu ? 'rakip' : 'senin takımın'}): ${s.mesafe.toFixed(1)} metreden, savunma baskısı ${baskiMetin}${zamanlamaGoster ? `, bırakış ${ZAMANLAMA_AD[s.zamanlama]}` : ''}`);
  const ekle = (ad, oz) => {
    const e = document.createElementNS(ns, ad);
    for (const [k, v] of Object.entries(oz)) e.setAttribute(k, v);
    svg.append(e);
    return e;
  };
  ekle('rect', { x: 1, y: 1, width: 141, height: 148, fill: 'rgba(244,241,232,0.04)', stroke: 'rgba(244,241,232,0.5)', 'stroke-width': 1.2 });
  ekle('rect', { x: 1, y: 50.5, width: 58, height: 49, fill: 'rgba(8,19,33,0.7)', stroke: 'rgba(244,241,232,0.5)', 'stroke-width': 1 });
  ekle('path', { d: 'M1 9 H30.85 A67.5 67.5 0 0 1 30.85 141 H1', fill: 'none', stroke: 'rgba(244,241,232,0.7)', 'stroke-width': 1.2 });
  ekle('circle', { cx: 16.75, cy: 75, r: 2.6, fill: 'none', stroke: '#FF6B24', 'stroke-width': 1.6 });
  for (const d of s.savunmacilar) {
    if (Math.abs(d.x - s.isaret * SAHA.potaX) > 19) continue;
    const x = X(d.x);
    const y = Y(d.z);
    if (x < 0 || x > 143 || y < 0 || y > 150) continue;
    ekle('path', { d: `M${x - 3} ${y - 3} L${x + 3} ${y + 3} M${x + 3} ${y - 3} L${x - 3} ${y + 3}`, stroke: '#FF6B24', 'stroke-width': 1.8, 'stroke-linecap': 'round' });
  }
  const sx = X(s.basma.x);
  const sy = Y(s.basma.z);
  ekle('circle', { cx: sx, cy: sy, r: 6 + 16 * s.baski, fill: 'rgba(255,107,36,0.18)', stroke: 'none' });
  ekle('line', { x1: sx, y1: sy, x2: 16.75, y2: 75, stroke: 'rgba(36,214,199,0.6)', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' });
  ekle('circle', { cx: sx, cy: sy, r: 4.2, fill: rakipSutu ? '#FF6B24' : '#24D6C7' });
  if (zamanlamaGoster) {
    // Bırakma zamanı çubuğu (yalnızca kullanıcının şutu)
    const bx = 12;
    const bw = 118;
    ekle('rect', { x: bx, y: 156, width: bw, height: 6, rx: 3, fill: 'rgba(244,241,232,0.18)' });
    ekle('rect', { x: bx + bw * s.pencere[0], y: 154, width: bw * (s.pencere[1] - s.pencere[0]), height: 10, rx: 2, fill: 'rgba(36,214,199,0.55)' });
    ekle('rect', { x: bx + bw * s.m - 1.5, y: 151, width: 3, height: 16, fill: '#F4F1E8' });
  } else {
    svg.setAttribute('viewBox', '0 0 143 150');
  }
  kap.append(svg);
  const v = kaynak(s.oyuncu) || { kisa: 'Bir oyuncu' };
  const ul = el('ul');
  const ilk = el('li', { metin: `, ${s.mesafe.toFixed(1).replace('.', ',')} m · ${s.deger} sayılık` });
  ilk.prepend(el('span', { lang: isimDili(v), metin: v.kisa || v.ad }));
  ul.append(ilk);
  ul.append(el('li', { metin: `Savunma baskısı: ${baskiMetin}` }));
  if (zamanlamaGoster) ul.append(el('li', { metin: `Bırakış: ${ZAMANLAMA_AD[s.zamanlama]} (çubukta turkuaz alan ideal aralık)` }));
  ul.append(el('li', { metin: `Sonuç: ${SONUC_AD[s.sonuc] || s.sonuc}` }));
  const takimEtiketiEl = el('span', { sinif: `son-sut-takim ${rakipSutu ? 'rakip' : 'benim'}`, metin: rakipSutu ? 'Rakip' : 'Senin takımın' });
  const baslik = el('h3', { metin: 'Son şut ' });
  baslik.append(takimEtiketiEl);
  kap.append(el('div', {}, baslik, ul));
  return kap;
}

// ---------------------------------------------------------------- giriş

/**
 * @param {object} p
 * @param {import('../oyun/mac.js').Mac} p.mac
 * @param {string[]} p.benim
 * @param {string[]} p.rakip
 * @param {Array<{ad:string, birincil?:boolean, fn:() => void}>} p.eylemler
 */
export function sonucGoster({ mac, benim, rakip, eylemler }) {
  const kart = $('.sonuc-kart');
  const oz = macOzeti(mac, { benim, rakip });
  const kazandi = oz.kazanan === 0;
  const ayrinti = mac.mod === 'tam' || oz.uzatma;
  kart.classList.toggle('galibiyet', kazandi);
  kart.classList.toggle('maglubiyet', !kazandi);
  kart.classList.toggle('ayrintili', ayrinti);
  $('#sonuc-ust').textContent = `${MAC_TURU_ADLARI[oz.tur].toLocaleUpperCase('tr-TR')}${oz.uzatma ? ' · UZATMA' : ''}`;
  $('#sonuc-baslik').textContent = kazandi ? 'Kazandın' : 'Kaybettin';
  tabelaCiz(oz);
  const bilgi = $('#sonuc-bilgi');
  if (bilgi) bilgi.textContent = bilgiMetni(oz);
  $('#sonuc-cumle').textContent = oz.cumle;
  const ey = $('#sonuc-eylemler');
  ey.textContent = '';
  for (const e of eylemler) {
    const b = el('button', { type: 'button', sinif: `eylem kucuk ${e.birincil ? 'birincil' : 'ikincil-eylem'}`, metin: e.ad });
    b.addEventListener('click', e.fn);
    ey.append(b);
  }
  const detay = $('#sonuc-detay');
  detay.textContent = '';
  if (ayrinti) {
    if (oz.mvp) detay.append(mvpKarti(oz));
    detay.append(karsilastirma(oz));
    for (const t of oz.takimlar) detay.append(oyuncuTablosu(oz, t));
    detay.append(kisaltmalar());
  }
  const kaynak = (id) => (typeof mac.oyuncuKaynagi === 'function' ? mac.oyuncuKaynagi(id) : null) || oyuncuBul(id);
  if (mac.sonSut) detay.append(sonSutCizimi(mac.sonSut, kaynak));

  // Maç geçmişi (§13): yalnız biten maç, maç başına bir kez; depo hatası sonucu bozmaz
  if (mac.durum === 'bitti' && mac.sonuc && !kaydedilen.has(mac)) {
    kaydedilen.add(mac);
    try {
      const k = gecmisKaydi(mac, oz);
      if (k) gecmiseEkle(yerelDepo(), k);
    } catch (err) {
      console.warn('Maç geçmişi yazılamadı:', err);
    }
  }

  const baslik = $('#sonuc-baslik');
  requestAnimationFrame(() => baslik.focus({ preventScroll: true }));
  window.scrollTo?.({ top: 0 });
}
