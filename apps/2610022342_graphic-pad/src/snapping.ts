export function nearestTarget(sorted: number[], value: number, tolerance: number): number | null {
  let low = 0, high = sorted.length;
  while (low < high) { const mid = (low + high) >>> 1; if (sorted[mid] < value) low = mid + 1; else high = mid; }
  const candidates = [sorted[low - 1], sorted[low]].filter(Number.isFinite);
  const best = candidates.reduce<number | null>((a, b) => a === null || Math.abs(b - value) < Math.abs(a - value) ? b : a, null);
  return best !== null && Math.abs(best - value) <= tolerance ? best : null;
}
