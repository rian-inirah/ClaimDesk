import { useEffect, useState } from "react";
import Home from "./screens/Home";
import FileClaim from "./screens/FileClaim";
import TrackClaim from "./screens/TrackClaim";
import { PolicyProvider, useVerifiedPolicy } from "./components/PolicyContext";
import { ShieldIcon, XIcon } from "./components/Icons";

const TITLES = {
  home: "ClaimDesk — File & track car insurance claims",
  file: "File a claim — ClaimDesk",
  track: "Track a claim — ClaimDesk",
};

function useHash() {
  const [hash, setHash] = useState(window.location.hash || "#/");
  useEffect(() => {
    const onChange = () => setHash(window.location.hash || "#/");
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return hash;
}

function routeInfo(route) {
  if (route.startsWith("/file")) return { name: "file", title: TITLES.file };
  if (route.startsWith("/track")) return { name: "track", title: TITLES.track };
  return { name: "home", title: TITLES.home };
}

function PolicyChip() {
  const { policy, clear } = useVerifiedPolicy();
  if (!policy) return null;
  return (
    <span className="policy-chip" title="Verified policy">
      <ShieldIcon size={14} className="policy-chip-icon" />
      <span className="policy-chip-text">
        <span className="policy-chip-name">{policy.holder_first_name}</span>
        <span className="policy-chip-sep" aria-hidden="true">·</span>
        <span className="mono">{policy.reg_no}</span>
        <span className="policy-chip-vehicle">{policy.make_model}</span>
      </span>
      <button
        type="button"
        className="policy-chip-dismiss"
        aria-label="Hide verified policy from header"
        onClick={clear}
      >
        <XIcon size={12} />
      </button>
    </span>
  );
}

function Header({ active }) {
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <a className="brand brand-link" href="#/" aria-label="ClaimDesk home">
          <span className="brand-mark" aria-hidden="true">
            <ShieldIcon size={20} />
          </span>
          <span className="brand-word">ClaimDesk</span>
        </a>
        <nav className="app-nav" aria-label="Main">
          <a
            href="#/file"
            className={`app-nav-link${active === "file" ? " is-active" : ""}`}
            aria-current={active === "file" ? "page" : undefined}
          >
            File a claim
          </a>
          <a
            href="#/track"
            className={`app-nav-link${active === "track" ? " is-active" : ""}`}
            aria-current={active === "track" ? "page" : undefined}
          >
            Track a claim
          </a>
        </nav>
      </div>
      <PolicyChip />
    </header>
  );
}

export default function App() {
  const hash = useHash();
  const route = hash.replace(/^#/, "") || "/";
  const { name, title } = routeInfo(route);

  useEffect(() => {
    document.title = title;
  }, [title]);

  let screen;
  if (name === "file") {
    screen = <FileClaim key="file" />;
  } else if (name === "track") {
    const id = decodeURIComponent(route.split("/")[2] || "");
    screen = <TrackClaim key={route} initialId={id} />;
  } else {
    screen = <Home />;
  }

  return (
    <PolicyProvider>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <div className="app-shell">
        <Header active={name} />
        <main className="app-main" id="main-content">
          {screen}
        </main>
        <footer className="app-footer">
          <p className="footer-line">
            We're here to help — your claim is handled by real people who care.
          </p>
          <p className="footer-line footer-dim">
            Track anytime with your claim ID (it looks like <span className="mono">CL-0101</span>) — we keep every
            update in one place.
          </p>
        </footer>
      </div>
    </PolicyProvider>
  );
}
