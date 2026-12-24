// Maç istatistikleri yalnızca maç olaylarından hesaplanır.
// Başlangıç skoru (ör. 48–50) olay olmadığı için oyuncu istatistiğine yazılmaz.
//
// PROMPT-08 §11: oyuncu dakikası ve +/- da olaylardan gelir. 'basladi' olayı sahadaki beşleri, 'degisiklik'
// olayları giren ve çıkanı taşır; her olayda oyunZamani (saat akarken geçen süre) vardır. Oyundan çıkan
// oyuncunun istatistiği silinmez; yeniden girince kaldığı yerden birikir.

function bos() {
  return {
    sayi: 0, asist: 0, ribaund: 0, hucumRibaund: 0, savunmaRibaund: 0, isabet: 0, deneme: 0, ucIsabet: 0, ucDeneme: 0,
    ikiIsabet: 0, ikiDeneme: 0, topKaybi: 0, calma: 0, blok: 0, artiEksi: 0, sure: 0,
  };
}

/**
 * @param {Array<object>} olaylar
 * @param {string[]} idler  istatistiği tutulacak bütün oyuncu kimlikleri (yedekler dahil)
 * @param {number} [bitisZamani]  canlı istatistikte şu anki oyunZamani (sahadakilerin süresi buna kadar sayılır)
 */
export function istatistikHesapla(olaylar, idler, bitisZamani = null) {
  const s = {};
  for (const id of idler) s[id] = bos();
  const al = (id) => (id && s[id]) || null;
  // Sahadaki beşler ve girdikleri an (dakika ve +/- için)
  const saha = [new Set(), new Set()];
  const giris = new Map();
  let sonZaman = 0;
  for (const o of olaylar) {
    if (typeof o.oyunZamani === 'number' && o.oyunZamani > sonZaman) sonZaman = o.oyunZamani;
    switch (o.tur) {
      case 'basladi': {
        if (!Array.isArray(o.sahada)) break;
        o.sahada.forEach((liste, t) => {
          for (const id of liste) {
            saha[t].add(id);
            giris.set(id, o.oyunZamani || 0);
          }
        });
        break;
      }
      case 'degisiklik': {
        const t = o.takim;
        if (t !== 0 && t !== 1) break;
        const z = o.oyunZamani || 0;
        if (saha[t].delete(o.cikan)) {
          const c = al(o.cikan);
          if (c) c.sure += Math.max(0, z - (giris.get(o.cikan) ?? z));
          giris.delete(o.cikan);
        }
        saha[t].add(o.giren);
        giris.set(o.giren, z);
        break;
      }
      case 'sutGirisimi': {
        const k = al(o.oyuncu);
        if (!k) break;
        k.deneme++;
        if (o.deger === 3) k.ucDeneme++;
        else k.ikiDeneme++;
        break;
      }
      case 'basket': {
        const k = al(o.oyuncu);
        if (!k) break;
        k.sayi += o.deger;
        k.isabet++;
        if (o.deger === 3) k.ucIsabet++;
        else k.ikiIsabet++;
        const a = al(o.asist);
        if (a) a.asist++;
        // +/-: o anda sahada olanlar
        const t = o.takim;
        if (t === 0 || t === 1) {
          for (const id of saha[t]) { const p = al(id); if (p) p.artiEksi += o.deger; }
          for (const id of saha[1 - t]) { const p = al(id); if (p) p.artiEksi -= o.deger; }
        }
        break;
      }
      case 'ribaund': {
        const k = al(o.oyuncu);
        if (!k) break;
        k.ribaund++;
        if (o.cesit === 'hucum') k.hucumRibaund++;
        else k.savunmaRibaund++;
        break;
      }
      case 'topKaybi': {
        const k = al(o.oyuncu);
        if (k) k.topKaybi++;
        const c = al(o.calan);
        if (c) c.calma++;
        break;
      }
      case 'blok': {
        const k = al(o.oyuncu);
        if (k) k.blok++;
        break;
      }
      default:
        break;
    }
  }
  // Hâlâ sahada olanların süresi: maç sonuna (ya da canlı istatistikte şu ana) kadar
  const bitis = bitisZamani ?? sonZaman;
  for (const [id, z] of giris) {
    const k = al(id);
    if (k) k.sure += Math.max(0, bitis - z);
  }
  return s;
}

export function yuzde(isabet, deneme) {
  return deneme > 0 ? Math.round((100 * isabet) / deneme) : null;
}

/** Saniyeyi "dk:ss" biçiminde yazar (oyuncu süresi) */
export function sureYaz(sn) {
  const s = Math.max(0, Math.round(sn || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function etkinlik(k) {
  return k.sayi + 1.5 * k.asist + 1.2 * k.ribaund + 2 * k.calma + 2 * k.blok - 1.2 * k.topKaybi - 0.4 * (k.deneme - k.isabet);
}

/** Maçın oyuncusu: önce kazanan takımdan, en yüksek etkinlik değeri */
export function macinOyuncusu(ist, kazananIdler, tumIdler) {
  const sec = (liste) => {
    let en = null;
    for (const id of liste) {
      if (!ist[id]) continue;
      if (!en || etkinlik(ist[id]) > etkinlik(ist[en])) en = id;
    }
    return en;
  };
  return sec(kazananIdler) || sec(tumIdler);
}

/**
 * Takım toplamı. +/- ve süre oyuncu toplamı olarak anlamlı değildir: artiEksi takımın skor farkı
 * olarak, sure oynanan maç süresi olarak ayrıca verilmelidir; burada toplanmaz (0 kalır).
 */
export function takimToplami(ist, idler) {
  const t = bos();
  for (const id of idler) {
    const k = ist[id];
    if (!k) continue;
    for (const a of Object.keys(t)) if (a !== 'artiEksi' && a !== 'sure') t[a] += k[a];
  }
  return t;
}
