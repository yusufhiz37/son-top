// Oyuncu detay paneli ve oyuncu karşılaştırma penceresi (PROMPT-07 §10, §11).
// Fotoğraf yoktur: forma numaralı özgün bir forma grafiği gösterilir. Gerçek istatistik (kaynaktan okunan
// maç başı değerler) oyun puanlarından ayrı kutuda durur; tahmini değerler açıkça etiketlenir.
import { takimBul, takimAdi } from '../../veri/takimlar.js';
import { nbaOyuncu, takimOyunculari } from '../../oyun/kadroYonetimi.js';
import { YETENEK_GRUPLARI, gucluZayif } from '../../oyun/oyuncuPuanlama.js';
import { amblemSvg } from '../amblem.js';
import { formaSvg } from './formaCizim.js';
import { esc, cubuk, ondalik, yuzde, numaraMetni, dil, pozAdi, alanAdi } from './ortak.js';

const KAPAT_IKON = '<svg viewBox="0 0 24 24" aria-hidden="true" class="ikon"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

const bilinmiyor = '<span class="hm-bilinmiyor">bilinmiyor</span>';

function tarih(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : null;
}

/** Gerçek istatistik alanları (kaynakta varsa gösterilir) */
const ISTATISTIK = [
  ['mac', 'Maç', (v) => String(v)],
  ['ilkBes', 'İlk beşte', (v) => String(v)],
  ['dakika', 'Dakika', (v) => ondalik(v)],
  ['sayi', 'Sayı', (v) => ondalik(v)],
  ['ribaund', 'Ribaund', (v) => ondalik(v)],
  ['asist', 'Asist', (v) => ondalik(v)],
  ['topCalma', 'Top çalma', (v) => ondalik(v)],
  ['blok', 'Blok', (v) => ondalik(v)],
  ['topKaybi', 'Top kaybı', (v) => ondalik(v)],
  ['sahaYuzde', 'Saha isabeti', yuzde],
  ['ucSayiYuzde', 'Üçlük isabeti', yuzde],
  ['serbestYuzde', 'Serbest atış', yuzde],
];

export function pozMetni(o) {
  const ik = (o.ikincil || []).filter((p) => p !== o.poz);
  return ik.length ? `${o.poz} (ayrıca ${ik.join(', ')})` : o.poz;
}

/** Etiketler: iki yönlü sözleşme, tahmini değerler */
export function oyuncuEtiketleri(o, kisa = false) {
  let s = '';
  if (o.ikiYonlu) s += `<span class="hm-etiket iki-yonlu" title="İki yönlü sözleşme">${kisa ? 'İki yönlü' : 'İki yönlü sözleşme'}</span>`;
  if (o.tahmini) s += `<span class="hm-etiket tahmini" title="İstatistik yetersiz: değerler pozisyon ve boydan tahmin edildi">${kisa ? 'Tahmini' : 'Tahmini değerler'}</span>`;
  return s;
}

function istatistikKutusu(o) {
  const s = o.istatistik;
  const kaynak = o.istatistikKaynagi ? alanAdi(o.istatistikKaynagi) : '';
  const baslik = `<h3 class="hm-detay-alt">Gerçek istatistik <small>${esc(s?.sezon || '2026-27')} maç başı${kaynak ? ` · kaynak: ${esc(kaynak)}` : ''}</small></h3>`;
  if (!s) return `<section class="hm-ist-kutu">${baslik}<p class="hm-not">Bu sezon için maç istatistiği yok (bilinmiyor). Oyun puanları pozisyon ve boydan tahmin edildi.</p></section>`;
  const satirlar = ISTATISTIK.map(([k, ad, f]) => `<div><dt>${ad}</dt><dd>${s[k] == null ? bilinmiyor : esc(f(s[k]))}</dd></div>`).join('');
  return `<section class="hm-ist-kutu">${baslik}<dl class="hm-ist">${satirlar}</dl></section>`;
}

function yetenekGruplari(o) {
  return YETENEK_GRUPLARI.map(([kod, ad, liste]) => `<section class="hm-yetenek-grup" data-grup="${kod}">
      <h4>${ad}</h4>
      <dl>${liste.map(([k, yad]) => `<div class="hm-yetenek"><dt>${yad}</dt><dd>${cubuk(o.beceri[k])}<span class="hm-sayi">${o.beceri[k]}</span></dd></div>`).join('')}</dl>
    </section>`).join('');
}

function ayniPozisyon(o) {
  const l = takimOyunculari(o.takim).filter((x) => x.poz === o.poz);
  if (l.length < 2) return `<p class="hm-not">Takımda başka ${esc(o.poz)} yok.</p>`;
  const satir = (x) => `<tr class="${x.id === o.id ? 'bu' : ''}">
      <th scope="row"><span lang="${dil(x)}">${esc(x.ad)}</span>${x.id === o.id ? ' <span class="gorunmez">(bu oyuncu)</span>' : ''}</th>
      <td>${x.genel}${x.tahmini ? '<span class="hm-yildiz" title="Tahmini" aria-label="tahmini">*</span>' : ''}</td><td>${x.hucum}</td><td>${x.savunma}</td>
      <td class="hm-cubuk-hucre">${cubuk(x.genel)}</td></tr>`;
  return `<table class="hm-tablo hm-ayni-poz"><caption class="gorunmez">Aynı pozisyondaki takım arkadaşları</caption>
    <thead><tr><th scope="col">Oyuncu</th><th scope="col">Genel</th><th scope="col">Hücum</th><th scope="col">Savunma</th><th scope="col"><span class="gorunmez">Genel çubuğu</span></th></tr></thead>
    <tbody>${l.map(satir).join('')}</tbody></table>`;
}

/** Detay panelinin içi */
export function oyuncuDetayHtml(o) {
  const t = takimBul(o.takim);
  const gz = gucluZayif(o.beceri);
  const dogum = tarih(o.dogumTarihi);
  const forma = formaSvg(t.formalar.ic, { yon: 'arka', numara: o.numara, soyad: o.kisa, etiket: `${numaraMetni(o)} numaralı forma`, sinif: 'forma-2b hm-detay-forma' });
  return `<div class="hm-detay-ust">
      <div class="hm-detay-grafik">${forma}</div>
      <div class="hm-detay-kimlik">
        <p class="hm-detay-takim">${amblemSvg(t, { dekoratif: true, sinif: 'amblem hm-mini-amblem' })}<span>${esc(takimAdi(t))}</span></p>
        <p class="hm-detay-poz">No ${esc(numaraMetni(o))} · ${esc(pozMetni(o))} · ${esc(o.yetenek?.ad || '')}</p>
        <p class="hm-etiketler">${oyuncuEtiketleri(o)}</p>
        <dl class="hm-olcu">
          <div><dt>Boy</dt><dd>${o.boyCm ? `${o.boyCm} cm` : bilinmiyor}</dd></div>
          <div><dt>Kilo</dt><dd>${o.kiloKg ? `${o.kiloKg} kg` : bilinmiyor}</dd></div>
          <div><dt>Yaş</dt><dd>${o.yas != null ? `${o.yas}${dogum ? ` <small>(${dogum})</small>` : ''}` : bilinmiyor}</dd></div>
          <div><dt>Ülke</dt><dd>${o.ulke ? esc(o.ulke) : bilinmiyor}</dd></div>
        </dl>
      </div>
      <dl class="hm-puanlar" aria-label="Oyun puanları">
        <div class="genel"><dt>Genel</dt><dd>${o.genel}</dd></div>
        <div><dt>Hücum</dt><dd>${o.hucum}</dd></div>
        <div><dt>Savunma</dt><dd>${o.savunma}</dd></div>
      </dl>
    </div>
    <p class="hm-not">Oyun puanları (0–99) SON TOP formülleriyle hesaplanır, gerçek istatistik değildir.${o.tahmini ? ' Bu oyuncunun istatistiği yetersiz olduğu için değerler <strong>tahminidir</strong>.' : ''}</p>
    <div class="hm-yetenekler">${yetenekGruplari(o)}</div>
    <div class="hm-detay-ikili">
      <section><h3 class="hm-detay-alt">Güçlü yönler</h3><ul class="hm-gz guclu">${gz.guclu.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></section>
      <section><h3 class="hm-detay-alt">Zayıf yönler</h3><ul class="hm-gz zayif">${gz.zayif.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></section>
    </div>
    <section><h3 class="hm-detay-alt">Aynı pozisyondaki takım arkadaşları <small>${esc(pozAdi(o.poz))}</small></h3>${ayniPozisyon(o)}</section>
    ${istatistikKutusu(o)}`;
}

/** Ortak pencere kabuğu (yerel <dialog>; Escape ve kapat düğmesi kapatır, odak açan düğmeye döner) */
class Pencere {
  constructor(kok, sinif) {
    this.d = document.createElement('dialog');
    this.d.className = `diyalog genis hm-pencere ${sinif}`;
    this.d.innerHTML = `<div class="diyalog-ic">
        <div class="diyalog-baslik-satir"><h2 class="bolum-baslik hm-pencere-baslik"></h2>
          <button type="button" class="kapat-dugme" aria-label="Kapat">${KAPAT_IKON}</button></div>
        <div class="hm-pencere-govde"></div></div>`;
    this.d.setAttribute('aria-labelledby', `${sinif}-baslik`);
    this.d.querySelector('.hm-pencere-baslik').id = `${sinif}-baslik`;
    this.govde = this.d.querySelector('.hm-pencere-govde');
    this.baslik = this.d.querySelector('.hm-pencere-baslik');
    this.d.querySelector('.kapat-dugme').addEventListener('click', () => this.kapat());
    // Arka plana tıklayınca kapanır
    this.d.addEventListener('click', (e) => {
      if (e.target === this.d) this.kapat();
    });
    this.d.addEventListener('close', () => {
      const d = this._donus;
      this._donus = null;
      if (d?.isConnected) d.focus({ preventScroll: true });
    });
    kok.appendChild(this.d);
  }

  get acik() {
    return this.d.open;
  }

  _ac() {
    this._donus = document.activeElement;
    if (!this.d.open) this.d.showModal();
    this.govde.scrollTop = 0;
    this.d.querySelector('.kapat-dugme').focus({ preventScroll: true });
  }

  kapat() {
    if (this.d.open) this.d.close();
  }
}

export class OyuncuPenceresi extends Pencere {
  constructor(kok) {
    super(kok, 'hm-detay');
  }

  ac(id) {
    const o = nbaOyuncu(id);
    if (!o) return;
    this.baslik.innerHTML = `<span lang="${dil(o)}">${esc(o.ad)}</span>`;
    this.govde.innerHTML = oyuncuDetayHtml(o);
    this._ac();
  }
}

/** İki oyuncu yan yana: genel/hücum/savunma ve 22 yetenek çubuğu */
export class KarsilastirmaPenceresi extends Pencere {
  constructor(kok) {
    super(kok, 'hm-karsilastir');
    this.baslik.textContent = 'Oyuncu karşılaştır';
    this.govde.innerHTML = `<div class="hm-kar-secim">
        <label class="hm-alan a"><span>Birinci oyuncu</span><select class="hm-kar-a"></select></label>
        <label class="hm-alan b"><span>İkinci oyuncu</span><select class="hm-kar-b"></select></label>
      </div><div class="hm-kar-tablo" aria-live="polite"></div>`;
    this.a = this.govde.querySelector('.hm-kar-a');
    this.b = this.govde.querySelector('.hm-kar-b');
    this.tablo = this.govde.querySelector('.hm-kar-tablo');
    this.a.addEventListener('change', () => this._ciz());
    this.b.addEventListener('change', () => this._ciz());
  }

  ac(takimKimligi, aId, bId) {
    const l = takimOyunculari(takimKimligi);
    const secenek = (o) => `<option value="${esc(o.id)}">${esc(o.ad)} · ${esc(o.poz)} · ${o.genel}</option>`;
    const html = l.map(secenek).join('');
    this.a.innerHTML = html;
    this.b.innerHTML = html;
    const a = l.find((o) => o.id === aId) || l[0];
    // İkinci oyuncu verilmezse aynı pozisyondaki en iyi takım arkadaşı
    const b = l.find((o) => o.id === bId && o.id !== a.id) || l.find((o) => o.id !== a.id && o.poz === a.poz) || l.find((o) => o.id !== a.id);
    this.a.value = a.id;
    this.b.value = b.id;
    this._ciz();
    this._ac();
  }

  _ciz() {
    const a = nbaOyuncu(this.a.value);
    const b = nbaOyuncu(this.b.value);
    if (!a || !b) return;
    const satir = (ad, va, vb) => `<tr><td class="a"><span class="hm-sayi">${va}</span>${cubuk(va, { sinif: 'ters a' })}</td>
        <th scope="row">${ad}</th><td class="b">${cubuk(vb, { sinif: 'b' })}<span class="hm-sayi">${vb}</span></td></tr>`;
    let govde = satir('Genel', a.genel, b.genel) + satir('Hücum', a.hucum, b.hucum) + satir('Savunma', a.savunma, b.savunma);
    for (const [, gad, liste] of YETENEK_GRUPLARI) {
      govde += `<tr class="grup"><th colspan="3" scope="colgroup">${gad}</th></tr>`;
      govde += liste.map(([k, yad]) => satir(yad, a.beceri[k], b.beceri[k])).join('');
    }
    this.tablo.innerHTML = `<table class="hm-tablo hm-kar">
      <caption class="gorunmez">${esc(a.ad)} ile ${esc(b.ad)} karşılaştırması</caption>
      <thead><tr><th scope="col" class="a"><span lang="${dil(a)}">${esc(a.kisa)}</span> <small>${esc(a.poz)}</small>${a.tahmini ? ' <span class="hm-etiket tahmini">Tahmini</span>' : ''}</th>
        <th scope="col"><span class="gorunmez">Değer</span></th>
        <th scope="col" class="b"><span lang="${dil(b)}">${esc(b.kisa)}</span> <small>${esc(b.poz)}</small>${b.tahmini ? ' <span class="hm-etiket tahmini">Tahmini</span>' : ''}</th></tr></thead>
      <tbody>${govde}</tbody></table>`;
  }
}
