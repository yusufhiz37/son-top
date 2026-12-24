// Hızlı Maç 3. adım: Forma seçimi (PROMPT-07 §9).
// Her takımın üç forması (iç saha, deplasman, alternatif). Seçilen iki forma çakışırsa uyarı ve öneri.
// Önizleme: motor varsa 3B vitrin (motor saydam alanın ekran dikdörtgenine çizer), yoksa 2B önden/arkadan SVG.
import { takimBul, takimAdi } from '../../veri/takimlar.js';
import { FORMA_TURLERI, FORMA_DESENLERI, formaCakismasi, formaOner } from '../../veri/takimRenkleri.js';
import { formaSvg } from './formaCizim.js';
import { esc, formaKisaltmasi, numaraMetni, takimDili } from './ortak.js';

const TARAF_AD = { benim: 'Sen', rakip: 'Rakip' };
const formaAdi = (tur) => (FORMA_TURLERI.find(([k]) => k === tur) || [tur, tur])[1];

export class FormaSecimi {
  constructor(kok, a) {
    this.kok = kok;
    this.a = a;
    this.vitrinAcik = false;
    this._delik = () => this._delikGuncelle();
    this._kur();
  }

  _kur() {
    const taraf = (t) => `<section class="hm-forma-taraf ${t}" aria-labelledby="hm-forma-${t}-baslik">
        <h4 class="hm-forma-baslik" id="hm-forma-${t}-baslik"><span class="hm-rozet">${TARAF_AD[t]}</span><span class="hm-forma-takim"></span></h4>
        <div class="hm-forma-kartlar" role="radiogroup" aria-labelledby="hm-forma-${t}-baslik"></div>
      </section>`;
    this.kok.innerHTML = `
      <h3 class="hm-adim-baslik" tabindex="-1">Forma seçimi</h3>
      <div class="hm-forma-duzen">
        ${taraf('benim')}
        <div class="hm-onizleme">
          <div class="hm-vitrin" role="img" aria-label="İki takımın formaları, 3B önizleme"></div>
          <div class="hm-onizleme-2b"></div>
          <p class="hm-onizleme-not"></p>
        </div>
        ${taraf('rakip')}
      </div>
      <div class="hm-cakisma" hidden>
        <p class="hm-cakisma-metin" role="status"></p>
        <button type="button" class="eylem kucuk ikincil-eylem hm-oneri">Öneriyi uygula</button>
      </div>
      <footer class="hm-alt">
        <button type="button" class="metin-dugme hm-geri-dugme"><span aria-hidden="true">←</span> Geri</button>
        <button type="button" class="eylem kucuk birincil hm-ileri">Kadroya geç <span aria-hidden="true">→</span></button>
      </footer>`;
    this.$ = (s) => this.kok.querySelector(s);
    for (const t of ['benim', 'rakip']) {
      this.kok.querySelector(`.hm-forma-taraf.${t} .hm-forma-kartlar`).addEventListener('change', (e) => {
        const r = e.target.closest('input[type="radio"]');
        if (!r) return;
        this.a.formaSec(t, r.value);
      });
    }
    this.$('.hm-oneri').addEventListener('click', () => {
      const oneri = this._oneri();
      if (!oneri) return;
      this.a.formaSec('rakip', oneri);
      this.a.duyur(`Rakip forması ${formaAdi(oneri)} yapıldı. Formalar artık ayırt ediliyor.`);
      this.kok.querySelector(`.hm-forma-taraf.rakip input[value="${oneri}"]`)?.focus({ preventScroll: true });
    });
    this.$('.hm-geri-dugme').addEventListener('click', () => this.a.geri());
    this.$('.hm-ileri').addEventListener('click', () => this.a.adimaGit('kadro'));
  }

  _vitrinBilgisi(taraf) {
    const s = this.a.secim[taraf];
    const t = takimBul(s.takim);
    const yildiz = this.a.ozet(taraf).yildizlar[0];
    return { takim: s.takim, formaTur: s.forma, forma: t.formalar[s.forma], numara: yildiz?.numara ?? null, soyad: yildiz?.kisa || '', oyuncu: yildiz?.id || null, kisaltma: formaKisaltmasi(t) };
  }

  _oneri() {
    const tb = takimBul(this.a.secim.benim.takim);
    const tr = takimBul(this.a.secim.rakip.takim);
    const fb = tb.formalar[this.a.secim.benim.forma];
    const c = formaCakismasi(fb, tr.formalar[this.a.secim.rakip.forma]);
    if (!c.cakisma) return null;
    const o = formaOner(fb, tr.formalar);
    return o !== this.a.secim.rakip.forma && !formaCakismasi(fb, tr.formalar[o]).cakisma ? o : null;
  }

  goster() {
    for (const t of ['benim', 'rakip']) this._kartlar(t);
    this.guncelle();
  }

  _kartlar(taraf) {
    const s = this.a.secim[taraf];
    const t = takimBul(s.takim);
    const bilgi = this._vitrinBilgisi(taraf);
    const ad = this.kok.querySelector(`.hm-forma-taraf.${taraf} .hm-forma-takim`);
    ad.textContent = takimAdi(t);
    ad.lang = takimDili();
    this.kok.querySelector(`.hm-forma-taraf.${taraf} .hm-forma-kartlar`).innerHTML = FORMA_TURLERI.map(([tur, ad]) => {
      const f = t.formalar[tur];
      return `<label class="hm-forma-kart" data-tur="${tur}">
          <input type="radio" class="gorunmez" name="hm-forma-${taraf}" value="${tur}"${tur === s.forma ? ' checked' : ''}>
          ${formaSvg(f, { yon: 'on', numara: bilgi.numara, kisaltma: bilgi.kisaltma })}
          <span class="hm-forma-kart-metin"><span class="hm-forma-ad">${ad}</span><span class="hm-forma-desen">${esc(FORMA_DESENLERI[f.desen] || '')}</span>
          <span class="hm-forma-cakisir" hidden>Rakiple çakışır</span></span>
        </label>`;
    }).join('');
  }

  /** Seçim değişince: işaretler, çakışma uyarısı ve önizleme */
  guncelle() {
    const tb = takimBul(this.a.secim.benim.takim);
    const tr = takimBul(this.a.secim.rakip.takim);
    const fb = tb.formalar[this.a.secim.benim.forma];
    const fr = tr.formalar[this.a.secim.rakip.forma];
    for (const [taraf, t, karsi] of [['benim', tb, fr], ['rakip', tr, fb]]) {
      for (const k of this.kok.querySelectorAll(`.hm-forma-taraf.${taraf} .hm-forma-kart`)) {
        const tur = k.dataset.tur;
        const r = k.querySelector('input');
        r.checked = tur === this.a.secim[taraf].forma;
        k.classList.toggle('secili', r.checked);
        const cak = formaCakismasi(t.formalar[tur], karsi).cakisma;
        k.classList.toggle('cakisir', cak);
        k.querySelector('.hm-forma-cakisir').hidden = !cak;
      }
    }
    const c = formaCakismasi(fb, fr);
    const kutu = this.$('.hm-cakisma');
    kutu.hidden = !c.cakisma;
    if (c.cakisma) {
      const oneri = this._oneri();
      this.$('.hm-cakisma-metin').textContent = oneri
        ? `Formalar çakışıyor: ${formaAdi(this.a.secim.benim.forma)} ile rakibin ${formaAdi(this.a.secim.rakip.forma)} forması sahada zor ayrılır. Rakip için önerilen: ${formaAdi(oneri)}.`
        : 'Formalar çakışıyor ve rakibin öteki formaları da seninkine yakın. Kendi formanı değiştir.';
      this.$('.hm-oneri').hidden = !oneri;
      if (oneri) this.$('.hm-oneri').textContent = `Öneriyi uygula: ${formaAdi(oneri)}`;
    }
    this._onizle();
  }

  _onizle() {
    const motor = this.a.b.motor?.();
    const b = this._vitrinBilgisi('benim');
    const r = this._vitrinBilgisi('rakip');
    const vitrin = this.$('.hm-vitrin');
    if (motor && typeof motor.vitrinGoster === 'function') {
      try {
        motor.vitrinGoster(vitrin, {
          benim: { forma: b.forma, formaTur: b.formaTur, numara: b.numara, soyad: b.soyad, takim: b.takim, oyuncu: b.oyuncu },
          rakip: { forma: r.forma, formaTur: r.formaTur, numara: r.numara, soyad: r.soyad, takim: r.takim, oyuncu: r.oyuncu },
        });
        this._vitrinAc();
        this.$('.hm-onizleme-not').textContent = 'İki sporcu yavaşça döner: önden ve arkadan formalar.';
        return;
      } catch (err) {
        console.warn('3B forma vitrini açılamadı, 2B önizlemeye geçildi:', err);
      }
    }
    this._vitrinKapat();
    const cift = (x, taraf) => {
      const t = takimBul(x.takim);
      const ad = `${TARAF_AD[taraf]}: ${takimAdi(t)}, ${formaAdi(x.formaTur)}`;
      return `<figure class="hm-onizleme-ikili ${taraf}">
          <div class="hm-onizleme-formalar">
            ${formaSvg(x.forma, { yon: 'on', numara: x.numara, kisaltma: x.kisaltma, etiket: `${ad}, önden` })}
            ${formaSvg(x.forma, { yon: 'arka', numara: x.numara, soyad: x.soyad, etiket: `${ad}, arkadan, ${numaraMetni(x)} numara` })}
          </div>
          <figcaption><span class="hm-rozet">${TARAF_AD[taraf]}</span> ${esc(formaAdi(x.formaTur))}</figcaption>
        </figure>`;
    };
    this.$('.hm-onizleme-2b').innerHTML = cift(b, 'benim') + cift(r, 'rakip');
    this.$('.hm-onizleme-not').textContent = 'Önden ve arkadan görünüş.';
  }

  _vitrinAc() {
    if (this.vitrinAcik) return;
    this.vitrinAcik = true;
    this.kok.classList.add('vitrin-3b');
    // Gövde sınıfı vitrin öğesinin sınıfından (.hm-vitrin) ayrıdır: aynı ad gövdeye kenarlık ve yükseklik verirdi
    document.body.classList.add('hm-vitrin-acik');
    window.addEventListener('resize', this._delik);
    window.addEventListener('scroll', this._delik, { passive: true });
    if (typeof ResizeObserver === 'function') {
      this._ro ??= new ResizeObserver(this._delik);
      this._ro.observe(this.$('.hm-vitrin'));
    }
    this._delikGuncelle();
  }

  _vitrinKapat() {
    if (!this.vitrinAcik) return;
    this.vitrinAcik = false;
    this.kok.classList.remove('vitrin-3b');
    document.body.classList.remove('hm-vitrin-acik');
    window.removeEventListener('resize', this._delik);
    window.removeEventListener('scroll', this._delik);
    this._ro?.disconnect();
  }

  /** Sahne perdesinde vitrin alanı kadar delik açılır: 3B önizleme karartılmadan görünür */
  _delikGuncelle() {
    const r = this.$('.hm-vitrin').getBoundingClientRect();
    const s = document.documentElement.style;
    s.setProperty('--hm-vx1', `${Math.round(r.left)}px`);
    s.setProperty('--hm-vy1', `${Math.round(r.top)}px`);
    s.setProperty('--hm-vx2', `${Math.round(r.right)}px`);
    s.setProperty('--hm-vy2', `${Math.round(r.bottom)}px`);
  }

  /** Adımdan çıkarken: 3B vitrin kapanır */
  gizle() {
    if (this.vitrinAcik) this.a.b.motor?.()?.vitrinGizle?.();
    this._vitrinKapat();
  }
}
