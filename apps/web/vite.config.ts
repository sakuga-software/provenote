import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { FAQ, HERO } from "./src/content";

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

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Writes the heading and the questions of the home page into index.html. React replaces them when it starts. */
function staticContent(): Plugin {
  const faq = FAQ.map(({ q, a }) => `<h3>${escape(q)}</h3><p>${escape(a)}</p>`).join("");
  const markup = `<main><h1>${escape(HERO.title)}</h1><p>${escape(HERO.lead)}</p><h2>Questions</h2>${faq}</main>`;
  return {
    name: "provenote-static-content",
    transformIndexHtml: (html) => html.replace('<div id="root"></div>', `<div id="root">${markup}</div>`),
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), contentSecurityPolicy(), staticContent()],
  build: {
    rollupOptions: {
      input: Object.fromEntries(["index", ...LEGAL_PAGES].map((page) => [page, fileURLToPath(new URL(`${page}.html`, import.meta.url))])),
    },
  },
  worker: { format: "es" },
});
