import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { shopApi } from "./server/shop-api";

/**
 * Mounts Meridian's server routes (server/shop-api.ts) on the Vite dev and
 * preview servers. They run in Node; the API key lives only there.
 * Only VITE_* env vars are exposed to the client, and the key is not one.
 */
function shopServer(): Plugin {
  return {
    name: "shop-a-server",
    configureServer(server) {
      server.middlewares.use(shopApi);
    },
    configurePreviewServer(server) {
      server.middlewares.use(shopApi);
    },
  };
}

export default defineConfig({
  plugins: [shopServer()],
  // One HTML entry per Meridian page (needed for `build` and `preview`).
  build: {
    rollupOptions: {
      input: Object.fromEntries(
        [
          "index",
          "marketplace",
          "academy",
          "scholars",
          "campus",
          "credit",
          "citizen",
        ].map((n) => [n, resolve(__dirname, `${n}.html`)]),
      ),
    },
  },
  server: { port: 3001, strictPort: true },
  preview: { port: 3001, strictPort: true },
});
