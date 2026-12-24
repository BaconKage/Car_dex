import { memo } from "react";
import { CARS } from "@/lib/dex";
import type { Catch } from "@/lib/store";

/** The whole dex as 151 stripes: primer until found, then that car's paint. */
export const PaintStrip = memo(function PaintStrip({ latest }: { latest: Map<string, Catch> }) {
  const found = CARS.filter((c) => latest.has(c.id)).length;
  return (
    <svg className="strip" viewBox="0 0 604 40" preserveAspectRatio="none" role="img" aria-label={`${found} of 151 cars found`}>
      {CARS.map((c, i) => {
        const hit = latest.get(c.id);
        return <rect key={c.id} x={i * 4} y={hit ? 0 : 12} width={3} height={hit ? 40 : 28} fill={hit ? hit.paint.hex : "var(--primer-shape)"} />;
      })}
    </svg>
  );
});
