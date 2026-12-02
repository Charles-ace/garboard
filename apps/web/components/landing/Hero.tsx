import { Atmosphere, Eyebrow, OrvButton, Reveal, RevealLines, Section } from "@/components/orv";
import { HERO } from "@/content/garboard-copy";
import { CtaLink } from "./CtaLink";
import { HeroPreview } from "./HeroPreview";

export function Hero() {
  return (
    <Section pad="hero" className="pb-0">
      <div className="flex flex-col items-center text-center">
        <div className="flex flex-col items-center gap-6 max-[1199.98px]:gap-5 max-[809.98px]:gap-4">
          <Reveal trigger="mount" y={8} delay={0.1} duration={0.8}>
            <Eyebrow>{HERO.eyebrow}</Eyebrow>
          </Reveal>
          <h1 className="t-display-xl text-foreground">
            <RevealLines trigger="mount" lines={HERO.title} y={16} start={0.2} stagger={0.06} />
          </h1>
          <p className="t-body-l max-w-[560px] text-orv-ink-2 max-[1199.98px]:max-w-[480px]">
            {HERO.subtitle}
          </p>
        </div>

        <div className="mt-8 flex items-center gap-2 max-[1199.98px]:mt-6">
          <Reveal trigger="mount" y={16} delay={0.45} duration={0.8}>
            <CtaLink href={HERO.primary.href}>{HERO.primary.label}</CtaLink>
          </Reveal>
          <Reveal trigger="mount" y={16} delay={0.55} duration={0.8}>
            <OrvButton variant="secondary" asChild>
              <a href="#how">{HERO.secondary}</a>
            </OrvButton>
          </Reveal>
        </div>
      </div>

      <div className="relative mt-12 pb-[120px] max-[1199.98px]:mt-10 max-[1199.98px]:pb-[96px] max-[809.98px]:mt-8 max-[809.98px]:pb-[64px]">
        <Reveal
          trigger="mount"
          y={0}
          delay={0.85}
          duration={1.1}
          className="orv-hero-backdrop absolute inset-x-0 bottom-0 top-[140px] overflow-hidden max-[1199.98px]:top-[100px] max-[809.98px]:top-[64px]"
        >
          <Atmosphere id="hero-backdrop" className="h-full w-full" />
        </Reveal>
        <Reveal
          trigger="mount"
          y={24}
          scale={0.94}
          delay={0.4}
          duration={1.0}
          className="relative mx-auto w-full max-w-[760px] max-[1199.98px]:w-[79%] max-[809.98px]:w-[92%]"
        >
          <HeroPreview />
        </Reveal>
      </div>
    </Section>
  );
}
