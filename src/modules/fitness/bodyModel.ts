// A schematic mannequin shared by the interactive scan and the PDF.
// Cross-sections are [height from crown, lateral offset, width radius,
// depth radius, forward offset]. The proportions never infer a body shape.
type Ring = [number, number, number, number, number];
type Point = [number, number, number];

const center: Ring[] = [
  [2, 0, 0, 0, 1],
  [3, 0, 4, 5, 1],
  [5, 0, 7, 8, 1],
  [8, 0, 8.4, 10, 1],
  [13, 0, 8.6, 10, 1],
  [17, 0, 7.6, 9.4, 1.8],
  [20, 0, 6.6, 8, 3],
  [23, 0, 4, 5, 6],
  [24, 0, 0, 0, 6],
];
const torso: Ring[] = [
  [16, 0, 6, 6, 0],
  [25, 0, 6.3, 6.3, 0],
  [28, 0, 8, 7.2, 0],
  [31, 0, 15, 9, 0],
  [33, 0, 20, 10, 0],
  [36, 0, 22, 11, 0],
  [40, 0, 22, 12, 0.4],
  [45, 0, 21.4, 12.8, 0.9],
  [49, 0, 20.7, 12.8, 1],
  [52, 0, 20, 11.8, 0.4],
  [57, 0, 18.3, 11, 0],
  [62, 0, 16.8, 10.3, 0],
  [68, 0, 15.8, 10, 0],
  [74, 0, 15.8, 10.8, 0.5],
  [79, 0, 16.9, 11.8, 0.6],
  [86, 0, 18.6, 12.5, 0],
  [92, 0, 19.3, 13, -1],
  [97, 0, 18.2, 12, -1],
  [102, 0, 14.5, 10, 0],
  [105, 0, 5, 6, 0],
  [106, 0, 0, 0, 0],
];
const arm: Ring[] = [
  [33, 18, 1, 2, 0],
  [34, 20, 5, 6, 0],
  [37, 21, 7, 8, 0],
  [41, 22, 7.5, 8.5, 0],
  [46, 23, 7.3, 8, 0],
  [50, 24, 6.5, 7, 0],
  [55, 25.8, 6.6, 7.1, 0],
  [60, 27.5, 6, 6.6, -0.5],
  [65, 29, 5, 5.3, -1.2],
  [69, 30, 4.5, 5, -1],
  [73, 31.3, 5.1, 5.6, 0],
  [77, 32.6, 5.2, 5.4, 0.8],
  [82, 34.5, 4.4, 4.6, 2],
  [87, 36.2, 3.5, 3.6, 3.2],
  [93, 38.2, 2.9, 3, 4.5],
  [97, 39, 4, 2.7, 5],
  [102, 40.2, 4.5, 2.2, 5.4],
  [104, 40.7, 3.8, 2, 5.5],
];
const leg: Ring[] = [
  [86, 10, 6, 10, -1],
  [92, 10, 9.4, 13, -1],
  [98, 10.1, 9.8, 13.1, -1],
  [105, 10.3, 9.9, 12, 0],
  [112, 10.7, 10, 11.3, 0.2],
  [120, 11, 9.5, 10.4, 0.7],
  [128, 11.6, 8.2, 9, 0.7],
  [136, 12, 6.7, 7.3, 0.8],
  [142, 12.5, 6, 6.6, 1],
  [147, 12.8, 5.5, 6, 0],
  [151, 13, 6.3, 6.7, -1.2],
  [157, 13.4, 7.1, 7.6, -2.4],
  [162, 13.7, 7.2, 7.2, -2.5],
  [168, 14.3, 6.1, 6.2, -2.5],
  [175, 14.8, 4.8, 5.1, -2.2],
  [182, 15.2, 3.7, 4.5, -2],
  [187, 15.6, 3.7, 4.4, -2],
  [191, 16, 4.2, 6, 0],
  [194, 16.8, 5, 10, 3.8],
  [196, 17.1, 5.5, 12.5, 6],
  [198, 17.2, 5.4, 12, 6],
  [199, 17.2, 0, 0, 6],
];

function surface(profile: Ring[], side = 1, count = 24) {
  return profile.map(([y, x, w, d, z]) =>
    Array.from({ length: count }, (_, i): Point => {
      const a = (2 * Math.PI * i) / count;
      return [x * side + w * Math.sin(a), y, z + d * Math.cos(a)];
    }),
  );
}

const parts = [surface(center), surface(torso, 1, 32)];
for (const side of [-1, 1]) {
  parts.push(surface(arm, side), surface(leg, side));
  for (const [i, end] of [110, 112, 111, 109].entries()) {
    const x = 37.9 + i * 1.95;
    parts.push(
      surface(
        [
          [102, x, 1.2, 1.7, 5.6],
          [106, x + 1, 1, 1.2, 5.4],
          [end, x + 1.7, 0.8, 1, 4.4],
          [end + 1, x + 1.7, 0, 0, 4],
        ],
        side,
        8,
      ),
    );
  }
  parts.push(
    surface(
      [
        [96, 36.5, 1.4, 1.7, 5.6],
        [100, 35.4, 1.5, 1.6, 6.4],
        [104, 34, 0.9, 1.2, 7],
        [105, 34, 0, 0, 7],
      ],
      side,
      8,
    ),
  );
}

export function drawBody(
  canvas: HTMLCanvasElement,
  angle: number,
  fat: boolean,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(
    canvas.width / 100,
    0,
    0,
    canvas.height / 200,
    canvas.width / 2,
    0,
  );
  const r = (angle * Math.PI) / 180;
  const cos = Math.cos(r),
    sin = Math.sin(r);
  const faces: { points: Point[]; depth: number; light: number }[] = [];
  // Orthographic projection. Cull rear faces, then paint from back to front.
  for (const part of parts) {
    const rings = part.map((row) =>
      row.map(([x, y, z]): Point => [x * cos + z * sin, y, z * cos - x * sin]),
    );
    for (let i = 1; i < rings.length; i++) {
      const top = rings[i - 1],
        bottom = rings[i];
      for (let j = 0; j < top.length; j++) {
        const k = (j + 1) % top.length;
        const a = top[j],
          b = top[k],
          c = bottom[k],
          d = bottom[j];
        const dx = b[0] - a[0] + c[0] - d[0],
          dz = b[2] - a[2] + c[2] - d[2];
        if (dx <= 0) continue;
        const dy = c[1] - a[1];
        const nx = -dz * dy,
          nz = dx * dy,
          ny = dz * (d[0] - a[0]) - dx * (d[2] - a[2]);
        const length = Math.hypot(nx, ny, nz);
        const key = Math.max(0, (-nx * 0.52 - ny * 0.55 + nz * 0.65) / length);
        const rim = (1 - nz / length) ** 2;
        const light = Math.min(
          1,
          0.15 + key * 0.5 + key ** 12 * 0.34 + rim * 0.74,
        );
        faces.push({
          points: [a, b, c, d],
          depth: (a[2] + b[2] + c[2] + d[2]) / 4,
          light,
        });
      }
    }
  }
  ctx.lineWidth = 0.24;
  ctx.lineJoin = "round";
  for (const { points, light } of faces.sort((a, b) => a.depth - b.depth)) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    // Shift from deep indigo shadows towards aqua or amber highlights.
    const hue = fat ? 340 + 65 * light : 234 - 59 * light;
    ctx.fillStyle = `hsl(${hue} 75% ${12 + light * 75}%)`;
    ctx.fill();
    ctx.strokeStyle = `hsl(${hue} 86% ${34 + light * 64}%)`;
    ctx.stroke();
  }
  ctx.resetTransform();
}
