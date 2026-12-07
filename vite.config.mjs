import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import react from "@vitejs/plugin-react"
import netlify from "@netlify/vite-plugin"
import { defineConfig } from "vite"

// The dev server's function workers inherit this. Deployed functions do not load this file.
process.env.PITCHMOON_LOCAL_BLOBS = "1"

const GTM_ID_PATTERN = /^GTM-[A-Z0-9]+$/i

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

function gtmSnippets(gtmId) {
  const headSnippet = `<!-- Google Tag Manager -->
<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${gtmId}');</script>
<!-- End Google Tag Manager -->`
  const bodySnippet = `<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${gtmId}"
height="0" width="0" style="display:none;visibility:hidden" title="Google Tag Manager"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->`
  return { headSnippet, bodySnippet }
}

function injectGtm(html, gtmId) {
  const { headSnippet, bodySnippet } = gtmSnippets(gtmId)
  let next = html
  if (next.includes("</head>")) {
    next = next.replace("</head>", `${headSnippet}\n  </head>`)
  }
  if (/<body([^>]*)>/.test(next)) {
    next = next.replace(/<body([^>]*)>/, `<body$1>\n    ${bodySnippet}`)
  }
  return next
}

function googleTagManager() {
  const raw = process.env.GTM_ID?.trim() ?? ""
  const gtmId = GTM_ID_PATTERN.test(raw) ? raw.toUpperCase() : ""
  return {
    name: "google-tag-manager",
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        if (!gtmId) return html
        // Pitch Moon shells only. Leave starter templates alone.
        const file = ctx.filename?.replace(/\\/g, "/") ?? ""
        const isShell =
          file.endsWith("/index.html") ||
          file.endsWith("/overlay.html") ||
          file.endsWith("/unwrap.html") ||
          file.endsWith("/404.html")
        if (!isShell) return html
        return injectGtm(html, gtmId)
      },
    },
    // public/404.html is copied as-is; patch the built copy after emit.
    writeBundle(options) {
      if (!gtmId) return
      const outDir = options.dir ?? "dist"
      const path = join(outDir, "404.html")
      try {
        const html = readFileSync(path, "utf8")
        if (html.includes("googletagmanager.com")) return
        writeFileSync(path, injectGtm(html, gtmId))
      } catch {
        // Missing 404 is fine for unit-test builds that skip public assets.
      }
    },
  }
}

export default defineConfig({
  plugins: [
    // Rewrite gift links before the platform redirect, so Vite serves unwrap.html instead of a built file.
    giftRoutes(),
    googleTagManager(),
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
