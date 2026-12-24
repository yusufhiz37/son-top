// Maç geçmişi görünümü (PROMPT-08 §13): Takımlar ekranının içinde açılır, tamamlanan son 10 maçı gösterir.
// Veri js/oyun/macGecmisi.js içinden okunur; takım adları o anki marka kipine göre (takimAdi) yazılır.
import { gecmisYukle, GECMIS_SINIRI } from '../oyun/macGecmisi.js';
import { MAC_TURU_ADLARI } from '../oyun/macOzeti.js';
import { SURELER, ZORLUKLAR } from '../oyun/macAyarlari.js';
import { takimBul, takimAdi, takimKisaltmasi } from '../veri/takimlar.js';
import { amblemSvg } from './amblem.js';
import { esc, takimDili } from './hizliMac/ortak.js';

const yuzdeMetni = (v) => (v === null || v === undefined ? '–' : `%${v}`);

function tarihMetni(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

/** Kayıttaki takımın görünen adı, kısaltması, dili ve takım nesnesi (Hızlı Maç dışında "Senin beşin" / "Rakip beş") */
function takimBilgisi(k, i) {
  const t = k.tur === 'hizli' ? takimBul(k.takimlar[i]) : null;
  if (t) return { t, ad: takimAdi(t), kisa: takimKisaltmasi(t), dil: takimDili() };
  if (k.tur === 'hizli') return { t: null, ad: k.takimlar[i].toLocaleUpperCase('en-US'), kisa: k.takimlar[i].toLocaleUpperCase('en-US'), dil: 'en' };
  return { t: null, ad: i === 0 ? 'Senin beşin' : 'Rakip beş', kisa: i === 0 ? 'Sen' : 'Rakip', dil: 'tr' };
}

function kayitHtml(k) {
  const kazandi = k.kazanan === 0;
  const b = [takimBilgisi(k, 0), takimBilgisi(k, 1)];
  const sure = k.tur === 'son8' ? null : (SURELER.find((s) => s.saniye === k.sure)?.ad || `${k.sure} saniye`);
  const zorluk = ZORLUKLAR.find((z) => z.kod === k.zorluk)?.ad || k.zorluk;
  const ayrinti = [MAC_TURU_ADLARI[k.tur], sure, k.uzatma ? 'uzatmalı' : null, k.tur === 'hizli' ? `Zorluk: ${zorluk}` : null].filter(Boolean);
  const takim = (i) => `<span class="mg-takim ${i === 0 ? 'benim' : 'rakip'}">${b[i].t ? amblemSvg(b[i].t, { dekoratif: true }) : ''}`
    + `<span class="mg-takim-ad" lang="${b[i].dil}">${esc(b[i].ad)}</span></span>`;
  const mvp = k.mvp
    ? `<p class="mg-mvp"><span class="etiket">Maçın oyuncusu:</span> <span lang="${esc(k.mvp.dil || 'en')}">${esc(k.mvp.ad)}</span>`
      + ` <span class="mg-mvp-takim">(<span lang="${b[k.mvp.takim].dil}">${esc(b[k.mvp.takim].kisa)}</span>)</span></p>`
    : '';
  const satir = (i) => {
    const s = k.istatistik[i];
    return `<tr class="${i === 0 ? 'benim' : 'rakip'}"><th scope="row" lang="${b[i].dil}">${esc(b[i].kisa)}</th>`
      + `<td>${yuzdeMetni(s.isabet)}</td><td>${yuzdeMetni(s.ucluk)}</td><td>${s.ribaund}</td><td>${s.asist}</td><td>${s.topKaybi}</td></tr>`;
  };
  const okunus = `${kazandi ? 'Galibiyet' : 'Mağlubiyet'}. ${b[0].ad} (sen) ${k.skor[0]}, ${b[1].ad} ${k.skor[1]}.`;
  return `<li class="mg-kayit ${kazandi ? 'galibiyet' : 'maglubiyet'}">
    <p class="mg-bas"><span class="mg-sonuc">${kazandi ? 'Galibiyet' : 'Mağlubiyet'}</span>
      <time datetime="${esc(k.tarih)}">${esc(tarihMetni(k.tarih))}</time><span>${esc(ayrinti.join(' · '))}</span></p>
    <p class="gorunmez">${esc(okunus)}</p>
    <div class="mg-mac" aria-hidden="true">${takim(0)}<span class="mg-skor">${k.skor[0]}<span class="ayrac">–</span>${k.skor[1]}</span>${takim(1)}</div>
    ${mvp}
    <table class="mg-ist"><caption class="gorunmez">Takım istatistiği</caption>
      <thead><tr><th scope="col">Takım</th><th scope="col" title="Şut isabet yüzdesi">İS%</th><th scope="col" title="Üçlük isabet yüzdesi">3S%</th>
        <th scope="col" title="Ribaund">RB</th><th scope="col" title="Asist">AS</th><th scope="col" title="Top kaybı">TK</th></tr></thead>
      <tbody>${satir(0)}${satir(1)}</tbody></table>
  </li>`;
}

export class MacGecmisiEkrani {
  /**
   * @param {HTMLElement} kok
   * @param {{ depo: () => any, kapat: () => void }} b
   */
  constructor(kok, b) {
    this.kok = kok;
    this.b = b;
    this.kok.innerHTML = `
      <div class="mg-kok">
        <button type="button" class="metin-dugme mg-geri"><span aria-hidden="true">←</span> Tüm takımlar</button>
        <h3 class="hm-adim-baslik mg-baslik" tabindex="-1">Maç geçmişi</h3>
        <p class="mg-aciklama">Tamamlanan son ${GECMIS_SINIRI} maç, en yeni başta. Yarıda bırakılan maçlar kaydedilmez; kayıtlar yalnız bu cihazda tutulur.</p>
        <div class="mg-icerik"></div>
      </div>`;
    this.kok.querySelector('.mg-geri').addEventListener('click', () => this.b.kapat());
  }

  /** Listeyi depodan yeniden okur ve çizer; kayıt sayısını döndürür */
  goster() {
    let kayitlar = [];
    try {
      kayitlar = gecmisYukle(this.b.depo());
    } catch {
      kayitlar = [];
    }
    const ic = this.kok.querySelector('.mg-icerik');
    ic.innerHTML = kayitlar.length
      ? `<ol class="mg-liste" aria-label="Son maçlar, en yeni başta">${kayitlar.map(kayitHtml).join('')}</ol>`
      : '<p class="mg-bos">Henüz tamamlanmış maç yok. Bir maçı sonuna kadar oynadığında sonucu burada görünür.</p>';
    return kayitlar.length;
  }

  odakla() {
    this.kok.querySelector('.mg-baslik')?.focus({ preventScroll: true });
  }
}
