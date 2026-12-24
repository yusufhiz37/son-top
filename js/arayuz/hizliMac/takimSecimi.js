// Hızlı Maç 1–2. adım: Takımını seç · Rakibini seç (PROMPT-07 §8).
// Masaüstü: iki yan (SEN turkuaz, RAKİP turuncu) ve ortada VS paneli. Dar ekranda adım adım:
// önce takımın, sonra rakibin, sonra karşılaştırma. Aynı takım iki tarafta olamaz.
import { takimBul, takimAdi, takimlariSuz } from '../../veri/takimlar.js';
import { nbaOyuncu } from '../../oyun/kadroYonetimi.js';
import { SURELER, hucumSuresi } from '../../oyun/macAyarlari.js';
import { POZ_SIRASI } from '../../veri/pozisyonlar.js';
import { amblemSvg } from '../amblem.js';
import { esc, takimAdParcalari, konferansAdi, grupAdi, cubuk, numaraMetni, dil, darEkranMi, takimDili } from './ortak.js';

const OK_SOL = '<svg viewBox="0 0 24 24" aria-hidden="true" class="ikon"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const OK_SAG = '<svg viewBox="0 0 24 24" aria-hidden="true" class="ikon"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const TARAF = {
  benim: { rozet: 'Sen', ad: 'Senin takımın', diger: 'rakip' },
  rakip: { rozet: 'Rakip', ad: 'Rakip takım', diger: 'benim' },
};

export class TakimSecimi {
  /** @param {HTMLElement} kok @param {import('./akis.js').HizliMacAkisi} a */
  constructor(kok, a) {
    this.kok = kok;
    this.a = a;
    this.konferans = 'hepsi';
    this.arama = '';
    this.karsilastirma = false;
    this._kur();
  }

  get odak() {
    return this.a.adim === 'rakip' ? 'rakip' : 'benim';
  }

  _kur() {
    const taraf = (t) => `<section class="hm-taraf ${t}" data-taraf="${t}" aria-labelledby="hm-taraf-${t}-ad">
        <header class="hm-taraf-ust">
          <span class="hm-rozet">${TARAF[t].rozet}</span>
          ${t === 'rakip' ? '<span class="hm-yz">Yapay zekâ</span>' : '<span class="hm-yz">Sen yönetirsin</span>'}
          <span class="hm-taraf-durum" aria-hidden="true"></span>
        </header>
        <div class="hm-gezgin">
          <button type="button" class="hm-ok" data-yon="-1" aria-label="${TARAF[t].ad}: önceki takım">${OK_SOL}</button>
          <div class="hm-buyuk-amblem"></div>
          <button type="button" class="hm-ok" data-yon="1" aria-label="${TARAF[t].ad}: sonraki takım">${OK_SAG}</button>
        </div>
        <div class="hm-taraf-icerik"></div>
      </section>`;
    this.kok.innerHTML = `
      <h3 class="hm-adim-baslik" tabindex="-1"></h3>
      <div class="hm-arac">
        <div class="hm-segment" role="group" aria-label="Konferans süzgeci">
          <button type="button" data-konf="hepsi" aria-pressed="true">Tümü</button>
          <button type="button" data-konf="dogu" aria-pressed="false">Doğu</button>
          <button type="button" data-konf="bati" aria-pressed="false">Batı</button>
        </div>
        <label class="hm-arama"><span class="gorunmez">Takım ara</span>
          <input type="search" class="hm-arama-girdi" placeholder="Takım ya da şehir ara" autocomplete="off" spellcheck="false"></label>
        <button type="button" class="metin-dugme" data-eylem="rastgele-benim">Rastgele takım</button>
        <button type="button" class="metin-dugme" data-eylem="rastgele-rakip">Rastgele rakip</button>
      </div>
      <div class="hm-serit-kap"><ul class="hm-serit" aria-label="Takım listesi"></ul></div>
      <p class="hm-uyari-satir" hidden></p>
      <div class="hm-eslesme" data-odak="benim">
        ${taraf('benim')}
        <div class="hm-vs">
          <div class="hm-vs-takimlar"></div>
          <p class="hm-vs-yazi" aria-hidden="true">VS</p>
          <dl class="hm-vs-kiyas" aria-label="Takım güçleri karşılaştırması"></dl>
          <p class="hm-vs-bilgi"><span class="hm-arena"><span class="arena-isaret" aria-hidden="true"></span>Kıyı Arena · Şile</span><span class="hm-vs-sure"></span></p>
          <div class="hm-vs-eylem"><button type="button" class="eylem birincil hm-devam"><span class="eylem-ad"></span><span class="eylem-not"></span></button></div>
        </div>
        ${taraf('rakip')}
      </div>`;
    this.$ = (s) => this.kok.querySelector(s);
    this.eslesme = this.$('.hm-eslesme');
    this.serit = this.$('.hm-serit');

    this.$('.hm-segment').addEventListener('click', (e) => {
      const d = e.target.closest('[data-konf]');
      if (!d) return;
      this.konferans = d.dataset.konf;
      for (const b of this.kok.querySelectorAll('[data-konf]')) b.setAttribute('aria-pressed', String(b === d));
      this._seritCiz();
      this.a.duyur(`${d.textContent} takımları listeleniyor: ${this._liste().length} takım.`);
    });
    const arama = this.$('.hm-arama-girdi');
    arama.addEventListener('input', () => {
      this.arama = arama.value;
      this._seritCiz();
    });
    arama.addEventListener('keydown', (e) => {
      // Enter: listedeki ilk uygun takımı seç
      if (e.key !== 'Enter') return;
      const ilk = this._liste().find((t) => t.kimlik !== this.a.secim[TARAF[this.odak].diger].takim);
      if (ilk) this.a.takimSec(this.odak, ilk.kimlik);
    });
    this.kok.querySelector('[data-eylem="rastgele-benim"]').addEventListener('click', () => this.a.rastgele('benim', this.konferans));
    this.kok.querySelector('[data-eylem="rastgele-rakip"]').addEventListener('click', () => this.a.rastgele('rakip', this.konferans));

    this.serit.addEventListener('click', (e) => {
      const d = e.target.closest('[data-kimlik]');
      if (!d) return;
      this.a.takimSec(this.odak, d.dataset.kimlik);
    });

    for (const t of ['benim', 'rakip']) {
      const bolum = this.kok.querySelector(`.hm-taraf.${t}`);
      bolum.querySelector('.hm-gezgin').addEventListener('click', (e) => {
        const ok = e.target.closest('.hm-ok');
        if (!ok) return;
        this._odakla(t);
        this.kaydir(t, Number(ok.dataset.yon));
      });
      // Pasif tarafa dokunmak o tarafı seçime açar
      bolum.addEventListener('pointerdown', () => this._odakla(t));
      bolum.addEventListener('focusin', () => this._odakla(t));
      this._kaydirmaKur(bolum, t);
    }
    this.$('.hm-devam').addEventListener('click', () => this.devam());
  }

  /** Dokunmatik kaydırma (swipe): sola → sonraki, sağa → önceki takım */
  _kaydirmaKur(el, taraf) {
    let bas = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      bas = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    const bit = (e) => {
      if (!bas || e.pointerId !== bas.id) return;
      const dx = e.clientX - bas.x;
      const dy = e.clientY - bas.y;
      bas = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) this.kaydir(taraf, dx < 0 ? 1 : -1);
    };
    el.addEventListener('pointerup', bit);
    el.addEventListener('pointercancel', () => (bas = null));
  }

  _odakla(taraf) {
    if (this.a.adim !== taraf && (this.a.adim === 'takim' || this.a.adim === 'rakip')) {
      this.a.adimaGit(taraf === 'benim' ? 'takim' : 'rakip', { odakla: false });
    }
  }

  _liste() {
    return takimlariSuz({ konferans: this.konferans, arama: this.arama });
  }

  /** Aktif tarafın takımını süzülmüş listede ileri/geri al (öteki tarafın takımı atlanır) */
  kaydir(taraf, yon) {
    const diger = this.a.secim[TARAF[taraf].diger].takim;
    let l = this._liste().filter((t) => t.kimlik !== diger);
    if (!l.length) l = takimlariSuz({}).filter((t) => t.kimlik !== diger);
    const simdi = this.a.secim[taraf].takim;
    const i = l.findIndex((t) => t.kimlik === simdi);
    const j = i < 0 ? (yon > 0 ? 0 : l.length - 1) : (i + yon + l.length) % l.length;
    this.a.takimSec(taraf, l[j].kimlik);
  }

  /** Adım değişince ya da ekran açılınca */
  goster() {
    const odak = this.odak;
    if (odak === 'benim') this.karsilastirma = false;
    this.eslesme.dataset.odak = odak;
    this.eslesme.classList.toggle('karsilastirma', this.karsilastirma);
    this.$('.hm-adim-baslik').textContent = this.karsilastirma ? 'Karşılaştırma' : odak === 'benim' ? 'Takımını seç' : 'Rakibini seç';
    for (const t of ['benim', 'rakip']) {
      const b = this.kok.querySelector(`.hm-taraf.${t}`);
      b.classList.toggle('aktif', t === odak);
      b.querySelector('.hm-taraf-durum').textContent = t === odak ? 'Seçiliyor' : '';
    }
    if (!this._cizildi) {
      this.tarafGuncelle('benim');
      this.tarafGuncelle('rakip');
      this._cizildi = true;
    }
    this._seritCiz();
    this._vsGuncelle();
    this.uyari('');
  }

  uyari(metin) {
    const el = this.$('.hm-uyari-satir');
    el.textContent = metin;
    el.hidden = !metin;
  }

  /** Bir tarafın takım kartını yeniden çizer (yalnız o taraf) */
  tarafGuncelle(taraf) {
    const k = this.a.secim[taraf].takim;
    const t = takimBul(k);
    const oz = this.a.ozet(taraf);
    const bolum = this.kok.querySelector(`.hm-taraf.${taraf}`);
    const { sehir, kisa } = takimAdParcalari(t);
    bolum.style.setProperty('--takim-ana', t.renk.ana);
    bolum.style.setProperty('--takim-ikinci', t.renk.ikinci);
    bolum.querySelector('.hm-buyuk-amblem').innerHTML = amblemSvg(t, { sinif: 'amblem' });
    const g = oz.guc;
    const yildiz = oz.yildizlar.map((o) => `<li><span class="hm-no">${esc(numaraMetni(o))}</span><span class="hm-ad" lang="${dil(o)}" title="${esc(o.ad)}">${esc(o.ad)}</span><span class="hm-poz">${esc(o.poz)}</span><span class="hm-genel">${o.genel}</span></li>`).join('');
    const bes = oz.ilkBes.map((id, i) => {
      const o = nbaOyuncu(id);
      return `<li><span class="hm-poz">${POZ_SIRASI[i]}</span><span class="hm-ad" lang="${dil(o)}">${esc(o.kisa)}</span><span class="hm-genel">${o.genel}</span></li>`;
    }).join('');
    bolum.querySelector('.hm-taraf-icerik').innerHTML = `
      <p class="hm-sehir">${esc(sehir)}</p>
      <h4 class="hm-takim-ad" id="hm-taraf-${taraf}-ad"><span class="gorunmez">${TARAF[taraf].ad}: ${esc(sehir)} </span><span lang="${takimDili()}">${esc(kisa)}</span></h4>
      <p class="hm-konf">${esc(konferansAdi(t))} · ${esc(grupAdi(t))}</p>
      <ul class="hm-renkler" aria-label="Takım renkleri">
        <li style="--r:${t.renk.ana}"><span class="gorunmez">Ana renk</span></li><li style="--r:${t.renk.ikinci}"><span class="gorunmez">İkinci renk</span></li><li style="--r:${t.renk.ucuncu}"><span class="gorunmez">Üçüncü renk</span></li>
      </ul>
      <dl class="hm-guc">
        <div class="genel"><dt>Genel</dt><dd><span class="hm-sayi">${g.genel}</span>${cubuk(g.genel)}</dd></div>
        <div><dt>Hücum</dt><dd><span class="hm-sayi">${g.hucum}</span>${cubuk(g.hucum)}</dd></div>
        <div><dt>Savunma</dt><dd><span class="hm-sayi">${g.savunma}</span>${cubuk(g.savunma)}</dd></div>
      </dl>
      <p class="hm-tarz"><span class="hm-tarz-ad">${esc(g.tarz.ad)}</span> <span class="hm-tarz-not">${esc(g.tarz.aciklama)}</span></p>
      <div class="hm-listeler">
        <section><h5>Öne çıkanlar</h5><ol class="hm-oyuncu-liste">${yildiz}</ol></section>
        <section><h5>İlk beş</h5><ol class="hm-oyuncu-liste bes">${bes}</ol></section>
      </div>`;
    this._seritIsaretle();
    this._vsGuncelle();
  }

  _seritCiz() {
    const l = this._liste();
    this.serit.innerHTML = l.length
      ? l.map((t) => `<li><button type="button" class="hm-serit-oge" data-kimlik="${t.kimlik}" title="${esc(takimAdi(t))}">
          ${amblemSvg(t, { dekoratif: true })}<span class="hm-serit-ad${Math.max(...takimAdi(t, false).split(/\s+/).map((s) => s.length)) > 10 ? ' uzun' : ''}">${esc(takimAdi(t, false))}</span><span class="gorunmez hm-serit-durum"></span></button></li>`).join('')
      : '<li class="hm-serit-bos">Aramaya uyan takım yok.</li>';
    this._seritIsaretle();
  }

  _seritIsaretle() {
    const odak = this.odak;
    const benim = this.a.secim.benim.takim;
    const rakip = this.a.secim.rakip.takim;
    let secili = null;
    for (const b of this.serit.querySelectorAll('[data-kimlik]')) {
      const k = b.dataset.kimlik;
      const bu = k === this.a.secim[odak].takim;
      const diger = k === this.a.secim[TARAF[odak].diger].takim;
      b.setAttribute('aria-pressed', String(bu));
      b.classList.toggle('benim', k === benim);
      b.classList.toggle('rakip', k === rakip);
      b.setAttribute('aria-disabled', String(diger));
      b.querySelector('.hm-serit-durum').textContent = k === benim ? ', senin takımın' : k === rakip ? ', rakip takım' : '';
      if (bu) secili = b;
    }
    if (secili && this.kok.offsetParent !== null) {
      // Seçili takım şeritte görünsün (sayfa dikey kaymaz)
      const kap = this.serit;
      const r = secili.getBoundingClientRect();
      const rk = kap.getBoundingClientRect();
      if (r.left < rk.left || r.right > rk.right) kap.scrollLeft += r.left - rk.left - (rk.width - r.width) / 2;
    }
  }

  _vsGuncelle() {
    const ob = this.a.ozet('benim').guc;
    const or = this.a.ozet('rakip').guc;
    const satir = (ad, a, b) => `<div class="hm-kiyas-satir"><dt>${ad}</dt>
        <dd class="a${a > b ? ' ustun' : ''}"><span class="hm-sayi">${a}</span>${cubuk(a, { sinif: 'ters a' })}</dd>
        <dd class="b${b > a ? ' ustun' : ''}">${cubuk(b, { sinif: 'b' })}<span class="hm-sayi">${b}</span></dd></div>`;
    this.$('.hm-vs-kiyas').innerHTML = satir('Genel', ob.genel, or.genel) + satir('Hücum', ob.hucum, or.hucum) + satir('Savunma', ob.savunma, or.savunma);
    const tb = takimBul(this.a.secim.benim.takim);
    const tr = takimBul(this.a.secim.rakip.takim);
    this.$('.hm-vs-takimlar').innerHTML = `<div class="benim">${amblemSvg(tb, { dekoratif: true })}<span>${esc(takimAdi(tb))}</span></div>
      <div class="rakip">${amblemSvg(tr, { dekoratif: true })}<span>${esc(takimAdi(tr))}</span></div>`;
    const sure = SURELER.find((s) => s.saniye === this.a.secim.sure);
    this.$('.hm-vs-sure').textContent = `${sure ? sure.ad : `${this.a.secim.sure} saniye`} · hücum ${hucumSuresi(this.a.secim.sure)} sn`;
    const d = this.$('.hm-devam');
    const dar = darEkranMi();
    let ad;
    let not;
    if (this.odak === 'benim') {
      ad = 'Rakibini seç';
      not = `${takimAdi(tb)} ile devam`;
    } else if (dar && !this.karsilastirma) {
      ad = 'Karşılaştır';
      not = 'İki takımı yan yana gör';
    } else {
      ad = 'Formalara geç';
      not = `${takimAdi(tb)} – ${takimAdi(tr)}`;
    }
    d.querySelector('.eylem-ad').textContent = ad;
    d.querySelector('.eylem-not').textContent = not;
  }

  devam() {
    if (this.odak === 'benim') {
      this.a.adimaGit('rakip');
      return;
    }
    if (darEkranMi() && !this.karsilastirma) {
      this.karsilastirma = true;
      this.goster();
      this.$('.hm-adim-baslik').focus({ preventScroll: true });
      this.a.duyur('Karşılaştırma. Genel, hücum ve savunma güçleri yan yana.');
      return;
    }
    this.karsilastirma = false;
    this.a.adimaGit('forma');
  }

  /** Escape / Geri: karşılaştırma açıksa kapanır; true → işlendi */
  geri() {
    if (this.karsilastirma) {
      this.karsilastirma = false;
      this.goster();
      return true;
    }
    return false;
  }
}
