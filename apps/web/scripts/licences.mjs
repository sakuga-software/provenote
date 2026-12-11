// Writes the licences of the production dependencies into licences.html.
// Run `pnpm --filter @provenote/web licences` after a change to the dependencies.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const page = fileURLToPath(new URL("../licences.html", import.meta.url));
const START = "<!-- licences:start -->";
const END = "<!-- licences:end -->";

const escape = (text) =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const byLicence = JSON.parse(
  execFileSync("pnpm", ["--filter", "@provenote/web", "licenses", "list", "--prod", "--json"], { encoding: "utf8" }),
);

function copyrightHolder(dir) {
  const file = readdirSync(dir).find((name) => /^licen[cs]e/i.test(name));
  const line = file && readFileSync(join(dir, file), "utf8").match(/^\s*Copyright\s+(?:\(c\)|©)?\s*(?:[\d\s,-]+)?(.+)$/im);
  return line ? line[1].trim() : "";
}

const packages = Object.values(byLicence)
  .flat()
  .filter((pkg) => !pkg.name.startsWith("@provenote/"))
  .flatMap((pkg) => pkg.versions.map((version, i) => ({ ...pkg, version, author: pkg.author ?? copyrightHolder(pkg.paths[i]) })))
  .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

const rows = packages.map((pkg) => {
  const url = `https://www.npmjs.com/package/${pkg.name}/v/${pkg.version}`;
  return `            <tr><td><a href="${escape(url)}">${escape(pkg.name)}</a></td><td>${escape(pkg.version)}</td><td>${escape(pkg.license)}</td><td>${escape(pkg.author)}</td></tr>`;
});

const table = `${START}
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th scope="col">Paquet</th><th scope="col">Version</th><th scope="col">Licence</th><th scope="col">Auteur</th></tr>
          </thead>
          <tbody>
${rows.join("\n")}
          </tbody>
        </table>
      </div>
      ${END}`;

const html = readFileSync(page, "utf8");
const from = html.indexOf(START);
const to = html.indexOf(END);
if (from < 0 || to < 0) throw new Error(`${page} must contain ${START} and ${END}`);
writeFileSync(page, html.slice(0, from) + table + html.slice(to + END.length));
console.log(`${packages.length} packages written to licences.html`);
