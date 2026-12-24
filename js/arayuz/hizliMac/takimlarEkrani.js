// Takımlar ekranı (ana menü 4; PROMPT-07 §3): 30 takımın ızgarası, Doğu/Batı/Tümü süzgeci ve arama;
// takıma dokununca kadro listesi ve oyuncu detayı; "Bu takımla Hızlı Maç" akışı bu takım seçili açar.
// PROMPT-08 §13: "Maç geçmişi" düğmesi tamamlanan son 10 maçı aynı ekranda açar (Geri / Escape listeye döner).
import { takimBul, takimAdi, takimlariSuz } from '../../veri/takimlar.js';
import { takimOzeti, takimOyunculari, kadroBilgisi } from '../../oyun/kadroYonetimi.js';
import { amblemSvg } from '../amblem.js';
import { MacGecmisiEkrani } from '../macGecmisiEkrani.js';
import { oyuncuEtiketleri } from './oyuncuDetay.js';
import { esc, takimAdParcalari, konferansAdi, grupAdi, cubuk, numaraMetni, dil, alanAdi, takimDili } from './ortak.js';

function tarih(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : 'bilinmiyor';
}

export class TakimlarEkrani {
  constructor(kok, a) {
    this.kok = kok;
    this.a = a;
    this.konferans = 'hepsi';
    this.arama = '';
    this._gecmisAcik = false;
    this.acikTakim = null;
    this._ozetler = new Map();
    this._kur();
  }

  /** Açık takım (akış da yazar); takım açılınca ya da ekran yeniden açılınca maç geçmişi kapanır */
  get acikTakim() {
    return this._acikTakim;
  }

  set acikTakim(k) {
    this._acikTakim = k;
    this._gecmisAcik = false;
  }

  _kur() {
    this.kok.innerHTML = `
      <div class="hm-takimlar-liste">
        <div class="mg-ust"><h3 class="hm-adim-baslik" tabindex="-1">Takımlar</h3>
          <button type="button" class="eylem kucuk ikincil-eylem hm-gecmis-ac">Maç geçmişi</button></div>
        <div class="hm-arac">
          <div class="hm-segment" role="group" aria-label="Konferans süzgeci">
            <button type="button" data-konf="hepsi" aria-pressed="true">Tümü</button>
            <button type="button" data-konf="dogu" aria-pressed="false">Doğu</button>
            <button type="button" data-konf="bati" aria-pressed="false">Batı</button>
          </div>
          <label class="hm-arama"><span class="gorunmez">Takım ara</span>
            <input type="search" class="hm-arama-girdi" placeholder="Takım ya da şehir ara" autocomplete="off" spellcheck="false"></label>
          <p class="hm-sonuc-sayi" aria-live="polite"></p>
        </div>
        <ul class="hm-takim-izgara" aria-label="Takımlar"></ul>
        <p class="hm-kaynak-not hm-genel-not"></p>
      </div>
      <div class="hm-takim-detay" hidden>
        <button type="button" class="metin-dugme hm-tum-takimlar"><span aria-hidden="true">←</span> Tüm takımlar</button>
        <div class="hm-td-ust"></div>
        <div class="hm-tablo-kap"><table class="hm-tablo hm-kadro-tablo">
          <caption class="gorunmez"></caption>
          <thead><tr><th scope="col" class="no">No</th><th scope="col">Oyuncu</th><th scope="col">Poz</th><th scope="col" class="boy">Boy</th><th scope="col">Genel</th><th scope="col" class="rol">Rol</th></tr></thead>
          <tbody></tbody></table></div>
        <p class="hm-kaynak-not hm-takim-not"></p>
      </div>
      <div class="hm-mac-gecmisi" hidden></div>`;
    this.$ = (s) => this.kok.querySelector(s);
    this.gecmis = new MacGecmisiEkrani(this.$('.hm-mac-gecmisi'), { depo: () => this.a.b?.depo ?? null, kapat: () => this.gecmisKapat() });
    this.$('.hm-gecmis-ac').addEventListener('click', () => this.gecmisAc());
    this.$('.hm-segment').addEventListener('click', (e) => {
      const d = e.target.closest('[data-konf]');
      if (!d) return;
      this.konferans = d.dataset.konf;
      for (const b of this.kok.querySelectorAll('[data-konf]')) b.setAttribute('aria-pressed', String(b === d));
      this._izgara();
    });
    const g = this.$('.hm-arama-girdi');
    g.addEventListener('input', () => {
      this.arama = g.value;
      this._izgara();
    });
    this.$('.hm-takim-izgara').addEventListener('click', (e) => {
      const d = e.target.closest('[data-kimlik]');
      if (d) this.takimAc(d.dataset.kimlik);
    });
    this.$('.hm-tum-takimlar').addEventListener('click', () => this.listeyeDon());
    this.$('.hm-takim-detay').addEventListener('click', (e) => {
      const o = e.target.closest('[data-oyuncu]');
      if (o) this.a.detay.ac(o.dataset.oyuncu);
      if (e.target.closest('.hm-bu-takimla')) this.a.ac({ kip: 'hizli', takim: this.acikTakim });
    });
  }

  _ozet(k) {
    if (!this._ozetler.has(k)) this._ozetler.set(k, takimOzeti(k));
    return this._ozetler.get(k);
  }

  goster() {
    if (!this._cizildi) {
      this._izgara();
      const b = kadroBilgisi() || {};
      this.$('.hm-genel-not').textContent = `Kadrolar ve maç başı istatistikler ${tarih(b.dogrulama)} tarihinde doğrulandı (${b.sezon || 'bilinmiyor'} sezonu; kaynaklar: nba.com, espn.com, basketball-reference.com). Genel, hücum ve savunma SON TOP oyun puanlarıdır, gerçek istatistik değildir.`;
      this._cizildi = true;
    }
    this.$('.hm-takimlar-liste').hidden = !!this.acikTakim || this._gecmisAcik;
    this.$('.hm-takim-detay').hidden = !this.acikTakim || this._gecmisAcik;
    this.$('.hm-mac-gecmisi').hidden = !this._gecmisAcik;
  }

  /** Maç geçmişi (PROMPT-08 §13): depodan her açılışta yeniden okunur */
  gecmisAc() {
    this._acikTakim = null;
    this._gecmisAcik = true;
    const n = this.gecmis.goster();
    this.goster();
    this.a.duyur(n ? `Maç geçmişi: ${n} maç.` : 'Maç geçmişi boş.');
    window.scrollTo?.({ top: 0 });
    this.gecmis.odakla();
  }

  gecmisKapat() {
    this._gecmisAcik = false;
    this.goster();
    this.$('.hm-gecmis-ac')?.focus({ preventScroll: false });
  }

  _izgara() {
    const l = takimlariSuz({ konferans: this.konferans, arama: this.arama });
    this.$('.hm-sonuc-sayi').textContent = `${l.length} takım`;
    this.$('.hm-takim-izgara').innerHTML = l.length ? l.map((t) => {
      const { sehir, kisa } = takimAdParcalari(t);
      const oz = this._ozet(t.kimlik);
      return `<li><button type="button" class="hm-takim-kart" data-kimlik="${t.kimlik}" style="--takim-ana:${t.renk.ana}">
          ${amblemSvg(t, { dekoratif: true })}
          <span class="hm-tk-metin"><span class="hm-tk-sehir">${esc(sehir)}</span><span class="hm-tk-ad${kisa.replace(/\s.*/, '').length > 10 ? ' uzun' : ''}" lang="${takimDili()}">${esc(kisa)}</span>
          <span class="hm-tk-konf">${esc(konferansAdi(t).replace(' Konferansı', ''))} · ${esc(grupAdi(t))}</span></span>
          <span class="hm-tk-guc"><span class="hm-sayi">${oz.guc.genel}</span><span class="hm-tk-guc-et">Genel</span></span>
        </button></li>`;
    }).join('') : '<li class="hm-bos">Aramaya uyan takım yok.</li>';
  }

  takimAc(k, odakla = true) {
    const t = takimBul(k);
    if (!t) return;
    this.acikTakim = k;
    const oz = this._ozet(k);
    const g = oz.guc;
    const { sehir, kisa } = takimAdParcalari(t);
    const bilgi = kadroBilgisi()?.takimlar?.[k];
    this.$('.hm-td-ust').innerHTML = `
      <div class="hm-td-amblem">${amblemSvg(t)}</div>
      <div class="hm-td-kimlik">
        <p class="hm-sehir">${esc(sehir)}</p>
        <h4 class="hm-takim-ad" tabindex="-1" lang="${takimDili()}">${esc(kisa)}</h4>
        <p class="hm-konf">${esc(konferansAdi(t))} · ${esc(grupAdi(t))}${bilgi?.basAntrenor ? ` · Baş antrenör ${esc(bilgi.basAntrenor)}` : ''}</p>
        <ul class="hm-renkler" aria-label="Takım renkleri"><li style="--r:${t.renk.ana}"><span class="gorunmez">Ana renk</span></li><li style="--r:${t.renk.ikinci}"><span class="gorunmez">İkinci renk</span></li><li style="--r:${t.renk.ucuncu}"><span class="gorunmez">Üçüncü renk</span></li></ul>
      </div>
      <div class="hm-td-guc">
        <dl class="hm-guc">
          <div class="genel"><dt>Genel</dt><dd><span class="hm-sayi">${g.genel}</span>${cubuk(g.genel)}</dd></div>
          <div><dt>Hücum</dt><dd><span class="hm-sayi">${g.hucum}</span>${cubuk(g.hucum)}</dd></div>
          <div><dt>Savunma</dt><dd><span class="hm-sayi">${g.savunma}</span>${cubuk(g.savunma)}</dd></div>
        </dl>
        <p class="hm-tarz"><span class="hm-tarz-ad">${esc(g.tarz.ad)}</span> <span class="hm-tarz-not">${esc(g.tarz.aciklama)}</span></p>
        <button type="button" class="eylem kucuk birincil hm-bu-takimla">Bu takımla Hızlı Maç</button>
      </div>`;
    const ilk = new Set(oz.ilkBes);
    this.$('.hm-kadro-tablo caption').textContent = `${takimAdi(t)} kadrosu, ${oz.oyuncuSayisi} oyuncu`;
    this.$('.hm-kadro-tablo tbody').innerHTML = takimOyunculari(k).map((o) => `<tr${ilk.has(o.id) ? ' class="ilk-bes"' : ''}>
        <td class="no">${esc(numaraMetni(o))}</td>
        <th scope="row"><button type="button" class="hm-oyuncu-ac" data-oyuncu="${esc(o.id)}"><span lang="${dil(o)}">${esc(o.ad)}</span></button>
          ${ilk.has(o.id) ? '<span class="hm-etiket ilk">İlk beş</span>' : ''}${oyuncuEtiketleri(o, true)}</th>
        <td>${esc(o.poz)}</td>
        <td class="boy">${o.boyCm ? `${o.boyCm} cm` : '<span class="hm-bilinmiyor">bilinmiyor</span>'}</td>
        <td class="genel"><span class="hm-sayi">${o.genel}</span>${cubuk(o.genel)}</td>
        <td class="rol">${esc(o.yetenek?.ad || '')}</td></tr>`).join('');
    const kaynak = [...new Set((bilgi?.kaynaklar || []).map((x) => alanAdi(x.url)).filter(Boolean))];
    this.$('.hm-takim-not').textContent = `Kadro ${tarih(bilgi?.dogrulama || kadroBilgisi()?.dogrulama)} tarihinde doğrulandı${kaynak.length ? ` · kaynak: ${kaynak.join(', ')}` : ''}. İki yönlü: iki yönlü sözleşmeli oyuncu. Tahmini: istatistiği yetersiz, değerler pozisyon ve boydan tahmin edildi.`;
    this.goster();
    this.a.duyur(`${takimAdi(t)}: ${oz.oyuncuSayisi} oyuncu, genel güç ${g.genel}.`);
    if (odakla) this.$('.hm-td-ust .hm-takim-ad').focus({ preventScroll: true });
    window.scrollTo?.({ top: 0 });
  }

  listeyeDon() {
    const k = this.acikTakim;
    this.acikTakim = null;
    this.goster();
    this.kok.querySelector(`.hm-takim-kart[data-kimlik="${k}"]`)?.focus({ preventScroll: false });
  }

  /** Escape / Geri: detay açıksa listeye döner; true → işlendi */
  geri() {
    if (this._gecmisAcik) {
      this.gecmisKapat();
      return true;
    }
    if (!this.acikTakim) return false;
    this.listeyeDon();
    return true;
  }
}
