export class MathUtils {
  public static shuffleArray<T>(array: T[]): T[] {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  public static median(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => b - a);
    return sorted[Math.floor((sorted.length - 1) / 2)];
  }

  public static normalSample(mu: number, std: number): number {
    return mu + std * this.standardNormal();
  }

  public static oneTailNormalSample(
    mu: number,
    std: number,
    side: "left" | "right",
  ): number {
    const magnitude = Math.abs(std * this.standardNormal());
    return side === "left" ? mu - magnitude : mu + magnitude;
  }

  public static clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  // Box-Muller transform producing one sample from the standard normal N(0, 1).
  private static standardNormal(): number {
    let u = 0;
    let v = 0;
    while (u === 0) u = Math.random(); // shift [0, 1) to (0, 1) so log() stays finite
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
}
