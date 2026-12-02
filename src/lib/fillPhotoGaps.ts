/** Extend nearby photo colors into the clear pixels before applying Gaussian blur. */
export function fillPhotoGaps(data: Uint8ClampedArray, width: number, height: number): boolean {
  const count = width * height;
  let painted = 0;
  for (let index = 0; index < count; index++) {
    if (data[index * 4 + 3] > 0) painted++;
  }
  if (painted === 0) return false;
  if (painted === count) {
    for (let index = 0; index < count; index++) data[index * 4 + 3] = 255;
    return true;
  }

  const nearest = new Int32Array(count);
  const distance = new Int32Array(count);
  for (let index = 0; index < count; index++) {
    const hasColor = data[index * 4 + 3] > 0;
    nearest[index] = hasColor ? index : -1;
    distance[index] = hasColor ? 0 : 0x3fffffff;
  }

  const visit = (index: number, neighbor: number, step: number) => {
    const candidate = distance[neighbor] + step;
    if (candidate >= distance[index]) return;
    nearest[index] = nearest[neighbor];
    distance[index] = candidate;
  };

  // Forward and reverse scans use chamfer distances along the grid and its diagonals.
  for (const direction of [1, -1]) {
    for (let y = direction === 1 ? 0 : height - 1; y >= 0 && y < height; y += direction) {
      for (let x = direction === 1 ? 0 : width - 1; x >= 0 && x < width; x += direction) {
        const index = y * width + x;
        if (distance[index] === 0) continue;
        const previousX = x - direction;
        if (previousX >= 0 && previousX < width) visit(index, index - direction, 10);
        const previousY = y - direction;
        if (previousY < 0 || previousY >= height) continue;
        const row = previousY * width;
        visit(index, row + x, 10);
        if (x > 0) visit(index, row + x - 1, 14);
        if (x + 1 < width) visit(index, row + x + 1, 14);
      }
    }
  }

  for (let index = 0; index < count; index++) {
    const from = nearest[index] * 4;
    const to = index * 4;
    data[to] = data[from];
    data[to + 1] = data[from + 1];
    data[to + 2] = data[from + 2];
    data[to + 3] = 255;
  }
  return true;
}
