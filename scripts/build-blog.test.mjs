// Run with: npm test (node --test scripts/build-blog.test.mjs)
import test from "node:test";
import assert from "node:assert/strict";
import { parseChangelog, inline, isStable } from "./build-blog.mjs";

const sample = `# Changelog

## Unreleased
- not released yet

## v1.2.0 - 2026-05-01

### Added
- New \`thing\` with **bold** and [a link](https://example.com)
  continued on the next line
- Parent item
  - child one
  - child two

### Fixed
- A fix

## v1.2.0-beta.1 – 2026-04-20
- Beta note without a section
`;

test("parses dated releases, sections, nested and continued bullets", () => {
  const releases = parseChangelog(sample);
  assert.deepEqual(releases.map((r) => [r.version, r.date]), [
    ["1.2.0", "2026-05-01"],
    ["1.2.0-beta.1", "2026-04-20"],
  ]);
  const [added, fixed] = releases[0].sections;
  assert.equal(added.title, "Added");
  assert.equal(added.items[0].text, "New `thing` with **bold** and [a link](https://example.com) continued on the next line");
  assert.deepEqual(added.items[1].children, ["child one", "child two"]);
  assert.deepEqual(fixed.items.map((i) => i.text), ["A fix"]);
  assert.equal(releases[1].sections[0].title, "Notes");
});

test("skips undated sections such as Unreleased", () => {
  assert.ok(!parseChangelog(sample).some((r) => r.version === "Unreleased"));
});

test("prereleases are not stable", () => {
  assert.equal(isStable("1.2.0"), true);
  assert.equal(isStable("1.2.0-beta.1"), false);
});

test("inline markdown is escaped and only https links are linked", () => {
  assert.equal(inline("`<b>` & **x**"), "<code>&lt;b&gt;</code> &amp; <strong>x</strong>");
  assert.equal(inline("**`a`**"), "**<code>a</code>**");
  assert.equal(inline("[x](javascript:alert(1))"), "[x](javascript:alert(1))");
  assert.match(inline("[x](https://e.com/a)"), /<a href="https:\/\/e.com\/a" target="_blank" rel="noreferrer">x<\/a>/);
  assert.equal(inline('say "hi" <script>'), "say &quot;hi&quot; &lt;script&gt;");
});
