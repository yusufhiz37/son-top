// Klavye ve dokunmatik girdi. Kamera hep aynı yandan baktığı için eşleme sabittir:
// ekranın sağı +x, ekranın yukarısı −z. Kısa basışlar kaybolmasın diye kilitlenir,
// sekme değişince, pencere odağı gidince ya da dokunuş iptal olunca bütün tuşlar bırakılır.

const YON_TUSLARI = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

const KOL_YARICAP = 56;
/** Q basılıyken doğrudan pas numaraları (üst sıra ve sayısal tuş takımı) */
const PAS_NO = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Numpad1: 1, Numpad2: 2, Numpad3: 3, Numpad4: 4 };

export class Girdi {
  /**
   * @param {object} p
   * @param {HTMLElement} p.kolAlani
   * @param {HTMLElement} p.kolTaban
   * @param {HTMLElement} p.kolTopuz
   * @param {HTMLElement} p.sutDugme
   * @param {HTMLElement} p.pasDugme
   * @param {() => void} p.duraklat
   * @param {() => boolean} p.etkinMi Oyun ekranı açık ve duraklatılmamış mı
   */
  constructor(p) {
    this.p = p;
    this.tuslar = new Set();
    this.sutKlavye = false;
    this.sutDokunma = false;
    this.sutKilit = false; // basıp hemen bırakılan şut en az bir adım görülsün
    this.pasSayac = 0;
    // Doğrudan pas (PROMPT-06): Q basılıyken 1–4; dokunmatikte "Seç" ile açılan dört numara
    this.qBasili = false;
    this.dokunSecim = false;
    this.pasNo = 0;
    this.kol = { id: null, x: 0, z: 0, ox: 0, oy: 0, kos: false };
    this.sutPointer = null;
    // PROMPT-08: F top çalma, C çapraz; dokunmatikte tek bağlamsal düğme (hücumda Çapraz, savunmada Çal).
    // Simülasyon basışın ilk adımında tetikler; kısa basış kaybolmasın diye en az bir adım kilitlenir.
    this.calmaTus = false;
    this.caprazTus = false;
    this.ozelDokunma = false;
    this.calmaKilit = false;
    this.caprazKilit = false;
    this.ozelPointer = null;
    // oku() her adımda aynı nesneyi döndürür (adım başına nesne üretilmez)
    this._cikti = { x: 0, z: 0, kos: false, sut: false, pas: 0, pasNo: 0, pasSecim: false, calma: false, capraz: false };
    this._kur();
  }

  /** Doğrudan pas seçimi açık mı (göstergeler görünsün) */
  get pasSecimAcik() {
    return this.qBasili || this.dokunSecim;
  }

  _dokunSecimAyarla(acik) {
    this.dokunSecim = acik;
    const p = this.p;
    if (p.pasSecimKutu) p.pasSecimKutu.hidden = !acik;
    p.pasSecDugme?.setAttribute('aria-pressed', String(acik));
    // Seçim açıkken alttaki ipucu ve altyazı numaraların altında kalıp okunmayı bozmasın
    document.body.classList.toggle('dokun-secim-acik', acik);
  }

  _kur() {
    const p = this.p;
    window.addEventListener('keydown', (e) => this._tusBasildi(e));
    window.addEventListener('keyup', (e) => this._tusBirakildi(e));
    window.addEventListener('blur', () => this.temizle());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.temizle();
    });

    // Sanal kol: alanın herhangi bir yerine dokununca taban oraya gelir
    p.kolAlani.addEventListener('pointerdown', (e) => {
      if (this.kol.id !== null || !p.etkinMi()) return;
      e.preventDefault();
      this.kol.id = e.pointerId;
      p.kolAlani.setPointerCapture?.(e.pointerId);
      const r = p.kolTaban.getBoundingClientRect();
      const mx = r.left + r.width / 2;
      const my = r.top + r.height / 2;
      this.kol.ox = e.clientX;
      this.kol.oy = e.clientY;
      this.kol.kaydirX = e.clientX - mx;
      this.kol.kaydirY = e.clientY - my;
      p.kolTaban.style.transform = `translate(${this.kol.kaydirX}px, ${this.kol.kaydirY}px)`;
      p.kolAlani.classList.add('etkin');
      this._kolGuncelle(e);
    });
    p.kolAlani.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.kol.id) return;
      e.preventDefault();
      this._kolGuncelle(e);
    });
    const kolBitir = (e) => {
      if (e.pointerId !== this.kol.id) return;
      this._kolSifirla();
    };
    p.kolAlani.addEventListener('pointerup', kolBitir);
    p.kolAlani.addEventListener('pointercancel', kolBitir);
    p.kolAlani.addEventListener('lostpointercapture', kolBitir);

    // Şut / blok düğmesi: basılı tut, bırak
    p.sutDugme.addEventListener('pointerdown', (e) => {
      if (!p.etkinMi()) return;
      e.preventDefault();
      this.sutPointer = e.pointerId;
      p.sutDugme.setPointerCapture?.(e.pointerId);
      if (!this.sutDokunma) this.sutKilit = true;
      this.sutDokunma = true;
      p.sutDugme.classList.add('basili');
    });
    const sutBitir = (e) => {
      if (e.pointerId !== this.sutPointer) return;
      this.sutPointer = null;
      this.sutDokunma = false;
      p.sutDugme.classList.remove('basili');
    };
    p.sutDugme.addEventListener('pointerup', sutBitir);
    p.sutDugme.addEventListener('pointercancel', sutBitir);
    p.sutDugme.addEventListener('lostpointercapture', sutBitir);

    // Pas / değiştir
    p.pasDugme.addEventListener('pointerdown', (e) => {
      if (!p.etkinMi()) return;
      e.preventDefault();
      this.pasSayac = Math.min(2, this.pasSayac + 1);
      p.pasDugme.classList.add('basili');
    });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) {
      p.pasDugme.addEventListener(t, () => p.pasDugme.classList.remove('basili'));
    }
    // Doğrudan pas: "Seç" dört numarayı açar/kapatır; numaraya dokununca o arkadaşa pas verilir
    if (p.pasSecDugme && p.pasSecimKutu) {
      p.pasSecDugme.addEventListener('pointerdown', (e) => {
        if (!p.etkinMi()) return;
        e.preventDefault();
        this._dokunSecimAyarla(!this.dokunSecim);
      });
      for (const b of p.pasSecimKutu.querySelectorAll('[data-no]')) {
        b.addEventListener('pointerdown', (e) => {
          if (!p.etkinMi()) return;
          e.preventDefault();
          this.pasNo = Number(b.dataset.no);
          b.classList.add('basili');
          this._dokunSecimAyarla(false);
        });
        for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => b.classList.remove('basili'));
        b.addEventListener('contextmenu', (e) => e.preventDefault());
      }
      p.pasSecDugme.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    // Bağlamsal düğme (PROMPT-08): hücumda çapraz, savunmada çalma; simülasyon bağlama göre birini uygular
    if (p.ozelDugme) {
      p.ozelDugme.addEventListener('pointerdown', (e) => {
        if (!p.etkinMi()) return;
        e.preventDefault();
        this.ozelPointer = e.pointerId;
        p.ozelDugme.setPointerCapture?.(e.pointerId);
        if (!this.ozelDokunma) {
          this.calmaKilit = true;
          this.caprazKilit = true;
        }
        this.ozelDokunma = true;
        p.ozelDugme.classList.add('basili');
      });
      const ozelBitir = (e) => {
        if (e.pointerId !== this.ozelPointer) return;
        this.ozelPointer = null;
        this.ozelDokunma = false;
        p.ozelDugme.classList.remove('basili');
      };
      p.ozelDugme.addEventListener('pointerup', ozelBitir);
      p.ozelDugme.addEventListener('pointercancel', ozelBitir);
      p.ozelDugme.addEventListener('lostpointercapture', ozelBitir);
    }
    // Dokunmatik düğmelerde bağlam menüsü ve uzun basma seçimi çıkmasın
    for (const el of [p.kolAlani, p.sutDugme, p.pasDugme, p.ozelDugme]) {
      el?.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  _odakFormdaMi(e) {
    const t = e.target;
    if (!t || !t.closest) return false;
    if (t.closest('dialog[open]')) return true;
    const ad = t.tagName;
    return ad === 'INPUT' || ad === 'SELECT' || ad === 'TEXTAREA';
  }

  _tusBasildi(e) {
    if (!this.p.etkinMi()) {
      return;
    }
    if (this._odakFormdaMi(e)) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      this.p.duraklat();
      return;
    }
    if (YON_TUSLARI[e.code] || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    if (YON_TUSLARI[e.code]) this.tuslar.add(e.code);
    else if (e.code === 'Space') {
      if (!this.sutKlavye) this.sutKilit = true;
      this.sutKlavye = true;
    } else if (e.code === 'KeyE') this.pasSayac = Math.min(2, this.pasSayac + 1);
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.tuslar.add('Shift');
    else if (e.code === 'KeyQ') this.qBasili = true;
    else if (e.code === 'KeyF') {
      if (!this.calmaTus) this.calmaKilit = true;
      this.calmaTus = true;
    } else if (e.code === 'KeyC') {
      if (!this.caprazTus) this.caprazKilit = true;
      this.caprazTus = true;
    } else if (this.qBasili && PAS_NO[e.code]) {
      e.preventDefault();
      this.pasNo = PAS_NO[e.code];
    }
  }

  _tusBirakildi(e) {
    if (YON_TUSLARI[e.code]) this.tuslar.delete(e.code);
    else if (e.code === 'Space') this.sutKlavye = false;
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.tuslar.delete('Shift');
    else if (e.code === 'KeyQ') this.qBasili = false;
    else if (e.code === 'KeyF') this.calmaTus = false;
    else if (e.code === 'KeyC') this.caprazTus = false;
  }

  _kolGuncelle(e) {
    let dx = e.clientX - this.kol.ox;
    let dy = e.clientY - this.kol.oy;
    const l = Math.hypot(dx, dy);
    if (l > KOL_YARICAP) {
      dx = (dx / l) * KOL_YARICAP;
      dy = (dy / l) * KOL_YARICAP;
    }
    const oran = Math.min(1, l / KOL_YARICAP);
    // Ölü bölge: küçük titremeler oyuncuyu kımıldatmasın
    const etkin = oran < 0.12 ? 0 : (oran - 0.12) / 0.88;
    this.kol.x = l > 0 ? (dx / Math.max(1, Math.hypot(dx, dy))) * etkin : 0;
    this.kol.z = l > 0 ? (dy / Math.max(1, Math.hypot(dx, dy))) * etkin : 0;
    this.kol.kos = oran >= 0.96;
    this.p.kolTopuz.style.transform = `translate(${dx}px, ${dy}px)`;
    this.p.kolAlani.classList.toggle('kosu', this.kol.kos);
  }

  _kolSifirla() {
    this.kol.id = null;
    this.kol.x = 0;
    this.kol.z = 0;
    this.kol.kos = false;
    this.p.kolTopuz.style.transform = '';
    this.p.kolTaban.style.transform = '';
    this.p.kolAlani.classList.remove('etkin', 'kosu');
  }

  /** Bütün basılı tuşları ve dokunuşları bırakır (takılı tuş kalmaz) */
  temizle() {
    this.tuslar.clear();
    this.sutKlavye = false;
    this.sutDokunma = false;
    this.sutKilit = false;
    this.pasSayac = 0;
    this.qBasili = false;
    this.pasNo = 0;
    this._dokunSecimAyarla(false);
    this.sutPointer = null;
    this.calmaTus = false;
    this.caprazTus = false;
    this.ozelDokunma = false;
    this.calmaKilit = false;
    this.caprazKilit = false;
    this.ozelPointer = null;
    this.p.sutDugme.classList.remove('basili');
    this.p.pasDugme.classList.remove('basili');
    this.p.ozelDugme?.classList.remove('basili');
    this._kolSifirla();
  }

  /** Bir simülasyon adımı için girdiyi okur */
  oku() {
    let x = 0;
    let z = 0;
    for (const k of this.tuslar) {
      const y = YON_TUSLARI[k];
      if (y) {
        x += y[0];
        z += y[1];
      }
    }
    const l = Math.hypot(x, z);
    if (l > 0) {
      x /= l;
      z /= l;
    } else {
      x = this.kol.x;
      z = this.kol.z;
    }
    const sut = this.sutKlavye || this.sutDokunma || this.sutKilit;
    this.sutKilit = false;
    const pas = this.pasSayac > 0 ? 1 : 0;
    if (this.pasSayac > 0) this.pasSayac--;
    const c = this._cikti;
    c.x = x;
    c.z = z;
    c.kos = this.tuslar.has('Shift') || this.kol.kos;
    c.sut = sut;
    c.pas = pas;
    // Numara bir adımda tüketilir (kısa basış kaybolmaz)
    c.pasNo = this.pasNo;
    this.pasNo = 0;
    c.pasSecim = this.pasSecimAcik;
    c.calma = this.calmaTus || this.ozelDokunma || this.calmaKilit;
    c.capraz = this.caprazTus || this.ozelDokunma || this.caprazKilit;
    this.calmaKilit = false;
    this.caprazKilit = false;
    return c;
  }
}
