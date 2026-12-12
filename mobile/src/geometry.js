export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));

/** Sort points clockwise around their centroid (same rule as the backend) so 4 taps always form a simple polygon. */
export function orderPoints(points) {
  if (points.length < 3) return points;
  const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
  const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
  return [...points].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
}
