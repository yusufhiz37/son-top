// İlk beş kurma (PROMPT-07 §10). Saf mantık; DOM ve Three.js kullanmaz.
// Saha yerleri PG, SG, SF, PF, C sırasıyladır. Oyuncu bir yere ancak bir kez konur; sahada hep beş
// geçerli oyuncu bulunur.
import { POZ_SIRASI, pozisyonUyumu } from '../veri/pozisyonlar.js';

// 5! = 120 yerleştirme bir kez hesaplanır
const PERM = [];
(function uret(dizi, kalan) {
  if (!kalan.length) {
    PERM.push(dizi);
    return;
  }
  kalan.forEach((v, i) => uret([...dizi, v], kalan.filter((_, j) => j !== i)));
})([], [0, 1, 2, 3, 4]);

const uyum = (o, slot) => pozisyonUyumu(o, POZ_SIRASI[slot]).uyum;

/**
 * Beş oyuncuyu beş yere en uyumlu biçimde yerleştirir.
 * @param {object[]} bes  beş oyuncu kaydı
 * @param {(o) => number} [agirlik]  oyuncu ağırlığı (varsayılan genel güç)
 * @returns {{ dizilis: object[], puan: number }} dizilis[slot] = oyuncu
 */
export function slotAta(bes, agirlik = (o) => o.genel) {
  let en = null;
  let enPuan = -Infinity;
  for (const p of PERM) {
    let t = 0;
    for (let s = 0; s < 5; s++) t += agirlik(bes[p[s]]) * uyum(bes[p[s]], s);
    if (t > enPuan) {
      enPuan = t;
      en = p;
    }
  }
  return { dizilis: en.map((i) => bes[i]), puan: enPuan };
}

/**
 * Varsayılan ilk beş: bu sezon en çok ilk beşte başlayan (GS), sonra en çok dakika alan oyuncular.
 * GS ve dakika yoksa genel güç. Takımda pivot yoksa en uzun oyuncu C yerine konur.
 * @returns {string[]} 5 oyuncu kimliği (slot sırasıyla)
 */
export function varsayilanIlkBes(oyuncular) {
  const l = [...oyuncular].sort((a, b) => (b.istatistik?.ilkBes ?? -1) - (a.istatistik?.ilkBes ?? -1)
    || (b.istatistik?.dakika ?? -1) - (a.istatistik?.dakika ?? -1)
    || b.genel - a.genel
    || a.id.localeCompare(b.id));
  let bes = l.slice(0, 5);
  // Uzun yoksa (C ya da C ikincil) en uzun yedek beşinciyle değişir
  const uzunVar = bes.some((o) => o.poz === 'C' || (o.ikincil || []).includes('C'));
  if (!uzunVar) {
    const uzun = l.slice(5).find((o) => o.poz === 'C' || (o.ikincil || []).includes('C'));
    if (uzun) bes[4] = uzun;
  }
  let dizilis = slotAta(bes).dizilis;
  // Bir oyuncu kendi pozisyonundan iki ya da daha çok yer uzağa düşüyorsa (ör. dört guard + pivot), sıradaki en çok
  // başlayan dört oyuncudan biriyle tek değişiklik denenir; uzak yerleşim sayısı azalırsa o beş kullanılır.
  let kotu = uzakSayisi(dizilis);
  if (kotu > 0) {
    const adaylar = l.slice(5, 9).filter((o) => !bes.includes(o));
    for (let i = 4; i >= 0 && kotu > 0; i--) {
      for (const a of adaylar) {
        const deneme = bes.map((o, j) => (j === i ? a : o));
        const d = slotAta(deneme).dizilis;
        const k = uzakSayisi(d);
        if (k < kotu) {
          kotu = k;
          dizilis = d;
          bes = deneme;
          break;
        }
      }
    }
  }
  return dizilis.map((o) => o.id);
}

/** Kendi pozisyonundan iki ya da daha çok yer uzakta oynayan oyuncu sayısı */
function uzakSayisi(dizilis) {
  return dizilis.filter((o, s) => uyum(o, s) < 0.7).length;
}

/**
 * Otomatik en iyi ilk beş: Σ genel güç × pozisyon uyumu en yüksek beşli (bütün beşliler, bütün yerleşimler).
 * Kadro 21 kişiyi aşmaz; en kötü durumda 20 349 beşli × 120 yerleşim.
 */
export function enIyiIlkBes(oyuncular) {
  const n = oyuncular.length;
  if (n < 5) throw new Error('İlk beş için en az beş oyuncu gerekir');
  // Yer başına uyum × güç önceden hesaplanır
  const D = oyuncular.map((o) => [0, 1, 2, 3, 4].map((s) => o.genel * uyum(o, s)));
  let enPuan = -Infinity;
  let en = null;
  const sec = [0, 0, 0, 0, 0];
  const ara = (bas, k) => {
    if (k === 5) {
      for (const p of PERM) {
        const t = D[sec[p[0]]][0] + D[sec[p[1]]][1] + D[sec[p[2]]][2] + D[sec[p[3]]][3] + D[sec[p[4]]][4];
        if (t > enPuan) {
          enPuan = t;
          en = p.map((i) => sec[i]);
        }
      }
      return;
    }
    for (let i = bas; i <= n - (5 - k); i++) {
      sec[k] = i;
      ara(i + 1, k + 1);
    }
  };
  ara(0, 0);
  return en.map((i) => oyuncular[i].id);
}
