#!/usr/bin/env node
// Builds the release-notes part of the blog from the launcher's CHANGELOG.md:
//   - blog-v<version>.html, one page per stable release
//   - the release list in blog.html (between the blog:releases markers)
//   - blog.xml, an Atom feed of the releases
//   - the release pages in sitemap.xml (between the blog:sitemap markers)
//
// Usage: node scripts/build-blog.mjs [--changelog <path or https URL>] [--check]
// Default changelog: the launcher repository's main branch on GitHub.
// --check exits with status 1 when the generated files are out of date, without writing.
// No dependencies; needs Node 18 or newer (for fetch).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "https://fishbattery.app";
const DEFAULT_CHANGELOG =
  "https://raw.githubusercontent.com/fishbatteryapp/FishbatteryLauncher/main/CHANGELOG.md";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGE_PREFIX = "blog-v";
const INDEX_LIMIT = 3; // highlights shown per release on blog.html
const INDEX_FULL = 3; // newest releases shown with highlights; older ones get a one-line summary

// ---------- changelog parsing ----------

// "## v0.7.0 - 2026-03-28" (an en or em dash is accepted too)
const RELEASE_RE = /^##\s+v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\s*[-–—]\s*(\d{4}-\d{2}-\d{2})\s*$/;

export function parseChangelog(markdown) {
  const releases = [];
  let release = null;
  let section = null;
  for (const raw of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.replace(/\s+$/, "");
    const head = line.match(RELEASE_RE);
    if (head) {
      release = { version: head[1], date: head[2], sections: [] };
      releases.push(release);
      section = null;
      continue;
    }
    if (!release) continue;
    if (/^##\s/.test(line)) {
      // A level-2 heading that isn't a dated release (e.g. "Unreleased") ends the current release.
      release = null;
      continue;
    }
    const sub = line.match(/^###\s+(.+)$/);
    if (sub) {
      section = { title: sub[1].trim(), items: [] };
      release.sections.push(section);
      continue;
    }
    const bullet = line.match(/^(\s*)[-*]\s+(.*)$/);
    if (bullet) {
      if (!section) {
        section = { title: "Notes", items: [] };
        release.sections.push(section);
      }
      const nested = bullet[1].length >= 2 && section.items.length > 0;
      if (nested) section.items[section.items.length - 1].children.push(bullet[2]);
      else section.items.push({ text: bullet[2], children: [] });
      continue;
    }
    if (line.trim() && section && section.items.length) {
      // Continuation line of the previous bullet.
      const last = section.items[section.items.length - 1];
      if (last.children.length) last.children[last.children.length - 1] += " " + line.trim();
      else last.text += " " + line.trim();
    }
  }
  return releases;
}

export const isStable = (version) => !version.includes("-");

// ---------- HTML helpers ----------

const escapeHtml = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Inline markdown: `code`, **bold**, [text](https://...). Everything else is escaped.
export function inline(md) {
  const parts = String(md).split(/(`[^`]*`)/);
  return parts
    .map((part) => {
      if (part.length > 1 && part.startsWith("`") && part.endsWith("`")) {
        return `<code>${escapeHtml(part.slice(1, -1))}</code>`;
      }
      return escapeHtml(part)
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
    })
    .join("");
}

// Plain text (for meta descriptions and the feed summary).
const plain = (md) =>
  String(md)
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

const pageName = (version) => `${PAGE_PREFIX}${version.replace(/\./g, "-")}.html`;
// Public URL of a page. Cloudflare Pages serves /page.html at /page (it redirects the .html form),
// so canonical, sitemap and feed URLs leave the extension off.
const pageUrl = (file) => `${SITE}/${file.replace(/\.html$/, "")}`;

function formatDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${months[m - 1]} ${d}, ${y}`;
}

function summary(release, max = 160) {
  const first = release.sections.find((s) => s.items.length)?.items[0]?.text ?? "";
  const text = plain(first).replace(/\s+/g, " ").trim();
  return text.length > max ? text.slice(0, max - 1).replace(/\s+\S*$/, "") + "…" : text;
}

function renderSections(release, indent) {
  const pad = " ".repeat(indent);
  const out = [];
  for (const section of release.sections) {
    if (!section.items.length) continue;
    out.push(`${pad}<h2>${inline(section.title)}</h2>`);
    out.push(`${pad}<ul>`);
    for (const item of section.items) {
      if (!item.children.length) {
        out.push(`${pad}  <li>${inline(item.text)}</li>`);
        continue;
      }
      out.push(`${pad}  <li>${inline(item.text)}`);
      out.push(`${pad}    <ul>`);
      for (const child of item.children) out.push(`${pad}      <li>${inline(child)}</li>`);
      out.push(`${pad}    </ul>`);
      out.push(`${pad}  </li>`);
    }
    out.push(`${pad}</ul>`);
  }
  return out.join("\n");
}

// ---------- page generation ----------

function setMeta(html, { title, description, url, type }) {
  const attr = escapeHtml;
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${attr(description)}`)
    .replace(/(<meta property="og:type" content=")[^"]*/, `$1${type}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${attr(title)}`)
    .replace(/(<meta name="twitter:title" content=")[^"]*/, `$1${attr(title)}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${attr(description)}`)
    .replace(/(<meta name="twitter:description" content=")[^"]*/, `$1${attr(description)}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${url}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${url}`);
}

function releasePage(template, release, newer, older) {
  const file = pageName(release.version);
  const url = pageUrl(file);
  const title = `Fishbattery Launcher v${release.version} release notes`;
  const description = `What's new in Fishbattery Launcher v${release.version} (${formatDate(release.date)}): ${summary(release, 120)}`;
  const headEnd = template.indexOf("<!-- Page header -->");
  const footStart = template.indexOf('<footer class="card legal-footer">');
  if (headEnd < 0 || footStart < 0) throw new Error("blog.html is missing the page header comment or the footer");

  const jsonLd = JSON.stringify(
    {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "BlogPosting",
          headline: title,
          datePublished: release.date,
          dateModified: release.date,
          url,
          mainEntityOfPage: url,
          description,
          image: `${SITE}/assets/og-image.jpg`,
          author: { "@type": "Organization", name: "Fishbattery", url: `${SITE}/` },
          publisher: {
            "@type": "Organization",
            name: "Fishbattery",
            url: `${SITE}/`,
            logo: { "@type": "ImageObject", url: `${SITE}/assets/branding/Fishbattery_Logo_Full.png` },
          },
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
            { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE}/blog` },
            { "@type": "ListItem", position: 3, name: `v${release.version}`, item: url },
          ],
        },
      ],
    },
    null,
    2
  )
    .replace(/</g, "\\u003c")
    .split("\n")
    .map((l) => "      " + l)
    .join("\n");

  let top = setMeta(template.slice(0, headEnd), { title: `${title} - Fishbattery`, description, url, type: "article" });
  top = top.replace(
    "  </head>",
    `    <script type="application/ld+json">\n${jsonLd}\n    </script>\n  </head>`
  );

  const nav = [];
  if (newer) nav.push(`<a href="./${pageName(newer.version)}">&larr; v${escapeHtml(newer.version)}</a>`);
  nav.push(`<a href="./blog.html">All release notes</a>`);
  if (older) nav.push(`<a href="./${pageName(older.version)}">v${escapeHtml(older.version)} &rarr;</a>`);

  return (
    top +
    `<!-- Page header -->
      <!-- Generated by scripts/build-blog.mjs from the launcher's CHANGELOG.md; edits here are overwritten. -->
      <header class="card">
        <p class="kicker"><a href="./blog.html">Blog</a> &middot; Release notes</p>
        <h1>Fishbattery Launcher v${escapeHtml(release.version)}</h1>
        <p class="lead"><time datetime="${release.date}">${formatDate(release.date)}</time></p>
      </header>

      <section class="card legal-content">
        <article>
${renderSections(release, 10)}

          <p>
            Get it from the <a href="./download.html">Download</a> page, or let the launcher update itself.
            Questions or problems? See <a href="./help.html">Help &amp; FAQ</a> or ask in Discord.
          </p>
          <nav class="blog-release-nav" aria-label="Other releases">
            ${nav.join("\n            ")}
          </nav>
        </article>
      </section>

      ` +
    template.slice(footStart)
  );
}

function releaseList(releases) {
  const pad = "        ";
  if (!releases.length) return `${pad}<p>No releases yet.</p>`;
  const out = [`${pad}<ol class="blog-release-list">`];
  releases.forEach((r, index) => {
    const highlights = r.sections
      .flatMap((s) => s.items.map((i) => i.text))
      .slice(0, index < INDEX_FULL ? INDEX_LIMIT : 0);
    out.push(`${pad}  <li class="blog-release">`);
    out.push(
      `${pad}    <h3><a href="./${pageName(r.version)}">v${escapeHtml(r.version)}</a> <time datetime="${r.date}">${formatDate(r.date)}</time></h3>`
    );
    if (highlights.length) {
      out.push(`${pad}    <ul>`);
      for (const h of highlights) out.push(`${pad}      <li>${inline(h)}</li>`);
      out.push(`${pad}    </ul>`);
      out.push(`${pad}    <p><a href="./${pageName(r.version)}">Read the v${escapeHtml(r.version)} release notes</a></p>`);
    } else {
      out.push(`${pad}    <p>${escapeHtml(summary(r, 110))}</p>`);
    }
    out.push(`${pad}  </li>`);
  });
  out.push(`${pad}</ol>`);
  return out.join("\n");
}

function atomFeed(releases) {
  const x = escapeHtml;
  const updated = releases.length ? `${releases[0].date}T00:00:00Z` : "2026-01-01T00:00:00Z";
  const entries = releases.map((r) => {
    const url = pageUrl(pageName(r.version));
    const content = renderSections(r, 0).replace(/\n/g, "");
    return `  <entry>
    <title>Fishbattery Launcher v${x(r.version)}</title>
    <id>${url}</id>
    <link rel="alternate" type="text/html" href="${url}"/>
    <updated>${r.date}T00:00:00Z</updated>
    <summary>${x(summary(r, 240))}</summary>
    <content type="html">${x(content)}</content>
  </entry>`;
  });
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Fishbattery Launcher release notes</title>
  <id>${pageUrl("blog.html")}</id>
  <link rel="alternate" type="text/html" href="${pageUrl("blog.html")}"/>
  <link rel="self" type="application/atom+xml" href="${SITE}/blog.xml"/>
  <updated>${updated}</updated>
  <author><name>Fishbattery</name></author>
${entries.join("\n")}
</feed>
`;
}

function sitemapEntries(releases) {
  return releases
    .map(
      (r) => `  <url>
    <loc>${pageUrl(pageName(r.version))}</loc>
    <lastmod>${r.date}</lastmod>
  </url>`
    )
    .join("\n");
}

function replaceBetween(text, startMarker, endMarker, content, file) {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker);
  if (start < 0 || end < 0 || end < start) throw new Error(`${file}: markers ${startMarker} / ${endMarker} not found`);
  const lineEnd = text.indexOf("\n", start) + 1;
  const endLineStart = text.lastIndexOf("\n", end) + 1;
  return text.slice(0, lineEnd) + (content ? content + "\n" : "") + text.slice(endLineStart);
}

// ---------- main ----------

async function readChangelog(source) {
  if (/^https:\/\//.test(source)) {
    const res = await fetch(source);
    if (!res.ok) throw new Error(`fetching ${source}: HTTP ${res.status}`);
    return res.text();
  }
  return fs.readFileSync(source, "utf8");
}

export async function build({ changelog = DEFAULT_CHANGELOG, check = false, root = ROOT } = {}) {
  const releases = parseChangelog(await readChangelog(changelog))
    .filter((r) => isStable(r.version))
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
  if (!releases.length) throw new Error("no releases found in the changelog");

  const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
  let blog = read("blog.html");
  blog = replaceBetween(blog, "<!-- blog:releases:start", "<!-- blog:releases:end -->", releaseList(releases), "blog.html");

  let sitemap = read("sitemap.xml");
  sitemap = replaceBetween(sitemap, "<!-- blog:sitemap:start -->", "<!-- blog:sitemap:end -->", sitemapEntries(releases), "sitemap.xml");
  // blog.html's lastmod moves forward to the newest release; it never goes back.
  sitemap = sitemap.replace(
    /(<loc>https:\/\/fishbattery\.app\/blog<\/loc>\s*<lastmod>)([^<]*)/,
    (_, prefix, current) => prefix + (releases[0].date > current ? releases[0].date : current)
  );

  const files = new Map([
    ["blog.html", blog],
    ["sitemap.xml", sitemap],
    ["blog.xml", atomFeed(releases)],
  ]);
  releases.forEach((r, i) => files.set(pageName(r.version), releasePage(blog, r, releases[i - 1], releases[i + 1])));

  // Pages for releases that are no longer in the changelog are removed.
  const stale = fs
    .readdirSync(root)
    .filter((f) => f.startsWith(PAGE_PREFIX) && f.endsWith(".html") && !files.has(f));

  const changed = [...files].filter(([f, c]) => {
    const p = path.join(root, f);
    return !fs.existsSync(p) || fs.readFileSync(p, "utf8") !== c;
  });

  if (check) return { releases, changed: changed.map(([f]) => f), stale };
  for (const [f, c] of changed) fs.writeFileSync(path.join(root, f), c);
  for (const f of stale) fs.unlinkSync(path.join(root, f));
  return { releases, changed: changed.map(([f]) => f), stale };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--changelog");
  const opts = { check: args.includes("--check") };
  if (i >= 0) opts.changelog = args[i + 1];
  build(opts)
    .then(({ releases, changed, stale }) => {
      const verb = opts.check ? "out of date" : "updated";
      console.log(`${releases.length} releases; ${verb}: ${changed.join(", ") || "none"}${stale.length ? `; removed: ${stale.join(", ")}` : ""}`);
      if (opts.check && (changed.length || stale.length)) process.exit(1);
    })
    .catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
}
