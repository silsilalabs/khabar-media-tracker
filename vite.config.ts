import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development, Vite serves the web app and forwards /api to the Khabar
// server (npm run dev:server). In production the server serves dist/ itself.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": `http://localhost:${process.env.PORT ?? "3000"}`,
    },
  },
});
