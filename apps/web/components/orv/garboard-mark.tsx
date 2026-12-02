export function GarboardMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={className}>
      <path d="M4 17.5 C7.5 14 14 13 20 13" stroke="var(--orv-accent-brand)" strokeWidth={2.5} strokeLinecap="round" />
      <path d="M5 12 H15" stroke="var(--orv-accent-brand)" strokeWidth={2.5} strokeLinecap="round" />
      <circle cx="18.5" cy="7.5" r="2.2" fill="var(--orv-accent-sheen)" />
    </svg>
  );
}
