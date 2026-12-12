import { useEffect, useState } from "react";
import Home from "./screens/Home";
import FileClaim from "./screens/FileClaim";
import TrackClaim from "./screens/TrackClaim";

function useHash() {
  const [hash, setHash] = useState(window.location.hash || "#/");
  useEffect(() => {
    const onChange = () => setHash(window.location.hash || "#/");
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return hash;
}

export default function App() {
  const hash = useHash();
  const route = hash.replace(/^#/, "") || "/";

  let screen;
  if (route.startsWith("/file")) {
    screen = <FileClaim key="file" />;
  } else if (route.startsWith("/track")) {
    const id = decodeURIComponent(route.split("/")[2] || "");
    screen = <TrackClaim key={route} initialId={id} />;
  } else {
    screen = <Home />;
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <a className="brand brand-link" href="#/">
          ClaimDesk
        </a>
      </header>
      <main className="app-main">{screen}</main>
      <footer className="app-footer">
        We're here to help. Your claim is handled by real people who care — every update shows up right here.
      </footer>
    </div>
  );
}
