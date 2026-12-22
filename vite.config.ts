import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { silsilaLocales } from "@silsilalabs/ui/vite-plugin";

// In development, Vite serves the web app and forwards /api to the Khabar
// server (npm run dev:server). In production the server serves dist/ itself.
export default defineConfig(({ mode }) => {
  // Read only PORT from .env so the proxy follows the server. Nothing else
  // from the server's settings goes near the client bundle.
  const port =
    process.env.PORT ?? loadEnv(mode, process.cwd(), "").PORT ?? "3000";
  return {
    plugins: [silsilaLocales(), react()],
    server: {
      proxy: {
        "/api": `http://localhost:${port}`,
      },
    },
  };
});
