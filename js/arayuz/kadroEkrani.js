// "Beşini Seç" ekranı: iki yarı saha, ortada seçili pozisyonun iki adayı.
// Seçilen kart senin renginle vurgulanır, eşi rakip rengine döner; ikisi de kendi yarı sahasındaki
// yerine uçar, sonra sıradaki pozisyon açılır. Beş pozisyon dolunca eşleşme (VS) ekranı gelir.
// Kart portreleri motorun tek renderer'ıyla bir kez çizilen 3B sporcu görüntüleridir; motor
// yüklenene kadar (ya da WebGL yoksa) çizgi sporcu görseli kullanılır. Görünüş pozisyon ve takım
// biçimine bağlıdır, kişiye değil: hiçbir portre gerçek bir sporcunun görünüşünü taklit etmez.
import {
  POZISYONLAR, pozisyonAdaylari, pozisyonBilgisi, oyuncuBul, takasCumlesi, KART_NITELIKLERI, genelGuc, isimDili,
} from '../veri/kadro.js';
import { sec, geriAl, rastgeleTamamla, sifirla, ilerleme, tamamMi, takimlar, siradakiPozisyon } from '../oyun/kadroSecim.js';
import { sporcuSvg } from './formaSvg.js';
import { sporcuKimligi, oyuncuSporcusu } from '../grafik/sporcuTipleri.js';

const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

export class KadroEkrani {
  /**
   * @param {HTMLElement} kok
   * @param {{
   *   durumAl: () => object, durumAyarla: (d: object) => void,
   *   ses: import('../ses/sesMotoru.js').SesMotoru,
   *   dinle: (oyuncuId: string) => void,
   *   basla: (mod: 'tam'|'son8') => void,
   *   anaMenu: () => void,
   *   hareketAzalt: () => boolean,
   *   portre?: (stil: 'acik'|'koyu', poz: string, aci: 'sag'|'sol') => Promise<string|null>,
   * }} b
   */
  constructor(kok, b) {
    this.kok = kok;
    this.b = b;
    this.aktifPoz = 'PG';
    this.kilit = false;
    this.portreler = new Map();
    this.$ = (s) => kok.querySelector(s);
    this._kur();
  }

  _kur() {
    // Pozisyon sekmeleri
    const sekmeler = this.$('#poz-sekmeler');
    sekmeler.innerHTML = POZISYONLAR.map(
      (p) => `<button type="button" class="poz-sekme" data-poz="${p.kod}" aria-pressed="false"><span class="poz-kod">${p.kod}</span><span class="poz-ad">${p.ad}</span><span class="poz-durum" aria-hidden="true"></span></button>`
    ).join('');
    sekmeler.addEventListener('click', (e) => {
      const d = e.target.closest('.poz-sekme');
      if (!d || this.kilit) return;
      this.b.ses.tik();
      this.pozisyonGoster(d.dataset.poz, true);
    });

    // Yarı sahalardaki boş pozisyonlar
    for (const taraf of ['benim', 'rakip']) {
      const alan = this.$(`#saha-${taraf} .slotlar`);
      alan.innerHTML = POZISYONLAR.map(
        (p) => `<button type="button" class="slot slot-${p.kod}" data-poz="${p.kod}" data-taraf="${taraf}">
          <span class="slot-kod">${p.kod}</span><span class="slot-ad">Boş</span></button>`
      ).join('');
      alan.addEventListener('click', (e) => {
        const s = e.target.closest('.slot');
        if (!s || this.kilit) return;
        this.b.ses.tik();
        this.pozisyonGoster(s.dataset.poz, true);
      });
    }
    // Mobil özet
    for (const taraf of ['benim', 'rakip']) {
      const liste = this.$(`#ozet-${taraf}`);
      liste.innerHTML = POZISYONLAR.map(
        (p) => `<li class="ozet-satir" data-poz="${p.kod}" data-taraf="${taraf}"><span class="ozet-kod">${p.kod}</span><span class="ozet-ad">—</span></li>`
      ).join('');
    }

    this.$('#aday-kartlar').addEventListener('click', (e) => {
      const secD = e.target.closest('.sec-dugme');
      const dinleD = e.target.closest('.dinle-dugme');
      if (secD) this._sec(secD.dataset.poz, Number(secD.dataset.secenek));
      else if (dinleD) this.b.dinle(dinleD.dataset.id);
    });

    this.$('#kadro-geri-al').addEventListener('click', () => {
      const d = this.b.durumAl();
      if (!d.gecmis.length || this.kilit) return;
      const son = d.gecmis[d.gecmis.length - 1];
      this.b.ses.tik();
      this.b.durumAyarla(geriAl(d));
      this.pozisyonGoster(son.poz, false);
      this.duyur(`${pozisyonBilgisi(son.poz).ad} seçimi geri alındı.`);
    });
    this.$('#kadro-rastgele').addEventListener('click', () => {
      const d = this.b.durumAl();
      if (tamamMi(d) || this.kilit) return;
      const yeni = rastgeleTamamla(d);
      this.b.durumAyarla(yeni);
      this.b.ses.kadroSesi('benim');
      setTimeout(() => this.b.ses.kadroSesi('rakip'), 90);
      this.guncelle();
      this.duyur('Boş pozisyonlar rastgele dolduruldu.');
      this.vsGoster();
    });
    this.$('#kadro-sifirla').addEventListener('click', () => {
      if (this.kilit) return;
      this.b.ses.tik();
      this.b.durumAyarla(sifirla());
      this.pozisyonGoster('PG', false);
      this.duyur('Kadro sıfırlandı.');
    });
    this.$('#kadro-basla').addEventListener('click', () => this._baslat('tam'));
    this.$('#kadro-son8').addEventListener('click', () => this._baslat('son8'));
    this.$('#kadro-ana-menu').addEventListener('click', () => this.b.anaMenu());
    // Eşleşme ekranı
    this.$('#vs-basla').addEventListener('click', () => this._baslat('tam'));
    this.$('#vs-son8').addEventListener('click', () => this._baslat('son8'));
    this.$('#vs-degistir').addEventListener('click', () => {
      this.b.ses.arayuz('geri');
      this.vsGizle();
    });
    this.$('#vs-menu').addEventListener('click', () => this.b.anaMenu());
  }

  _baslat(mod) {
    if (!tamamMi(this.b.durumAl())) {
      this.duyur('Maça başlamak için beş pozisyonu da doldur.');
      this.$('#kadro-uyari').classList.add('vurgula');
      setTimeout(() => this.$('#kadro-uyari').classList.remove('vurgula'), 900);
      return;
    }
    this.b.basla(mod);
  }

  duyur(metin) {
    const el = this.$('#kadro-duyuru');
    el.textContent = '';
    requestAnimationFrame(() => (el.textContent = metin));
  }

  /** Escape: eşleşme açıksa kadroya, değilse ana menüye */
  geri() {
    this.b.ses.arayuz('geri');
    if (!this.$('#kadro-vs').hidden) this.vsGizle();
    else this.b.anaMenu();
  }

  goster() {
    // QA-008: taraf değişiminden ya da önceki maçtan kalan eşleşme ve geçiş durumları temizlenir
    this.kilit = false;
    this.kok.classList.remove('kilitli');
    document.querySelectorAll('.ucan-kart').forEach((e) => e.remove());
    this.vsGizle(false);
    const d = this.b.durumAl();
    this.pozisyonGoster(siradakiPozisyon(d) || 'PG', false);
  }

  pozisyonGoster(poz, odakla) {
    this.aktifPoz = poz;
    this._kartlariCiz();
    this.guncelle();
    if (odakla) {
      const ilk = this.$('#aday-kartlar .sec-dugme');
      ilk?.focus({ preventScroll: true });
    }
  }

  // ---------------------------------------------------------------- portreler

  /** Portre görseli: önbellekte varsa resim, yoksa çizgi sporcu; motor hazır olunca resim gelir */
  _portre(stil, kimlik, aci, sinif = 'portre') {
    const anahtar = `${stil}-${kimlik}-${aci}`;
    const url = this.portreler.get(anahtar);
    if (!url) this._portreIste(stil, kimlik, aci);
    return `<span class="${sinif}" data-portre="${anahtar}">${url
      ? `<img class="portre-img" src="${url}" alt="" draggable="false">`
      : `<span class="portre-yedek">${sporcuSvg(kimlik.slice(0, -1), stil)}</span>`}</span>`;
  }

  _portreIste(stil, kimlik, aci) {
    const anahtar = `${stil}-${kimlik}-${aci}`;
    if (!this.b.portre || this.portreler.has(anahtar) || this._istenen?.has(anahtar)) return;
    (this._istenen ??= new Set()).add(anahtar);
    this.b.portre(stil, kimlik, aci).then((url) => {
      this._istenen.delete(anahtar);
      if (!url) return;
      this.portreler.set(anahtar, url);
      for (const el of this.kok.querySelectorAll(`[data-portre="${anahtar}"]`)) {
        el.innerHTML = `<img class="portre-img" src="${url}" alt="" draggable="false">`;
      }
    });
  }

  /** Motor sonradan yüklendiğinde görünen portreleri iste */
  portreleriYenile() {
    for (const el of this.kok.querySelectorAll('[data-portre]')) {
      if (el.querySelector('img')) continue;
      const [stil, kimlik, aci] = el.dataset.portre.split('-');
      this._portreIste(stil, kimlik, aci);
    }
  }

  /** Kartın portresini verilen takım biçimine çevirir (seçimde: senin rengin ya da rakip) */
  _kartPortresi(kart, stil) {
    const yer = kart?.querySelector('.kart-portre [data-portre]');
    if (!yer) return;
    const [, kimlik, aci] = yer.dataset.portre.split('-');
    if (yer.dataset.portre === `${stil}-${kimlik}-${aci}`) return;
    yer.outerHTML = this._portre(stil, kimlik, aci);
  }

  // ---------------------------------------------------------------- kartlar

  _kartlariCiz() {
    const poz = this.aktifPoz;
    const bilgi = pozisyonBilgisi(poz);
    const [a, b] = pozisyonAdaylari(poz);
    const d = this.b.durumAl();
    const s = d.secim[poz];
    this.$('#aday-baslik').textContent = `${bilgi.ad} · ${poz}`;
    const kart = (o, diger, i) => {
      const guc = genelGuc(o);
      const nitelik = KART_NITELIKLERI.map(([k, ad]) => {
        const v = o.nitelik[k];
        const u = diger.nitelik[k];
        const ustun = v > u;
        return `<div class="nitelik${ustun ? ' ustun' : v < u ? ' geride' : ''}"><dt>${ad}</dt><dd><span class="cubuk" style="--deger:${v}"></span><span class="sayi">${v}</span><span class="fark" aria-hidden="true">${ustun ? '▲' : ''}</span>${ustun ? '<span class="gorunmez">, rakip adaydan iyi</span>' : ''}</dd></div>`;
      }).join('');
      // Seçimden önce iki aday da senin formanla, karşılıklı bakar; seçimden sonra eşi rakip formasına döner
      const stil = s !== null && s !== i ? 'koyu' : 'acik';
      const aci = i === 0 ? 'sag' : 'sol';
      return `<article class="aday-kart" data-id="${o.id}" data-secenek="${i}" aria-labelledby="kart-ad-${o.id}">
        <div class="kart-portre">
          ${this._portre(stil, sporcuKimligi(poz, i), aci)}
          <span class="kart-no" aria-hidden="true">${bilgi.no}</span>
          <p class="kart-guc"><span class="guc-sayi">${guc}</span><span class="guc-etiket">Güç</span></p>
          <span class="kart-damga" aria-hidden="true"></span>
        </div>
        <div class="kart-kimlik">
          <p class="kart-poz">${bilgi.ad} · ${poz} · No ${bilgi.no}</p>
          <h4 class="kart-ad" id="kart-ad-${o.id}" lang="${isimDili(o)}">${o.ad}</h4>
          <p class="kart-yetenek" title="${o.yetenek.avantaj}"><span class="gorunmez">Özel yetenek: </span>${o.yetenek.ad}</p>
          <p class="kart-avantaj">${o.yetenek.avantaj}</p>
        </div>
        <dl class="kart-nitelik">${nitelik}</dl>
        <p class="kart-takas">${takasCumlesi(o, diger)}</p>
        <div class="kart-eylem">
          <button type="button" class="sec-dugme" data-poz="${poz}" data-secenek="${i}" aria-pressed="false">Seç</button>
          <button type="button" class="dinle-dugme" data-id="${o.id}" aria-label="${o.ad} anonsunu dinle">Anonsu dinle</button>
        </div>
      </article>`;
    };
    this.$('#aday-kartlar').innerHTML = kart(a, b, 0) + kart(b, a, 1);
  }

  async _sec(poz, secenek) {
    if (this.kilit) return;
    const once = this.b.durumAl();
    if (once.secim[poz] === secenek) {
      // Zaten seçili: bir sonraki boş pozisyona geç
      const sira = siradakiPozisyon(once);
      if (sira) this.pozisyonGoster(sira, true);
      else this.vsGoster();
      return;
    }
    // Animasyon boyunca ikinci seçim yapılamaz
    this.kilit = true;
    this.kok.classList.add('kilitli');
    try {
      const sonra = sec(once, poz, secenek);
      this.b.durumAyarla(sonra);
      const [a, b] = pozisyonAdaylari(poz);
      const benim = secenek === 0 ? a : b;
      const rakip = secenek === 0 ? b : a;
      const kartEl = this.kok.querySelector(`.aday-kart[data-id="${benim.id}"]`);
      const digerKart = this.kok.querySelector(`.aday-kart[data-id="${rakip.id}"]`);
      const azalt = this.b.hareketAzalt();
      // 1) Renk: seçilen senin renginle vurgulanır, eşi rakip formasına döner
      this._kartPortresi(digerKart, 'koyu');
      this._kartPortresi(kartEl, 'acik');
      this._kartSiniflari();
      this.duyur(`${benim.ad} senin beşine katıldı. ${rakip.ad} rakibe geçti. ${ilerleme(sonra)}/5`);
      if (!azalt) await bekle(420);
      // 2) Uçuş: iki kart kendi yarı sahasındaki yerine
      const sure = azalt ? 0 : 560;
      this._uc(kartEl, this._hedef('benim', poz), benim, 'benim', sure);
      this._uc(digerKart, this._hedef('rakip', poz), rakip, 'rakip', sure);
      setTimeout(() => this.b.ses.kadroSesi('benim'), sure * 0.9);
      setTimeout(() => this.b.ses.kadroSesi('rakip'), sure * 0.9 + 110);
      if (sure) await bekle(sure);
      this.guncelle();
      // 3) Sıradaki pozisyon yumuşakça açılır ya da eşleşme gelir
      const sira = siradakiPozisyon(sonra);
      if (sira) {
        if (!azalt) {
          this.$('#aday-kartlar').classList.add('gecis');
          await bekle(200);
        }
        this.pozisyonGoster(sira, true);
        this.$('#aday-kartlar').classList.remove('gecis');
      } else {
        if (!azalt) await bekle(250);
        this.vsGoster();
      }
    } finally {
      this.kilit = false;
      this.kok.classList.remove('kilitli');
    }
  }

  _hedef(taraf, poz) {
    const adaylar = [
      this.kok.querySelector(`#saha-${taraf} .slot[data-poz="${poz}"]`),
      this.kok.querySelector(`#ozet-${taraf} .ozet-satir[data-poz="${poz}"]`),
    ];
    return adaylar.find((el) => el && el.getBoundingClientRect().width > 0) || null;
  }

  _uc(kaynak, hedef, oyuncu, taraf, sure) {
    if (!kaynak || !hedef || sure === 0 || typeof kaynak.animate !== 'function') return;
    const r1 = kaynak.getBoundingClientRect();
    const r2 = hedef.getBoundingClientRect();
    const hayalet = document.createElement('div');
    hayalet.className = `ucan-kart ucan-${taraf}`;
    const img = kaynak.querySelector('.portre-img');
    hayalet.innerHTML = `${img ? `<img src="${img.src}" alt="">` : ''}<span lang="${isimDili(oyuncu)}">${oyuncu.kisa}</span>`;
    hayalet.setAttribute('aria-hidden', 'true');
    Object.assign(hayalet.style, {
      left: `${r1.left}px`, top: `${r1.top}px`, width: `${r1.width}px`, height: `${r1.height}px`,
    });
    document.body.appendChild(hayalet);
    const dx = r2.left + r2.width / 2 - (r1.left + r1.width / 2);
    const dy = r2.top + r2.height / 2 - (r1.top + r1.height / 2);
    const sx = Math.max(0.08, r2.width / r1.width);
    const sy = Math.max(0.08, r2.height / r1.height);
    const anim = hayalet.animate(
      [
        { transform: 'translate(0,0) scale(1,1)', opacity: 1 },
        { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 30}px) scale(${0.75}, ${0.75})`, opacity: 0.95, offset: 0.4 },
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.85 },
      ],
      { duration: sure, easing: 'cubic-bezier(.45,.05,.3,1)' }
    );
    anim.onfinish = () => hayalet.remove();
    anim.oncancel = () => hayalet.remove();
  }

  _kartSiniflari() {
    const d = this.b.durumAl();
    const s = d.secim[this.aktifPoz];
    this.kok.querySelectorAll('.aday-kart').forEach((k, i) => {
      const secili = s === i;
      const rakipte = s !== null && s !== i;
      k.classList.toggle('secili', secili);
      k.classList.toggle('rakipte', rakipte);
      k.querySelector('.kart-damga').textContent = secili ? 'Senin beşinde' : rakipte ? 'Rakibe geçti' : '';
      const dugme = k.querySelector('.sec-dugme');
      dugme.setAttribute('aria-pressed', String(secili));
      dugme.textContent = secili ? 'Senin beşinde' : rakipte ? 'Bunu al' : 'Seç';
    });
  }

  guncelle() {
    const d = this.b.durumAl();
    const { benim, rakip } = takimlar(d);
    const sayi = ilerleme(d);
    this.$('#kadro-ilerleme').innerHTML = `<span>${sayi}</span>/5`;
    this.$('#kadro-ilerleme').setAttribute('aria-label', `Kadro ilerlemesi ${sayi} / 5`);
    this.kok.style.setProperty('--ilerleme', String(sayi / 5));

    POZISYONLAR.forEach((p, i) => {
      for (const [taraf, liste] of [['benim', benim], ['rakip', rakip]]) {
        const o = liste[i] ? oyuncuBul(liste[i]) : null;
        const slot = this.kok.querySelector(`#saha-${taraf} .slot[data-poz="${p.kod}"]`);
        slot.classList.toggle('dolu', !!o);
        slot.classList.toggle('aktif', p.kod === this.aktifPoz);
        const ad = slot.querySelector('.slot-ad');
        ad.textContent = o ? o.kisa : 'Boş';
        ad.lang = o ? isimDili(o) : 'tr';
        slot.setAttribute('aria-label', `${taraf === 'benim' ? 'Senin' : 'Rakip'} ${p.ad}: ${o ? o.ad : 'boş'}`);
        const satir = this.kok.querySelector(`#ozet-${taraf} .ozet-satir[data-poz="${p.kod}"]`);
        satir.classList.toggle('dolu', !!o);
        const oad = satir.querySelector('.ozet-ad');
        oad.textContent = o ? o.kisa : '—';
        oad.lang = o ? isimDili(o) : 'tr';
      }
      const sekme = this.kok.querySelector(`.poz-sekme[data-poz="${p.kod}"]`);
      sekme.setAttribute('aria-pressed', String(p.kod === this.aktifPoz));
      sekme.classList.toggle('dolu', d.secim[p.kod] !== null);
      const pd = sekme.querySelector('.poz-durum');
      const bo = d.secim[p.kod] !== null ? oyuncuBul(benim[i]) : null;
      pd.textContent = bo ? bo.kisa : '';
      pd.lang = bo ? isimDili(bo) : 'tr';
    });

    this._kartSiniflari();

    const tamam = tamamMi(d);
    this.$('#kadro-basla').setAttribute('aria-disabled', String(!tamam));
    this.$('#kadro-son8').setAttribute('aria-disabled', String(!tamam));
    this.$('#kadro-geri-al').disabled = d.gecmis.length === 0;
    this.$('#kadro-rastgele').disabled = tamam;
    this.$('#kadro-sifirla').disabled = sayi === 0;
    this.$('#kadro-uyari').textContent = tamam
      ? 'Kadro hazır. Tam maçı başlat ya da bu beşle son hücumu dene.'
      : `Maça başlamak için beş pozisyonu da doldur (${sayi}/5).`;
  }

  // ---------------------------------------------------------------- eşleşme (VS)

  vsGoster() {
    const d = this.b.durumAl();
    if (!tamamMi(d)) return;
    this.b.ses.arayuz('besliTamam');
    const { benim, rakip } = takimlar(d);
    const satir = (id, stil, aci, i) => {
      const o = oyuncuBul(id);
      const p = POZISYONLAR[i];
      return `<li class="vs-oyuncu" style="--sira:${i}">
        ${this._portre(stil, oyuncuSporcusu(p.kod, id), aci, 'vs-portre')}
        <span class="vs-no" aria-hidden="true">${p.no}</span>
        <span class="vs-bilgi"><span class="vs-ad" lang="${isimDili(o)}" style="--harf:${Math.max(6, o.kisa.length)}" title="${o.ad}">${o.kisa}</span><span class="vs-poz">${p.kod} · Güç ${genelGuc(o)}</span></span>
      </li>`;
    };
    this.$('#vs-benim').innerHTML = benim.map((id, i) => satir(id, 'acik', 'sag', i)).join('');
    this.$('#vs-rakip').innerHTML = rakip.map((id, i) => satir(id, 'koyu', 'sol', i)).join('');
    const ort = (l) => Math.round(l.reduce((t, id) => t + genelGuc(oyuncuBul(id)), 0) / l.length);
    this.$('#vs-guc-benim').textContent = String(ort(benim));
    this.$('#vs-guc-rakip').textContent = String(ort(rakip));
    const vs = this.$('#kadro-vs');
    vs.hidden = false;
    this.kok.classList.add('vs-acik');
    this.kok.classList.toggle('vs-sakin', this.b.hareketAzalt());
    this.duyur('Eşleşme hazır. Maça başlayabilir, son 8 saniyeyi deneyebilir ya da kadroyu değiştirebilirsin.');
    vs.focus({ preventScroll: true });
    requestAnimationFrame(() => this.$('#vs-basla').focus({ preventScroll: true }));
  }

  vsGizle(odakla = true) {
    const vs = this.$('#kadro-vs');
    if (vs.hidden) return;
    vs.hidden = true;
    this.kok.classList.remove('vs-acik');
    if (odakla) this.pozisyonGoster(this.aktifPoz, true);
  }
}
