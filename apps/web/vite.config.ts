import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** `connect-src 'none'` makes the promise "nothing leaves this computer" a rule that the browser enforces. */
const CSP =
  "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'none'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'";

function contentSecurityPolicy(): Plugin {
  return {
    name: "provenote-csp",
    apply: "build",
    transformIndexHtml: (html) => html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
  };
}

const LEGAL_PAGES = ["mentions-legales", "confidentialite", "conditions", "licences"];

export default defineConfig({
  plugins: [react(), contentSecurityPolicy()],
  build: {
    rollupOptions: {
      input: Object.fromEntries(["index", ...LEGAL_PAGES].map((page) => [page, fileURLToPath(new URL(`${page}.html`, import.meta.url))])),
    },
  },
  worker: { format: "es" },
});
