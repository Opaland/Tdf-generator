'use strict';
// Simplification de contours (story 44.9).

/** Douglas-Peucker sur une suite de [x, y]. */
function simplifie(points, tol) {
  if (points.length < 3) return points;
  const garde = new Uint8Array(points.length);
  garde[0] = garde[points.length - 1] = 1;
  const pile = [[0, points.length - 1]];
  while (pile.length) {
    const [a, b] = pile.pop();
    const [ax, ay] = points[a];
    const dx = points[b][0] - ax;
    const dy = points[b][1] - ay;
    const n2 = dx * dx + dy * dy;
    let max = 0;
    let k = -1;
    for (let i = a + 1; i < b; i++) {
      const t = n2 ? Math.max(0, Math.min(1, ((points[i][0] - ax) * dx + (points[i][1] - ay) * dy) / n2)) : 0;
      const d = Math.hypot(points[i][0] - ax - t * dx, points[i][1] - ay - t * dy);
      if (d > max) { max = d; k = i; }
    }
    if (max > tol) { garde[k] = 1; pile.push([a, k], [k, b]); }
  }
  return points.filter((_, i) => garde[i]);
}

module.exports = { simplifie };
