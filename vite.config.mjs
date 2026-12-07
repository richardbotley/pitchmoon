import react from "@vitejs/plugin-react"
import netlify from "@netlify/vite-plugin"
import { defineConfig } from "vite"

// The dev server's function workers inherit this. Deployed functions do not load this file.
process.env.PITCHMOON_LOCAL_BLOBS = "1"

function giftRoutes() {
  return {
    name: "gift-routes",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const path = req.url?.split("?")[0] ?? ""
        if (path === "/g" || path.startsWith("/g/")) {
          const query = req.url?.includes("?") ? req.url.slice(req.url.indexOf("?")) : ""
          req.url = `/unwrap.html${query}`
        }
        if (path === "/overlay") {
          const query = req.url?.includes("?") ? req.url.slice(req.url.indexOf("?")) : ""
          req.url = `/overlay.html${query}`
        }
        next()
      })
    },
  }
}

export default defineConfig({
  plugins: [
    // Rewrite gift links before the platform redirect, so Vite serves unwrap.html instead of a built file.
    giftRoutes(),
    react(),
    // This app uses Functions. The edge runtime is a separate Deno process, so leave it off in local dev.
    netlify({ edgeFunctions: { enabled: false } }),
  ],
  appType: "mpa",
  server: {
    port: 8888,
  },
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        overlay: "overlay.html",
        unwrap: "unwrap.html",
      },
    },
  },
})
