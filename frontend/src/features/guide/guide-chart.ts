/** Shared geometry for the guide's illustrations. Every scene draws into a 320 x 200 box. */

export type Point = readonly [x: number, y: number];

export const VIEW_W = 320;
export const VIEW_H = 200;

export function toPath(points: readonly Point[]): string {
  return points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
}

/** Total length of a polyline. */
export function lengthOf(points: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]);
  }
  return total;
}

/** The first `t` (0..1) of a polyline by length, and the point where it stops. */
export function partial(points: readonly Point[], t: number): { points: Point[]; head: Point } {
  const target = lengthOf(points) * Math.min(1, Math.max(0, t));
  const out: Point[] = [points[0]!];
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (walked + seg >= target) {
      const f = seg === 0 ? 0 : (target - walked) / seg;
      const head: Point = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      out.push(head);
      return { points: out, head };
    }
    walked += seg;
    out.push(b);
  }
  return { points: out, head: points[points.length - 1]! };
}

/**
 * Price-chart look used throughout: each move is a short flat run followed by a ramp, which reads
 * as a stepped, squared-off line rather than a smooth curve.
 */
export function stepped(vertices: readonly Point[], flat = 0.45): Point[] {
  const out: Point[] = [vertices[0]!];
  for (let i = 1; i < vertices.length; i++) {
    const [x0, y0] = vertices[i - 1]!;
    const [x1, y1] = vertices[i]!;
    out.push([x0 + (x1 - x0) * flat, y0], [x1, y1]);
  }
  return out;
}

/** Deterministic noise in 0..1 for an integer, so the ticker line is the same every time. */
export function noise(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
