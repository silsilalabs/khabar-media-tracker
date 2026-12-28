import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@silsilalabs/ui/styles.css";
import {
  Alert,
  AppIcon,
  AppShell,
  Badge,
  ButtonLink,
  Heading,
  IconButton,
  Inline,
  Panel,
  PanelBody,
  PanelHeading,
  Stack,
  Text,
  ThemeProvider,
} from "@silsilalabs/ui";
import type { SidebarGroup } from "@silsilalabs/ui";
import {
  Activity,
  CircleUser,
  LayoutDashboard,
  LogIn,
  Moon,
  Sun,
} from "lucide-react";
import { AccountPanel, SignInPanel } from "./account";
import { fetchPublicConfig, fetchSession } from "./api";
import type { PublicConfig, SessionUser } from "./api";
import { product } from "./product";
import { oppositeTheme, routeFrom, themeFrom } from "./settings";
import type { Route } from "./settings";
import "./styles.css";

function readSavedTheme(): string | null {
  try {
    return localStorage.getItem(product.themeStorageKey);
  } catch {
    return null;
  }
}

const MAIN_ID = "page-content";

const titles: Record<Route, string> = {
  status: "Status",
  dashboard: "Dashboard",
  "sign-in": "Sign in",
};

const subtitles: Record<Route, string> = {
  status: "Ghar media server",
  dashboard: product.name,
  "sign-in": product.name,
};

function App() {
  const [route, setRoute] = useState(() => routeFrom(location.hash));
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const previousRoute = useRef(route);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  // Undefined until the server has said who is signed in.
  const [user, setUser] = useState<SessionUser | null | undefined>();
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
    fetchSession().then(setUser);
  }, []);
  const title = route === "sign-in" && user ? "Account" : titles[route];
  useEffect(() => {
    document.title = `${title} | ${product.name}`;
    if (previousRoute.current !== route) {
      document.getElementById(MAIN_ID)?.focus();
      previousRoute.current = route;
    }
  }, [route, title]);
  useEffect(() => {
    try {
      localStorage.setItem(product.themeStorageKey, theme);
    } catch {
      // The UI remains usable in browsers that disallow storage.
    }
  }, [theme]);

  const nextTheme = oppositeTheme(theme);
  const sidebarGroups: readonly SidebarGroup[] = [
    {
      id: "portal",
      label: "Ghar portal",
      items: [
        {
          id: "status",
          label: "Status",
          icon: Activity,
          href: "#/",
          active: route === "status",
        },
        {
          id: "dashboard",
          label: "Dashboard",
          icon: LayoutDashboard,
          href: "#/dashboard",
          active: route === "dashboard",
        },
        {
          id: "sign-in",
          label: user ? "Account" : "Sign in",
          icon: user ? CircleUser : LogIn,
          href: "#/sign-in",
          active: route === "sign-in",
        },
      ],
    },
  ];

  return (
    <ThemeProvider
      brand={product.brand}
      theme={theme}
      messages={{ app: product.name, appFull: product.fullName }}
    >
      <AppShell
        mainId={MAIN_ID}
        brand={
          <Inline gap="2" align="center">
            <AppIcon brand={product.brand} size="sm" decorative />
            <Heading level={2} size="section">
              {product.name}
            </Heading>
          </Inline>
        }
        sidebarGroups={sidebarGroups}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
        topBar={{
          title,
          subtitle: subtitles[route],
          actions: (
            <IconButton
              icon={nextTheme === "dark" ? Moon : Sun}
              label={`Use ${nextTheme} theme`}
              variant="secondary"
              size="sm"
              onClick={() => setTheme(nextTheme)}
            />
          ),
        }}
      >
        <Main
          route={route}
          config={config}
          user={user}
          onSignedIn={(signedIn) => {
            setUser(signedIn);
            location.hash = "#/dashboard";
          }}
          onSignedOut={() => setUser(null)}
        />
      </AppShell>
    </ThemeProvider>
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
    <Alert tone="info">
      {service} isn't connected yet. Set it in the server's <code>.env</code>.
    </Alert>
  );
}

function Main({
  route,
  config,
  user,
  onSignedIn,
  onSignedOut,
}: {
  route: Route;
  config: PublicConfig | null;
  user: SessionUser | null | undefined;
  onSignedIn: (user: SessionUser) => void;
  onSignedOut: () => void;
}) {
  const integrations = config?.integrations;

  if (route === "sign-in") {
    return (
      <div className="khabar-page khabar-page--narrow">
        <Stack gap="4">
          {config && (
            <NotConnected
              service="Jellyfin"
              connected={config.integrations.jellyfin}
            />
          )}
          {user && <AccountPanel user={user} onSignedOut={onSignedOut} />}
          {user === null && <SignInPanel onSignedIn={onSignedIn} />}
        </Stack>
      </div>
    );
  }

  if (route === "dashboard" && !user) {
    return (
      <div className="khabar-page khabar-page--narrow">
        {user === null && (
          <Panel aria-labelledby="dashboard-title">
            <PanelHeading
              title={<span id="dashboard-title">Your media</span>}
            />
            <PanelBody>
              <Stack gap="4">
                <Text tone="muted">
                  Sign in to see your requests, what was added recently, and
                  what to keep watching.
                </Text>
                <ButtonLink href="#/sign-in" variant="primary">
                  Sign in with Jellyfin
                </ButtonLink>
              </Stack>
            </PanelBody>
          </Panel>
        )}
      </div>
    );
  }

  if (route === "dashboard") {
    return (
      <div className="khabar-page">
        <Panel aria-labelledby="dashboard-title">
          <PanelHeading
            title={<span id="dashboard-title">Your media</span>}
            actions={<Badge tone="neutral">Coming soon</Badge>}
          />
          <PanelBody>
            <Stack gap="3">
              <Text tone="muted">
                Your requests, what was added recently, and what to keep
                watching.
              </Text>
              <NotConnected
                service="Jellyseerr"
                connected={integrations?.jellyseerr}
              />
            </Stack>
          </PanelBody>
        </Panel>
      </div>
    );
  }

  return (
    <div className="khabar-page">
      <Stack gap="4">
        <Text tone="muted" className="khabar-lead">
          {product.tagline}
        </Text>
        <Panel aria-labelledby="status-title">
          <PanelHeading
            title={<span id="status-title">Service status</span>}
            actions={
              <Badge tone={integrations?.uptimeKuma ? "success" : "neutral"}>
                {integrations?.uptimeKuma ? "Connected" : "Not configured"}
              </Badge>
            }
          />
          <PanelBody>
            <Stack gap="3">
              <Text tone="muted">
                Live up and down status from Uptime Kuma will show here.
              </Text>
              <NotConnected
                service="Uptime Kuma"
                connected={integrations?.uptimeKuma}
              />
            </Stack>
          </PanelBody>
        </Panel>
      </Stack>
    </div>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("App root is missing");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
