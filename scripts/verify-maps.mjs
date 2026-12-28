import { MAPS, getTrackGeometry } from "@snow-me-masti/shared";

let failed = false;

for (const map of MAPS) {
  const geometry = getTrackGeometry(map.id);
  const { samples, sampleCount, halfWidth, length, bounds } = geometry;
  let minClearance = Infinity;
  let closestPair = null;
  const skip = 22;
  for (let i = 0; i < sampleCount; i += 1) {
    for (let j = i + skip; j < sampleCount; j += 1) {
      if (sampleCount - (j - i) < skip) continue;
      const a = samples[i];
      const b = samples[j];
      const distance = Math.hypot(a.x - b.x, a.z - b.z);
      if (distance < minClearance) {
        minClearance = distance;
        closestPair = [i, j];
      }
    }
  }
  const clearance = minClearance - halfWidth * 2;
  const width = bounds.maxX - bounds.minX;
  const height = bounds.maxZ - bounds.minZ;
  const ok = clearance > 40;
  if (!ok) failed = true;
  console.log(
    `${ok ? "OK  " : "FAIL"} ${map.name.padEnd(20)} length=${length.toFixed(0)} width=${halfWidth} minCenterDist=${minClearance.toFixed(0)} gap=${clearance.toFixed(0)} bounds=${width.toFixed(0)}x${height.toFixed(0)} pair=${closestPair}`,
  );
}

if (failed) process.exitCode = 1;
