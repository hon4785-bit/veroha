import Image from "next/image";
import { apiBase } from "@/lib/catalog";
import { CartLink } from "./cart-context";

const navigation = [
  { href: "#story", label: "Our story" },
  { href: "#craft", label: "The craft" },
  { href: "#collection", label: "Collection" },
];

function NavigationLinks() {
  return (
    <>
      {navigation.map((item) => (
        <a key={item.href} href={item.href}>
          {item.label}
        </a>
      ))}
      <CartLink />
    </>
  );
}

function Arrow() {
  return <span aria-hidden="true">↗</span>;
}

export default function Home() {
  const catalogConfigured = apiBase(process.env.NEXT_PUBLIC_API_BASE_URL) !== null;
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <a className="brand-name" href="#top" aria-label="VEROHA, back to top">
          <Image
            src="/brand/veroha-logo.png"
            alt="VEROHA"
            width={52}
            height={52}
            className="brand-mark"
            priority
          />
        </a>
        <nav className="desktop-nav" aria-label="Main navigation">
          <NavigationLinks />
        </nav>
        <a className="header-link" href="#collection">Discover <Arrow /></a>
        <details className="mobile-nav">
          <summary><span>Menu</span><span className="menu-icon" aria-hidden="true" /></summary>
          <nav aria-label="Mobile navigation">
            <NavigationLinks />
          </nav>
        </details>
      </header>

      <main id="main">
        <section className="hero" id="top" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-line" /> Indian heritage. French elegance.</p>
            <h1 id="hero-title">The Origin,<br /><em>Illuminated.</em></h1>
            <p className="hero-description">
              A meeting of heritage and modern perfumery. An expression of
              India, made with a vision of its own.
            </p>
            <a className="text-link" href="#collection">Discover the VEROHA collection <Arrow /></a>
            <a className="text-link" href="#story">Discover our story <Arrow /></a>
            <div className="hero-index" aria-hidden="true"><span>01 / 03</span><span>SCROLL TO EXPLORE ↓</span></div>
          </div>
          <div className="hero-art artwork" aria-hidden="true">
            <div className="art-glow" />
            <div className="art-orbit orbit-one" />
            <div className="art-orbit orbit-two" />
            <div className="art-vessel"><div className="vessel-neck" /><div className="vessel-body"><span /></div></div>
            <div className="art-ground" />
            <span className="art-caption">ORIGIN &nbsp; / &nbsp; EXPRESSION</span>
          </div>
          <div className="hero-bottom"><span>ROOTED IN KANNAUJ</span><span>REFINED IN FRANCE</span></div>
        </section>

        <section className="intro section-wrap" id="story" aria-labelledby="story-title">
          <div className="section-marker"><span>01</span><span>THE VEROHA STORY</span></div>
          <div className="intro-content">
            <p className="eyebrow dark-eyebrow">A vision of our own</p>
            <h2 id="story-title">An origin worth<br /><em>illuminating.</em></h2>
            <div className="intro-columns">
              <p className="intro-lead">We are not here to borrow the world&apos;s identity. We are here to create our own.</p>
              <div>
                <p>Our story begins in India, with a belief in original creation. It is shaped by Kannauj&apos;s living perfumery heritage and a journey to Grasse to learn from French perfumery.</p>
                <p>VEROHA brings these worlds into conversation: the depth of origin, and the art of refinement.</p>
                <a className="text-link dark-link" href="#craft">Explore the craft <Arrow /></a>
              </div>
            </div>
          </div>
        </section>

        <section className="craft" id="craft" aria-labelledby="craft-title">
          <div className="craft-art" aria-hidden="true">
            <div className="craft-frame"><div className="craft-sun" /><div className="craft-horizon" /></div>
            <span className="vertical-note">HERITAGE / REFINEMENT</span>
            <span className="craft-art-caption">TWO WORLDS. ONE VISION.</span>
          </div>
          <div className="craft-copy">
            <div className="section-marker light-marker"><span>02</span><span>THE ART OF MAKING</span></div>
            <p className="eyebrow">Origin meets expression</p>
            <h2 id="craft-title">Rooted in Kannauj.<br /><em>Refined in France.</em></h2>
            <p>From India to Grasse, our journey is one of learning, exchange and a shared devotion to perfumery. With a perfumer from Grasse bringing 35 years of experience, we pursue a distinctly Indian expression of fragrance.</p>
            <div className="craft-principles">
              <div><span>01</span><p>Heritage as a beginning</p></div>
              <div><span>02</span><p>Craft as a way forward</p></div>
              <div><span>03</span><p>Originality as our purpose</p></div>
            </div>
          </div>
        </section>

        <section className="fragrance section-wrap" id="collection" aria-labelledby="fragrance-title">
          <div className="section-marker"><span>03</span><span>AN INTRODUCTION</span></div>
          <div className="fragrance-grid">
            <div className="fragrance-copy">
              <p className="eyebrow dark-eyebrow">The VEROHA collection</p>
              <h2 id="fragrance-title">A new expression<br /><em>awaits.</em></h2>
              <p>Fragrance is a way to hold a memory, express an identity and begin a story. This is the world we are creating.</p>
              <p className="teaser-note">OUR FRAGRANCE STORY IS UNFOLDING</p>
              {catalogConfigured && <div><a className="text-link dark-link" href="/products">Browse products <Arrow /></a></div>}
              <a className="text-link dark-link" href="#philosophy">Discover our philosophy <Arrow /></a>
            </div>
            <div className="fragrance-art" aria-hidden="true">
              <div className="fragrance-ring" />
              <div className="fragrance-fold fold-one" />
              <div className="fragrance-fold fold-two" />
              <span>THE ORIGIN, ILLUMINATED.</span>
            </div>
          </div>
        </section>

        <section className="closing" id="philosophy" aria-labelledby="closing-title">
          <p className="eyebrow">The VEROHA philosophy</p>
          <h2 id="closing-title">Distill, <em>don&apos;t decorate.</em></h2>
          <p>Indian Heritage with French Elegance.</p>
          <a className="outline-link" href="#story">Return to our story <Arrow /></a>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-main">
          <div>
            <a className="footer-brand" href="#top" aria-label="VEROHA, back to top">
              <Image
                src="/brand/veroha-logo.png"
                alt="VEROHA"
                width={48}
                height={48}
                className="brand-mark footer-mark"
              />
            </a>
            <p>Rooted in Kannauj.<br />Refined in France.</p>
          </div>
          <nav aria-label="Footer navigation">
            <span>EXPLORE</span>
            <NavigationLinks />
          </nav>
          <p className="footer-thought">The Origin,<br /><em>Illuminated.</em></p>
        </div>
        <div className="footer-bottom"><span>© {new Date().getFullYear()} VEROHA</span><span>INDIAN HERITAGE WITH FRENCH ELEGANCE</span><a href="#top">BACK TO TOP ↑</a></div>
      </footer>
    </>
  );
}
