import { Atmosphere, Card, Eyebrow, OrvButton, Reveal, RevealLines, Section } from "@/components/orv";
import { TRY_IT } from "@/content/garboard-copy";
import { GARBOARD_CONFIG } from "@/lib/config";
import { CtaLink } from "./CtaLink";
import { HeroPreview } from "./HeroPreview";

export function TryIt() {
  return (
    <Section id="try">
      <Reveal y={24} duration={0.9} amount={0.3}>
        <Card className="grid grid-cols-[1fr_1.05fr] max-[809.98px]:grid-cols-1">
          <div className="flex flex-col p-16 max-[1199.98px]:p-10 max-[809.98px]:p-6">
            <Eyebrow>{TRY_IT.eyebrow}</Eyebrow>
            <h2 className="t-title-l mt-4 text-foreground">
              <RevealLines lines={TRY_IT.title} y={16} start={0.1} stagger={0.06} />
            </h2>
            <p className="t-body-l mt-4 max-w-[360px] text-orv-ink-2">{TRY_IT.body}</p>
            <div className="mt-auto flex flex-wrap items-start gap-2 pt-14 max-[809.98px]:pt-8">
              <CtaLink href={TRY_IT.primary.href}>{TRY_IT.primary.label}</CtaLink>
              <OrvButton variant="secondary" asChild>
                <a href={GARBOARD_CONFIG.realVsMockedUrl} target="_blank" rel="noreferrer">
                  REAL_VS_MOCKED.md
                </a>
              </OrvButton>
            </div>
          </div>
          <div className="p-3 max-[809.98px]:pt-0">
            <div className="relative h-full min-h-[400px] overflow-hidden orv-sq orv-sq-12 max-[809.98px]:min-h-[300px]">
              <Atmosphere id="cta-visual" className="absolute inset-0" />
              <div aria-hidden className="absolute left-[14%] top-[16%] w-[640px] origin-top-left max-[809.98px]:left-[8%] max-[809.98px]:w-[560px] max-[809.98px]:scale-75">
                <HeroPreview interactive={false} />
              </div>
            </div>
          </div>
        </Card>
      </Reveal>
    </Section>
  );
}
