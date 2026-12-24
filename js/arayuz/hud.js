// Maç ekranı göstergeleri: skor, saatler, şut yayı, geri bildirim, ipuçları.
// Yalnızca maç durumunu okur; skor ve sayı olaylarını kendisi üretmez.
import { ZAMANLAMA } from '../oyun/sut.js';
import { SAHA } from '../oyun/saha.js';
import { oyuncuBul, pozisyonBilgisi, isimDili } from '../veri/kadro.js';
import { takimBul, takimAdi, takimKisaltmasi } from '../veri/takimlar.js';
import { kondisyonBolgesi } from '../oyun/kondisyon.js';

// PROMPT-10: ilk maç kontrol kartı cihazda bir kez gösterilir (yerel depolama yoksa her maçta gösterilir)
const KART_ANAHTARI = 'sontop.kontrolKarti';
function kontrolKartiGosterilecek() {
  try {
    return localStorage.getItem(KART_ANAHTARI) !== '1';
  } catch {
    return true;
  }
}
function kontrolKartiGoruldu() {
  try {
    localStorage.setItem(KART_ANAHTARI, '1');
  } catch {
    /* gizli pencere: kart bir sonraki maçta yine görünür */
  }
}

const $ = (s) => document.querySelector(s);

// Şut yayı: merkez (50, 56.6), yarıçap 42, 135,6°'den başlayıp 268,8° döner
const MERKEZ = [50, 56.6];
const R = 42;
const BAS = 135.6;
const TARAMA = 268.8;

function nokta(m, r = R) {
  const a = ((BAS + TARAMA * m) * Math.PI) / 180;
  return [MERKEZ[0] + r * Math.cos(a), MERKEZ[1] + r * Math.sin(a)];
}

function yay(m0, m1) {
  const [x0, y0] = nokta(m0);
  const [x1, y1] = nokta(m1);
  const buyuk = TARAMA * (m1 - m0) > 180 ? 1 : 0;
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${buyuk} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/**
 * Oyun saati metni (PROMPT-09 §10): son 5 saniyede onda bir saniye ("4.7"), öncesinde dakika:saniye ("0:09").
 * Yazı tabular-nums ile çizilir; metin uzunluğu değişse de skor tabelası kaymaz (saat kutusunun en küçük genişliği).
 */
export function saatYaz(s) {
  if (s === null || s === undefined) return '—';
  if (s < 5) return (Math.floor(s * 10 + 1e-6) / 10).toFixed(1);
  const sn = Math.floor(s + 1e-6);
  return `${Math.floor(sn / 60)}:${String(sn % 60).padStart(2, '0')}`;
}

/** Son anlar: 'uzatma' | 'son5' | 'son10' | '' (saf; sınama için dışa açık) */
export function sonAnDurumu(mac) {
  if (mac.evre === 'uzatma') return mac.durum === 'bitti' ? '' : 'uzatma';
  const s = mac.oyunSaati;
  if (s === null || s === undefined || s <= 0 || s >= 10 || mac.durum === 'bitti') return '';
  return s < 5 ? 'son5' : 'son10';
}

export function hucumSaatiYaz(s) {
  if (s === null || s === undefined) return '—';
  if (s < 5) return (Math.floor(s * 10 + 1e-6) / 10).toFixed(1);
  return String(Math.ceil(s - 1e-6));
}

export class Hud {
  constructor() {
    this.el = {
      bant: $('#skor-bandi'),
      ben: $('#skor-ben'),
      rakip: $('#skor-rakip'),
      saat: $('#oyun-saati'),
      evre: $('#evre'),
      hucum: $('#hucum-saati'),
      hucumDeger: $('#hucum-saati-deger'),
      duyuru: $('#skor-duyuru'),
      gorev: $('#gorev-bandi'),
      ipucu: $('#ipucu'),
      aktif: $('#aktif-oyuncu'),
      benAd: document.querySelector('.takim-ben .takim-ad'),
      rakipAd: document.querySelector('.takim-rakip .takim-ad'),
      gosterge: $('#sut-gostergesi'),
      yayIdeal: $('#yay-ideal'),
      yayDolu: $('#yay-dolu'),
      centik1: $('#centik-1'),
      centik2: $('#centik-2'),
      geri: $('#geri-bildirim'),
      sutEtiket: $('#dokun-sut-etiket'),
      pasEtiket: $('#dokun-pas-etiket'),
      kenarBen: $('#kenar-ben'),
      kenarTop: $('#kenar-top'),
      // PROMPT-08: bağlamsal dokunmatik düğme, kontrol edilen oyuncunun kondisyonu ve kısa bildirimler
      ozelEtiket: $('#dokun-ozel-etiket'),
      kond: $('#aktif-kond'),
      kondDolu: document.querySelector('#aktif-kond .aktif-kond-dolu'),
      kondDeger: document.querySelector('#aktif-kond .aktif-kond-deger'),
      bildirimler: $('#mac-bildirimler'),
      kart: $('#kontrol-karti'),
    };
    this.kartAcik = false;
    $('#kontrol-karti-kapat')?.addEventListener('click', (e) => {
      e.currentTarget.blur(); // odak düğmede kalırsa Boşluk şut yerine düğmeye basar
      this.kartKapat();
      // Odak maç alanına döner (klavye kullanıcısı body'de kalmaz)
      document.querySelector('#ekran-oyun')?.focus?.({ preventScroll: true });
    });
    // Kenar işaretleri: kap, ok ve (oyuncuda) numara; son yazılan değerler (gereksiz stil yazımı olmaz)
    this.kenar = [this.el.kenarBen, this.el.kenarTop].map((kap) => ({
      kap,
      ok: kap?.querySelector('.kenar-ok') ?? null,
      no: kap?.querySelector('.kenar-no') ?? null,
      x: NaN,
      y: NaN,
      a: NaN,
      metin: '',
    }));
    this.son = {};
    this.ipucuZaman = 0;
    this.geriZaman = 0;
    this.sonPencere = null;
    this.el.yayZemin = document.querySelector('#sut-gostergesi .yay-zemin');
    this.el.yayZemin?.setAttribute('d', yay(0, 1));
    // PROMPT-09 §10–11: basket sonrası "+2 / +3" rozetleri ve son anlar bandı. Konumları mutlak, yalnız olayla
    // yazılır (kare başına iş yok); akışı itmez, tıklamayı engellemez.
    const ekran = $('#ekran-oyun');
    const yeni = (id, sinif) => {
      let e = document.getElementById(id);
      if (!e && ekran) {
        e = document.createElement('p');
        e.id = id;
        e.className = sinif;
        e.setAttribute('aria-hidden', 'true');
        ekran.append(e);
      }
      return e;
    };
    this.el.sayi = [yeni('hud-sayi-ben', 'hud-sayi ben'), yeni('hud-sayi-rakip', 'hud-sayi rakip')];
    this.el.sonAnBandi = yeni('son-an-bandi', 'son-an-bandi');
    this.el.saatKutu = document.querySelector('#skor-bandi .saat-kutu');
    this.sayiZaman = [0, 0];
    this.bantZaman = 0;
  }

  /** Basket sonrası sayı rozeti: atan tarafın skorunun hemen altında kısa süre (+2 / +3) */
  sayiGoster(takim, deger) {
    const e = this.el.sayi?.[takim];
    const skor = takim === 0 ? this.el.ben : this.el.rakip;
    if (!e || !skor || !(deger > 0)) return;
    const r = skor.getBoundingClientRect();
    const b = this.el.bant.getBoundingClientRect();
    e.style.left = `${Math.round(r.left + r.width / 2)}px`;
    e.style.top = `${Math.round(b.bottom + 4)}px`;
    e.textContent = `+${deger}`;
    e.classList.toggle('uc', deger === 3);
    e.classList.remove('goster');
    void e.offsetWidth;
    e.classList.add('goster');
    clearTimeout(this.sayiZaman[takim]);
    this.sayiZaman[takim] = setTimeout(() => e.classList.remove('goster'), 1500);
    const blok = skor.parentElement;
    if (blok) {
      blok.classList.remove('sayi-flas');
      void blok.offsetWidth;
      blok.classList.add('sayi-flas');
    }
  }

  /** Son anlar bandı (SON 10 SANİYE / UZATMA): oyunu durdurmaz, girdiyi almaz; ~2 sn kalır */
  sonAnBandiGoster(metin) {
    const e = this.el.sonAnBandi;
    if (!e) return;
    const b = this.el.bant.getBoundingClientRect();
    e.style.top = `${Math.round(b.bottom + 8)}px`;
    e.textContent = metin;
    e.classList.remove('goster');
    void e.offsetWidth;
    e.classList.add('goster');
    clearTimeout(this.bantZaman);
    this.bantZaman = setTimeout(() => e.classList.remove('goster'), 2200);
  }

  sifirla(mac) {
    this.son = {};
    this.bildirimleriTemizle();
    if (this.el.kond) {
      this.el.kond.hidden = true;
      this.el.kond.dataset.bolge = '';
    }
    for (const k of this.kenar) if (k.kap) k.kap.hidden = true;
    this.el.geri.className = 'geri-bildirim';
    this.el.geri.textContent = '';
    this.el.gosterge.hidden = true;
    this.el.duyuru.textContent = '';
    const son8 = mac.mod === 'son8';
    this.el.gorev.hidden = !son8;
    // PROMPT-10: cihazdaki ilk maçta kısa kontrol kartı (Son 8 Saniye kendi ipucunu kullanır)
    this.kartAcik = !son8 && kontrolKartiGosterilecek();
    if (this.el.kart) this.el.kart.hidden = !this.kartAcik;
    if (this.kartAcik) kontrolKartiGoruldu();
    if (son8) {
      this.ipucu('Basılı tut, işarette bırak. İstersen içeri pas ver.', 0);
    } else if (this.kartAcik) {
      this.ipucu('', 0.01);
    } else {
      const dokunmatik = document.body.classList.contains('dokunmatik-acik');
      this.ipucu(dokunmatik
        ? 'Hücum sende. Şut düğmesini basılı tut, işarette bırak; Pas ile paylaş.'
        : mac.yonetim
          ? 'Hücum sende. Boşluğu basılı tut, işarette bırak; E pas, C çapraz, savunmada F çalma. Esc: değişiklik, mola, taktik.'
          : 'Hücum sende. Boşluğu basılı tut, işarette bırak; E ile pas, Q + 1–4 ile doğrudan pas.', 5);
    }
    this._yaz(this.el.ben, String(mac.skor[0]));
    this._yaz(this.el.rakip, String(mac.skor[1]));
    // PROMPT-07 §14: Hızlı Maç'ta SEN / RAKİP etiketine takım kısaltması eklenir (SEN · BOS)
    const [t0, t1] = [0, 1].map((i) => takimBul(mac.takimlar[i].kimlik));
    // Dar ekranda kısaltma alt satıra iner, ayraç gizlenir (SEN / DEN); geniş ekranda "SEN · DEN"
    const etiket = (el, ana, t) => {
      if (!el) return;
      const kisa = t ? takimKisaltmasi(t) : '';
      const anahtar = `${ana}|${kisa}`;
      if (el.dataset.etiket === anahtar) return;
      el.dataset.etiket = anahtar;
      el.replaceChildren(document.createTextNode(ana));
      if (kisa) {
        const a = document.createElement('span');
        a.className = 'takim-ayrac';
        a.textContent = ' · ';
        const k = document.createElement('span');
        k.className = 'takim-kisa';
        k.textContent = kisa;
        el.append(a, k);
      }
      el.title = t ? takimAdi(t) : '';
    };
    etiket(this.el.benAd, 'SEN', t0);
    etiket(this.el.rakipAd, 'RAKİP', t1);
    // PROMPT-09 §10: takım renk şeridi (ana + ikinci renk); takımsız modlarda (Beşini Seç, Son 8) şerit yok
    for (const [el, t] of [[this.el.benAd, t0], [this.el.rakipAd, t1]]) {
      const blok = el?.parentElement;
      if (!blok) continue;
      blok.classList.toggle('renkli', !!t);
      if (t) {
        blok.style.setProperty('--takim-ana', t.renk.ana);
        blok.style.setProperty('--takim-ikinci', t.renk.ikinci);
      }
      blok.classList.remove('sayi-flas');
    }
    // Son anlar: sınıflar ve bant yeni maçta sıfırlanır
    this.el.bant.classList.remove('son10', 'son5', 'uzatma');
    this.son.sonAn = '';
    this.son.bant10 = false;
    this.son.bantUzatma = false;
    for (const e of this.el.sayi || []) e?.classList.remove('goster');
    this.el.sonAnBandi?.classList.remove('goster');
  }

  /** İlk maç kontrol kartını kapatır (Anladım düğmesi ya da maçın ilk saniyeleri geçince) */
  kartKapat() {
    if (!this.kartAcik) return;
    this.kartAcik = false;
    if (this.el.kart) this.el.kart.hidden = true;
  }

  /** Süreli ipucu; sure 0 ise maç başlayana kadar kalır */
  ipucu(metin, sure = 4) {
    this.el.ipucu.textContent = metin;
    this.el.ipucu.hidden = !metin;
    this.ipucuZaman = sure;
    this.ipucuBekle = sure === 0;
  }

  _yaz(el, metin) {
    if (el && el.textContent !== metin) el.textContent = metin;
  }

  /** Bir karelik güncelleme */
  guncelle(dt, mac, motor) {
    const el = this.el;
    this._yaz(el.ben, String(mac.skor[0]));
    this._yaz(el.rakip, String(mac.skor[1]));
    const uzatma = mac.evre === 'uzatma';
    this._yaz(el.saat, uzatma ? 'UZATMA' : saatYaz(mac.oyunSaati));
    let evre;
    if (uzatma) evre = 'İLK SAYI KAZANIR';
    else if (mac.mod === 'son8') evre = 'SON HÜCUM';
    else evre = mac.durum === 'oyunaSokma' ? 'OYUNA SOKMA' : 'MAÇ';
    this._yaz(el.evre, evre);
    const hucumVar = mac.hucumSaati !== null;
    el.hucum.hidden = !hucumVar;
    if (hucumVar) {
      this._yaz(el.hucumDeger, hucumSaatiYaz(mac.hucumSaati));
      el.hucum.classList.toggle('kritik', mac.hucumSaati < 5);
    }
    this.saatMetni = el.saat.textContent;
    this.evreMetni = evre;

    // PROMPT-09 §10–11: son 10 saniye ve uzatma vurgusu (yalnız durum değişince sınıf yazılır)
    const sonAn = sonAnDurumu(mac);
    if (sonAn !== this.son.sonAn) {
      const b = el.bant.classList;
      b.toggle('son10', sonAn === 'son10' || sonAn === 'son5');
      b.toggle('son5', sonAn === 'son5');
      b.toggle('uzatma', sonAn === 'uzatma');
      this.son.sonAn = sonAn;
      // Bant Hızlı Maç / Beşini Seç'te bir kez; Son 8 Saniye'nin tamamı zaten son saniyelerdir
      if (sonAn === 'son10' && mac.mod !== 'son8' && !this.son.bant10 && mac.durum !== 'hazir') {
        this.son.bant10 = true;
        this.sonAnBandiGoster('SON 10 SANİYE');
      } else if (sonAn === 'uzatma' && !this.son.bantUzatma) {
        this.son.bantUzatma = true;
        this.sonAnBandiGoster('UZATMA');
      }
    }

    // Görev bandı ilk birkaç saniyeden sonra kalkar
    // (PROMPT-10 QA: uzatmaya erken gidilirse eski "48–50" görevi UZATMA bandıyla üst üste kalmasın)
    if (mac.mod === 'son8' && !el.gorev.hidden && ((mac.durum !== 'hazir' && mac.oyunZamani > 2.2) || mac.evre === 'uzatma')) el.gorev.hidden = true;
    // QA-004: kullanıcı şuta başladıysa ipucu (pas önerisi dahil) kalkar; zamanlamayı yay gösterir
    if (!el.ipucu.hidden && mac.kontrolEdilen?.eylem?.tur === 'sut') this.ipucu('', 0.01);
    // Kontrol kartı oyunun ilk ~12 saniyesinde kalır, sonra kendiliğinden kapanır
    // (PROMPT-10 QA: kart sahanın sağını örttüğü için 8 sn sonra ya da ilk şutta kapanır)
    if (this.kartAcik && mac.durum !== 'hazir' && (mac.oyunZamani > 8 || mac.kontrolEdilen?.eylem?.tur === 'sut')) this.kartKapat();
    if (this.ipucuBekle) {
      if (mac.durum !== 'hazir' && mac.oyunZamani > 2.5) this.ipucu('', 0.01);
    } else if (this.ipucuZaman > 0) {
      this.ipucuZaman -= dt;
      if (this.ipucuZaman <= 0) el.ipucu.hidden = true;
    }

    // Aktif oyuncu adı
    const o = mac.kontrolEdilen;
    if (o) {
      const anahtar = `${o.id}|${mac.top.sahip === o}`;
      if (this.son.aktif !== anahtar) {
        this.son.aktif = anahtar;
        // Takım kadrosundaki oyuncunun maç görünümü (numara, saha yeri, genel güç) o.veri'dedir
        const v = o.veri?.numara !== undefined ? o.veri : oyuncuBul(o.id);
        const s = document.createElement('strong');
        s.textContent = v.numara != null && v.numara !== undefined ? `${v.numara} ${v.kisa}` : v.kisa;
        // QA-010: özel ad, Türkçe arayüz büyük harf kuralına değil kendi diline göre yazılır
        s.lang = isimDili(v);
        const genel = v.genel != null ? ` · ${v.genel}` : '';
        // Rol adı pozisyon adıyla aynıysa (ör. PG yerinde "Oyun kurucu" rolü) bir kez yazılır
        const pozAd = pozisyonBilgisi(o.poz).ad;
        const rol = v.yetenek?.ad && v.yetenek.ad.toLocaleLowerCase('tr-TR') !== pozAd.toLocaleLowerCase('tr-TR') ? ` · ${v.yetenek.ad}` : '';
        // Kondisyon göstergesi (aynı düğüm) adın yanında durur; etiket yüksekliği değişmez (skor tabelasına binmez)
        const alt = document.createElement('span');
        alt.className = 'aktif-rol';
        alt.textContent = `${pozAd}${rol}${genel}`;
        if (el.kond) el.aktif.replaceChildren(s, el.kond, alt);
        else el.aktif.replaceChildren(s, alt);
      }
    }
    // PROMPT-08: kondisyon (yalnız Hızlı Maç); DOM yalnız yuvarlanmış değer ya da bölge değişince yazılır
    if (el.kond) {
      const k = mac.yonetim && o && o.kayit ? Math.round(o.kayit.kond) : -1;
      if (k !== this.son.kond) {
        this.son.kond = k;
        if (k < 0) el.kond.hidden = true;
        else {
          el.kond.hidden = false;
          el.kondDolu.style.transform = `scaleX(${k / 100})`;
          el.kondDeger.textContent = `%${k}`;
          const b = kondisyonBolgesi(k);
          if (el.kond.dataset.bolge !== b.sinif) {
            el.kond.dataset.bolge = b.sinif;
            el.kond.title = `Kondisyon: ${b.ad}`;
          }
        }
      }
    }

    // Dokunmatik düğme etiketleri bağlama göre
    const hucumda = mac.hucumTakimi === 0 && (mac.top.sahip ? mac.top.sahip.takim === 0 : true);
    const sahip = o && mac.top.sahip === o;
    this._yaz(el.sutEtiket, sahip || (mac.durum === 'hazir') ? 'Şut' : hucumda ? 'Şut' : 'Blok');
    this._yaz(el.pasEtiket, hucumda ? 'Pas' : 'Değiştir');
    this._yaz(el.ozelEtiket, hucumda ? 'Çapraz' : 'Çal');

    // Şut yayı oyuncunun yanında dolar
    const g = mac.sutGostergesi();
    if (g && motor) {
      if (el.gosterge.hidden) el.gosterge.hidden = false;
      const pencere = g.pencere;
      if (this.sonPencere !== pencere) {
        this.sonPencere = pencere;
        el.yayIdeal.setAttribute('d', yay(pencere[0], pencere[1]));
        for (const [c, m] of [[el.centik1, pencere[0]], [el.centik2, pencere[1]]]) {
          const [x0, y0] = nokta(m, R - 9);
          const [x1, y1] = nokta(m, R + 9);
          c.setAttribute('x1', x0.toFixed(2));
          c.setAttribute('y1', y0.toFixed(2));
          c.setAttribute('x2', x1.toFixed(2));
          c.setAttribute('y2', y1.toFixed(2));
        }
      }
      el.yayDolu.setAttribute('d', yay(0, Math.max(0.002, g.m)));
      el.gosterge.classList.toggle('idealde', g.m >= pencere[0] && g.m <= pencere[1]);
      el.gosterge.classList.toggle('gec', g.m > pencere[1]);
      const w = window.innerWidth;
      const h = window.innerHeight;
      const oyuncu = g.oyuncu;
      const p = motor.ekranKonumu(oyuncu.x, oyuncu.y + motor.modelBoyu(oyuncu) * 0.62, oyuncu.z);
      const px = p.x;
      const py = p.y;
      // Sınırlar: skor tabelasının altı (yalnız boyut değişince ölçülür), mobil düğmelerin üstü, ekran kenarları
      this._ustSinirOlc(w, h);
      const dokunmatik = document.body.classList.contains('dokunmatik-acik');
      const alt = h - (dokunmatik ? 190 : 56);
      const ust = Math.max(90, (this.ustSinir ?? 76) + 46);
      const sinirX = (x) => Math.min(w - 56, Math.max(56, x));
      // Dokunmatikte alttaki kol ve düğme kümesinin üstüne binmesin diye y en çok h − 190
      const sinirY = (y) => Math.min(Math.max(ust, alt), Math.max(ust, y));
      // PROMPT-10: yayın yeri şut başlarken bir kez seçilir (şut boyunca zıplamaz). Adaylar: oyuncunun sağı, solu ve
      // üstü. Her aday, sınırlara sıkıştırıldıktan sonra ekrandaki rakip gövdelerine (bel ve baş noktası) ve potaya olan
      // en kısa uzaklığıyla puanlanır; en boştaki seçilir. Böylece yay savunmacının, topun ya da potanın üstüne binmez.
      if (this._sutYani === undefined || this._sutOyuncu !== oyuncu || this._sutM > g.m) {
        this._sutOyuncu = oyuncu;
        const rakipler = mac.rakipleri(oyuncu);
        const pota = motor.ekranKonumu(mac.takimIsareti(oyuncu.takim) * SAHA.potaX, SAHA.cemberY, 0);
        const potaX = pota.x;
        const potaY = pota.y;
        let enIyi = -1;
        for (let a = 0; a < 3; a++) {
          const dx = a === 0 ? 82 : a === 1 ? -82 : 0;
          const dy = a === 2 ? -112 : 0;
          const cx = sinirX(px + dx);
          const cy = sinirY(py + dy);
          let enKisa = Math.hypot(cx - potaX, cy - potaY) - 20;
          for (const r of rakipler) {
            for (const yk of [0.95, 1.75]) {
              const q = motor.ekranKonumu(r.x, yk, r.z);
              const d = Math.hypot(q.x - cx, q.y - cy);
              if (d < enKisa) enKisa = d;
            }
          }
          // Şutçunun kendi gövdesinden de uzak dursun (yay oyuncunun üstünü örtmesin)
          enKisa = Math.min(enKisa, Math.hypot(cx - px, cy - py) + 10);
          if (enKisa > enIyi + 6) {
            enIyi = enKisa;
            this._sutYani = a;
            this._sutDx = dx;
            this._sutDy = dy;
          }
        }
      }
      this._sutM = g.m;
      const x = sinirX(px + this._sutDx);
      const y = sinirY(py + this._sutDy);
      el.gosterge.style.left = `${x}px`;
      el.gosterge.style.top = `${y}px`;
    } else if (!el.gosterge.hidden) {
      el.gosterge.hidden = true;
      this._sutYani = undefined;
    }

    // Kenar işaretleri: kontrol edilen oyuncu ya da top kadraj dışındaysa ekran kenarında yönünü gösterir
    // (dikey telefonda görünen genişlik ~10 m; kamera ikisini birden her zaman sığdıramaz)
    const oyunda = !!motor && mac.durum !== 'hazir' && mac.durum !== 'bitti';
    if (oyunda && o) {
      const v = o.veri?.numara !== undefined ? o.veri : oyuncuBul(o.id);
      const no = v?.numara != null ? String(v.numara) : '';
      const p = motor.ekranKonumu(o.x, 1.0, o.z);
      this._kenar(this.kenar[0], p.x, p.y, p.onde, no);
    } else this._kenar(this.kenar[0], 0, 0, true, '', true);
    if (oyunda && !mac.top.sahip) {
      const t = mac.top;
      const p = motor.ekranKonumu(t.x, t.y, t.z);
      this._kenar(this.kenar[1], p.x, p.y, p.onde, '');
    } else if (oyunda && mac.top.sahip && mac.top.sahip !== o) {
      const s = mac.top.sahip;
      const p = motor.ekranKonumu(s.x, 1.0, s.z);
      this._kenar(this.kenar[1], p.x, p.y, p.onde, '');
    } else this._kenar(this.kenar[1], 0, 0, true, '', true);
  }

  /** Skor tabelasının altı (dikey telefonda tabela 64 px aşağıdadır); yalnız pencere boyutu değişince ölçülür */
  _ustSinirOlc(w, h) {
    if (this.ustSinir !== undefined && this.ustW === w && this.ustH === h) return;
    const r = this.el.bant.getBoundingClientRect();
    this.ustSinir = r.height > 0 ? Math.round(r.bottom + 18) : 76;
    if (r.height > 0) {
      this.ustW = w;
      this.ustH = h;
    }
  }

  /** Nokta ekranın güvenli bölgesi dışındaysa işareti kenara, noktaya doğru döndürerek koyar */
  _kenar(k, px, py, onde, metin, gizle = false) {
    if (!k.kap) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pay = 26;
    this._ustSinirOlc(w, h);
    const ust = this.ustSinir;
    const icinde = onde && px >= pay && px <= w - pay && py >= ust && py <= h - pay;
    if (gizle || icinde) {
      if (!k.kap.hidden) k.kap.hidden = true;
      return;
    }
    const cx = w * 0.5;
    const cy = (ust + h - pay) * 0.5;
    let dx = px - cx;
    let dy = py - cy;
    if (!onde) {
      dx = -dx;
      dy = -dy;
    }
    const yx = Math.max(1, cx - pay);
    const yy = Math.max(1, (h - pay - ust) * 0.5);
    const s = 1 / Math.max(Math.abs(dx) / yx, Math.abs(dy) / yy, 1e-6);
    const x = Math.round(cx + dx * s);
    const y = Math.round(cy + dy * s);
    const a = Math.round(Math.atan2(dy, dx) * 100) / 100;
    if (k.kap.hidden) k.kap.hidden = false;
    if (x !== k.x || y !== k.y) {
      k.x = x;
      k.y = y;
      k.kap.style.transform = `translate(${x}px, ${y}px)`;
    }
    if (a !== k.a) {
      k.a = a;
      if (k.ok) k.ok.style.transform = `rotate(${a}rad)`;
      if (k.no) k.no.style.transform = `translate(${Math.round(-Math.cos(a) * 30)}px, ${Math.round(-Math.sin(a) * 30)}px)`;
    }
    if (k.no && metin !== k.metin) {
      k.metin = metin;
      k.no.textContent = metin;
      k.no.hidden = !metin;
    }
  }

  /** Kullanıcının şutundan sonra kısa geri bildirim */
  sutGeriBildirimi(olay) {
    const el = this.el.geri;
    let metin;
    let sinif;
    switch (olay.zamanlama) {
      case 'kusursuz': metin = 'Kusursuz'; sinif = 'iyi'; break;
      case 'tam': metin = 'Tam zamanında'; sinif = 'iyi'; break;
      case 'erken': metin = 'Erken'; sinif = 'kotu'; break;
      default: metin = 'Geç'; sinif = 'kotu'; break;
    }
    // PROMPT-10 QA: yarı sahadan atılan şutta zamanlama kusursuz olsa da asıl neden uzaklıktır; oyuncuya söylenir
    const alt = (olay.mesafe ?? 0) > 9.5 ? `Çok uzak (${Math.round(olay.mesafe)} m)`
      : olay.baski >= 0.45 ? 'Baskı altında' : olay.baski >= 0.2 ? 'Savunmacı yakın' : 'Boş';
    el.className = 'geri-bildirim';
    el.innerHTML = '';
    el.append(document.createTextNode(metin));
    const s = document.createElement('small');
    s.textContent = `${alt} · ${olay.deger === 3 ? 'üçlük' : olay.sutTuru === 'turnike' ? 'turnike' : olay.sutTuru === 'smac' ? 'smaç' : 'iki sayılık'}`;
    el.append(s);
    void el.offsetWidth;
    el.classList.add('goster', sinif);
  }

  /**
   * Kısa maç bildirimi (PROMPT-08): oyuncu değişikliği, mola, yorgunluk. Skor tabelasını ve şut yayını örtmeyen
   * köşede üst üste en çok üç tane durur; yalnız olayla yazılır, kare başına iş yapmaz.
   * @param {string|Node[]} icerik metin ya da düğümler
   * @param {{ tur?: 'iyi'|'uyari'|'rakip'|'notr', sure?: number, kucuk?: boolean }} [s]
   */
  bildirim(icerik, { tur = 'notr', sure = 3.2, kucuk = false } = {}) {
    const kap = this.el.bildirimler;
    if (!kap) return;
    const p = document.createElement('p');
    p.className = `mac-bildirim ${tur}${kucuk ? ' kucuk' : ''}`;
    if (typeof icerik === 'string') p.textContent = icerik;
    else p.append(...icerik);
    kap.append(p);
    while (kap.childElementCount > 3) kap.firstElementChild.remove();
    setTimeout(() => {
      p.classList.add('gidiyor');
      setTimeout(() => p.remove(), 260);
    }, Math.max(1200, sure * 1000));
  }

  bildirimleriTemizle() {
    this.el.bildirimler?.replaceChildren();
  }

  /** @param {object} [olay] basket olayı ({ takim, deger }): verilirse atan tarafın altında +2 / +3 rozeti */
  skorDuyur(metin, olay) {
    if (olay) this.sayiGoster(olay.takim, olay.deger);
    this.el.duyuru.textContent = metin;
    this.el.bant.classList.remove('flas');
    void this.el.bant.offsetWidth;
    this.el.bant.classList.add('flas');
  }
}
