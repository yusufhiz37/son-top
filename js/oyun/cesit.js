// Çeşit seçici: aynı kayıt arka arkaya çalınmaz. Saf mantık.
export class CesitSecici {
  /**
   * @param {number} n çeşit sayısı
   * @param {() => number} [rng]
   */
  constructor(n, rng = Math.random) {
    this.n = n;
    this.rng = rng;
    this.son = -1;
  }

  /** 0..n-1 arası, bir öncekinden farklı indis (n > 1 ise) */
  sec() {
    const n = this.n;
    if (n <= 0) return -1;
    if (n === 1) return (this.son = 0);
    let i = Math.floor(this.rng() * (n - 1));
    if (i >= this.son && this.son >= 0) i++;
    if (i >= n) i = n - 1;
    this.son = i;
    return i;
  }
}
