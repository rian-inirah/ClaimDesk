export default function Home() {
  return (
    <div>
      <div className="home-intro">
        <h1>We're sorry you're dealing with this.</h1>
        <p>We'll make it quick — most claims take just a few minutes to file.</p>
      </div>

      <div className="home-cards">
        <a className="home-card" href="#/file">
          <div className="home-card-title">File a claim</div>
          <p>Tell us what happened. We'll check your cover and guide you through each step.</p>
        </a>
        <a className="home-card" href="#/track">
          <div className="home-card-title">Track a claim</div>
          <p>See where your claim stands and anything we need from you.</p>
        </a>
      </div>
    </div>
  );
}
