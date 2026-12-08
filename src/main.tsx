import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { fetchPublicConfig } from "./api";
import type { PublicConfig } from "./api";
import { product } from "./product";
import { oppositeTheme, routeFrom, themeFrom } from "./settings";
import type { Route } from "./settings";
import "./silsila-tokens.css";
import "./styles.css";

function readSavedTheme(): string | null {
  try {
    return localStorage.getItem(product.themeStorageKey);
  } catch {
    return null;
  }
}

const titles: Record<Route, string> = {
  status: "Status",
  dashboard: "Dashboard",
  "sign-in": "Sign in",
};

function App() {
  const [route, setRoute] = useState(() => routeFrom(location.hash));
  const previousRoute = useRef(route);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [theme, setTheme] = useState(() =>
    themeFrom(
      readSavedTheme(),
      matchMedia("(prefers-color-scheme: dark)").matches,
    ),
  );
  useEffect(() => {
    function navigate() {
      setRoute(routeFrom(location.hash));
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    fetchPublicConfig().then(setConfig);
  }, []);
  useEffect(() => {
    document.title = `${titles[route]} | ${product.name}`;
    if (previousRoute.current !== route) {
      document.getElementById("page-title")?.focus();
      previousRoute.current = route;
    }
  }, [route]);
  useEffect(() => {
    document.documentElement.dataset.brand = product.brand;
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(product.themeStorageKey, theme);
    } catch {
      // The UI remains usable in browsers that disallow storage.
    }
  }, [theme]);
  const nextTheme = oppositeTheme(theme);
  return (
    <>
      <header className="page-header wrap">
        <nav aria-label="Main navigation">
          <a href="#/" aria-current={route === "status" ? "page" : undefined}>
            {product.name}
          </a>
          <a
            href="#/dashboard"
            aria-current={route === "dashboard" ? "page" : undefined}
          >
            Dashboard
          </a>
          <a
            href="#/sign-in"
            aria-current={route === "sign-in" ? "page" : undefined}
          >
            Sign in
          </a>
        </nav>
        <button type="button" onClick={() => setTheme(nextTheme)}>
          Use {nextTheme} theme
        </button>
      </header>
      <Main route={route} config={config} />
    </>
  );
}

function NotConnected({
  service,
  connected,
}: {
  service: string;
  connected: boolean | undefined;
}) {
  if (connected) return null;
  return (
    <p className="note">
      {service} isn't connected yet. Set it in the server's <code>.env</code>.
    </p>
  );
}

function Main({
  route,
  config,
}: {
  route: Route;
  config: PublicConfig | null;
}) {
  const integrations = config?.integrations;
  if (route === "sign-in") {
    return (
      <main className="wrap content">
        <p className="eyebrow">{product.name}</p>
        <h1 id="page-title" tabIndex={-1}>
          Sign in
        </h1>
        <section className="panel" aria-labelledby="sign-in-title">
          <h2 id="sign-in-title">Coming soon</h2>
          <p>You'll sign in here with your Jellyfin username and password.</p>
          <NotConnected service="Jellyfin" connected={integrations?.jellyfin} />
        </section>
      </main>
    );
  }
  if (route === "dashboard") {
    return (
      <main className="wrap content">
        <p className="eyebrow">{product.name}</p>
        <h1 id="page-title" tabIndex={-1}>
          Dashboard
        </h1>
        <section className="panel" aria-labelledby="dashboard-title">
          <h2 id="dashboard-title">Coming soon</h2>
          <p>
            Your requests, what was added recently, and what to keep watching.
          </p>
          <NotConnected
            service="Jellyseerr"
            connected={integrations?.jellyseerr}
          />
        </section>
      </main>
    );
  }
  return (
    <main className="wrap content">
      <p className="eyebrow">Ghar media server</p>
      <h1 id="page-title" tabIndex={-1}>
        Status
      </h1>
      <p>{product.tagline}</p>
      <section className="panel" aria-labelledby="status-title">
        <h2 id="status-title">Service status</h2>
        <p>Live up and down status from Uptime Kuma will show here.</p>
        <NotConnected
          service="Uptime Kuma"
          connected={integrations?.uptimeKuma}
        />
      </section>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("App root is missing");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
