import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
// The website's blog builder is plain Node (scripts/blog), run by .github/workflows/pages.yml.
import {
  buildBlog,
  formatDate,
  isPublished,
  jsonLd,
  keepExistingUrls,
  parsePost,
  readingMinutes,
  rfc822,
  slugFromFilename
} from '../../scripts/blog/blog.mjs'
import { parseFrontMatter } from '../../scripts/blog/frontmatter.mjs'
import { escapeHtml, markdownToHtml, safeUrl } from '../../scripts/blog/markdown.mjs'
import { imageSize } from '../../scripts/blog/image-size.mjs'

const DESCRIPTION = 'A description that is long enough for the rule of the blog contract, which asks for one hundred and fifty to one hundred and sixty characters here, okay.'

function post(fields: Record<string, string> = {}, body = 'Intro paragraph.\n\n## A section\n\nText.'): string {
  const all = { title: '"A post"', description: JSON.stringify(DESCRIPTION), date: '2026-11-01', tags: '[tests]', ...fields }
  const lines = Object.entries(all).filter(([, value]) => value !== '').map(([key, value]) => `${key}: ${value}`)
  return `---\n${lines.join('\n')}\n---\n\n${body}\n`
}

describe('blog: file names and front matter', () => {
  it('reads the date and the slug from the file name', () => {
    expect(slugFromFilename('2026-11-25-split-view-tour.md')).toEqual({ date: '2026-11-25', slug: 'split-view-tour' })
    expect(slugFromFilename('2026-11-25-Split_View.md')).toBeNull()
    expect(slugFromFilename('split-view.md')).toBeNull()
    expect(slugFromFilename('2026-11-25-double--hyphen.md')).toBeNull()
  })

  it('parses strings, quotes, booleans and both list styles', () => {
    const { data, body } = parseFrontMatter('---\ntitle: "Colon: inside \\"quoted\\""\nother: \'it\'\'s\'\nbare: plain text # comment\ndraft: true\ntags: [a, "b, c"]\nlist:\n  - x\n  - y\n---\nBody')
    expect(data).toEqual({ title: 'Colon: inside "quoted"', other: "it's", bare: 'plain text', draft: true, tags: ['a', 'b, c'], list: ['x', 'y'] })
    expect(body).toBe('Body')
  })

  it('refuses a missing block, a duplicate key and a malformed line', () => {
    expect(() => parseFrontMatter('# No front matter')).toThrow(/front matter/)
    expect(() => parseFrontMatter('---\ntitle: a\n')).toThrow(/not closed/)
    expect(() => parseFrontMatter('---\ntitle: a\ntitle: b\n---\n')).toThrow(/twice/)
    expect(() => parseFrontMatter('---\nnot a pair\n---\n')).toThrow(/key: value/)
  })

  it('checks every field of the contract', () => {
    const ok = parsePost('2026-11-01-a-post.md', post())
    expect(ok).toMatchObject({ slug: 'a-post', title: 'A post', date: '2026-11-01', tags: ['tests'], draft: false, path: '/en/blog/a-post/', url: 'https://hellozak.com/en/blog/a-post/' })

    expect(() => parsePost('2026-11-01-a-post.md', post({ author: 'me' }))).toThrow(/Unknown field "author"/)
    expect(() => parsePost('2026-11-01-a-post.md', post({ description: '"Too short."' }))).toThrow(/150 to 160/)
    expect(() => parsePost('2026-11-02-a-post.md', post())).toThrow(/differs from the date in the file name/)
    expect(() => parsePost('2026-11-01-a-post.md', post({ date: '2026-02-30' }))).toThrow(/real date/)
    expect(() => parsePost('2026-11-01-a-post.md', post({ updated: '2026-10-01' }))).toThrow(/before "date"/)
    expect(() => parsePost('2026-11-01-a-post.md', post({ tags: '[Upper Case]' }))).toThrow(/Tag "Upper Case"/)
    expect(() => parsePost('2026-11-01-a-post.md', post({ cover: '/assets/blog/a-post/cover.png' }))).toThrow(/cover_alt/)
    expect(() => parsePost('2026-11-01-a-post.md', post({ draft: 'maybe' }))).toThrow(/true or false/)
    expect(() => parsePost('2026-11-01-a-post.md', post({ title: '' }))).toThrow(/"title" is required/)
  })

  it('leaves out drafts and posts dated after today', () => {
    const base = parsePost('2026-11-01-a-post.md', post())
    expect(isPublished(base, '2026-11-01')).toBe(true)
    expect(isPublished(base, '2026-10-31')).toBe(false)
    expect(isPublished({ ...base, draft: true }, '2026-12-01')).toBe(false)
  })

  it('formats dates and reading time', () => {
    expect(formatDate('2026-12-02')).toBe('December 2, 2026')
    expect(rfc822('2026-12-02')).toBe('Wed, 02 Dec 2026 00:00:00 GMT')
    expect(readingMinutes('<p>word</p>')).toBe(1)
    expect(readingMinutes(`<p>${'word '.repeat(441)}</p>`)).toBe(3)
  })
})

describe('blog: Markdown', () => {
  it('escapes HTML everywhere, in text, code and attributes', () => {
    const { html } = markdownToHtml('Hello <script>alert(1)</script> & "you"\n\n```html\n<b>bold</b>\n```\n\nUse `<div>` here.\n\n[a "b"](https://example.com/?q="x")')
    expect(html).not.toContain('<script>')
    expect(html).toContain('Hello &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;you&quot;')
    expect(html).toContain('<pre><code class="language-html">&lt;b&gt;bold&lt;/b&gt;\n</code></pre>')
    expect(html).toContain('<code>&lt;div&gt;</code>')
    expect(html).toContain('href="https://example.com/?q=&quot;x&quot;"')
    expect(escapeHtml(`<a href='x'>&</a>`)).toBe('&lt;a href=&#39;x&#39;&gt;&amp;&lt;/a&gt;')
  })

  it('drops unsafe link and image addresses', () => {
    expect(safeUrl('javascript:alert(1)')).toBeNull()
    expect(safeUrl('data:text/html,x')).toBeNull()
    expect(safeUrl('/en/blog/')).toBe('/en/blog/')
    expect(safeUrl('https://example.com')).toBe('https://example.com')
    const { html, errors } = markdownToHtml('[click](javascript:alert(1)) and ![x](data:image/png;base64,AAA)')
    expect(html).not.toContain('javascript:')
    expect(html).not.toContain('data:')
    expect(errors).toHaveLength(2)
  })

  it('renders headings h2–h4 with ids, and refuses H1 and deeper levels', () => {
    const { html, headings, errors } = markdownToHtml('## Split view\n\n### Split view\n\n#### Go *further*')
    expect(html).toBe('<h2 id="split-view">Split view</h2>\n<h3 id="split-view-2">Split view</h3>\n<h4 id="go-further">Go <em>further</em></h4>')
    expect(headings.map(heading => heading.level)).toEqual([2, 3, 4])
    expect(errors).toEqual([])
    expect(markdownToHtml('# Title').errors[0]).toMatch(/No H1/)
    expect(markdownToHtml('##### Deep').errors[0]).toMatch(/## to ####/)
  })

  it('renders emphasis, links and line breaks', () => {
    const { html } = markdownToHtml('**Bold**, *italic*, _also_, snake_case_word and [a **link**](/en/ "Home").  \nNext line.')
    expect(html).toBe('<p><strong>Bold</strong>, <em>italic</em>, <em>also</em>, snake_case_word and <a href="/en/" title="Home">a <strong>link</strong></a>.<br>\nNext line.</p>')
  })

  it('renders lists, nested and ordered', () => {
    const { html } = markdownToHtml('- one\n- two\n  - nested\n- three\n\n3. third\n4. fourth')
    expect(html).toBe('<ul>\n<li>one</li>\n<li>two\n<ul>\n<li>nested</li>\n</ul></li>\n<li>three</li>\n</ul>\n<ol start="3">\n<li>third</li>\n<li>fourth</li>\n</ol>')
    expect(markdownToHtml('- a\n\n- b').html).toBe('<ul>\n<li><p>a</p></li>\n<li><p>b</p></li>\n</ul>')
  })

  it('renders blockquotes, rules, tables and figures', () => {
    expect(markdownToHtml('> Quoted **text**\n> on two lines').html).toBe('<blockquote>\n<p>Quoted <strong>text</strong>\non two lines</p>\n</blockquote>')
    expect(markdownToHtml('---').html).toBe('<hr>')
    const table = markdownToHtml('| Name | Value |\n| :--- | ---: |\n| `a|b` | **1** |').html
    expect(table).toContain('<th style="text-align:left">Name</th><th style="text-align:right">Value</th>')
    expect(table).toContain('<td style="text-align:left"><code>a|b</code></td><td style="text-align:right"><strong>1</strong></td>')
    const figure = markdownToHtml('![The settings](/assets/blog/x/settings.png "Zak\'s settings")', { imageSize: () => ({ width: 800, height: 600 }) })
    expect(figure.html).toBe('<figure><img src="/assets/blog/x/settings.png" alt="The settings" width="800" height="600" loading="lazy" decoding="async"><figcaption>Zak&#39;s settings</figcaption></figure>')
    expect(markdownToHtml('![](/assets/blog/x.png)').errors[0]).toMatch(/alt text/)
  })

  it('reads image sizes from PNG, GIF and JPEG headers', () => {
    const png = Buffer.alloc(24)
    png.writeUInt32BE(0x89504e47, 0)
    png.write('IHDR', 12, 'ascii')
    png.writeUInt32BE(1200, 16)
    png.writeUInt32BE(630, 20)
    expect(imageSize(png)).toEqual({ width: 1200, height: 630 })
    const gif = Buffer.from('GIF89a\x0a\x00\x05\x00', 'binary')
    expect(imageSize(gif)).toEqual({ width: 10, height: 5 })
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x2c, 0x01, 0x90, 0x03, 0, 0, 0, 0, 0, 0, 0])
    expect(imageSize(jpeg)).toEqual({ width: 400, height: 300 })
    expect(imageSize(Buffer.from('nope'))).toBeNull()
  })

  it('keeps JSON-LD from closing its script element', () => {
    expect(jsonLd({ headline: '</script><script>alert(1)</script>' })).not.toContain('</script>')
  })
})

describe('blog: build', () => {
  let site: string
  let out: string

  beforeEach(() => {
    const root = mkdtempSync(join(tmpdir(), 'zak-blog-'))
    site = join(root, 'site')
    out = join(root, 'build')
    mkdirSync(join(site, 'blog', 'posts'), { recursive: true })
    mkdirSync(join(site, 'en', 'mods'), { recursive: true })
    mkdirSync(join(site, 'assets', 'blog', 'first'), { recursive: true })
    mkdirSync(out)
    writeFileSync(join(site, 'en', 'index.html'), '<!doctype html>')
    writeFileSync(join(site, 'en', 'mods', 'index.html'), '<!doctype html>')
    writeFileSync(join(site, 'assets', 'blog', 'first', 'shot.png'), Buffer.alloc(0))
    writeFileSync(join(site, 'blog', 'README.md'), '# Contract')
    writeFileSync(join(site, 'blog', 'posts', 'README.md'), 'Not a post.')
    const write = (name: string, content: string): void => writeFileSync(join(site, 'blog', 'posts', name), content)
    write('2026-11-01-first.md', post({ title: '"First <post>"', date: '2026-11-01', tags: '[mcp, tabs]' }, 'Hello.\n\n## Links\n\nSee [the second](/en/blog/second/), [home](/en/#questions), [mods](/en/mods/) and [feed](/en/blog/feed.xml).\n\n![A shot](/assets/blog/first/shot.png)'))
    write('2026-11-20-second.md', post({ title: '"Second"', date: '2026-11-20', updated: '2026-11-22' }, 'Back to [the first](/en/blog/first/).'))
    write('2026-11-21-hidden-draft.md', post({ title: '"Draft"', date: '2026-11-21', draft: 'true' }, '# Broken H1 in a draft'))
    write('2026-12-24-future.md', post({ title: '"Future"', date: '2026-12-24' }))
  })

  afterEach(() => rmSync(join(site, '..'), { recursive: true, force: true }))

  const build = (today = '2026-12-01') => buildBlog({ siteDir: site, outDir: out, today })
  const read = (path: string): string => readFileSync(join(out, path), 'utf8')

  it('publishes only past, non-draft posts, newest first, with slugs from file names', () => {
    const result = build()
    expect(result.published).toEqual(['second', 'first'])
    expect(result.skipped).toEqual([
      { slug: 'hidden-draft', reason: 'draft' },
      { slug: 'future', reason: 'scheduled for 2026-12-24' }
    ])
    expect(result.warnings.join('\n')).toMatch(/No H1/)
    const index = read('en/blog/index.html')
    expect(index.indexOf('href="second/"')).toBeLessThan(index.indexOf('href="first/"'))
    expect(index).not.toContain('Draft')
    expect(index).not.toContain('Future')
    expect(() => read('en/blog/hidden-draft/index.html')).toThrow()
    expect(() => read('en/blog/future/index.html')).toThrow()

    expect(build('2026-12-24').published).toEqual(['future', 'second', 'first'])
  })

  it('writes an article page with its title, meta, canonical, Open Graph and JSON-LD', () => {
    build()
    const page = read('en/blog/first/index.html')
    expect(page).toContain('<title>First &lt;post&gt; — Zak blog</title>')
    expect(page).toContain(`<meta name="description" content="${DESCRIPTION}">`)
    expect(page).toContain('<link rel="canonical" href="https://hellozak.com/en/blog/first/">')
    expect(page).toContain('<meta property="og:type" content="article">')
    expect(page).toContain('<meta property="og:image" content="https://hellozak.com/brand/zak-social-en.png">')
    expect(page).toContain('<meta name="twitter:card" content="summary_large_image">')
    expect(page).toContain('<h1>First &lt;post&gt;</h1>')
    expect(page).toContain('1 min read')
    expect(page).toContain('https://github.com/guillaumevergano/zak/releases/latest/download/Zak-mac-arm64.dmg')
    expect(page).toContain('../../../blog.css')
    expect(page).not.toContain('hreflang="en"')
    const structured = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(page)![1])
    expect(structured['@graph'][0]).toMatchObject({ '@type': 'BlogPosting', headline: 'First <post>', datePublished: '2026-11-01', url: 'https://hellozak.com/en/blog/first/' })
    expect(read('en/blog/second/index.html')).toContain('Updated <time datetime="2026-11-22">November 22, 2026</time>')
  })

  it('adds hreflang links only when a French version exists', () => {
    writeFileSync(join(site, 'blog', 'posts', '2026-11-20-second.md'), post({ title: '"Second"', date: '2026-11-20', translation_fr: '/blog/second/' }))
    build()
    const page = read('en/blog/second/index.html')
    expect(page).toContain('<link rel="alternate" hreflang="fr" href="https://hellozak.com/blog/second/">')
    expect(page).toContain('<link rel="alternate" hreflang="en" href="https://hellozak.com/en/blog/second/">')
  })

  it('writes an RSS 2.0 feed of the published posts', () => {
    build()
    const feed = read('en/blog/feed.xml')
    expect(feed).toContain('<rss version="2.0"')
    expect(feed).toContain('<atom:link href="https://hellozak.com/en/blog/feed.xml" rel="self" type="application/rss+xml"/>')
    expect(feed.match(/<item>/g)).toHaveLength(2)
    expect(feed).toContain('<title>First &lt;post&gt;</title>')
    expect(feed).toContain('<guid isPermaLink="true">https://hellozak.com/en/blog/second/</guid>')
    expect(feed).toContain('<pubDate>Sun, 01 Nov 2026 00:00:00 GMT</pubDate>')
    expect(feed).toContain('<lastBuildDate>Sun, 22 Nov 2026 00:00:00 GMT</lastBuildDate>')
    expect(feed).toContain('<category>mcp</category>')
    // Root-relative links become absolute for feed readers.
    expect(feed).toContain('href="https://hellozak.com/en/blog/second/"')
    expect(feed).not.toContain('Draft')
    expect(feed).not.toContain('future')
  })

  it('writes sitemap.xml with the site pages and the published posts, keeping foreign entries', () => {
    writeFileSync(join(out, 'sitemap.xml'), '<urlset><url><loc>https://hellozak.com/elsewhere/</loc></url><url><loc>https://hellozak.com/en/blog/removed/</loc></url><url><loc>https://hellozak.com/en/</loc></url></urlset>')
    build()
    const sitemap = read('sitemap.xml')
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1])
    expect(locs).toEqual([
      'https://hellozak.com/',
      'https://hellozak.com/en/',
      'https://hellozak.com/mods/',
      'https://hellozak.com/en/mods/',
      'https://hellozak.com/en/blog/',
      'https://hellozak.com/en/blog/second/',
      'https://hellozak.com/en/blog/first/',
      'https://hellozak.com/elsewhere/'
    ])
    expect(sitemap).toContain('<loc>https://hellozak.com/en/blog/second/</loc>\n    <lastmod>2026-11-22</lastmod>')
    expect(sitemap).toContain('<xhtml:link rel="alternate" hreflang="en" href="https://hellozak.com/en/mods/"/>')
    expect(keepExistingUrls('<url><loc>https://hellozak.com/x/</loc></url>', new Set(['https://hellozak.com/x/']))).toEqual([])
  })

  it('stops on a broken internal link, a link to a draft, an absolute site link or a missing image', () => {
    const fail = (body: string): void => {
      writeFileSync(join(site, 'blog', 'posts', '2026-11-20-second.md'), post({ title: '"Second"', date: '2026-11-20' }, body))
      expect(() => build(), body).toThrow(/second\.md/)
    }
    fail('[x](/en/blog/hidden-draft/)')
    fail('[x](/en/blog/future/)')
    fail('[x](/en/nowhere/)')
    fail('[x](../first/)')
    fail('[x](https://hellozak.com/en/)')
    fail('![x](/assets/blog/missing.png)')
    fail('![x](/brand/logo.svg)')
  })

  it('checks without writing anything', () => {
    rmSync(out, { recursive: true })
    const result = buildBlog({ siteDir: site, today: '2026-12-01', write: false })
    expect(Object.keys(result.files)).toContain(join('en', 'blog', 'first', 'index.html'))
    expect(() => readFileSync(join(out, 'sitemap.xml'))).toThrow()
  })
})

describe('blog: the real posts (site/blog/posts)', () => {
  it('build without a problem and follow the contract', () => {
    const today = new Date().toISOString().slice(0, 10)
    const result = buildBlog({ siteDir: resolve('site'), today: today < '2026-12-02' ? '2026-12-02' : today, write: false })
    expect(result.published.length).toBeGreaterThanOrEqual(3)
  })
})
