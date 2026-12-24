// Hızlı Maç 4. adım: Kadro ve ilk beş (PROMPT-07 §10).
// Yukarıdan bakan yarım saha, beş yer (PG, SG, SF, PF, C) ve ayrı yedek listesi. Oyuncu değiştirmenin üç yolu:
//   (a) sürükle-bırak (pointer olayları; fare ve dokunmatik — dokunmatikte yedek satırının tutamağından),
//   (b) dokun/tıkla → seç → hedefe dokun, (c) klavye: düğmeler aynı seç-hedef akışını Enter/Boşluk ile yapar.
// Değişiklik TakimKadrosu ile yapılır: aynı oyuncu iki yerde olamaz, sahada hep beş geçerli oyuncu kalır.
import { takimBul, takimAdi } from '../../veri/takimlar.js';
import { POZ_SIRASI, POZ_ADLARI, pozisyonUyumu } from '../../veri/pozisyonlar.js';
import { nbaOyuncu, takimOyunculari } from '../../oyun/kadroYonetimi.js';
import { enIyiIlkBes } from '../../oyun/ilkBes.js';
import { ilkBesKaydet, ilkBesYukle } from '../../oyun/secimKaydi.js';
import { oyuncuEtiketleri } from './oyuncuDetay.js';
import { esc, numaraMetni, dil, cubuk } from './ortak.js';

const TUTAMAK = '<svg viewBox="0 0 24 24" aria-hidden="true" class="ikon"><g fill="currentColor"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></g></svg>';

// Yarım saha (15 m × 14 m, 10 birim = 1 m); pota üstte
const SAHA_SVG = `<svg class="hm-saha-svg" viewBox="0 0 150 140" aria-hidden="true" preserveAspectRatio="none">
  <rect x="1.5" y="1.5" width="147" height="137" fill="none" stroke="currentColor" stroke-width="1.2"/>
  <rect x="50.5" y="1.5" width="49" height="58.5" fill="currentColor" fill-opacity="0.1" stroke="currentColor" stroke-width="1"/>
  <path d="M57 60 A18 18 0 0 0 93 60" fill="none" stroke="currentColor" stroke-width="1"/>
  <path d="M57 60 A18 18 0 0 1 93 60" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3 3"/>
  <path d="M9 1.5 V31.9 A67.5 67.5 0 0 0 141 31.9 V1.5" fill="none" stroke="currentColor" stroke-width="1.2"/>
  <path d="M62.5 17.75 A12.5 12.5 0 0 0 87.5 17.75" fill="none" stroke="currentColor" stroke-width="0.8"/>
  <line x1="66" y1="13.5" x2="84" y2="13.5" stroke="currentColor" stroke-width="1.6"/>
  <circle cx="75" cy="17.75" r="2.4" fill="none" stroke="#FF6B24" stroke-width="1.4"/>
  <path d="M57 138.5 A18 18 0 0 1 93 138.5" fill="none" stroke="currentColor" stroke-width="1"/>
</svg>`;

const SIRALAR = {
  guc: (a, b) => b.genel - a.genel || a.ad.localeCompare(b.ad),
  poz: (a, b) => POZ_SIRASI.indexOf(a.poz) - POZ_SIRASI.indexOf(b.poz) || b.genel - a.genel,
  numara: (a, b) => (a.numara == null ? 999 : Number(a.numara) + (a.numara.length > 1 && a.numara[0] === '0' ? -0.5 : 0))
    - (b.numara == null ? 999 : Number(b.numara) + (b.numara.length > 1 && b.numara[0] === '0' ? -0.5 : 0)),
};

export class KadroDuzeni {
  constructor(kok, a) {
    this.kok = kok;
    this.a = a;
    this.taraf = 'benim';
    this.secili = null; // { tur: 'yuva', slot } | { tur: 'yedek', id }
    this.suzgec = 'hepsi';
    this.sira = 'guc';
    this._kur();
  }

  get kadro() {
    return this.a.kadrolar[this.taraf];
  }

  get salt() {
    return this.taraf === 'rakip';
  }

  _kur() {
    this.kok.innerHTML = `
      <h3 class="hm-adim-baslik" tabindex="-1">Kadro ve ilk beş</h3>
      <div class="hm-segment hm-kadro-sekme" role="group" aria-label="Gösterilen kadro">
        <button type="button" data-taraf="benim" aria-pressed="true">Senin kadron</button>
        <button type="button" data-taraf="rakip" aria-pressed="false">Rakibin ilk beşi</button>
      </div>
      <div class="hm-kadro-duzen">
        <section class="hm-saha-bolum" aria-labelledby="hm-saha-baslik">
          <h4 class="hm-bolum-ad" id="hm-saha-baslik">İlk beş <small class="hm-kadro-takim"></small></h4>
          <div class="hm-saha">${SAHA_SVG}<ol class="hm-yuvalar" aria-label="Saha yerleri"></ol></div>
          <dl class="hm-kadro-guc"></dl>
          <ul class="hm-uyarilar" aria-label="Pozisyon uyarıları"></ul>
        </section>
        <section class="hm-yedek-bolum" aria-labelledby="hm-yedek-baslik">
          <h4 class="hm-bolum-ad" id="hm-yedek-baslik">Yedekler <small class="hm-yedek-sayi"></small></h4>
          <div class="hm-yedek-arac">
            <div class="hm-segment kucuk hm-poz-suz" role="group" aria-label="Pozisyona göre süz">
              <button type="button" data-suz="hepsi" aria-pressed="true">Tümü</button>
              ${POZ_SIRASI.map((p) => `<button type="button" data-suz="${p}" aria-pressed="false" title="${POZ_ADLARI[p]}">${p}</button>`).join('')}
            </div>
            <label class="hm-alan hm-sirala-alan"><span>Sırala</span>
              <select class="hm-sirala"><option value="guc">Güce göre</option><option value="poz">Pozisyona göre</option><option value="numara">Numaraya göre</option></select></label>
          </div>
          <ul class="hm-yedekler" aria-label="Yedek oyuncular"></ul>
        </section>
      </div>
      <div class="hm-secim-durum" hidden>
        <p class="hm-secim-metin"></p>
        <button type="button" class="metin-dugme hm-vazgec">Vazgeç</button>
      </div>
      <p class="hm-rakip-not" hidden>Rakip bu ilk beşle oynar (kaydettiğin beş ya da varsayılan). Oyunculara dokunarak ayrıntıyı görebilirsin.</p>
      <div class="hm-kadro-araclar" role="group" aria-label="Kadro araçları">
        <button type="button" class="metin-dugme" data-arac="enIyi">Otomatik en iyi beş</button>
        <button type="button" class="metin-dugme" data-arac="varsayilan">Varsayılana dön</button>
        <button type="button" class="metin-dugme" data-arac="karsilastir">Oyuncu karşılaştır</button>
        <button type="button" class="metin-dugme" data-arac="detay">Oyuncu detayı</button>
        <button type="button" class="metin-dugme" data-arac="kaydet">İlk beşi kaydet</button>
      </div>
      <p class="hm-kayit-durum"></p>
      <footer class="hm-alt">
        <button type="button" class="metin-dugme hm-geri-dugme"><span aria-hidden="true">←</span> Geri</button>
        <button type="button" class="eylem kucuk birincil hm-ileri">Maç ayarlarına geç <span aria-hidden="true">→</span></button>
      </footer>`;
    this.$ = (s) => this.kok.querySelector(s);
    this.yuvalar = this.$('.hm-yuvalar');
    this.yedekler = this.$('.hm-yedekler');
    this.yuvalar.innerHTML = POZ_SIRASI.map((p, i) => `<li><button type="button" class="hm-yuva" data-slot="${i}" data-surukle="yuva" aria-pressed="false"></button></li>`).join('');

    this.$('.hm-kadro-sekme').addEventListener('click', (e) => {
      const d = e.target.closest('[data-taraf]');
      if (!d || d.dataset.taraf === this.taraf) return;
      this.taraf = d.dataset.taraf;
      this.secili = null;
      this.goster();
      this.a.duyur(this.salt ? `Rakibin ilk beşi: ${takimAdi(takimBul(this.kadro.takim))}.` : 'Senin kadron.');
    });
    this.$('.hm-poz-suz').addEventListener('click', (e) => {
      const d = e.target.closest('[data-suz]');
      if (!d) return;
      this.suzgec = d.dataset.suz;
      for (const b of this.kok.querySelectorAll('[data-suz]')) b.setAttribute('aria-pressed', String(b === d));
      this._yedekleriCiz();
    });
    this.$('.hm-sirala').addEventListener('change', (e) => {
      this.sira = e.target.value;
      this._yedekleriCiz();
    });
    this.yuvalar.addEventListener('click', (e) => {
      if (this._tikEngel) return;
      const y = e.target.closest('.hm-yuva');
      if (!y) return;
      const slot = Number(y.dataset.slot);
      if (this.salt) this.a.detay.ac(this.kadro.sahada[slot]);
      else this._tikla({ tur: 'yuva', slot });
    });
    this.yedekler.addEventListener('click', (e) => {
      if (this._tikEngel) return;
      const detay = e.target.closest('.hm-yedek-detay');
      if (detay) {
        this.a.detay.ac(detay.dataset.id);
        return;
      }
      const s = e.target.closest('.hm-yedek-sec');
      if (!s) return;
      if (this.salt) this.a.detay.ac(s.dataset.id);
      else this._tikla({ tur: 'yedek', id: s.dataset.id });
    });
    this.$('.hm-vazgec').addEventListener('click', () => this._secimiBirak(true));
    this.$('.hm-kadro-araclar').addEventListener('click', (e) => {
      const d = e.target.closest('[data-arac]');
      if (d) this._arac(d.dataset.arac);
    });
    this.$('.hm-geri-dugme').addEventListener('click', () => this.a.geri());
    this.$('.hm-ileri').addEventListener('click', () => this.a.adimaGit('ayarlar'));
    this._surukleKur();
  }

  goster() {
    for (const b of this.kok.querySelectorAll('.hm-kadro-sekme [data-taraf]')) b.setAttribute('aria-pressed', String(b.dataset.taraf === this.taraf));
    this.kok.classList.toggle('salt-okunur', this.salt);
    this.$('.hm-rakip-not').hidden = !this.salt;
    for (const d of this.kok.querySelectorAll('[data-arac="enIyi"], [data-arac="varsayilan"], [data-arac="kaydet"]')) d.hidden = this.salt;
    this.$('.hm-kadro-takim').textContent = takimAdi(takimBul(this.kadro.takim));
    this.guncelle();
  }

  /** Kadro değişince: yuvalar, yedekler, güç ve uyarılar */
  guncelle() {
    this._yuvalariCiz();
    this._yedekleriCiz();
    this._gucCiz();
    this._secimDurumu();
    this._kayitDurumu();
  }

  _yuvalariCiz() {
    const k = this.kadro;
    for (const b of this.yuvalar.querySelectorAll('.hm-yuva')) {
      const slot = Number(b.dataset.slot);
      const p = POZ_SIRASI[slot];
      const o = nbaOyuncu(k.sahada[slot]);
      const u = pozisyonUyumu(o, p);
      const kond = Math.round((k.kondisyon.get(o.id) ?? 1) * 100);
      const secili = this.secili?.tur === 'yuva' && this.secili.slot === slot;
      b.classList.toggle('secili', secili);
      b.classList.toggle('uyari', !!u.uyari);
      b.dataset.seviye = u.seviye;
      b.setAttribute('aria-pressed', String(secili));
      b.innerHTML = `<span class="hm-yuva-poz">${p}</span>
        <span class="hm-yuva-no">${esc(numaraMetni(o))}</span>
        <span class="hm-yuva-ad" lang="${dil(o)}">${esc(o.kisa)}</span>
        <span class="hm-yuva-alt"><span class="hm-yuva-oz">${esc(o.poz)}</span><span class="hm-yuva-genel">${o.genel}</span></span>
        <span class="hm-kondisyon" aria-hidden="true"><span style="width:${kond}%"></span></span>
        ${u.uyari ? '<span class="hm-yuva-uyari" aria-hidden="true">!</span>' : ''}`;
      b.setAttribute('aria-label', `${POZ_ADLARI[p]} yeri: ${o.ad}, numara ${numaraMetni(o)}, kendi pozisyonu ${o.poz}, genel ${o.genel}, kondisyon yüzde ${kond}.${u.uyari ? ` Uyarı: ${u.uyari}` : ''}${this.salt ? ' Ayrıntı için seç.' : ''}`);
    }
  }

  _yedekleriCiz() {
    const k = this.kadro;
    const sec = this.secili?.tur === 'yedek' ? this.secili.id : null;
    let l = k.yedekler.map(nbaOyuncu);
    const toplam = l.length;
    if (this.suzgec !== 'hepsi') l = l.filter((o) => o.poz === this.suzgec || (o.ikincil || []).includes(this.suzgec));
    l.sort(SIRALAR[this.sira] || SIRALAR.guc);
    this.$('.hm-yedek-sayi').textContent = this.suzgec === 'hepsi' ? `(${toplam})` : `(${l.length} / ${toplam})`;
    // Seçili bir saha yerine göre uyum ipucu: o yere uyan yedekler işaretlenir
    const hedefPoz = this.secili?.tur === 'yuva' ? POZ_SIRASI[this.secili.slot] : null;
    this.yedekler.innerHTML = l.length ? l.map((o) => {
      const uy = hedefPoz ? pozisyonUyumu(o, hedefPoz) : null;
      const kond = Math.round((k.kondisyon.get(o.id) ?? 1) * 100);
      return `<li class="hm-yedek${o.id === sec ? ' secili' : ''}${uy && !uy.uyari ? ' uygun' : ''}" data-id="${esc(o.id)}">
        ${this.salt ? '' : `<span class="hm-tutamak" data-surukle="yedek" data-id="${esc(o.id)}" aria-hidden="true" title="Sürükle">${TUTAMAK}</span>`}
        <button type="button" class="hm-yedek-sec" data-id="${esc(o.id)}" ${this.salt ? '' : `data-surukle="yedek" aria-pressed="${o.id === sec}"`}
          aria-label="${esc(o.ad)}, numara ${esc(numaraMetni(o))}, ${esc(o.poz)}, genel ${o.genel}, ${esc(o.yetenek?.ad || '')}, kondisyon yüzde ${kond}${o.ikiYonlu ? ', iki yönlü sözleşme' : ''}${o.tahmini ? ', tahmini değerler' : ''}${uy && !uy.uyari ? `, ${hedefPoz} yerine uygun` : ''}${this.salt ? '. Ayrıntı için seç.' : ''}">
          <span class="hm-no">${esc(numaraMetni(o))}</span>
          <span class="hm-yedek-kimlik"><span class="hm-ad" lang="${dil(o)}">${esc(o.ad)}</span>
            <span class="hm-yedek-alt">${esc(o.poz)}${(o.ikincil || []).length ? `<small>/${esc(o.ikincil.join('/'))}</small>` : ''} · ${esc(o.yetenek?.ad || '')} ${oyuncuEtiketleri(o, true)}</span></span>
          <span class="hm-genel">${o.genel}</span>
        </button>
        <button type="button" class="metin-dugme hm-yedek-detay" data-id="${esc(o.id)}" aria-label="${esc(o.ad)}: oyuncu detayı">Detay</button>
      </li>`;
    }).join('') : '<li class="hm-bos">Bu pozisyonda yedek yok.</li>';
  }

  _gucCiz() {
    const g = this.kadro.guc();
    this.$('.hm-kadro-guc').innerHTML = `
      <div><dt>Genel</dt><dd><span class="hm-sayi">${g.genel}</span>${cubuk(g.genel)}</dd></div>
      <div><dt>Hücum</dt><dd><span class="hm-sayi">${g.hucum}</span>${cubuk(g.hucum)}</dd></div>
      <div><dt>Savunma</dt><dd><span class="hm-sayi">${g.savunma}</span>${cubuk(g.savunma)}</dd></div>
      <div class="tarz"><dt>Tarz</dt><dd>${esc(g.tarz.ad)}</dd></div>`;
    const uy = this.kadro.uyarilar();
    const ul = this.$('.hm-uyarilar');
    ul.innerHTML = uy.map((u) => `<li>${esc(u)}</li>`).join('');
    ul.hidden = uy.length === 0;
  }

  _secimDurumu() {
    const kutu = this.$('.hm-secim-durum');
    if (!this.secili || this.salt) {
      kutu.hidden = true;
      return;
    }
    const o = nbaOyuncu(this._seciliId());
    kutu.hidden = false;
    this.$('.hm-secim-metin').innerHTML = this.secili.tur === 'yuva'
      ? `<strong lang="${dil(o)}">${esc(o.kisa)}</strong> (${POZ_SIRASI[this.secili.slot]}) seçili. Başka bir saha yerine dokun (yer değişir) ya da yedekten birini seç (oyuna girer).`
      : `<strong lang="${dil(o)}">${esc(o.kisa)}</strong> seçili. Gireceği saha yerine dokun.`;
  }

  _kayitDurumu() {
    const el = this.$('.hm-kayit-durum');
    if (this.salt) {
      el.textContent = '';
      return;
    }
    const k = this.kadro;
    const kayitli = ilkBesYukle(this.a.b.depo, k.takim, k.tumKadro);
    if (kayitli && kayitli.every((id, i) => id === k.sahada[i])) el.textContent = 'Kayıtlı ilk beş kullanılıyor.';
    else if (kayitli) el.textContent = 'İlk beş kayıtlı olandan farklı. Saklamak için “İlk beşi kaydet”.';
    else el.textContent = '';
  }

  _seciliId() {
    if (!this.secili) return null;
    return this.secili.tur === 'yuva' ? this.kadro.sahada[this.secili.slot] : this.secili.id;
  }

  _odakGeri(hedef) {
    // Yeniden çizimden sonra odak aynı yerde kalsın
    const el = hedef.tur === 'yuva'
      ? this.yuvalar.querySelector(`.hm-yuva[data-slot="${hedef.slot}"]`)
      : this.yedekler.querySelector(`.hm-yedek-sec[data-id="${CSS.escape(hedef.id)}"]`);
    el?.focus({ preventScroll: true });
  }

  _tikla(hedef) {
    const s = this.secili;
    if (!s) {
      this.secili = hedef;
      this.guncelle();
      this._odakGeri(hedef);
      const o = nbaOyuncu(this._seciliId());
      this.a.duyur(`${o.ad} seçildi. ${hedef.tur === 'yuva' ? 'Yer değiştireceği saha yerini ya da yerine girecek yedeği seç.' : 'Gireceği saha yerini seç.'}`);
      return;
    }
    if ((s.tur === 'yuva' && hedef.tur === 'yuva' && s.slot === hedef.slot) || (s.tur === 'yedek' && hedef.tur === 'yedek' && s.id === hedef.id)) {
      this._secimiBirak(true);
      this._odakGeri(hedef);
      return;
    }
    if (s.tur === 'yedek' && hedef.tur === 'yedek') {
      this.secili = hedef;
      this.guncelle();
      this._odakGeri(hedef);
      this.a.duyur(`${nbaOyuncu(hedef.id).ad} seçildi. Gireceği saha yerini seç.`);
      return;
    }
    this._uygula(s, hedef);
    this._odakGeri(hedef.tur === 'yuva' ? hedef : { tur: 'yuva', slot: s.slot });
  }

  /** a → b: iki saha yeri yer değiştirir ya da yedek oyuna girer */
  _uygula(a, b) {
    if (this.salt) return;
    const k = this.kadro;
    let metin;
    if (a.tur === 'yuva' && b.tur === 'yuva') {
      if (a.slot === b.slot) return;
      const x = nbaOyuncu(k.sahada[a.slot]);
      const y = nbaOyuncu(k.sahada[b.slot]);
      k.yerDegistir(a.slot, b.slot);
      const u = [pozisyonUyumu(x, POZ_SIRASI[b.slot]).uyari, pozisyonUyumu(y, POZ_SIRASI[a.slot]).uyari].filter(Boolean);
      metin = `${x.kisa} ${POZ_SIRASI[b.slot]}, ${y.kisa} ${POZ_SIRASI[a.slot]} yerine geçti.${u.length ? ` ${u.join(' ')}` : ''}`;
    } else {
      const slot = a.tur === 'yuva' ? a.slot : b.slot;
      const id = a.tur === 'yedek' ? a.id : b.id;
      if (!id || k.sahada.includes(id)) return;
      const cikan = nbaOyuncu(k.sahada[slot]);
      const { uyari } = k.yerlestir(slot, id);
      metin = `${nbaOyuncu(id).kisa} ${POZ_SIRASI[slot]} yerinde ilk beşe girdi, ${cikan.kisa} yedeğe geçti.${uyari ? ` ${uyari}` : ''}`;
    }
    this.secili = null;
    this.a.kadroDegisti(this.taraf);
    this.guncelle();
    this.a.duyur(metin);
  }

  _secimiBirak(duyur = false) {
    if (!this.secili) return false;
    this.secili = null;
    this.guncelle();
    if (duyur) this.a.duyur('Seçim bırakıldı.');
    return true;
  }

  _arac(ad) {
    const k = this.kadro;
    const t = takimBul(k.takim);
    if (ad === 'enIyi') {
      k.sahada = enIyiIlkBes(takimOyunculari(k.takim));
      this.secili = null;
      this.a.kadroDegisti(this.taraf);
      this.guncelle();
      this.a.duyur(`Otomatik en iyi beş kuruldu: ${k.sahada.map((id) => nbaOyuncu(id).kisa).join(', ')}.`);
    } else if (ad === 'varsayilan') {
      k.varsayilana();
      this.secili = null;
      this.a.kadroDegisti(this.taraf);
      this.guncelle();
      this.a.duyur(`${takimAdi(t)} varsayılan ilk beşi geri geldi.`);
    } else if (ad === 'karsilastir') {
      this.a.karsilastir.ac(k.takim, this._seciliId() || k.sahada[0], null);
    } else if (ad === 'detay') {
      this.a.detay.ac(this._seciliId() || k.sahada[0]);
    } else if (ad === 'kaydet') {
      const tamam = k.dogrula().gecerli && ilkBesKaydet(this.a.b.depo, k.takim, k.sahada);
      this._kayitDurumu();
      const metin = tamam ? `İlk beş kaydedildi. ${takimAdi(t)} ile sonraki maçlarda da bu beş kullanılır.` : 'İlk beş kaydedilemedi: tarayıcı depolaması kapalı ya da dolu.';
      if (!tamam) this.$('.hm-kayit-durum').textContent = metin;
      this.a.duyur(metin);
    }
  }

  // ------------------------------------------------------------ sürükle-bırak

  _surukleKur() {
    let s = null; // { kaynak, x, y, id, basladi, hayalet }
    const ESIK = 6;
    const hedefBul = (x, y) => {
      const el = document.elementFromPoint(x, y);
      const yuva = el?.closest?.('.hm-yuva');
      if (yuva && this.yuvalar.contains(yuva)) return { el: yuva, hedef: { tur: 'yuva', slot: Number(yuva.dataset.slot) } };
      const yedek = el?.closest?.('.hm-yedek');
      if (yedek && this.yedekler.contains(yedek)) return { el: yedek, hedef: { tur: 'yedek', id: yedek.dataset.id } };
      return null;
    };
    // Pencere dinleyicileri yalnız sürükleme sırasında bağlıdır
    const temizle = () => {
      window.removeEventListener('pointermove', hareket);
      window.removeEventListener('pointerup', bitir);
      window.removeEventListener('pointercancel', iptal);
      if (!s) return;
      s.hayalet?.remove();
      this.kok.querySelectorAll('.hm-surukle-hedef, .hm-surukleniyor').forEach((e) => e.classList.remove('hm-surukle-hedef', 'hm-surukleniyor'));
      this.kok.classList.remove('surukleme');
      s = null;
    };
    this.kok.addEventListener('pointerdown', (e) => {
      if (this.salt || e.button > 0) return;
      const tut = e.target.closest('[data-surukle]');
      if (!tut || !this.kok.contains(tut)) return;
      // Dokunmatikte yedek satırı listeyi kaydırabilsin: yalnız tutamaktan sürüklenir
      if (e.pointerType !== 'mouse' && tut.classList.contains('hm-yedek-sec')) return;
      temizle();
      const kaynak = tut.dataset.surukle === 'yuva' ? { tur: 'yuva', slot: Number(tut.dataset.slot) } : { tur: 'yedek', id: tut.dataset.id };
      s = { kaynak, el: tut.closest('.hm-yuva, .hm-yedek'), x: e.clientX, y: e.clientY, id: e.pointerId, basladi: false, hayalet: null };
      if (tut.classList.contains('hm-tutamak')) e.preventDefault();
      window.addEventListener('pointermove', hareket, { passive: false });
      window.addEventListener('pointerup', bitir);
      window.addEventListener('pointercancel', iptal);
    });
    const hareket = (e) => {
      if (!s || e.pointerId !== s.id) return;
      if (!s.basladi) {
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < ESIK) return;
        s.basladi = true;
        const o = nbaOyuncu(s.kaynak.tur === 'yuva' ? this.kadro.sahada[s.kaynak.slot] : s.kaynak.id);
        s.hayalet = document.createElement('div');
        s.hayalet.className = 'hm-hayalet';
        s.hayalet.setAttribute('aria-hidden', 'true');
        s.hayalet.innerHTML = `<span class="hm-no">${esc(numaraMetni(o))}</span><span lang="${dil(o)}">${esc(o.kisa)}</span><span class="hm-genel">${o.genel}</span>`;
        document.body.appendChild(s.hayalet);
        s.el?.classList.add('hm-surukleniyor');
        this.kok.classList.add('surukleme');
      }
      e.preventDefault();
      s.hayalet.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      const h = hedefBul(e.clientX, e.clientY);
      this.kok.querySelectorAll('.hm-surukle-hedef').forEach((x) => x !== h?.el && x.classList.remove('hm-surukle-hedef'));
      if (h && h.el !== s.el && !(s.kaynak.tur === 'yedek' && h.hedef.tur === 'yedek')) h.el.classList.add('hm-surukle-hedef');
    };
    const bitir = (e) => {
      if (!s || e.pointerId !== s.id) return;
      const { basladi, kaynak } = s;
      const h = basladi ? hedefBul(e.clientX, e.clientY) : null;
      temizle();
      if (!basladi) return;
      // Bırakmadan sonra gelen tıklama seçim başlatmasın
      this._tikEngel = true;
      setTimeout(() => (this._tikEngel = false), 0);
      if (!h || (kaynak.tur === 'yedek' && h.hedef.tur === 'yedek')) {
        this.a.duyur('Bırakılan yer geçersiz; değişiklik yapılmadı.');
        return;
      }
      if (kaynak.tur === 'yuva' && h.hedef.tur === 'yuva' && kaynak.slot === h.hedef.slot) return;
      this._uygula(kaynak, h.hedef);
    };
    const iptal = (e) => {
      if (s && e.pointerId === s.id) temizle();
    };
    this._surukleBirak = temizle;
  }

  /** Adımdan çıkarken: yarım kalan sürükleme ve seçim bırakılır */
  gizle() {
    this._surukleBirak?.();
    this.secili = null;
  }

  /** Escape: seçim varsa bırakılır; true → işlendi */
  geri() {
    return this._secimiBirak(true);
  }
}
