import { Card, Reveal, Section, SectionHeader } from "@/components/orv";
import { CAPABILITIES } from "@/content/garboard-copy";
import { cn } from "@/lib/utils";
import { ArtCron, ArtExpiry, ArtRenew, ArtUnwatch, ArtWatch } from "./illustrations";

type Key = keyof typeof CAPABILITIES.cards;

function CapabilityCard({ k, index, wide, Art }: { k: Key; index: number; wide: boolean; Art: () => React.JSX.Element }) {
  const copy = CAPABILITIES.cards[k];
  return (
    <Reveal y={16} delay={index * 0.08} duration={0.8} amount={0.2} className="h-full">
      <Card className="flex h-full flex-col">
        <Reveal scale={0.94} y={0} delay={0.18 + index * 0.08} duration={0.9} amount={0.3} className={cn("h-[250px] max-[1199.98px]:h-[210px]", wide && "max-[809.98px]:h-[230px]")}>
          <Art />
        </Reveal>
        <div className="flex flex-col gap-2 p-8 max-[1199.98px]:gap-1.5 max-[1199.98px]:p-6">
          <h3 className="t-title-m text-foreground">{copy.title}</h3>
          <p className="t-body-l max-w-[40ch] text-orv-ink-2">{copy.body}</p>
        </div>
      </Card>
    </Reveal>
  );
}

export function Capabilities() {
  return (
    <Section id="how">
      <SectionHeader eyebrow={CAPABILITIES.eyebrow} title={CAPABILITIES.title} subtitle={CAPABILITIES.subtitle} />
      <div className="mt-20 flex flex-col gap-6 max-[1199.98px]:mt-16 max-[1199.98px]:gap-4 max-[809.98px]:mt-12">
        <div className="grid grid-cols-2 gap-6 max-[1199.98px]:gap-4 max-[809.98px]:grid-cols-1">
          <CapabilityCard k="watch" index={0} wide Art={ArtWatch} />
          <CapabilityCard k="cron" index={1} wide Art={ArtCron} />
        </div>
        <div className="grid grid-cols-3 gap-6 max-[1199.98px]:gap-4 max-[809.98px]:grid-cols-1">
          <CapabilityCard k="expiry" index={2} wide={false} Art={ArtExpiry} />
          <CapabilityCard k="renew" index={3} wide={false} Art={ArtRenew} />
          <CapabilityCard k="unwatch" index={4} wide={false} Art={ArtUnwatch} />
        </div>
      </div>
    </Section>
  );
}
