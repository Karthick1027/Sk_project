import React from 'react';

interface PageHeroProps {
  eyebrow: string;
  title: React.ReactNode;
  subtitle: React.ReactNode;
  backdrop?: React.ReactNode;
  compact?: boolean;
  // Vertical padding of the content; pages with a busier backdrop can run tighter
  padding?: string;
  // Extra content under the subtitle
  children?: React.ReactNode;
}

const PageHero: React.FC<PageHeroProps> = ({
  eyebrow, title, subtitle, backdrop, compact = false, padding, children,
}) => {
  const contentPadding = padding ?? (compact ? 'pt-7 pb-6 sm:pt-10 sm:pb-8' : 'py-10 sm:py-14 md:py-20');
  const detailSpacing = compact ? 'mt-3 sm:mt-4' : 'mt-4 sm:mt-8';

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-beige to-ivory">
      <div className="pointer-events-none absolute -top-40 -right-32 h-96 w-96 rounded-full bg-champagne/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-24 h-80 w-80 rounded-full bg-blush/40 blur-3xl" />
      {backdrop}

      <div className={`relative container mx-auto px-4 ${contentPadding} text-center animate-fade-in`}>
        <p className={`eyebrow ${compact ? 'mb-2 sm:mb-3' : 'mb-3 sm:mb-5'}`}>{eyebrow}</p>
        <h1 className="font-playfair text-4xl sm:text-5xl md:text-6xl font-medium text-chocolate leading-[1.15] text-balance">
          {title}
        </h1>
        <div className={`ornament mx-auto ${detailSpacing}`} />
        <p className={`font-inter text-base sm:text-lg md:text-xl text-ink max-w-3xl mx-auto leading-relaxed ${detailSpacing}`}>
          {subtitle}
        </p>
        {children}
      </div>
    </section>
  );
};

export default PageHero;
