import { CarIcon, SearchIcon, ShieldIcon, DocIcon, WrenchIcon, CheckCircleIcon, ArrowRightIcon } from "../components/Icons";

function HeroArt() {
  return (
    <svg viewBox="0 0 220 150" className="hero-art" role="img" aria-label="A car under the protection of a shield">
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {/* shield */}
        <path d="M148 18c14 8 30 10 30 10v22c0 26-13 44-30 56-17-12-30-30-30-56V28s16-2 30-10Z" />
        <path d="m137 54 8 8 15-16" />
        {/* car */}
        <path d="M18 112l7-20c2-6 7-10 13-10h40c6 0 11 3 14 8l9 14" />
        <path d="M14 112h92v10a3 3 0 0 1-3 3H95m-81 0h-1a3 3 0 0 1-3-3v-10h4" />
        <path d="M38 82v30m14-30h20l6 22" />
      </g>
      <circle cx="45" cy="125" r="8" className="hero-art-wheel" />
      <circle cx="88" cy="125" r="8" className="hero-art-wheel" />
    </svg>
  );
}

export default function Home() {
  return (
    <div>
      <section className="hero">
        <div className="hero-copy">
          <h1>We're sorry this happened. Let's make it right.</h1>
          <p>
            File a car insurance claim in a few minutes — we'll tell you exactly what we need and keep you updated at
            every step.
          </p>
          <div className="hero-actions">
            <a className="btn btn-primary" href="#/file">
              File a claim <ArrowRightIcon size={16} />
            </a>
            <a className="btn btn-secondary" href="#/track">
              Track a claim
            </a>
          </div>
        </div>
        <HeroArt />
      </section>

      <div className="home-cards">
        <a className="home-card" href="#/file">
          <span className="home-card-icon home-card-icon-accent" aria-hidden="true">
            <CarIcon size={20} />
          </span>
          <div>
            <div className="home-card-title">File a claim</div>
            <p>Tell us what happened. We'll check your cover and guide you through each step.</p>
          </div>
          <ArrowRightIcon size={16} className="home-card-arrow" />
        </a>
        <a className="home-card" href="#/track">
          <span className="home-card-icon home-card-icon-neutral" aria-hidden="true">
            <SearchIcon size={20} />
          </span>
          <div>
            <div className="home-card-title">Track a claim</div>
            <p>See where your claim stands and anything we need from you — no phone calls.</p>
          </div>
          <ArrowRightIcon size={16} className="home-card-arrow" />
        </a>
      </div>

      <section className="how-strip" aria-labelledby="how-title">
        <h2 className="how-title" id="how-title">How it works</h2>
        <ol className="how-steps">
          <li>
            <span className="how-icon" aria-hidden="true"><DocIcon size={18} /></span>
            <div>
              <span className="how-step-name">File</span>
              <span className="how-step-sub">A few short steps, guided throughout.</span>
            </div>
          </li>
          <li>
            <span className="how-icon" aria-hidden="true"><WrenchIcon size={18} /></span>
            <div>
              <span className="how-step-name">We review</span>
              <span className="how-step-sub">Real people check your claim, fast.</span>
            </div>
          </li>
          <li>
            <span className="how-icon" aria-hidden="true"><CheckCircleIcon size={18} /></span>
            <div>
              <span className="how-step-name">Settled</span>
              <span className="how-step-sub">Payment or repair approval, done.</span>
            </div>
          </li>
        </ol>
        <p className="how-reassure">
          <ShieldIcon size={14} /> Every update appears on your claim page — you'll never have to chase us.
        </p>
      </section>
    </div>
  );
}
