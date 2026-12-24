// Hızlı Maç 5. adım: Maç ayarları (PROMPT-07 §12). Süre (hücum saati süreyle birlikte gösterilir),
// zorluk (açıklamalarıyla), kamera, hızlı ses aç/kapa ve grafik kalitesi kısayolu; Başla.
// Kamera, ses ve kalite oyunun genel ayarlarıdır: ayarDegistir ile hemen uygulanır ve cihazda saklanır.
import { takimBul, takimAdi } from '../../veri/takimlar.js';
import { FORMA_TURLERI } from '../../veri/takimRenkleri.js';
import { SURELER, ZORLUKLAR, KAMERALAR, hucumSuresi } from '../../oyun/macAyarlari.js';
import { amblemSvg } from '../amblem.js';
import { esc, takimDili } from './ortak.js';
import { HUCUM_TAKTIK_LISTESI, SAVUNMA_TAKTIK_LISTESI, hucumTaktigi, savunmaTaktigi, taktikGecerli } from '../taktikler.js';

const KALITELER = [
  ['otomatik', 'Otomatik (ölçerek ayarlar)'],
  ['dusuk', 'Düşük (pil ve eski cihaz)'],
  ['orta', 'Orta'],
  ['yuksek', 'Yüksek'],
  ['ultra', 'Ultra (güçlü ekran kartı)'],
];
const formaAdi = (tur) => (FORMA_TURLERI.find(([k]) => k === tur) || [tur, tur])[1];
/** PROMPT-08: taktik seçeneği (ad ve tek satırlık artı/eksi) */
const secenek = (ad, t) => `<label class="hm-secenek genis"><input type="radio" name="${ad}" value="${t.kod}">
  <span class="hm-secenek-ad"${t.dil ? ` lang="${t.dil}"` : ''}>${esc(t.ad)}</span><span class="hm-secenek-not">${esc(t.aciklama)}</span></label>`;

export class AyarlarAdimi {
  constructor(kok, a) {
    this.kok = kok;
    this.a = a;
    this._kur();
  }

  _kur() {
    this.kok.innerHTML = `
      <h3 class="hm-adim-baslik" tabindex="-1">Maç ayarları</h3>
      <div class="hm-ayar-duzen">
        <div class="hm-ayar-alanlar">
          <fieldset class="hm-ayar-grup">
            <legend>Süre</legend>
            <div class="hm-secenekler sure">${SURELER.map((s) => `<label class="hm-secenek"><input type="radio" name="hm-sure" value="${s.saniye}">
              <span class="hm-secenek-ad">${esc(s.ad)}</span><span class="hm-secenek-not">Hücum saati ${s.hucum} sn</span></label>`).join('')}</div>
          </fieldset>
          <fieldset class="hm-ayar-grup">
            <legend>Zorluk</legend>
            <div class="hm-secenekler zorluk">${ZORLUKLAR.map((z) => `<label class="hm-secenek genis"><input type="radio" name="hm-zorluk" value="${z.kod}">
              <span class="hm-secenek-ad">${esc(z.ad)}</span><span class="hm-secenek-not">${esc(z.aciklama)}</span></label>`).join('')}</div>
          </fieldset>
          <fieldset class="hm-ayar-grup">
            <legend>Hücum taktiği</legend>
            <div class="hm-secenekler taktik">${HUCUM_TAKTIK_LISTESI.map((t) => secenek('hm-hucum', t)).join('')}</div>
          </fieldset>
          <fieldset class="hm-ayar-grup">
            <legend>Savunma taktiği</legend>
            <div class="hm-secenekler taktik">${SAVUNMA_TAKTIK_LISTESI.map((t) => secenek('hm-savunma', t)).join('')}</div>
            <p class="hm-ayar-not">Taktikler maç içinde duraklatma menüsünden de değişir.</p>
          </fieldset>
          <fieldset class="hm-ayar-grup">
            <legend>Kamera</legend>
            <div class="hm-secenekler kamera">${KAMERALAR.map((k) => `<label class="hm-secenek"><input type="radio" name="hm-kamera" value="${k.kod}">
              <span class="hm-secenek-ad">${esc(k.ad)}</span></label>`).join('')}</div>
          </fieldset>
          <fieldset class="hm-ayar-grup hm-ayar-kisayol">
            <legend>Ses ve görüntü</legend>
            <label class="anahtar"><input type="checkbox" class="hm-ses"><span>Ses açık</span></label>
            <label class="secim"><span>Grafik kalitesi</span>
              <select class="hm-kalite">${KALITELER.map(([k, ad]) => `<option value="${k}">${ad}</option>`).join('')}</select></label>
          </fieldset>
        </div>
        <aside class="hm-ozet" aria-labelledby="hm-ozet-baslik">
          <h4 class="hm-bolum-ad" id="hm-ozet-baslik">Karşılaşma</h4>
          <div class="hm-ozet-takimlar"></div>
          <p class="hm-ozet-bilgi"></p>
        </aside>
      </div>
      <footer class="hm-alt">
        <button type="button" class="metin-dugme hm-geri-dugme"><span aria-hidden="true">←</span> Geri</button>
        <button type="button" class="eylem birincil hm-basla"><span class="eylem-ad">Maça başla</span><span class="eylem-not"></span></button>
      </footer>`;
    this.$ = (s) => this.kok.querySelector(s);
    this.kok.addEventListener('change', (e) => {
      const el = e.target;
      if (el.name === 'hm-sure') {
        this.a.secim.sure = Number(el.value);
        this.a.duyur(`Süre ${SURELER.find((s) => s.saniye === this.a.secim.sure)?.ad}, hücum saati ${hucumSuresi(this.a.secim.sure)} saniye.`);
      } else if (el.name === 'hm-zorluk') {
        this.a.secim.zorluk = el.value;
      } else if (el.name === 'hm-hucum' || el.name === 'hm-savunma') {
        const t = taktikGecerli(this.a.secim.taktik);
        t[el.name === 'hm-hucum' ? 'hucum' : 'savunma'] = el.value;
        this.a.secim.taktik = t;
        const s = el.name === 'hm-hucum' ? hucumTaktigi(el.value) : savunmaTaktigi(el.value);
        this.a.duyur(`${el.name === 'hm-hucum' ? 'Hücum' : 'Savunma'} taktiği: ${s.ad}. ${s.aciklama}`);
      } else if (el.name === 'hm-kamera') {
        this.a.secim.kamera = el.value;
        this.a.b.ayarDegistir?.({ kamera: el.value });
      } else if (el.classList.contains('hm-ses')) {
        this.a.b.ayarDegistir?.({ sessiz: !el.checked });
      } else if (el.classList.contains('hm-kalite')) {
        this.a.b.ayarDegistir?.({ kalite: el.value });
      }
      this._ozet();
    });
    this.$('.hm-geri-dugme').addEventListener('click', () => this.a.geri());
    this.$('.hm-basla').addEventListener('click', () => this.a.basla());
  }

  goster() {
    const s = this.a.secim;
    const ay = this.a.b.ayarlar?.() || {};
    const isaretle = (ad, deger) => {
      for (const r of this.kok.querySelectorAll(`input[name="${ad}"]`)) r.checked = r.value === String(deger);
    };
    isaretle('hm-sure', s.sure);
    isaretle('hm-zorluk', s.zorluk);
    isaretle('hm-kamera', s.kamera);
    const tk = taktikGecerli(s.taktik);
    isaretle('hm-hucum', tk.hucum);
    isaretle('hm-savunma', tk.savunma);
    this.$('.hm-ses').checked = !ay.sessiz;
    this.$('.hm-kalite').value = KALITELER.some(([k]) => k === ay.kalite) ? ay.kalite : 'otomatik';
    this._ozet();
  }

  _ozet() {
    const s = this.a.secim;
    const satir = (taraf, ad) => {
      const t = takimBul(s[taraf].takim);
      const g = this.a.ozet(taraf).guc;
      return `<div class="hm-ozet-takim ${taraf}">${amblemSvg(t, { dekoratif: true })}
        <span class="hm-ozet-metin"><span class="hm-rozet">${ad}</span><span class="hm-ozet-ad" lang="${takimDili()}">${esc(takimAdi(t))}</span>
        <span class="hm-ozet-not">${esc(formaAdi(s[taraf].forma))} forma · Genel ${g.genel}</span></span></div>`;
    };
    this.$('.hm-ozet-takimlar').innerHTML = satir('benim', 'Sen') + satir('rakip', 'Rakip');
    const sure = SURELER.find((x) => x.saniye === s.sure);
    const zorluk = ZORLUKLAR.find((z) => z.kod === s.zorluk);
    this.$('.hm-ozet-bilgi').innerHTML = `<span class="arena-isaret" aria-hidden="true"></span>Kıyı Arena · Şile<br>${esc(sure?.ad || '')} · hücum ${hucumSuresi(s.sure)} sn · ${esc(zorluk?.ad || '')}`
      + `<br>Taktik: ${esc(hucumTaktigi(taktikGecerli(s.taktik).hucum).ad)} · ${esc(savunmaTaktigi(taktikGecerli(s.taktik).savunma).ad)}`;
    this.$('.hm-basla .eylem-not').textContent = `${sure?.ad || ''}, ${zorluk?.ad || ''} zorluk`;
  }
}
