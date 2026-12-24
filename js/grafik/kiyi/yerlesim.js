// Kıyı Arena (PROMPT-11, Şile kıyısı) ortak yerleşimi. Bütün çevre modülleri bu sabitleri kullanır.
// Koordinatlar metre. y = 0 saha yüzeyi. Kamera hep +z tarafından bakar: ekranın sağı +x, yukarısı −z.
// Deniz kuzeyde (−z) ve doğuda (+x); kara güneyde (+z) ve batıda (−x). Saha kayalık kıyının üstünde,
// deniz seviyesinden ~7 m yüksek bir beton güvertededir.
// Three.js ve DOM kullanmaz.

export const KIYI = Object.freeze({
  /** Deniz seviyesi (y) */
  denizY: -7.2,
  /**
   * Beton güverte (sahanın çevresindeki düz alan, üstü y = 0). Bu dikdörtgenin içine çevre nesnesi konmaz
   * (arena kendi korkuluk, tribün, bank, direk ve tel örgülerini koyar).
   */
  guverte: Object.freeze({ x0: -30, x1: 25, z0: -11.6, z1: 26 }),
  /**
   * Uçurum kenarı: güvertenin deniz tarafındaki kıyı çizgisi (x, z), batıdan doğuya, sonra güneye kıvrılır.
   * Çizginin kuzeyi/doğusu deniz, güneyi/batısı karadır. Kayalık falez bu çizgi boyunca y = 0'dan denizY'ye iner.
   */
  ucurum: Object.freeze([
    [-260, -40], [-150, -30], [-80, -21], [-42, -13.6], [-30, -11.6], [25, -11.6], [31, -7], [33, 2], [32, 14], [30, 26],
    [36, 60], [48, 110], [70, 190],
  ]),
  /**
   * Güneşin görünen yönü (birim vektör, güneşe doğru): denizin üstünde, ufka yakın, kuzeydoğuda. Hayalî kıyı:
   * kompozisyon için seçildi (ana menüde güneş, pota ile sporcuların arasında ufukta; yayında güneş yolu sağ üstte).
   */
  gunesYon: Object.freeze([0.69, 0.07, -0.72]),
  /** Gölge düşüren güneş ışığının yönü (görünenden yüksek: gölgeler uzun ama sahayı kaplamaz) */
  golgeYon: Object.freeze([0.5, 0.62, -0.6]),
  /** Deniz feneri burnu: körfezin karşısında, kuzey-kuzeydoğuda (menü kadrajının solunda, sunumda görünür) */
  fener: Object.freeze({ x: 86, z: -196, tepeY: 16 }),
  /** Sahil yürüyüş yolu: güney kenarında doğu–batı (merkez z, genişlik) */
  yol: Object.freeze({ z: 22, en: 3.2 }),
  /** Uzak sis (atmosfer perspektifi): renk ufuktaki gün batımı tonuna yakın */
  sis: Object.freeze({ renk: '#C9967E', yakin: 90, uzak: 1400 }),
});

/** Palet (AGENTS.md PROMPT-02 paletinin yanında çevre tonları; doygunluk kontrollü) */
export const KIYI_RENK = Object.freeze({
  beton: '#BDB4A6',
  betonKoyu: '#8F887D',
  petrol: '#1F4B5C',
  turkuazSoluk: '#5FA9A4',
  kiremit: '#C2643C',
  kirikBeyaz: '#F4F1E8',
  kaya: '#6E655C',
  kayaKoyu: '#3F3A36',
  cam: '#2F4A33',
  camKoyu: '#1E3324',
  cimen: '#5E7444',
  sivaSicak: '#E3D3BC',
  kiremitCati: '#9C4A30',
});
