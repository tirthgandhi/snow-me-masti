import { MAPS, getMapById, getTrackGeometry } from "@snow-me-masti/shared";

const VIEW_W = 200;
const VIEW_H = 122;

export default function TrackPreview({
  mapId,
  className = "",
  strokeWidth = 9,
  dots = [],
  showStart = true,
}) {
  const map = getMapById(mapId) || MAPS[0];
  const geometry = getTrackGeometry(map.id);
  const { minX, maxX, minZ, maxZ } = geometry.bounds;
  const pad = 9;
  const scale = Math.min((VIEW_W - pad * 2) / (maxX - minX), (VIEW_H - pad * 2) / (maxZ - minZ));
  const offsetX = (VIEW_W - (maxX - minX) * scale) / 2 - minX * scale;
  const offsetZ = (VIEW_H - (maxZ - minZ) * scale) / 2 - minZ * scale;
  const project = (x, z) => [x * scale + offsetX, z * scale + offsetZ];

  // Open downhill routes must not be closed back to the summit in the preview.
  const path = `${geometry.samples
    .map((sample, index) => {
      const [x, y] = project(sample.x, sample.z);
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ")}${geometry.downhill ? "" : " Z"}`;

  const startSample = geometry.samples[0];
  const [startX, startY] = project(startSample.x, startSample.z);
  const startAngle = (Math.atan2(startSample.tangentZ, startSample.tangentX) * 180) / Math.PI;
  const finishSample = geometry.downhill ? geometry.pointAt(geometry.finishLineS ?? 0.975, 0) : null;
  const finishPoint = finishSample ? project(finishSample.x, finishSample.z) : null;
  const sectionDots = geometry.downhill ? (geometry.checkpoints || []) : [];

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className={`track-preview ${className}`.trim()}
      role="img"
      aria-label={`${map.name} trail map preview`}
      preserveAspectRatio="xMidYMid meet"
    >
      <rect x="0" y="0" width={VIEW_W} height={VIEW_H} rx="14" fill={map.theme.groundAlt} />
      <circle cx="32" cy="24" r="34" fill={map.theme.ground} opacity="0.65" />
      <circle cx="172" cy="100" r="42" fill={map.theme.ground} opacity="0.55" />
      <path d={path} fill="none" stroke={map.theme.edge} strokeWidth={strokeWidth + 7} strokeLinejoin="round" strokeLinecap="round" opacity="0.9" />
      <path d={path} fill="none" stroke={map.theme.surface} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
      <path
        d={path}
        fill="none"
        stroke={map.theme.accent}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeDasharray="3 7"
        opacity="0.55"
      />
      {showStart && (
        <g transform={`translate(${startX.toFixed(1)} ${startY.toFixed(1)}) rotate(${startAngle.toFixed(1)})`}>
          <rect x="-2.2" y={-(strokeWidth + 6) / 2} width="4.4" height={strokeWidth + 6} rx="1.2" fill="#0b1b33" />
          <rect x="-1.1" y={-(strokeWidth + 3) / 2} width="2.2" height="4" fill="#ffffff" />
          <rect x="-1.1" y={-1.5} width="2.2" height="4" fill="#ffffff" />
        </g>
      )}
      {sectionDots.map((s, index) => {
        const point = geometry.pointAt(s, 0);
        const [cx, cy] = project(point.x, point.z);
        return (
          <circle key={`checkpoint-${index}`} cx={cx} cy={cy} r={3.2} fill="#0b1b33" stroke="#8cebff" strokeWidth="1.6" />
        );
      })}
      {finishPoint && (
        <g>
          <circle cx={finishPoint[0]} cy={finishPoint[1]} r={6.4} fill="#0b1b33" stroke="#fde047" strokeWidth="2.4" />
          <path
            d={`M${finishPoint[0] - 4} ${finishPoint[1] + 3.6} L${finishPoint[0] - 4} ${finishPoint[1] - 4} L${finishPoint[0] + 4} ${finishPoint[1] - 2} L${finishPoint[0] - 4} ${finishPoint[1] + 0.4}`}
            fill="none"
            stroke="#fde047"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
      {dots.map((dot, index) => {
        const [cx, cy] = project(dot.x, dot.z);
        return (
          <circle
            key={dot.id || index}
            cx={cx}
            cy={cy}
            r={dot.r || 3}
            fill={dot.color || "#0b1b33"}
            stroke="#ffffff"
            strokeWidth="1.4"
          />
        );
      })}
    </svg>
  );
}
