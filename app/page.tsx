import { Community } from "@/components/community";
import { Faq } from "@/components/faq";
import { Footer } from "@/components/footer";
import { Games } from "@/components/games";
import { Hero } from "@/components/hero";
import { FeaturedGames } from "@/components/hero-carousel";
import { PlaySection } from "@/components/play/play-section";
import { Navbar } from "@/components/navbar";
import { TelegramBonus } from "@/components/telegram-bonus";
import { WhatsAppFab } from "@/components/whatsapp-fab";
import { WelcomePackage } from "@/components/welcome-package";
import { BlogTeaser } from "@/components/blog-teaser";
import { faqs, links, SITE_URL } from "@/lib/content";

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#org`,
      name: "Secure 97",
      url: SITE_URL,
      logo: `${SITE_URL}/brand/secure97-logo.webp`,
      sameAs: [links.telegram, links.instagram, links.whatsapp],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: "Secure 97",
      publisher: { "@id": `${SITE_URL}/#org` },
    },
    {
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ],
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Navbar />
      <main>
        <Hero />
        <WelcomePackage />
        <div aria-hidden className="section-divider mx-auto max-w-5xl" />
        <FeaturedGames />
        <Games />
        <PlaySection />
        <TelegramBonus />
        <Community />
        <div aria-hidden className="section-divider mx-auto max-w-5xl" />
        <BlogTeaser />
        <Faq />
      </main>
      <Footer />
      <WhatsAppFab />
    </>
  );
}
