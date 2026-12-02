// @ts-check
/**
 * The website's English blog, built from Markdown (site/blog/posts, contract in site/blog/README.md)
 * into the deployed folder: /en/blog/ (index), /en/blog/<slug>/ (one page per post),
 * /en/blog/feed.xml (RSS 2.0) and /sitemap.xml. Plain Node, no dependency.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseFrontMatter } from './frontmatter.mjs'
import { imageSize } from './image-size.mjs'
import { escapeHtml, htmlToText, markdownToHtml } from './markdown.mjs'

export const SITE_URL = 'https://hellozak.com'
export const BLOG_PATH = '/en/blog/'
export const FEED_PATH = '/en/blog/feed.xml'
const REPO = 'https://github.com/guillaumevergano/zak'
const RELEASES = `${REPO}/releases`
const DEFAULT_IMAGE = { path: '/brand/zak-social-en.png', width: 1200, height: 630, alt: 'Zak — Simple by nature. Free by character. The browser you customize with Claude or Codex.' }

/** The site's pages that are not the blog, with their language versions (for sitemap.xml). */
export const STATIC_PAGES = [
  { path: '/', alternates: { fr: '/', en: '/en/', 'x-default': '/' } },
  { path: '/en/', alternates: { fr: '/', en: '/en/', 'x-default': '/' } },
  { path: '/mods/', alternates: { fr: '/mods/', en: '/en/mods/', 'x-default': '/mods/' } },
  { path: '/en/mods/', alternates: { fr: '/mods/', en: '/en/mods/', 'x-default': '/mods/' } }
]

export const FIELDS = ['title', 'description', 'date', 'updated', 'tags', 'cover', 'cover_alt', 'draft', 'translation_fr']
const FILE_NAME = /^(\d{4}-\d{2}-\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/
const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|gif|avif|svg)$/i
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WORDS_PER_MINUTE = 220

/**
 * @typedef {object} Post
 * @property {string} file
 * @property {string} slug
 * @property {string} title
 * @property {string} description
 * @property {string} date YYYY-MM-DD
 * @property {string | null} updated YYYY-MM-DD
 * @property {string[]} tags
 * @property {string | null} cover root-relative path of an image under site/
 * @property {string | null} coverAlt
 * @property {boolean} draft
 * @property {string | null} translationFr root-relative path of the French version
 * @property {string} body Markdown
 * @property {string} path /en/blog/<slug>/
 * @property {string} url
 */

/** The date and slug carried by a post's file name (YYYY-MM-DD-slug.md), or null. */
export function slugFromFilename(fileName) {
  const match = FILE_NAME.exec(fileName)
  return match ? { date: match[1], slug: match[2] } : null
}

export function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

/** "2026-12-02" → "December 2, 2026". */
export function formatDate(value) {
  const [year, month, day] = value.split('-').map(Number)
  return `${MONTHS[month - 1]} ${day}, ${year}`
}

/** "2026-12-02" → "Wed, 02 Dec 2026 00:00:00 GMT" (RFC 822, for RSS). */
export function rfc822(value) {
  return new Date(`${value}T00:00:00Z`).toUTCString()
}

/** Published: not a draft, and dated today or before (UTC). */
export function isPublished(post, today) {
  return !post.draft && post.date <= today
}

/** Minutes to read an HTML fragment, at 220 words a minute (1 at least). */
export function readingMinutes(html) {
  const words = htmlToText(html).split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE))
}

/**
 * Reads and checks one post file. Throws an Error listing every problem found.
 * @param {string} fileName
 * @param {string} source
 * @param {{ siteDir?: string }} [options] siteDir: checks that the cover exists
 * @returns {Post}
 */
export function parsePost(fileName, source, options = {}) {
  const errors = []
  const fromName = slugFromFilename(fileName)
  if (!fromName) errors.push('The file name must be YYYY-MM-DD-slug.md (slug: lower-case letters, digits, single hyphens).')
  let parsed = { data: /** @type {Record<string, string | boolean | string[]>} */ ({}), body: '' }
  try { parsed = parseFrontMatter(source) } catch (error) { errors.push(/** @type {Error} */ (error).message) }
  const { data, body } = parsed

  for (const key of Object.keys(data)) if (!FIELDS.includes(key)) errors.push(`Unknown field "${key}" (allowed: ${FIELDS.join(', ')}).`)
  const text = key => {
    const value = data[key]
    if (value === undefined) return null
    if (typeof value !== 'string') { errors.push(`"${key}" must be a text.`); return null }
    return value.trim() || null
  }

  const title = text('title')
  if (!title) errors.push('"title" is required.')
  else if (title.length > 90) errors.push(`"title" is ${title.length} characters long (90 at most; aim for 60).`)

  const description = text('description')
  if (!description) errors.push('"description" is required.')
  else if (description.length < 150 || description.length > 160) errors.push(`"description" is ${description.length} characters long: it must be 150 to 160.`)

  const date = text('date')
  if (!date) errors.push('"date" is required (YYYY-MM-DD).')
  else if (!isValidDate(date)) errors.push(`"date" must be a real date written YYYY-MM-DD, got "${date}".`)
  else if (fromName && fromName.date !== date) errors.push(`"date" (${date}) differs from the date in the file name (${fromName.date}).`)

  const updated = text('updated')
  if (updated && !isValidDate(updated)) errors.push(`"updated" must be a real date written YYYY-MM-DD, got "${updated}".`)
  else if (updated && date && updated < date) errors.push(`"updated" (${updated}) is before "date" (${date}).`)

  let tags = /** @type {string[]} */ ([])
  if (data.tags === undefined) errors.push('"tags" is required (1 to 5 tags).')
  else if (!Array.isArray(data.tags)) errors.push('"tags" must be a list, like [mcp, customization].')
  else {
    tags = data.tags.map(tag => tag.trim())
    if (tags.length < 1 || tags.length > 5) errors.push(`"tags" must hold 1 to 5 tags, not ${tags.length}.`)
    for (const tag of tags) if (!/^[a-z0-9]+(?:[ -][a-z0-9]+)*$/.test(tag)) errors.push(`Tag "${tag}": lower-case letters, digits, single spaces or hyphens only.`)
    if (new Set(tags).size !== tags.length) errors.push('"tags" lists the same tag twice.')
  }

  const cover = text('cover')
  const coverAlt = text('cover_alt')
  if (cover) {
    if (!/^\/assets\/blog\/[^?#]+\.(png|jpe?g)$/i.test(cover)) errors.push(`"cover" must be a PNG or JPEG under /assets/blog/, got "${cover}".`)
    else if (options.siteDir && !existsSync(join(options.siteDir, cover))) errors.push(`"cover": no file site${cover}.`)
    if (!coverAlt) errors.push('"cover_alt" is required with "cover" (what the image shows).')
  } else if (coverAlt) errors.push('"cover_alt" without "cover".')

  let draft = false
  if (data.draft !== undefined) {
    if (typeof data.draft !== 'boolean') errors.push('"draft" must be true or false.')
    else draft = data.draft
  }

  const translationFr = text('translation_fr')
  if (translationFr && !/^\/(?!en\/)[a-z0-9/_-]*\/$/.test(translationFr)) errors.push(`"translation_fr" must be a root-relative path of the French site ending with "/", got "${translationFr}".`)

  if (!body.trim()) errors.push('The post has no body.')

  if (errors.length) throw new Error(`${fileName}:\n  - ${errors.join('\n  - ')}`)
  const slug = /** @type {{slug: string}} */ (fromName).slug
  const path = `${BLOG_PATH}${slug}/`
  return {
    file: fileName,
    slug,
    title: /** @type {string} */ (title),
    description: /** @type {string} */ (description),
    date: /** @type {string} */ (date),
    updated,
    tags,
    cover,
    coverAlt,
    draft,
    translationFr,
    body,
    path,
    url: SITE_URL + path
  }
}

/**
 * Reads every post of a folder (files YYYY-MM-DD-slug.md; README.md is skipped).
 * @param {string} postsDir
 * @param {{ siteDir?: string }} [options]
 * @returns {Post[]}
 */
export function readPosts(postsDir, options = {}) {
  if (!existsSync(postsDir)) return []
  const problems = []
  const posts = []
  for (const name of readdirSync(postsDir).sort()) {
    if (name === 'README.md' || name.startsWith('.') || statSync(join(postsDir, name)).isDirectory()) continue
    try { posts.push(parsePost(name, readFileSync(join(postsDir, name), 'utf8'), options)) } catch (error) { problems.push(/** @type {Error} */ (error).message) }
  }
  const seen = new Map()
  for (const post of posts) {
    if (seen.has(post.slug)) problems.push(`${post.file}: same slug "${post.slug}" as ${seen.get(post.slug)}.`)
    seen.set(post.slug, post.file)
  }
  if (problems.length) throw new Error(`Blog posts with problems:\n${problems.join('\n')}`)
  return posts
}

/** Newest first; same day: by slug. */
export function sortPosts(posts) {
  return [...posts].sort((a, b) => (a.date === b.date ? a.slug.localeCompare(b.slug) : a.date < b.date ? 1 : -1))
}

/**
 * Turns a post's Markdown into HTML and checks its links and images.
 * Internal links are root-relative (/en/, /en/blog/<slug>/…) and must lead to a page or a file of
 * the built site; images live under /assets/blog/ and must exist.
 * @param {Post} post
 * @param {{ siteDir: string, blogPaths: Set<string> }} context blogPaths: the published posts' paths
 */
export function renderPostBody(post, context) {
  const sizeOf = src => {
    if (!src.startsWith('/') || !existsSync(join(context.siteDir, src))) return null
    try { return imageSize(readFileSync(join(context.siteDir, src))) } catch { return null }
  }
  const result = markdownToHtml(post.body, { imageSize: sizeOf })
  const errors = [...result.errors]
  for (const href of result.links) {
    if (/^https?:\/\/(www\.)?hellozak\.com/i.test(href)) { errors.push(`Link "${href}": write links to the site as root-relative paths ("/en/…").`); continue }
    if (/^(https?:|mailto:)/i.test(href) || href.startsWith('#')) continue
    if (!href.startsWith('/')) { errors.push(`Link "${href}": internal links start with "/" (like /en/blog/<slug>/).`); continue }
    const path = href.replace(/[?#].*$/, '')
    if (!internalPathExists(path, context)) errors.push(`Link "${href}": no such page on the site (a draft, a future post, or a typo?).`)
  }
  for (const image of result.images) {
    if (!image.src.startsWith('/assets/blog/') || !IMAGE_EXTENSIONS.test(image.src)) errors.push(`Image "${image.src}": images go under /assets/blog/ (png, jpg, webp, gif, avif or svg).`)
    else if (!existsSync(join(context.siteDir, image.src))) errors.push(`Image "${image.src}": no file site${image.src}.`)
  }
  if (errors.length) throw new Error(`${post.file}:\n  - ${errors.join('\n  - ')}`)
  return { html: result.html, headings: result.headings, minutes: readingMinutes(result.html) }
}

function internalPathExists(path, context) {
  if (context.blogPaths.has(path) || path === BLOG_PATH || path === FEED_PATH || path === '/sitemap.xml') return true
  if (path.startsWith('/blog/') || path === '/blog' || (path.startsWith(BLOG_PATH) && !context.blogPaths.has(path))) return false
  const file = join(context.siteDir, path)
  if (path.endsWith('/')) return existsSync(join(file, 'index.html'))
  return existsSync(file) && statSync(file).isFile()
}

/* ---------- Pages ---------- */

const ICONS = `<svg class="icon-library" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <symbol id="i-download" viewBox="0 0 24 24"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14"/></symbol>
    <symbol id="i-rss" viewBox="0 0 24 24"><path d="M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14"/><circle cx="6" cy="18" r="1.5"/></symbol>
  </svg>`

/** Serializes JSON-LD safely inside a <script> element. */
export function jsonLd(value) {
  return JSON.stringify(value, null, 2).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
}

function absolute(path) {
  return SITE_URL + path
}

/**
 * The common shell: same head, header and footer as the English site's pages (styles.css,
 * theme-beige.css, motion.css, site.css), plus blog.css.
 */
function layout({ root, title, description, path, ogType, image, extraHead = '', body }) {
  const url = absolute(path)
  const imageUrl = absolute(image.path)
  const imageMeta = [
    `<meta property="og:image" content="${escapeHtml(imageUrl)}">`,
    image.type ? `<meta property="og:image:type" content="${image.type}">` : '',
    image.width ? `<meta property="og:image:width" content="${image.width}">` : '',
    image.height ? `<meta property="og:image:height" content="${image.height}">` : '',
    `<meta property="og:image:alt" content="${escapeHtml(image.alt)}">`
  ].filter(Boolean).join('\n  ')
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#F3EDE3">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(url)}">
  <link rel="alternate" type="application/rss+xml" title="Zak blog" href="${absolute(FEED_PATH)}">
  ${extraHead}<meta property="og:site_name" content="Zak">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:type" content="${ogType}">
  <meta property="og:url" content="${escapeHtml(url)}">
  <meta property="og:locale" content="en_US">
  ${imageMeta}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(imageUrl)}">
  <meta name="twitter:image:alt" content="${escapeHtml(image.alt)}">
  <link rel="icon" href="${root}brand/favicon.ico" sizes="16x16 32x32 48x48 64x64">
  <link rel="icon" href="${root}brand/favicon.svg" type="image/svg+xml" sizes="any">
  <link rel="icon" type="image/png" sizes="32x32" href="${root}brand/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="${root}brand/favicon-16x16.png">
  <link rel="apple-touch-icon" href="${root}brand/apple-touch-icon.png" sizes="180x180">
  <link rel="mask-icon" href="${root}brand/safari-pinned-tab.svg" color="#2E1F2D">
  <link rel="manifest" href="${root}brand/site.webmanifest">
  <link rel="preload" href="${root}assets/dm-sans.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${root}styles.css">
  <link rel="stylesheet" href="${root}theme-beige.css">
  <link rel="stylesheet" href="${root}motion.css">
  <link rel="stylesheet" href="${root}site.css">
  <link rel="stylesheet" href="${root}blog.css">
</head>
<body class="blog-page">
  <a class="skip-link" href="#content">Skip to content</a>
  ${ICONS}

  <header class="site-header">
    <div class="nav-wrap wrap">
      <a class="brand" href="${root}en/" aria-label="Zak, home"><img src="${root}brand/logo.svg" alt="Zak" width="105" height="50"></a>
      <nav class="main-nav" aria-label="Main navigation">
        <a class="hide-sm" href="${root}en/">Home</a><a href="${root}en/mods/">Mods</a><a href="${root}en/blog/"${path === BLOG_PATH ? ' aria-current="page"' : ''}>Blog</a><a class="hide-sm" href="${REPO}">GitHub</a><a class="lang-link" href="${root}" hreflang="fr" lang="fr">Français</a>
      </nav>
      <a class="button button-small button-cream header-cta" href="${RELEASES}/latest">Download Zak</a>
    </div>
  </header>

${body}

  <footer class="site-footer wrap"><a href="${root}en/" class="brand" aria-label="Zak, home"><img src="${root}brand/logo.svg" alt="Zak" width="93" height="44"></a><p>Your browser. Your way. · MIT license</p><nav aria-label="Footer navigation"><a href="${root}en/">Home</a><a href="${root}en/mods/">Mods</a><a href="${root}en/blog/">Blog</a><a href="${root}en/blog/feed.xml">RSS feed</a><a href="${REPO}">GitHub</a><a href="${RELEASES}">All releases</a><a href="${root}" hreflang="fr" lang="fr">Français</a></nav></footer>
  <p class="site-credit">Vibe coded with 🫶 by Guillaume from Paris 🇫🇷</p>
</body>
</html>
`
}

/** The download block at the end of every post: the same release links as the home page. */
function downloadBlock(root) {
  return `<aside class="blog-cta" aria-labelledby="cta-title">
      <p class="section-tag">TRY ZAK</p>
      <h2 id="cta-title">Simple by nature.<br><span class="serif-line">Free by character.</span></h2>
      <p>A simple, light browser you can shape with Claude or Codex. Free and open source, for Mac and Windows.</p>
      <a class="button button-primary" href="${RELEASES}/latest"><svg class="icon" aria-hidden="true"><use href="#i-download"/></svg>Download Zak</a>
      <p class="cta-downloads">All downloads: <a href="${RELEASES}/latest/download/Zak-mac-arm64.dmg">Mac (Apple Silicon)</a>, <a href="${RELEASES}/latest/download/Zak-mac-x64.dmg">Mac (Intel)</a>, <a href="${RELEASES}/latest/download/Zak-Setup-x64.exe">Windows</a> · <a href="${RELEASES}">All releases</a></p>
      <p class="cta-note">macOS 12+ and Windows 10+ · <a href="${root}en/#first-launch">preview release</a></p>
    </aside>`
}

function postMeta(post, minutes) {
  const updated = post.updated && post.updated !== post.date ? ` · Updated <time datetime="${post.updated}">${formatDate(post.updated)}</time>` : ''
  return `<p class="post-meta"><time datetime="${post.date}">${formatDate(post.date)}</time>${updated} · ${minutes} min read</p>`
}

function coverImage(post, siteDir) {
  if (!post.cover) return { ...DEFAULT_IMAGE, type: 'image/png' }
  let size = null
  try { size = imageSize(readFileSync(join(siteDir, post.cover))) } catch { /* checked by parsePost */ }
  return {
    path: post.cover,
    type: /\.png$/i.test(post.cover) ? 'image/png' : 'image/jpeg',
    width: size?.width,
    height: size?.height,
    alt: /** @type {string} */ (post.coverAlt)
  }
}

/**
 * One post's page.
 * @param {Post} post
 * @param {{ html: string, minutes: number }} rendered
 * @param {{ siteDir: string, others: {post: Post, minutes: number}[] }} context others: the posts to suggest
 */
export function renderPostPage(post, rendered, context) {
  const root = '../../../'
  const image = coverImage(post, context.siteDir)
  const modified = post.updated ?? post.date
  const hreflang = post.translationFr
    ? `<link rel="alternate" hreflang="en" href="${escapeHtml(post.url)}">
  <link rel="alternate" hreflang="fr" href="${escapeHtml(absolute(post.translationFr))}">
  <link rel="alternate" hreflang="x-default" href="${escapeHtml(absolute(post.translationFr))}">
  `
    : ''
  const structured = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        headline: post.title,
        description: post.description,
        datePublished: post.date,
        dateModified: modified,
        inLanguage: 'en',
        url: post.url,
        mainEntityOfPage: post.url,
        image: absolute(image.path),
        keywords: post.tags.join(', '),
        wordCount: htmlToText(rendered.html).split(/\s+/).filter(Boolean).length,
        author: { '@type': 'Organization', name: 'Zak', url: absolute('/en/') },
        publisher: { '@type': 'Organization', name: 'Zak', url: absolute('/en/'), logo: { '@type': 'ImageObject', url: absolute('/brand/icon-512.png') } },
        isPartOf: { '@type': 'Blog', name: 'Zak blog', url: absolute(BLOG_PATH) }
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Zak', item: absolute('/en/') },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: absolute(BLOG_PATH) },
          { '@type': 'ListItem', position: 3, name: post.title, item: post.url }
        ]
      }
    ]
  }
  const extraHead = `${hreflang}<meta property="article:published_time" content="${post.date}">
  <meta property="article:modified_time" content="${modified}">
  ${post.tags.map(tag => `<meta property="article:tag" content="${escapeHtml(tag)}">`).join('\n  ')}
  <script type="application/ld+json">
${jsonLd(structured)}
  </script>
  `
  const cover = post.cover
    ? `<figure class="post-cover"><img src="${escapeHtml(post.cover)}" alt="${escapeHtml(image.alt)}"${image.width ? ` width="${image.width}" height="${image.height}"` : ''} fetchpriority="high"></figure>\n      `
    : ''
  const more = context.others.length
    ? `
    <section class="blog-more" aria-labelledby="more-title">
      <h2 id="more-title">More from the blog</h2>
      <ul class="post-list">
        ${context.others.map(other => postCard(other.post, other.minutes, `../${other.post.slug}/`, 'h3')).join('\n        ')}
      </ul>
    </section>`
    : ''
  const body = `  <main id="content" class="blog wrap">
    <article class="post">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="../">Blog</a></nav>
      <h1>${escapeHtml(post.title)}</h1>
      ${postMeta(post, rendered.minutes)}
      ${post.tags.length ? `<ul class="post-tags" aria-label="Tags">${post.tags.map(tag => `<li>${escapeHtml(tag)}</li>`).join('')}</ul>` : ''}
      ${cover}<div class="post-body">
${rendered.html}
      </div>
    </article>
    ${downloadBlock(root)}${more}
  </main>`
  return layout({ root, title: `${post.title} — Zak blog`, description: post.description, path: post.path, ogType: 'article', image, extraHead, body })
}

function postCard(post, minutes, href, headingTag) {
  return `<li><article class="post-card"><${headingTag}><a href="${href}">${escapeHtml(post.title)}</a></${headingTag}>${postMeta(post, minutes)}<p>${escapeHtml(post.description)}</p></article></li>`
}

/**
 * The blog's index: every published post, newest first.
 * @param {{post: Post, minutes: number}[]} entries sorted
 */
export function renderIndexPage(entries) {
  const root = '../../'
  const description = 'Notes on Zak, the simple, light browser you customize with Claude or Codex: how its features work, how to shape it with MCP, and how it compares.'
  const structured = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: 'Zak blog',
    description,
    url: absolute(BLOG_PATH),
    inLanguage: 'en',
    publisher: { '@type': 'Organization', name: 'Zak', url: absolute('/en/') },
    blogPost: entries.map(({ post }) => ({ '@type': 'BlogPosting', headline: post.title, url: post.url, datePublished: post.date, dateModified: post.updated ?? post.date }))
  }
  const list = entries.length
    ? `<ul class="post-list">
        ${entries.map(({ post, minutes }) => postCard(post, minutes, `${post.slug}/`, 'h2')).join('\n        ')}
      </ul>`
    : '<p class="blog-empty">No articles yet. Come back soon.</p>'
  const body = `  <main id="content" class="blog wrap">
    <div class="blog-head">
      <p class="section-tag">BLOG</p>
      <h1>The Zak <span>blog.</span></h1>
      <p class="lead">How Zak works, how to shape it with Claude Code or Codex, and how it compares with other browsers.</p>
      <a class="text-link" href="feed.xml"><svg class="icon" aria-hidden="true"><use href="#i-rss"/></svg>RSS feed</a>
    </div>
    ${list}
    ${downloadBlock(root)}
  </main>`
  const extraHead = `<script type="application/ld+json">
${jsonLd(structured)}
  </script>
  `
  return layout({ root, title: 'The Zak blog — browser tips, MCP and comparisons', description, path: BLOG_PATH, ogType: 'website', image: { ...DEFAULT_IMAGE, type: 'image/png' }, extraHead, body })
}

/* ---------- Feed and sitemap ---------- */

function xml(value) {
  return escapeHtml(value)
}

function cdata(value) {
  return `<![CDATA[${value.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`
}

/**
 * RSS 2.0 feed of the published posts (sorted, newest first).
 * @param {{post: Post, html: string}[]} entries
 */
export function renderFeed(entries) {
  const latest = entries.reduce((max, { post }) => ((post.updated ?? post.date) > max ? post.updated ?? post.date : max), '')
  const items = entries.map(({ post, html }) => `    <item>
      <title>${xml(post.title)}</title>
      <link>${xml(post.url)}</link>
      <guid isPermaLink="true">${xml(post.url)}</guid>
      <pubDate>${rfc822(post.date)}</pubDate>
      <description>${xml(post.description)}</description>
${post.tags.map(tag => `      <category>${xml(tag)}</category>`).join('\n')}
      <content:encoded>${cdata(absolutizeLinks(html))}</content:encoded>
    </item>`)
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>Zak blog</title>
    <link>${absolute(BLOG_PATH)}</link>
    <atom:link href="${absolute(FEED_PATH)}" rel="self" type="application/rss+xml"/>
    <description>Notes on Zak, the simple, light browser you customize with Claude or Codex.</description>
    <language>en</language>
${latest ? `    <lastBuildDate>${rfc822(latest)}</lastBuildDate>\n` : ''}${items.join('\n')}${items.length ? '\n' : ''}  </channel>
</rss>
`
}

/** Feed readers show the HTML outside the site: root-relative links and images become absolute. */
function absolutizeLinks(html) {
  return html.replace(/(<(?:a|img)\b[^>]*?\s(?:href|src)=")\/(?!\/)/g, `$1${SITE_URL}/`)
}

/**
 * sitemap.xml with hreflang alternates.
 * @param {{ loc: string, lastmod?: string, alternates?: Record<string, string> }[]} entries loc: absolute URL
 * @param {string[]} [extraBlocks] <url> blocks to keep as they are (from an existing sitemap)
 */
export function renderSitemap(entries, extraBlocks = []) {
  const urls = entries.map(entry => {
    const alternates = Object.entries(entry.alternates ?? {}).map(([lang, href]) => `\n    <xhtml:link rel="alternate" hreflang="${lang}" href="${xml(href)}"/>`).join('')
    return `  <url>\n    <loc>${xml(entry.loc)}</loc>${entry.lastmod ? `\n    <lastmod>${entry.lastmod}</lastmod>` : ''}${alternates}\n  </url>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${[...urls, ...extraBlocks.map(block => `  ${block.trim()}`)].join('\n')}
</urlset>
`
}

/**
 * The <url> blocks of an existing sitemap worth keeping: not in `known`, and not under the blog
 * (this build owns /en/blog/: a removed post must leave the sitemap).
 */
export function keepExistingUrls(existingXml, known) {
  const blocks = existingXml.match(/<url>[\s\S]*?<\/url>/g) ?? []
  return blocks.filter(block => {
    const loc = /<loc>\s*([^<]+?)\s*<\/loc>/.exec(block)?.[1]?.replace(/&amp;/g, '&')
    return loc && !known.has(loc) && !loc.startsWith(absolute(BLOG_PATH))
  })
}

/* ---------- Build ---------- */

/**
 * Builds the blog into outDir (the folder deployed as the site's root).
 * @param {{ siteDir: string, outDir?: string, today: string, write?: boolean }} options
 *   siteDir: the site's sources (site/); posts are read from siteDir/blog/posts.
 *   write: false checks everything and writes nothing.
 */
export function buildBlog({ siteDir, outDir, today, write = true }) {
  const site = resolve(siteDir)
  const all = readPosts(join(site, 'blog', 'posts'), { siteDir: site })
  const published = sortPosts(all.filter(post => isPublished(post, today)))
  const blogPaths = new Set(published.map(post => post.path))
  const problems = []
  const warnings = []
  const rendered = new Map()
  for (const post of all) {
    try {
      // Drafts and future posts are checked too, against the posts that will be live with them.
      const paths = isPublished(post, today) ? blogPaths : new Set([...blogPaths, post.path])
      rendered.set(post.slug, renderPostBody(post, { siteDir: site, blogPaths: paths }))
    } catch (error) {
      if (isPublished(post, today)) problems.push(/** @type {Error} */ (error).message)
      else warnings.push(/** @type {Error} */ (error).message)
    }
  }
  if (problems.length) throw new Error(`Blog posts with problems:\n${problems.join('\n')}`)

  const entries = published.map(post => ({ post, ...rendered.get(post.slug) }))
  /** @type {Record<string, string>} */
  const files = {}
  files[join('en', 'blog', 'index.html')] = renderIndexPage(entries)
  for (const entry of entries) {
    const others = entries.filter(other => other.post.slug !== entry.post.slug).slice(0, 3)
    files[join('en', 'blog', entry.post.slug, 'index.html')] = renderPostPage(entry.post, entry, { siteDir: site, others })
  }
  files[join('en', 'blog', 'feed.xml')] = renderFeed(entries)

  const sitemapEntries = [
    ...STATIC_PAGES.map(page => ({ loc: absolute(page.path), alternates: Object.fromEntries(Object.entries(page.alternates).map(([lang, path]) => [lang, absolute(path)])) })),
    { loc: absolute(BLOG_PATH), lastmod: entries[0] ? entries.reduce((max, { post }) => ((post.updated ?? post.date) > max ? post.updated ?? post.date : max), '') : undefined },
    ...entries.map(({ post }) => ({
      loc: post.url,
      lastmod: post.updated ?? post.date,
      alternates: post.translationFr ? { en: post.url, fr: absolute(post.translationFr), 'x-default': absolute(post.translationFr) } : undefined
    }))
  ]
  const known = new Set(sitemapEntries.map(entry => entry.loc))
  const existingSitemap = outDir && existsSync(join(outDir, 'sitemap.xml')) ? readFileSync(join(outDir, 'sitemap.xml'), 'utf8') : ''
  files['sitemap.xml'] = renderSitemap(sitemapEntries, existingSitemap ? keepExistingUrls(existingSitemap, known) : [])

  if (write) {
    if (!outDir) throw new Error('buildBlog: outDir is required to write the files.')
    for (const [path, content] of Object.entries(files)) {
      const target = join(outDir, path)
      mkdirSync(join(target, '..'), { recursive: true })
      writeFileSync(target, content)
    }
  }
  return {
    files,
    warnings,
    published: published.map(post => post.slug),
    skipped: all.filter(post => !isPublished(post, today)).map(post => ({ slug: post.slug, reason: post.draft ? 'draft' : `scheduled for ${post.date}` }))
  }
}
