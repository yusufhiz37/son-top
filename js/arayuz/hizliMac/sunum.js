// Karşılaşma sunumu (PROMPT-07 §13): maç başlamadan önce sahnenin üstünde 3–5 saniyelik yarı saydam katman.
// İki takım adı, amblemler, renk alanları, ilk beşler (numara + soyad + poz), takım güçleri ve Kıyı Arena.
// Enter, Boşluk, dokunma ya da tıklama ile atlanır. Hareket azaltmada animasyonsuz. Kamera hareketini motor yapar.
import { takimBul, takimAdi } from '../../veri/takimlar.js';
import { nbaOyuncu, takimOzeti } from '../../oyun/kadroYonetimi.js';
import { SURELER } from '../../oyun/macAyarlari.js';
import { POZ_SIRASI } from '../../veri/pozisyonlar.js';
import { amblemSvg } from '../amblem.js';
import { esc, takimAdParcalari, numaraMetni, dil, takimDili } from './ortak.js';

function tarafHtml(taraf, x) {
  const t = typeof x.takim === 'string' ? takimBul(x.takim) : x.takim;
  if (!t) return '';
  const { sehir, kisa } = takimAdParcalari(t);
  let guc = null;
  let bes = [];
  try {
    const oz = takimOzeti(t.kimlik, Array.isArray(x.sahada) && x.sahada.length === 5 ? x.sahada : null);
    guc = oz.guc;
    bes = oz.ilkBes.map((id) => nbaOyuncu(id)).filter(Boolean);
  } catch {
    /* kadro verisi yüklenmediyse yalnız takım bilgisi gösterilir */
  }
  const liste = bes.map((o, i) => `<li style="--sira:${i}"><span class="ms-no">${esc(numaraMetni(o))}</span><span class="ms-oyuncu" lang="${dil(o)}">${esc(o.kisa)}</span><span class="ms-poz">${POZ_SIRASI[i]}</span></li>`).join('');
  return `<section class="ms-takim ${taraf}" style="--takim-ana:${t.renk.ana};--takim-ikinci:${t.renk.ikinci}" aria-label="${taraf === 'benim' ? 'Senin takımın' : 'Rakip'}: ${esc(takimAdi(t))}">
      <div class="ms-renk" aria-hidden="true"></div>
      <div class="ms-kimlik">
        ${amblemSvg(t, { dekoratif: true, sinif: 'amblem ms-amblem' })}
        <div class="ms-adlar"><span class="ms-rozet">${taraf === 'benim' ? 'Sen' : 'Rakip'}</span><span class="ms-sehir">${esc(sehir)}</span><span class="ms-ad" lang="${takimDili()}">${esc(kisa)}</span></div>
      </div>
      ${guc ? `<p class="ms-guc"><span>Genel <strong>${guc.genel}</strong></span><span>Hücum <strong>${guc.hucum}</strong></span><span>Savunma <strong>${guc.savunma}</strong></span></p>` : ''}
      ${liste ? `<ol class="ms-bes" aria-label="İlk beş">${liste}</ol>` : ''}
    </section>`;
}

/**
 * @param {HTMLElement} el #mac-sunumu
 * @param {{ benim: { takim, forma?, sahada? }, rakip: { takim, forma?, sahada? }, sure?: number }} bilgi
 *   Hızlı Maç seçimi (HizliMacAkisi → basla(secim)) doğrudan verilebilir.
 * @param {{ hareketAzalt?: boolean, sure?: number }} [secenek] sure: sunum süresi (sn, 3–5 önerilir)
 * @returns {Promise<'bitti'|'atlandi'>} sunum bitince ya da atlanınca çözülür; promise.atla() dışarıdan bitirir
 */
export function macSunumuGoster(el, bilgi, { hareketAzalt = false, sure = 4 } = {}) {
  if (!el) return Promise.resolve('bitti');
  const tb = takimBul(typeof bilgi.benim.takim === 'string' ? bilgi.benim.takim : bilgi.benim.takim?.kimlik);
  const tr = takimBul(typeof bilgi.rakip.takim === 'string' ? bilgi.rakip.takim : bilgi.rakip.takim?.kimlik);
  const macSure = SURELER.find((s) => s.saniye === bilgi.sure);
  const ms = Math.max(1, Number(sure) || 4) * 1000;
  el.className = `mac-sunumu${hareketAzalt ? ' sakin' : ''}`;
  el.style.setProperty('--ms-sure', `${ms}ms`);
  el.innerHTML = `<div class="ms-bant">
      ${tarafHtml('benim', bilgi.benim)}
      <div class="ms-orta"><span class="ms-vs" aria-hidden="true">VS</span>
        <p class="ms-arena"><span class="arena-isaret" aria-hidden="true"></span>Kıyı Arena · Şile</p>
        ${macSure ? `<p class="ms-sure">${esc(macSure.ad)}</p>` : ''}</div>
      ${tarafHtml('rakip', bilgi.rakip)}
    </div>
    <p class="ms-atla">Geçmek için dokun ya da <kbd>Enter</kbd></p>
    <div class="ms-ilerleme" aria-hidden="true"><span></span></div>
    <p class="gorunmez" role="status">${esc(tb ? takimAdi(tb) : '')} ile ${esc(tr ? takimAdi(tr) : '')} karşılaşıyor. Kıyı Arena, Şile.</p>`;
  el.hidden = false;

  let coz;
  let zamanlayici = 0;
  const acilis = performance.now();
  const bitir = (neden) => {
    if (!coz) return;
    clearTimeout(zamanlayici);
    window.removeEventListener('keydown', tus, true);
    el.removeEventListener('pointerdown', dokun);
    el.hidden = true;
    el.innerHTML = '';
    const c = coz;
    coz = null;
    c(neden);
  };
  const tus = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    // Başla düğmesine basılı tutulan tuş ya da tekrarlanan tuş sunumu hemen atlamasın; maç bu tuşu görmez
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat || performance.now() - acilis < 250) return;
    bitir('atlandi');
  };
  const dokun = (e) => {
    e.preventDefault();
    if (performance.now() - acilis < 250) return;
    bitir('atlandi');
  };
  const p = new Promise((r) => {
    coz = r;
    window.addEventListener('keydown', tus, true);
    el.addEventListener('pointerdown', dokun);
    zamanlayici = setTimeout(() => bitir('bitti'), ms);
  });
  p.atla = () => bitir('atlandi');
  return p;
}
