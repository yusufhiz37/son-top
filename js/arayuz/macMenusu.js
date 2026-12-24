// Maç içi menü (PROMPT-08 §2): duraklatma, kadro ve oyuncu değişikliği, taktikler, canlı istatistik ve mola.
// #diyalog-duraklat penceresini yönetir. Menü açıkken simülasyon adım atmaz (main.js), bu yüzden görünümler
// yalnız açılışta ve bir eylemden sonra çizilir; kare başına hiçbir iş yapılmaz.
// Değişiklik, mola ve taktik yalnız Hızlı Maç'ta vardır (mac.yonetim). Beşini Seç ve Son 8 Saniye'de menü
// Devam, İstatistikler, Ayarlar, Kontroller, Yeniden başlat ve Ana menü seçeneklerini gösterir.
import { istatistikHesapla, yuzde, sureYaz, takimToplami } from '../oyun/istatistik.js';
import { kondisyonBolgesi, molaToparlanmasi } from '../oyun/kondisyon.js';
import { nbaOyuncu } from '../oyun/kadroYonetimi.js';
import { pozisyonUyumu, POZ_SIRASI, POZ_ADLARI } from '../veri/pozisyonlar.js';
import { oyuncuBul, isimDili } from '../veri/kadro.js';
import { takimBul, takimAdi, takimKisaltmasi } from '../veri/takimlar.js';
import { esc, takimDili } from './hizliMac/ortak.js';
import { HUCUM_TAKTIK_LISTESI, SAVUNMA_TAKTIK_LISTESI, hucumTaktigi, savunmaTaktigi } from './taktikler.js';

const BASLIKLAR = {
  ana: 'Maç menüsü',
  kadro: 'Kadro ve değişiklik',
  taktik: 'Taktikler',
  istatistik: 'Maç istatistikleri',
  onay: 'Emin misin?',
};

/** Karşılaştırmada gösterilen beceriler (0–99) */
const KARSILASTIRMA = [
  ['ucluk', 'Üçlük'],
  ['ortaMesafe', 'Orta mesafe'],
  ['yakin', 'Yakın mesafe'],
  ['pas', 'Pas'],
  ['topSurme', 'Top sürme'],
  ['cevreSavunma', 'Çevre savunması'],
  ['potaSavunma', 'Pota savunması'],
  ['savunmaRibaund', 'Savunma ribaundu'],
  ['hiz', 'Hız'],
  ['kondisyon', 'Dayanıklılık'],
];

const UYUM_ADI = { ana: 'Kendi yeri', ikincil: 'İkincil yeri', komsu: 'Biraz zorlanır', uzak: 'Zorlanır', cokUzak: 'Uygun değil' };

const yuzdeYaz = (v) => (v == null ? '–' : `%${v}`);
const artiEksi = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

/** İstatistik sütunları: kısaltma, tam ad, değer (sonuç ekranıyla aynı kısaltmalar) */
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
  ['2SY', 'İkilik: isabet-deneme', (r) => `${r.ikiIsabet}-${r.ikiDeneme}`],
  ['3SY', 'Üçlük: isabet-deneme', (r) => `${r.ucIsabet}-${r.ucDeneme}`],
  ['İS%', 'Şut isabet yüzdesi', (r) => yuzdeYaz(yuzde(r.isabet, r.deneme))],
  ['3S%', 'Üçlük isabet yüzdesi', (r) => yuzdeYaz(yuzde(r.ucIsabet, r.ucDeneme))],
  ['+/−', 'Artı eksi: sahadayken skor farkı', (r) => artiEksi(r.artiEksi)],
];

/** Oyuncu bilgisi: Hızlı Maç'ta tam kayıt (beceri, kendi pozisyonu), yoksa kadro.js / maç kaynağı */
function oyuncuBilgisi(mac, id) {
  let n = null;
  if (mac.yonetim) {
    try {
      n = nbaOyuncu(id);
    } catch {
      n = null;
    }
  }
  return n || oyuncuBul(id) || mac.oyuncuKaynagi?.(id) || { id, ad: id, kisa: id };
}

function takimEtiketi(mac, t) {
  const tk = takimBul(mac.takimlar[t].kimlik);
  if (tk) return { kisa: takimKisaltmasi(tk), uzun: takimAdi(tk), dil: takimDili() };
  return { kisa: t === 0 ? 'SEN' : 'RAKİP', uzun: t === 0 ? 'Senin beşin' : 'Rakip beş', dil: 'tr' };
}

function kondHtml(k) {
  const v = Math.max(0, Math.min(100, Math.round(k)));
  const b = kondisyonBolgesi(v);
  return `<span class="mm-kond" data-bolge="${b.sinif}" style="--k:${v / 100}">`
    + '<span class="mm-kond-cubuk" aria-hidden="true"><span></span></span>'
    + `<span class="mm-kond-deger"><span class="gorunmez">Kondisyon </span>%${v}</span><span class="mm-kond-ad">${esc(b.ad)}</span></span>`;
}

const adHtml = (v, sinif = 'mm-ad') => `<span class="${sinif}" lang="${esc(isimDili(v))}">${esc(v.ad)}</span>`;
const numara = (v) => (v?.numara == null || v.numara === '' ? '' : `No ${esc(v.numara)} · `);

export class MacMenusu {
  /**
   * @param {HTMLDialogElement} d #diyalog-duraklat
   * @param {object} b
   * @param {() => object|null} b.mac etkin maç
   * @param {() => string} b.ozet skor ve saat özeti
   * @param {(neden: string) => void} b.kapandi menü kapandı: devam | yeniden | menu | ayarlar | yardim
   * @param {(t: {hucum: string, savunma: string}) => void} [b.taktikDegisti]
   * @param {(ad: string) => void} [b.ses] arayüz sesi
   */
  constructor(d, b) {
    this.d = d;
    this.b = b;
    this.$ = (s) => d.querySelector(s);
    this.gorunum = 'ana';
    this.secim = { slot: null, giren: null };
    this._neden = null;
    this._onay = null;
    this._acan = null;
    this._molaBilgi = null;
    this._kadroDurum = '';
    this._kur();
  }

  get acikMi() {
    return this.d.open;
  }

  _mac() {
    return this.b.mac();
  }

  _kur() {
    const d = this.d;
    d.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || !d.contains(btn)) return;
      if (btn.classList.contains('mm-geri')) this.geri();
      else if (btn.classList.contains('mm-kapat')) this.kapat('devam');
      else if (btn.id === 'mm-onay-evet') this._onay?.evet();
      else if (btn.id === 'mm-onay-hayir') this.git('ana');
      else if (btn.dataset.eylem) this._eylem(btn.dataset.eylem, btn);
      else if (btn.dataset.slot !== undefined) this._slotSec(Number(btn.dataset.slot));
      else if (btn.dataset.giren !== undefined) this._girenSec(btn.dataset.giren);
      else if (btn.dataset.iptal !== undefined) this._iptal(Number(btn.dataset.iptal));
      else if (btn.classList.contains('mm-onayla')) this._onayla();
      else if (btn.classList.contains('mm-vazgec')) this._secimTemizle(true);
    });
    // Escape: önce açık seçim, sonra alt görünüm, en son menü kapanır (maça dönülür)
    d.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      this.geri();
    });
    d.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.geri();
    });
    d.addEventListener('change', (e) => {
      const el = e.target;
      if (el.name === 'mm-hucum' || el.name === 'mm-savunma') this._taktikDegis(el.name === 'mm-hucum' ? 'hucum' : 'savunma', el.value);
    });
    d.addEventListener('close', () => {
      const n = this._neden || 'devam';
      this._neden = null;
      this._onay = null;
      this.b.kapandi(n);
    });
  }

  // ---------------------------------------------------------------- açma, kapama, gezinme

  /** Menüyü açar (zaten açıksa yalnız görünümü değiştirir) */
  ac({ gorunum = 'ana' } = {}) {
    if (!this._mac()) return;
    if (!this.d.open) {
      this.secim = { slot: null, giren: null };
      this._durum('');
      this.d.showModal();
    }
    this.git(gorunum);
  }

  kapat(neden = 'devam') {
    if (!this.d.open) return;
    this._neden = neden;
    this.d.close();
  }

  /** Bir adım geri (Escape ve Geri düğmesi) */
  geri() {
    if (this.gorunum === 'kadro' && (this.secim.slot !== null || this.secim.giren !== null)) {
      this._secimTemizle(true);
      return;
    }
    if (this.gorunum !== 'ana') {
      this.git('ana');
      return;
    }
    this.kapat('devam');
  }

  /** Görünüm değiştirir ve çizer; odak başlığa (alt görünüm) ya da açan düğmeye (ana) gider */
  git(ad) {
    const mac = this._mac();
    if (!mac) return;
    if ((ad === 'kadro' || ad === 'taktik') && !mac.yonetim) ad = 'ana';
    const onceki = this.gorunum;
    this.gorunum = ad;
    this.d.dataset.gorunum = ad;
    for (const g of this.d.querySelectorAll('.mm-gorunum')) g.hidden = g.dataset.gorunum !== ad;
    this.d.classList.toggle('mm-genis', ad === 'kadro' || ad === 'istatistik' || ad === 'taktik');
    this.$('.mm-geri').hidden = ad === 'ana';
    this.$('.mm-baslik').textContent = ad === 'onay' && this._onay ? this._onay.baslik : BASLIKLAR[ad];
    this._ustGuncelle();
    if (ad === 'ana') this._anaGuncelle();
    else if (ad === 'kadro') {
      if (onceki !== 'kadro') this.secim = { slot: null, giren: null };
      this._kadroCiz();
    } else if (ad === 'taktik') this._taktikCiz();
    else if (ad === 'istatistik') this._istatistikCiz();
    this.d.scrollTop = 0;
    if (ad === 'ana') {
      const acan = this._acan;
      const hedef = onceki !== 'ana' && acan && this.d.contains(acan) && !acan.closest('[hidden]') ? acan : this.$('#duraklat-devam');
      hedef.focus({ preventScroll: true });
    } else if (ad === 'onay') {
      this.$('#mm-onay-hayir').focus({ preventScroll: true });
    } else {
      this.$('.mm-baslik').focus({ preventScroll: true });
    }
  }

  /** Maç olayından sonra açık görünümü yeniler (değişiklik uygulandı, mola başladı …) */
  olay(o) {
    if (o.tur === 'mola' && o.takim === 0) this._molaBilgi = o;
    if (!this.d.open) return;
    this._ustGuncelle();
    if (this.gorunum === 'ana') this._anaGuncelle();
    else if (this.gorunum === 'kadro' && (o.tur === 'degisiklik' || o.tur === 'mola' || o.tur === 'degisiklikIptal')) this._kadroCiz();
  }

  /** Kullanıcı takımının molası sürerken menü "MOLA" kipindedir */
  get molaKipi() {
    const mac = this._mac();
    return !!mac?.mola && mac.mola.takim === 0;
  }

  _ustGuncelle() {
    const mac = this._mac();
    if (!mac) return;
    const mola = this.molaKipi;
    this.d.classList.toggle('mm-mola', mola);
    this.$('#mm-ust-etiket').textContent = mola ? `Mola · kalan hak ${mac.molaHakki[0]}` : 'Duraklatıldı · saatler durdu';
    this.$('#duraklat-ozet').textContent = this.b.ozet();
    const bilgi = this.$('#mm-mola-bilgi');
    bilgi.hidden = !mola;
    if (mola) {
      const m = this._molaBilgi?.toparlanma ?? molaToparlanmasi(mac.macSuresi);
      bilgi.textContent = `Molada herkesin kondisyonu ${Math.round(m)} puan toparlandı. Oyuncu değişiklikleri hemen uygulanır.`;
    }
  }

  _durum(metin) {
    const el = this.$('#mm-ana-durum');
    if (el) el.textContent = metin;
  }

  _eylem(eylem, btn) {
    this.b.ses?.('tik');
    switch (eylem) {
      case 'devam': this.kapat('devam'); break;
      case 'kadro':
      case 'taktik':
      case 'istatistik':
        this._acan = btn;
        this.git(eylem);
        break;
      case 'mola': this.molaIste(); break;
      case 'ayarlar':
      case 'yardim':
        this.kapat(eylem);
        break;
      case 'yeniden':
        this._acan = btn;
        this._onayAc('Maçı yeniden başlat?', 'Maç baştan başlar: skor, istatistik ve kondisyon sıfırlanır.', 'Evet, yeniden başlat', () => this.kapat('yeniden'));
        break;
      case 'menu':
        this._acan = btn;
        this._onayAc('Ana menüye dön?', 'Maç biter. Bu maçın skoru ve istatistikleri kaydedilmez.', 'Evet, ana menüye dön', () => this.kapat('menu'));
        break;
      default: break;
    }
  }

  _onayAc(baslik, metin, evet, fn) {
    this._onay = { baslik, evet: fn };
    this.$('#mm-onay-metin').textContent = metin;
    this.$('#mm-onay-evet').textContent = evet;
    this.git('onay');
  }

  // ---------------------------------------------------------------- ana görünüm

  _anaGuncelle() {
    const mac = this._mac();
    if (!mac) return;
    const yon = !!mac.yonetim;
    for (const li of this.d.querySelectorAll('.mm-ana [data-yonetim]')) li.hidden = !yon;
    this.$('#duraklat-devam .mm-oge-ad').textContent = this.molaKipi ? 'Molayı bitir, maça dön' : 'Maça devam et';
    if (!yon) return;
    // Kadro notu: bekleyen değişiklikler ya da en yorgun oyuncu
    const kd = mac.kadroDurumu(0);
    let kadroNot;
    if (kd.bekleyen.length) kadroNot = `${kd.bekleyen.length} değişiklik ilk ölü topu bekliyor`;
    else {
      let en = null;
      for (const k of kd.sahada) if (!en || k.kond < en.kond) en = k;
      kadroNot = en && en.kond < 60
        ? `En yorgun: ${oyuncuBilgisi(mac, en.id).kisa || ''} %${Math.round(en.kond)}`
        : `Yedekte ${kd.yedek.length} oyuncu`;
    }
    this.$('[data-not="kadro"]').textContent = kadroNot;
    const tk = mac.taktik[0];
    this.$('[data-not="taktik"]').textContent = `${hucumTaktigi(tk.hucum).ad} · ${savunmaTaktigi(tk.savunma).ad}`;
    // Mola düğmesi: hak, bekleyen istek ve uygunluk (kapalıyken de odaklanır, nedeni okunur)
    const ad = this.$('[data-ad="mola"]');
    const not = this.$('[data-not="mola"]');
    let kapali = true;
    ad.textContent = 'Mola al';
    if (mac.mola && mac.mola.takim === 0) not.textContent = 'Mola sürüyor';
    else if (mac.molaBekleyen?.[0]) {
      ad.textContent = 'Mola isteğini iptal et';
      not.textContent = 'İstek sırada: topa sahip olunca ya da ilk ölü topta alınır';
      kapali = false;
    } else if (mac.molaHakki[0] <= 0) not.textContent = 'Mola hakkı kalmadı';
    else if (mac.durum === 'hazir') not.textContent = `Kalan hak ${mac.molaHakki[0]} · maç başlayınca alınabilir`;
    else if (mac.durum === 'bitti') not.textContent = 'Maç bitti';
    else {
      not.textContent = `Kalan hak ${mac.molaHakki[0]} · kondisyon biraz toparlanır`;
      kapali = false;
    }
    this.$('#duraklat-mola').setAttribute('aria-disabled', String(kapali));
  }

  /** Mola isteği (ya da bekleyen isteğin iptali). Uygun değilse nedeni yazılır. */
  molaIste() {
    const mac = this._mac();
    if (!mac?.yonetim) return { tamam: false, neden: 'Bu modda mola yok.' };
    if (mac.molaBekleyen?.[0]) {
      mac.molaIptal(0);
      this._durum('Mola isteği iptal edildi.');
      this._anaGuncelle();
      return { tamam: true, iptal: true };
    }
    const r = mac.molaIste(0);
    if (!r.tamam) this._durum(r.neden || 'Şu anda mola alınamaz.');
    else if (r.hemen) this._durum('Mola alındı. Değişiklik ve taktik için menü açık; hazır olunca maça dön.');
    else this._durum('Mola isteği alındı: topa sahip olunca ya da ilk ölü topta mola alınır. Maça dönebilirsin.');
    this._ustGuncelle();
    this._anaGuncelle();
    return r;
  }

  // ---------------------------------------------------------------- kadro ve oyuncu değişikliği

  _hemenMi(mac) {
    return !!mac.mola || mac.durum === 'hazir' || mac.durum === 'olu' || mac.durum === 'oyunaSokma';
  }

  _kadroCiz() {
    const mac = this._mac();
    const kok = this.$('.mm-kadro');
    if (!mac?.yonetim) return;
    const odak = this.d.contains(document.activeElement) ? document.activeElement.dataset?.odak || null : null;
    const kd = mac.kadroDurumu(0);
    const idler = [...kd.sahada.map((k) => k.id), ...kd.yedek.map((k) => k.id)];
    const ist = istatistikHesapla(mac.olaylar, idler, mac.oyunZamani);
    const bekleyenSlot = new Map(kd.bekleyen.map((b) => [b.slot, b]));
    const bekleyenGiren = new Map(kd.bekleyen.map((b) => [b.giren, b]));
    const { slot, giren } = this.secim;
    const hemen = this._hemenMi(mac);
    const slotPoz = slot !== null ? POZ_SIRASI[slot] : null;

    const sahaSatir = (k, i) => {
      const v = oyuncuBilgisi(mac, k.id);
      const s = ist[k.id];
      const b = bekleyenSlot.get(i);
      const yerdeDegil = v.poz && v.poz !== POZ_SIRASI[i] ? ` <span class="mm-not">(${POZ_SIRASI[i]} yerinde)</span>` : '';
      return `<li><button type="button" class="mm-oyuncu saha" data-slot="${i}" data-odak="s${i}" aria-pressed="${slot === i}">
        <span class="mm-yer" title="${esc(POZ_ADLARI[POZ_SIRASI[i]])} yeri">${POZ_SIRASI[i]}</span>
        <span class="mm-kimlik">${adHtml(v)}<span class="mm-alt">${numara(v)}${esc(v.poz || '')}${yerdeDegil}</span></span>
        <span class="mm-genel"><span class="mm-kucuk-etiket">GNL</span>${v.genel ?? '–'}</span>
        ${kondHtml(k.kond)}
        <span class="mm-ist"><span><b>${s.sayi}</b> SAY</span><span><b>${s.asist}</b> AS</span><span><b>${s.ribaund}</b> RB</span><span><b>${sureYaz(s.sure)}</b> DK</span></span>
        ${b ? `<span class="mm-rozet">Bekliyor: ${esc(oyuncuBilgisi(mac, b.giren).kisa)} girecek</span>` : ''}</button></li>`;
    };
    const yedekSatir = (k) => {
      const v = oyuncuBilgisi(mac, k.id);
      const b = bekleyenGiren.get(k.id);
      const uy = slotPoz && v.poz ? pozisyonUyumu(v, slotPoz) : null;
      const uyum = uy ? `<span class="mm-uyum" data-seviye="${uy.seviye}"><span class="gorunmez">${slotPoz} yerine uyum: </span>${esc(UYUM_ADI[uy.seviye])}</span>` : '';
      const s = ist[k.id];
      const oynadi = s && s.sure > 0 ? `<span class="mm-ist"><span><b>${s.sayi}</b> SAY</span><span><b>${sureYaz(s.sure)}</b> DK</span></span>` : '';
      return `<li><button type="button" class="mm-oyuncu yedek" data-giren="${esc(k.id)}" data-odak="y${esc(k.id)}" aria-pressed="${giren === k.id}"${b ? ' aria-disabled="true"' : ''}>
        <span class="mm-yer yedek-yer">${esc(v.poz || '–')}</span>
        <span class="mm-kimlik">${adHtml(v)}<span class="mm-alt">${numara(v)}${esc(POZ_ADLARI[v.poz] || v.poz || '')}</span></span>
        <span class="mm-genel"><span class="mm-kucuk-etiket">GNL</span>${v.genel ?? '–'}</span>
        ${kondHtml(k.kond)}
        ${uyum}${oynadi}
        ${b ? `<span class="mm-rozet">Bekliyor: ${POZ_SIRASI[b.slot]} yerine girecek</span>` : ''}</button></li>`;
    };

    let adim;
    if (slot === null && giren === null) adim = '1 · Çıkacak oyuncuyu seç   2 · Yedekten gireni seç';
    else if (slot === null) adim = '1 · Şimdi çıkacak oyuncuyu seç';
    else if (giren === null) adim = `2 · ${POZ_SIRASI[slot]} yerine girecek yedeği seç`;
    else adim = '3 · Karşılaştır ve onayla';
    const bekleyenler = kd.bekleyen.length
      ? `<section class="mm-blok mm-bekleyen" aria-labelledby="mm-bekleyen-b"><h3 class="mm-blok-baslik" id="mm-bekleyen-b">Bekleyen değişiklikler</h3><ul>${kd.bekleyen.map((b) => {
        const g = oyuncuBilgisi(mac, b.giren);
        const c = oyuncuBilgisi(mac, b.cikan);
        return `<li><span class="mm-bekleyen-metin"><span class="mm-yer">${POZ_SIRASI[b.slot]}</span><span><b>Giren</b> ${adHtml(g, 'mm-ad-satir')} · <b>Çıkan</b> ${adHtml(c, 'mm-ad-satir')}</span><span class="mm-not">Bekliyor: ilk ölü topta</span></span>
          <button type="button" class="metin-dugme mm-iptal" data-iptal="${b.slot}" data-odak="i${b.slot}">İptal<span class="gorunmez">: ${esc(g.ad)} değişikliği</span></button></li>`;
      }).join('')}</ul></section>`
      : '';
    const zaman = hemen
      ? (mac.mola ? 'Molada değişiklik hemen uygulanır.' : 'Top ölü: değişiklik hemen uygulanır.')
      : 'Oyun akıyor: değişiklik ilk ölü topta (saha dışı, basket sonrası, mola) uygulanır.';

    kok.innerHTML = `
      <p class="mm-kadro-not">${esc(zaman)}</p>
      <p class="mm-adim">${esc(adim)}</p>
      <p class="mm-durum" role="status" aria-live="polite">${esc(this._kadroDurum)}</p>
      ${giren !== null && slot !== null ? this._karsilastirmaHtml(mac, slot, giren, kd) : ''}
      ${bekleyenler}
      <div class="mm-kadro-izgara">
        <section class="mm-blok" aria-labelledby="mm-saha-b">
          <h3 class="mm-blok-baslik" id="mm-saha-b">Sahadakiler</h3>
          <ul class="mm-oyuncular">${kd.sahada.map(sahaSatir).join('')}</ul>
        </section>
        <section class="mm-blok" aria-labelledby="mm-yedek-b">
          <h3 class="mm-blok-baslik" id="mm-yedek-b">Yedekler <span class="mm-not">${kd.yedek.length} oyuncu${slotPoz ? ` · ${slotPoz} yerine uyum gösteriliyor` : ''}</span></h3>
          <ul class="mm-oyuncular">${kd.yedek.map(yedekSatir).join('')}</ul>
        </section>
      </div>`;
    this._kadroDurum = '';
    if (odak) kok.querySelector(`[data-odak="${CSS.escape(odak)}"]`)?.focus({ preventScroll: true });
  }

  _karsilastirmaHtml(mac, slot, giren, kd) {
    const cikanK = kd.sahada[slot];
    const girenK = kd.yedek.find((k) => k.id === giren);
    if (!cikanK || !girenK) return '';
    const c = oyuncuBilgisi(mac, cikanK.id);
    const g = oyuncuBilgisi(mac, giren);
    const poz = POZ_SIRASI[slot];
    const uc = c.poz ? pozisyonUyumu(c, poz) : null;
    const ug = g.poz ? pozisyonUyumu(g, poz) : null;
    const satir = (ad, a, b, bicim = (x) => x) => {
      const var2 = Number.isFinite(a) && Number.isFinite(b);
      const ia = var2 && a > b;
      const ib = var2 && b > a;
      return `<tr><td class="${ia ? 'ustun' : ''}">${Number.isFinite(a) ? bicim(a) : '–'}</td><th scope="row">${esc(ad)}</th><td class="${ib ? 'ustun' : ''}">${Number.isFinite(b) ? bicim(b) : '–'}</td></tr>`;
    };
    const yuz = (x) => `%${Math.round(x)}`;
    const satirlar = [
      satir('Kondisyon', Math.round(cikanK.kond), Math.round(girenK.kond), yuz),
      satir('Genel', c.genel, g.genel),
      satir(`${poz} yerine uyum`, uc ? uc.uyum * 100 : NaN, ug ? ug.uyum * 100 : NaN, yuz),
      ...(c.beceri && g.beceri ? KARSILASTIRMA.map(([k, ad]) => satir(ad, c.beceri[k], g.beceri[k])) : []),
    ].join('');
    const uyari = ug?.uyari ? `<p class="mm-uyari">${esc(ug.uyari)}</p>` : '';
    const zaman = this._hemenMi(mac) ? 'Onaylayınca hemen uygulanır.' : 'Onaylayınca ilk ölü topta uygulanır; o zamana kadar iptal edebilirsin.';
    return `<section class="mm-blok mm-karsilastirma" aria-labelledby="mm-kars-b">
      <h3 class="mm-blok-baslik" id="mm-kars-b">Karşılaştırma · ${poz} yeri</h3>
      <table class="mm-kars-tablo">
        <thead><tr><th scope="col"><span class="mm-kars-rol cikan">Çıkan</span>${adHtml(c)}</th><th scope="col"><span class="gorunmez">Özellik</span></th><th scope="col"><span class="mm-kars-rol giren">Giren</span>${adHtml(g)}</th></tr></thead>
        <tbody>${satirlar}</tbody></table>
      ${uyari}<p class="mm-not">${zaman}</p>
      <div class="mm-kars-eylem">
        <button type="button" class="eylem kucuk birincil mm-onayla" data-odak="onayla">Değişikliği onayla</button>
        <button type="button" class="eylem kucuk ikincil-eylem mm-vazgec" data-odak="vazgec">Vazgeç</button>
      </div>
    </section>`;
  }

  _slotSec(slot) {
    this.secim.slot = this.secim.slot === slot ? null : slot;
    this._kadroCiz();
    this._secimSonrasi();
  }

  _girenSec(id) {
    const mac = this._mac();
    if (mac?.kadroDurumu(0).bekleyen.some((b) => b.giren === id)) {
      this._kadroDurum = 'Bu oyuncu başka bir değişiklikte bekliyor; önce o değişikliği iptal et.';
      this._kadroCiz();
      return;
    }
    this.secim.giren = this.secim.giren === id ? null : id;
    this._kadroCiz();
    this._secimSonrasi();
  }

  /** İki seçim de yapıldıysa karşılaştırma görünür ve onay düğmesine odaklanılır */
  _secimSonrasi() {
    if (this.secim.slot === null || this.secim.giren === null) return;
    this.$('.mm-karsilastirma')?.scrollIntoView?.({ block: 'nearest' });
    this.$('.mm-onayla')?.focus({ preventScroll: true });
  }

  _secimTemizle(odakla) {
    const slot = this.secim.slot;
    this.secim = { slot: null, giren: null };
    this._kadroCiz();
    if (odakla) (this.$(`[data-slot="${slot ?? 0}"]`) || this.$('.mm-baslik'))?.focus({ preventScroll: true });
  }

  _onayla() {
    const { slot, giren } = this.secim;
    if (slot === null || giren === null) return null;
    return this.degisiklikYap(slot, giren);
  }

  /** Değişikliği uygular ya da sıraya alır (test kancası da bu yolu kullanır) */
  degisiklikYap(slot, girenId) {
    const mac = this._mac();
    if (!mac?.yonetim) return { tamam: false, neden: 'Bu modda oyuncu değişikliği yok.' };
    const cikan = mac.takimlar[0].oyuncular[slot]?.id;
    const r = mac.degisiklikIste(0, slot, girenId);
    const g = oyuncuBilgisi(mac, girenId);
    const c = cikan ? oyuncuBilgisi(mac, cikan) : null;
    if (!r.tamam) this._kadroDurum = r.neden || 'Değişiklik yapılamadı.';
    else if (r.hemen) this._kadroDurum = `Uygulandı: ${g.ad} girdi, ${c?.ad || ''} çıktı.`;
    else this._kadroDurum = `Bekliyor: ${g.ad}, ilk ölü topta ${c?.ad || ''} yerine girecek.`;
    if (r.tamam) this.secim = { slot: null, giren: null };
    this.b.ses?.(r.tamam ? 'onay' : 'geri');
    if (this.d.open && this.gorunum === 'kadro') {
      this._kadroCiz();
      this.$(`[data-slot="${slot}"]`)?.focus({ preventScroll: true });
    } else this._kadroDurum = '';
    return r;
  }

  _iptal(slot) {
    const mac = this._mac();
    if (!mac?.yonetim) return 0;
    const n = mac.degisiklikIptal(0, slot);
    this._kadroDurum = n ? `${POZ_SIRASI[slot]} yerindeki bekleyen değişiklik iptal edildi.` : '';
    if (this.d.open && this.gorunum === 'kadro') {
      this._kadroCiz();
      this.$(`[data-slot="${slot}"]`)?.focus({ preventScroll: true });
    } else this._kadroDurum = '';
    return n;
  }

  // ---------------------------------------------------------------- taktikler

  _taktikCiz() {
    const mac = this._mac();
    if (!mac?.yonetim) return;
    const tk = mac.taktik[0];
    const grup = (ad, baslik, liste, secili) => `<fieldset class="mm-blok mm-taktik-grup"><legend>${baslik}</legend>
      <div class="mm-secenekler">${liste.map((t) => `<label class="mm-secenek"><input type="radio" name="${ad}" value="${t.kod}"${t.kod === secili ? ' checked' : ''}>
        <span class="mm-secenek-ad"${t.dil ? ` lang="${t.dil}"` : ''}>${esc(t.ad)}</span><span class="mm-secenek-not">${esc(t.aciklama)}</span></label>`).join('')}</div></fieldset>`;
    const rakip = mac.taktik[1];
    this.$('.mm-taktik').innerHTML = `
      <p class="mm-kadro-not">Seçim hemen uygulanır; oyuncular yeni yerlerine koşarak geçer.</p>
      <p class="mm-durum" role="status" aria-live="polite"></p>
      <div class="mm-taktik-izgara">
        ${grup('mm-hucum', 'Hücum', HUCUM_TAKTIK_LISTESI, tk.hucum)}
        ${grup('mm-savunma', 'Savunma', SAVUNMA_TAKTIK_LISTESI, tk.savunma)}
      </div>
      <p class="mm-not">Rakibin taktiği: ${esc(hucumTaktigi(rakip.hucum).ad)} · ${esc(savunmaTaktigi(rakip.savunma).ad)}</p>`;
  }

  _taktikDegis(tur, kod) {
    const r = this.taktikUygula(tur === 'hucum' ? { hucum: kod } : { savunma: kod });
    const t = tur === 'hucum' ? hucumTaktigi(kod) : savunmaTaktigi(kod);
    const el = this.$('.mm-taktik .mm-durum');
    if (el) el.textContent = r ? `${tur === 'hucum' ? 'Hücum' : 'Savunma'}: ${t.ad} uygulandı.` : '';
  }

  /** Taktiği uygular (test kancası da bu yolu kullanır) */
  taktikUygula({ hucum, savunma } = {}) {
    const mac = this._mac();
    if (!mac?.yonetim) return false;
    const degisti = mac.taktikSec(0, { hucum, savunma });
    if (degisti) {
      this.b.taktikDegisti?.({ ...mac.taktik[0] });
      this.b.ses?.('onay');
    }
    if (this.d.open && this.gorunum === 'ana') this._anaGuncelle();
    if (this.d.open && this.gorunum === 'taktik') {
      for (const r of this.d.querySelectorAll('.mm-taktik input[type="radio"]')) {
        r.checked = r.value === mac.taktik[0][r.name === 'mm-hucum' ? 'hucum' : 'savunma'];
      }
    }
    return degisti;
  }

  // ---------------------------------------------------------------- canlı istatistik

  _istatistikCiz() {
    const mac = this._mac();
    if (!mac) return;
    const takimIdleri = [[], []];
    if (mac.kayitlar?.size) for (const k of mac.kayitlar.values()) takimIdleri[k.takim]?.push(k.id);
    else mac.takimlar.forEach((t, i) => takimIdleri[i].push(...t.oyuncular.map((o) => o.id)));
    const ist = istatistikHesapla(mac.olaylar, [...takimIdleri[0], ...takimIdleri[1]], mac.oyunZamani);
    const bas = mac.baslangicSkoru || [0, 0];
    const fark = (mac.skor[0] - bas[0]) - (mac.skor[1] - bas[1]);
    const tablo = (t) => {
      const e = takimEtiketi(mac, t);
      const sahada = mac.takimlar[t].oyuncular.map((o) => o.id);
      const oynayan = takimIdleri[t].filter((pid) => {
        const s = ist[pid];
        return sahada.includes(pid) || (s && (s.sure > 0 || s.deneme > 0 || s.ribaund > 0 || s.topKaybi > 0 || s.calma > 0 || s.blok > 0 || s.asist > 0));
      });
      // Sahadakiler saha yeri sırasıyla, sonra oynayıp çıkanlar süreye göre
      oynayan.sort((a, b) => {
        const ia = sahada.indexOf(a);
        const ib = sahada.indexOf(b);
        if (ia >= 0 || ib >= 0) return (ia < 0 ? 9 : ia) - (ib < 0 ? 9 : ib);
        return ist[b].sure - ist[a].sure;
      });
      const toplam = takimToplami(ist, oynayan);
      toplam.sure = mac.oyunZamani;
      toplam.artiEksi = t === 0 ? fark : -fark;
      const id = `mm-ist-${t}`;
      const satirlar = oynayan.map((pid) => {
        const v = oyuncuBilgisi(mac, pid);
        const r = ist[pid];
        const saha = sahada.includes(pid);
        const no = v.numara != null && v.numara !== '' ? `<span class="no">${esc(v.numara)}</span>` : '';
        const isaret = saha ? '<span class="mm-sahada-isaret" title="Sahada" aria-hidden="true"></span><span class="gorunmez">, sahada</span>' : '';
        return `<tr class="${saha ? 'sahada' : ''}"><th scope="row" class="ad-sutun">${no}<span lang="${esc(isimDili(v))}">${esc(v.kisa || v.ad)}</span>${isaret}</th>${SUTUNLAR.map(([, , f]) => `<td>${esc(f(r))}</td>`).join('')}</tr>`;
      }).join('');
      return `<section class="mm-blok mm-ist-takim ${t === 0 ? 'benim' : 'rakip'}" aria-labelledby="${id}">
        <h3 class="mm-blok-baslik" id="${id}"><span lang="${e.dil}">${esc(e.kisa)}</span> <span class="mm-not" lang="${e.dil}">${esc(e.uzun)}</span> <span class="mm-ist-skor">${mac.skor[t]}</span></h3>
        <div class="mm-tablo-kap" role="region" tabindex="0" aria-labelledby="${id}">
          <table class="mm-ist-tablo">
            <thead><tr><th scope="col" class="ad-sutun">Oyuncu</th>${SUTUNLAR.map(([k, tam]) => `<th scope="col" title="${esc(tam)}"><span aria-hidden="true">${esc(k)}</span><span class="gorunmez">${esc(tam)}</span></th>`).join('')}</tr></thead>
            <tbody>${satirlar}<tr class="toplam"><th scope="row" class="ad-sutun">Takım</th>${SUTUNLAR.map(([, , f]) => `<td>${esc(f(toplam))}</td>`).join('')}</tr></tbody>
          </table>
        </div>
      </section>`;
    };
    this.$('.mm-istatistik').innerHTML = `<p class="mm-kadro-not">Sahadaki oyuncular işaretli. DK: oynadığı süre · +/−: sahadayken skor farkı · Takım satırında +/− skor farkıdır.</p>${tablo(0)}${tablo(1)}`;
  }

  // ---------------------------------------------------------------- testler (?test=1)

  testDurumu() {
    const mac = this._mac();
    return {
      acik: this.d.open,
      gorunum: this.gorunum,
      molaKipi: this.molaKipi,
      yonetim: !!mac?.yonetim,
      secenekler: [...this.d.querySelectorAll('.mm-ana .mm-oge')].filter((b) => !b.closest('[hidden]')).map((b) => b.dataset.eylem),
      molaKapali: this.$('#duraklat-mola')?.getAttribute('aria-disabled') === 'true',
      molaNot: this.$('[data-not="mola"]')?.textContent || '',
      bekleyen: mac?.yonetim ? mac.kadroDurumu(0).bekleyen : [],
      taktik: mac?.yonetim ? { ...mac.taktik[0] } : null,
      durum: this.$('#mm-ana-durum')?.textContent || '',
      kadroDurum: this.$('.mm-kadro .mm-durum')?.textContent || '',
      secim: { ...this.secim },
    };
  }
}
