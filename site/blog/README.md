# Writing a post for the Zak blog

This folder holds the sources of the English blog at <https://hellozak.com/en/blog/>. It is not
deployed as is: `scripts/build-blog.mjs` turns every post into a page when the website is
deployed (`.github/workflows/pages.yml`). **This file is the contract**: a post that breaks one of
the rules below stops the build, and `npm test` fails on it too.

## One file = one post

```
site/blog/posts/YYYY-MM-DD-slug.md
```

- `YYYY-MM-DD` is the publication date. It must be the same as `date` in the front matter.
- `slug` is the post's address: the page is `https://hellozak.com/en/blog/<slug>/`. Lower-case
  ASCII letters and digits, words separated by single hyphens (`[a-z0-9]+(-[a-z0-9]+)*`), in
  English, 3 to 8 words, no stop words you don't need (`zak-vs-arc-vs-chrome`, not
  `a-comparison-of-zak-and-the-arc-and-chrome-browsers`). Two posts can't share a slug.
- **Never rename a published post's file**: its address would change and every link to it would
  break. To correct a post, edit it and set `updated`.

## Front matter

The file starts with a block between two `---` lines. One `key: value` per line; quote a value that
contains a colon or a `#` (`"…"`, with `\"` for a quote inside). Only these fields exist; any other
one stops the build.

```yaml
---
title: "Customize your browser by just asking: Zak and Claude Code or Codex"
description: "One sentence of 150 to 160 characters, shown under the title in search results and on social networks. It sums the post up and makes people want to read it."
date: 2026-12-02
updated: 2026-12-10
tags: [mcp, customization]
cover: /assets/blog/customize-your-browser-by-asking/cover.png
cover_alt: "Zak's settings, MCP section, with the Connect to Claude Code button"
draft: false
---
```

| Field | Required | Rule |
|---|---|---|
| `title` | yes | The page's H1 and `<title>` (followed by " — Zak blog"). 90 characters at most; aim for 60 or fewer. Sentence case. |
| `description` | yes | The meta description: **150 to 160 characters**, counted after unquoting. Plain text. |
| `date` | yes | `YYYY-MM-DD`, the publication date (UTC), the same as in the file name. |
| `updated` | no | `YYYY-MM-DD`, on or after `date`. Set it when you change a published post meaningfully. |
| `tags` | yes | 1 to 5 tags, `[a, b]` or one `- tag` per line. Lower-case letters, digits, single spaces or hyphens. Reuse existing tags before making new ones. |
| `cover` | no | A PNG or JPEG under `/assets/blog/` (see Images). Shown at the top of the post and used as the social image. Without it, the social image is `/brand/zak-social-en.png`. |
| `cover_alt` | with `cover` | What the cover shows, for people who can't see it. |
| `draft` | no | `true` keeps the post out of the site, the feed and the sitemap. Default `false`. |
| `translation_fr` | no | Leave it out. Only for a post that has a French version: its root-relative path (`/blog/…/`), which adds the hreflang links. |

**Scheduling:** a post dated after today (UTC) is left out until that day. The website is rebuilt
every morning (and on every push to `main`), so it goes online on its date without anyone acting.

## Body

Markdown, after the front matter. Supported:

- headings `##`, `###`, `####` (they get an id: `## Split view` → `#split-view`);
- paragraphs, `**bold**`, `*italic*`, `` `inline code` ``, links `[text](address)`;
- lists (`-` or `1.`, nested by indenting 2 spaces), blockquotes (`>`), tables (GitHub style,
  with a `| --- |` line under the header), horizontal rules (`---`);
- fenced code blocks (three backticks, with a language if you like: ` ```json `);
- images `![alt text](/assets/blog/…)`. An image alone in its paragraph becomes a figure; a title
  (`![alt](/assets/blog/x.png "Caption")`) becomes its caption.

Rules:

- **No H1 (`#`) in the body**: the title is the page's only H1. No heading deeper than `####`.
  Start with an introduction paragraph, then `##` sections.
- **No HTML**: it is shown as text, not interpreted. Footnotes, task lists, emoji shortcodes and
  reference-style links (`[text][1]`) are not supported either.
- **Internal links** are root-relative paths, never `https://hellozak.com/…` and never relative
  (`../`): the home page `/en/`, the mods gallery `/en/mods/`, the blog `/en/blog/`, another post
  `/en/blog/<slug>/` (with its trailing slash), a section `/en/#questions`. Each one must lead to a
  page that exists: a link to a draft, a future post or a typo stops the build. Link to the home
  page and to the mods gallery where it helps, and to related posts.
- **External links**: full `https://` addresses. Link to the source of a fact about another
  product when you can.
- **Facts about Zak** come from the repository: [`CLAUDE.md`](../../CLAUDE.md) (the specification,
  in French), [`README.md`](../../README.md), [`docs/customize/README.md`](../../docs/customize/README.md)
  and the site's own pages. Don't announce what isn't built, don't invent numbers (speed, memory,
  users), and keep comparisons with other browsers factual, hedged and fair. Zak is a preview:
  unsigned builds, and DRM streaming (Netflix…) not supported yet; say so where it matters.
- Length: 800 to 1,300 words is the usual range. The reading time is computed (220 words a
  minute).

## Images

- Files go in `site/assets/blog/<slug>/` and are written `/assets/blog/<slug>/name.ext` in the post.
- Formats: PNG, JPEG, WebP, GIF, AVIF or SVG in the body; **PNG or JPEG for `cover`** (social
  networks don't all read WebP). Cover: 1200 × 630 pixels.
- Keep them light: under 300 KB each, about 1600 pixels wide at most. Width and height are read
  from the file and written on the page (PNG, JPEG, GIF, WebP).
- Every image needs alt text describing what it shows. A missing file stops the build.

## Check before you commit

```bash
npm run blog:check                 # checks every post (drafts too), writes nothing
npm test                           # includes the blog's tests, which build the real posts
```

To see the pages, build the site into a folder and open it with any static server:

```bash
rm -rf /tmp/zak-site && mkdir /tmp/zak-site
rsync -a --exclude=/blog/ site/ /tmp/zak-site/
node scripts/build-blog.mjs /tmp/zak-site
python3 -m http.server 8080 -d /tmp/zak-site   # then http://localhost:8080/en/blog/
```

`BLOG_TODAY=2027-01-15 node scripts/build-blog.mjs /tmp/zak-site` previews a scheduled post.
