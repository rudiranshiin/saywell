import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { routeApiRequest } from "./server/handlers";

function localApiMiddleware(): Plugin {
  return {
    name: "saywell-local-api",
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), "");
      for (const [key, value] of Object.entries(env)) {
        if (!(key in process.env)) {
          process.env[key] = value;
        }
      }
      server.middlewares.use((req, res, next) => {
        if (!req.url || !req.url.startsWith("/api/")) {
          next();
          return;
        }
        routeApiRequest(req, res).catch((error) => {
          console.error("[saywell-local-api]", error);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.setHeader("Cache-Control", "no-store");
            res.end(JSON.stringify({ error: "Internal server error" }));
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiMiddleware()],
  server: {
    host: "127.0.0.1",
    port: 7001,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port: 7001,
    strictPort: true,
  },
});
