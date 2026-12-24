// Hızlı Maç akışı (PROMPT-07 §3, §8–§12) ve Takımlar ekranı.
// Ana Menü → 1 Takımını seç → 2 Rakibini seç → 3 Forma → 4 Kadro ve ilk beş → 5 Maç ayarları → Başla.
// Her adımda Geri çalışır (Escape = geri) ve önceki seçimler korunur. Ekranın gösterilip gizlenmesini main.js
// yapar (ekranGoster('hizli')); bu sınıf yalnız #ekran-hizli içini yönetir.
import { takimBul, takimAdi } from '../../veri/takimlar.js';
import { varsayilanFormalar, formaCakismasi } from '../../veri/takimRenkleri.js';
import { TakimKadrosu, takimOzeti, takimOyunculari } from '../../oyun/kadroYonetimi.js';
import { VARSAYILAN_SURE, VARSAYILAN_ZORLUK, KAMERALAR } from '../../oyun/macAyarlari.js';
import { sonSecimiKaydet, sonSecimiYukle, ilkBesYukle, rastgeleTakim } from '../../oyun/secimKaydi.js';
import { TakimSecimi } from './takimSecimi.js';
import { FormaSecimi } from './formaSecimi.js';
import { KadroDuzeni } from './kadroDuzeni.js';
import { AyarlarAdimi } from './ayarlarAdimi.js';
import { TakimlarEkrani } from './takimlarEkrani.js';
import { OyuncuPenceresi, KarsilastirmaPenceresi } from './oyuncuDetay.js';
import { esc, duyur } from './ortak.js';
import { taktikYukle, taktikKaydet, taktikGecerli } from '../taktikler.js';

const ADIMLAR = [
  ['takim', 'Takım'],
  ['rakip', 'Rakip'],
  ['forma', 'Forma'],
  ['kadro', 'Kadro'],
  ['ayarlar', 'Ayarlar'],
];
const SIRA = ADIMLAR.map(([k]) => k);

export class HizliMacAkisi {
  /**
   * @param {HTMLElement} kok #ekran-hizli
   * @param {{
   *   veriYukle: () => Promise<any>, motor: () => any, ayarlar: () => object, ayarDegistir: (d: object) => void,
   *   depo: Storage|{getItem, setItem}|null, basla: (secim: object) => void, anaMenu: () => void, hareketAzalt: () => boolean,
   * }} b
   */
  constructor(kok, b) {
    this.kok = kok;
    this.b = b;
    this.kip = 'hizli';
    this._adim = null;
    this.secim = null;
    this.kadrolar = { benim: null, rakip: null };
    this._ozetler = { benim: null, rakip: null };
    this._aktif = false;
    this._kurulum = null;
    this._tus = (e) => this._klavye(e);
  }

  get adim() {
    return this._adim;
  }

  // ---------------------------------------------------------------- açma, kapama

  /** Ekranı ve ilgili adımı açar; kadro verisi gerekirse yüklenir (yüklenirken sade bir durum görünür) */
  async ac({ kip = 'hizli', takim = null } = {}) {
    this.kip = kip === 'takimlar' ? 'takimlar' : 'hizli';
    if (!this._aktif) {
      this._aktif = true;
      window.addEventListener('keydown', this._tus);
    }
    if (!this._kuruldu) {
      this._kurulum ??= this._veriVeKurulum();
      const tamam = await this._kurulum;
      if (!tamam || !this._aktif) return;
    }
    this.kok.classList.toggle('kip-takimlar', this.kip === 'takimlar');
    if (this.kip === 'takimlar') {
      this.takimlar.acikTakim = takim && takimBul(takim) ? takim : null;
      this.adimaGit('takimlar');
      if (this.takimlar.acikTakim) this.takimlar.takimAc(this.takimlar.acikTakim);
      return;
    }
    if (takim && takimBul(takim) && takim !== this.secim.benim.takim) {
      if (takim === this.secim.rakip.takim) {
        this.secim.rakip.takim = rastgeleTakim(Math.random, takim);
        this._kadroKur('rakip');
      }
      this.secim.benim.takim = takim;
      this._kadroKur('benim');
      this._formalariSifirla();
      this.takimSecimi.tarafGuncelle('benim');
      this.takimSecimi.tarafGuncelle('rakip');
    }
    this.adimaGit('takim');
  }

  async _veriVeKurulum() {
    this.kok.innerHTML = `<div class="hm-yukleniyor" role="status"><span class="hm-yukleniyor-isaret" aria-hidden="true"></span>Kadrolar yükleniyor…</div>`;
    try {
      await this.b.veriYukle();
    } catch (err) {
      console.error('Kadro verisi yüklenemedi:', err);
      this.kok.innerHTML = `<div class="hm-yukleniyor hata" role="alert"><p>Kadro verisi yüklenemedi. Bağlantını denetleyip yeniden dene.</p>
        <div class="hm-hata-eylem"><button type="button" class="eylem kucuk birincil hm-yeniden">Yeniden dene</button>
        <button type="button" class="metin-dugme hm-menuye">Ana menü</button></div></div>`;
      this.kok.querySelector('.hm-yeniden').addEventListener('click', () => {
        this._kurulum = null;
        this.ac({ kip: this.kip });
      });
      this.kok.querySelector('.hm-menuye').addEventListener('click', () => this.b.anaMenu());
      this.kok.querySelector('.hm-yeniden').focus();
      return false;
    }
    this._kur();
    this._baslangicSecimi();
    this._kuruldu = true;
    return true;
  }

  /** Görünümü bırakır: 3B vitrin gizlenir, pencereler kapanır, klavye dinleyicisi çıkar */
  kapat() {
    if (this._aktif) window.removeEventListener('keydown', this._tus);
    this._aktif = false;
    if (!this._kuruldu) return;
    this.formaSecimi.gizle();
    this.kadroDuzeni.gizle();
    this.detay.kapat();
    this.karsilastir.kapat();
  }

  _kur() {
    this.kok.innerHTML = `
      <header class="hm-ust">
        <button type="button" class="metin-dugme hm-geri"><span aria-hidden="true">←</span> <span class="hm-geri-metin">Ana menü</span></button>
        <h2 class="bolum-baslik hm-baslik">Hızlı Maç</h2>
        <nav class="hm-adimlar" aria-label="Hızlı Maç adımları"><ol>
          ${ADIMLAR.map(([k, ad], i) => `<li><button type="button" class="hm-adim" data-adim="${k}"><span class="hm-adim-no" aria-hidden="true">${i + 1}</span><span class="hm-adim-ad">${ad}</span><span class="gorunmez">, adım ${i + 1} / 5</span></button></li>`).join('')}
        </ol></nav>
      </header>
      <div class="hm-govde">
        <div class="hm-adim-alan" data-alan="secim" hidden></div>
        <div class="hm-adim-alan" data-alan="forma" hidden></div>
        <div class="hm-adim-alan" data-alan="kadro" hidden></div>
        <div class="hm-adim-alan" data-alan="ayarlar" hidden></div>
        <div class="hm-adim-alan" data-alan="takimlar" hidden></div>
      </div>
      <p class="gorunmez hm-duyuru" role="status" aria-live="polite"></p>`;
    const alan = (k) => this.kok.querySelector(`[data-alan="${k}"]`);
    this.takimSecimi = new TakimSecimi(alan('secim'), this);
    this.formaSecimi = new FormaSecimi(alan('forma'), this);
    this.kadroDuzeni = new KadroDuzeni(alan('kadro'), this);
    this.ayarlarAdimi = new AyarlarAdimi(alan('ayarlar'), this);
    this.takimlar = new TakimlarEkrani(alan('takimlar'), this);
    this.detay = new OyuncuPenceresi(this.kok);
    this.karsilastir = new KarsilastirmaPenceresi(this.kok);
    this.kok.querySelector('.hm-geri').addEventListener('click', () => this.geri());
    this.kok.querySelector('.hm-adimlar').addEventListener('click', (e) => {
      const d = e.target.closest('[data-adim]');
      if (d) this.adimaGit(d.dataset.adim);
    });
  }

  // ---------------------------------------------------------------- seçim durumu

  _baslangicSecimi() {
    const kayit = sonSecimiYukle(this.b.depo);
    const kamera = this.b.ayarlar?.()?.kamera;
    const benim = kayit?.benim.takim || rastgeleTakim(Math.random, null);
    const rakip = kayit?.rakip.takim || rastgeleTakim(Math.random, benim);
    this.secim = {
      benim: { takim: benim, forma: 'ic' },
      rakip: { takim: rakip, forma: 'deplasman' },
      sure: kayit?.sure ?? VARSAYILAN_SURE,
      zorluk: kayit?.zorluk ?? VARSAYILAN_ZORLUK,
      kamera: KAMERALAR.some((k) => k.kod === kamera) ? kamera : (kayit?.kamera || 'yayin'),
      // PROMPT-08: maç öncesi taktik (ayarlar adımı); son seçim cihazda ayrı anahtarda saklanır
      taktik: taktikYukle(this.b.depo),
    };
    this._kadroKur('benim');
    this._kadroKur('rakip');
    this._formalariSifirla();
    // Kayıtlı formalar yalnız birbiriyle çakışmıyorsa korunur; çakışırsa varsayılan (çakışmayan) çift kalır
    if (kayit?.benim.forma && kayit?.rakip.forma) {
      const fb = takimBul(benim).formalar[kayit.benim.forma];
      const fr = takimBul(rakip).formalar[kayit.rakip.forma];
      if (fb && fr && !formaCakismasi(fb, fr).cakisma) {
        this.secim.benim.forma = kayit.benim.forma;
        this.secim.rakip.forma = kayit.rakip.forma;
      }
    }
  }

  _kadroKur(taraf) {
    const k = this.secim[taraf].takim;
    const tum = takimOyunculari(k).map((o) => o.id);
    this.kadrolar[taraf] = new TakimKadrosu(k, ilkBesYukle(this.b.depo, k, tum));
    this._ozetler[taraf] = null;
  }

  _formalariSifirla() {
    const v = varsayilanFormalar(takimBul(this.secim.benim.takim), takimBul(this.secim.rakip.takim));
    this.secim.benim.forma = v.benim;
    this.secim.rakip.forma = v.rakip;
  }

  /** Takım özeti (güç, tarz, öne çıkanlar, ilk beş); kadro değişene kadar önbellekte */
  ozet(taraf) {
    this._ozetler[taraf] ??= takimOzeti(this.secim[taraf].takim, this.kadrolar[taraf].sahada);
    return this._ozetler[taraf];
  }

  /** Kadro ekranında ilk beş değişti */
  kadroDegisti(taraf) {
    this._ozetler[taraf] = null;
  }

  /**
   * Bir tarafın takımını değiştirir. Öteki tarafın takımı seçilemez (net mesajla reddedilir).
   * Takım değişince o tarafın kadrosu (kayıtlı ilk beş ya da varsayılan) ve iki tarafın formaları yeniden kurulur.
   */
  takimSec(taraf, kimlik, { sessiz = false } = {}) {
    const t = takimBul(kimlik);
    if (!t) return false;
    const diger = taraf === 'benim' ? 'rakip' : 'benim';
    if (kimlik === this.secim[diger].takim) {
      const metin = `${takimAdi(t)} ${diger === 'rakip' ? 'rakip tarafta' : 'senin tarafında'} seçili. Aynı takım iki tarafta olamaz.`;
      this.takimSecimi.uyari(metin);
      this.duyur(metin);
      return false;
    }
    this.takimSecimi.uyari('');
    if (kimlik === this.secim[taraf].takim) return true;
    this.secim[taraf].takim = kimlik;
    this._kadroKur(taraf);
    this._formalariSifirla();
    this.takimSecimi.tarafGuncelle(taraf);
    if (!sessiz) this.duyur(`${taraf === 'benim' ? 'Senin takımın' : 'Rakip'}: ${takimAdi(t)}. Genel güç ${this.ozet(taraf).guc.genel}.`);
    return true;
  }

  rastgele(taraf, konferans = 'hepsi') {
    const diger = taraf === 'benim' ? 'rakip' : 'benim';
    let k = rastgeleTakim(Math.random, this.secim[diger].takim, konferans);
    // Aynı takım yeniden gelirse bir kez daha dene
    if (k === this.secim[taraf].takim) k = rastgeleTakim(Math.random, this.secim[diger].takim, konferans) || k;
    if (!k) return;
    if (this.adim === 'takim' || this.adim === 'rakip') this.adimaGit(taraf === 'benim' ? 'takim' : 'rakip', { odakla: false });
    this.takimSec(taraf, k);
  }

  formaSec(taraf, tur) {
    if (!['ic', 'deplasman', 'alternatif'].includes(tur)) return;
    this.secim[taraf].forma = tur;
    this.formaSecimi.guncelle();
  }

  // ---------------------------------------------------------------- adımlar

  /** @param {'takim'|'rakip'|'forma'|'kadro'|'ayarlar'|'takimlar'} ad */
  adimaGit(ad, { odakla = true } = {}) {
    if (!this._kuruldu) return;
    if (!SIRA.includes(ad) && ad !== 'takimlar') return;
    const onceki = this._adim;
    if (onceki === 'forma' && ad !== 'forma') this.formaSecimi.gizle();
    if (onceki === 'kadro' && ad !== 'kadro') this.kadroDuzeni.gizle();
    if (ad !== 'takimlar') this.kip = 'hizli';
    this.kok.classList.toggle('kip-takimlar', ad === 'takimlar');
    this._adim = ad;
    const alanAdi = ad === 'takim' || ad === 'rakip' ? 'secim' : ad;
    for (const a of this.kok.querySelectorAll('.hm-adim-alan')) a.hidden = a.dataset.alan !== alanAdi;
    this.kok.dataset.adim = ad;
    // Adım çubuğu
    const i = SIRA.indexOf(ad);
    for (const d of this.kok.querySelectorAll('.hm-adim')) {
      const j = SIRA.indexOf(d.dataset.adim);
      d.classList.toggle('tamam', i >= 0 && j < i);
      if (j === i) d.setAttribute('aria-current', 'step');
      else d.removeAttribute('aria-current');
    }
    this.kok.querySelector('.hm-baslik').textContent = ad === 'takimlar' ? 'Takımlar' : 'Hızlı Maç';
    this.kok.querySelector('.hm-geri-metin').textContent = (ad === 'takim' || ad === 'takimlar') ? 'Ana menü' : 'Geri';

    if (alanAdi === 'secim') this.takimSecimi.goster();
    else if (ad === 'forma') this.formaSecimi.goster();
    else if (ad === 'kadro') this.kadroDuzeni.goster();
    else if (ad === 'ayarlar') this.ayarlarAdimi.goster();
    else if (ad === 'takimlar') this.takimlar.goster();

    if (odakla && onceki !== ad) {
      if (onceki !== null) window.scrollTo?.({ top: 0 });
      const baslik = this.kok.querySelector(`[data-alan="${alanAdi}"] .hm-adim-baslik:not([hidden])`);
      if (ad === 'takimlar' && this.takimlar.acikTakim) return;
      baslik?.focus({ preventScroll: true });
    }
  }

  /** Geri (Escape): önce açık alt durum (seçim, karşılaştırma, takım detayı) kapanır, sonra önceki adım; ilk adımda ana menü */
  geri() {
    if (!this._kuruldu) {
      this.b.anaMenu();
      return;
    }
    const ad = this._adim;
    if ((ad === 'takim' || ad === 'rakip') && this.takimSecimi.geri()) return;
    if (ad === 'kadro' && this.kadroDuzeni.geri()) return;
    if (ad === 'takimlar') {
      if (!this.takimlar.geri()) this.b.anaMenu();
      return;
    }
    const i = SIRA.indexOf(ad);
    if (i <= 0) {
      this.b.anaMenu();
      return;
    }
    this.adimaGit(SIRA[i - 1]);
  }

  _klavye(e) {
    if (!this._aktif || !this._kuruldu || this.kok.hidden) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.geri();
      return;
    }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (this._adim === 'takim' || this._adim === 'rakip')) {
      const h = e.target;
      if (h?.closest?.('input, select, textarea, [contenteditable="true"]')) return;
      e.preventDefault();
      this.takimSecimi.kaydir(this._adim === 'takim' ? 'benim' : 'rakip', e.key === 'ArrowRight' ? 1 : -1);
    }
  }

  duyur(metin) {
    duyur(this.kok.querySelector('.hm-duyuru'), metin);
  }

  /** Maçı başlatır: seçim saklanır ve main.js'e verilir */
  basla() {
    if (this._basliyor) return;
    const s = this._secimCiktisi();
    sonSecimiKaydet(this.b.depo, s);
    taktikKaydet(this.b.depo, s.taktik);
    this.formaSecimi.gizle();
    // Maç kurulumu (modeller, formalar, gölgelendirici ısıtması) zayıf GPU'da bir saniyeyi aşabilir: önce
    // "hazırlanıyor" durumu boyanır, kurulum iki kare sonra başlar (sayfa donmuş gibi görünmez)
    this._basliyor = true;
    const d = this.kok.querySelector('.hm-basla');
    const ad = d?.querySelector('.eylem-ad');
    const eski = ad?.textContent;
    if (ad) ad.textContent = 'Maç hazırlanıyor…';
    d?.setAttribute('aria-busy', 'true');
    this.duyur('Maç hazırlanıyor.');
    const bitir = () => {
      this._basliyor = false;
      if (ad && eski) ad.textContent = eski;
      d?.removeAttribute('aria-busy');
    };
    requestAnimationFrame(() => requestAnimationFrame(() => {
      Promise.resolve()
        .then(() => this.b.basla(s))
        .finally(bitir);
    }));
  }

  _secimCiktisi() {
    const taraf = (t) => ({ takim: this.secim[t].takim, forma: this.secim[t].forma, sahada: [...this.kadrolar[t].sahada] });
    return {
      benim: taraf('benim'), rakip: taraf('rakip'), sure: this.secim.sure, zorluk: this.secim.zorluk, kamera: this.secim.kamera,
      taktik: taktikGecerli(this.secim.taktik),
    };
  }

  /**
   * Dışarıdan seçim (sonuç ekranında "Kadroyu düzenle", taraf değişiminden sonra): takımlar, formalar,
   * ilk beşler, süre ve zorluk son maçtaki gibi olur.
   */
  secimiAl(s) {
    if (!this._kuruldu || !s || !takimBul(s.benim?.takim) || !takimBul(s.rakip?.takim) || s.benim.takim === s.rakip.takim) return false;
    for (const t of ['benim', 'rakip']) {
      this.secim[t] = { takim: s[t].takim, forma: s[t].forma || this.secim[t].forma };
      this.kadrolar[t] = new TakimKadrosu(s[t].takim, s[t].sahada || null);
      this._ozetler[t] = null;
    }
    if (s.sure) this.secim.sure = s.sure;
    if (s.zorluk) this.secim.zorluk = s.zorluk;
    if (s.taktik) this.secim.taktik = taktikGecerli(s.taktik);
    this.takimSecimi.tarafGuncelle('benim');
    this.takimSecimi.tarafGuncelle('rakip');
    return true;
  }

  // ---------------------------------------------------------------- testler (?test=1)

  testDurumu() {
    return { adim: this._adim, kip: this.kip, secim: this._kuruldu ? this._secimCiktisi() : null };
  }

  testAdim(ad) {
    this.adimaGit(ad);
    return this._adim;
  }

  testSec({ benim, rakip, benimForma, rakipForma } = {}) {
    if (!this._kuruldu) return null;
    // Takımlar yer değiştiriyorsa önce çakışmayı kaldır
    if (benim && rakip && benim === this.secim.rakip.takim && rakip === this.secim.benim.takim) {
      this.secim.benim.takim = benim;
      this.secim.rakip.takim = rakip;
      this._kadroKur('benim');
      this._kadroKur('rakip');
      this._formalariSifirla();
      this.takimSecimi.tarafGuncelle('benim');
      this.takimSecimi.tarafGuncelle('rakip');
    } else {
      if (rakip && rakip !== this.secim.benim.takim) this.takimSec('rakip', rakip, { sessiz: true });
      if (benim) this.takimSec('benim', benim, { sessiz: true });
      if (rakip) this.takimSec('rakip', rakip, { sessiz: true });
    }
    if (benimForma) this.secim.benim.forma = benimForma;
    if (rakipForma) this.secim.rakip.forma = rakipForma;
    if (this._adim === 'forma') this.formaSecimi.guncelle();
    else if (this._adim) this.adimaGit(this._adim, { odakla: false });
    return this.testDurumu();
  }
}

export { esc };
