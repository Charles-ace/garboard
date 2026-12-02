import { cn } from "@/lib/utils";

export function Atmosphere({
  id,
  className,
}: {
  id: string;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      data-atmosphere={id}
      className={cn("relative h-full w-full overflow-hidden bg-orv-inverse", className)}
      style={{
        backgroundImage:
          "radial-gradient(65% 75% at 82% 88%, rgb(129 140 248 / 0.28), transparent 70%), radial-gradient(72% 82% at 15% 22%, rgb(59 63 216 / 0.56), transparent 70%)",
      }}
    >
      <svg className="absolute inset-0 h-full w-full opacity-[0.06] mix-blend-overlay" aria-hidden>
        <filter id={`grain-${id}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#grain-${id})`} />
      </svg>
    </div>
  );
}
