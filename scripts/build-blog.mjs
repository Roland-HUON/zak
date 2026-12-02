#!/usr/bin/env node
/**
 * Builds the website's English blog (site/blog/posts → /en/blog/, its RSS feed and sitemap.xml)
 * into the folder deployed as the site's root. Contract for posts: site/blog/README.md.
 *
 *   node scripts/build-blog.mjs build        # after copying site/ (without site/blog/) to build/
 *   node scripts/build-blog.mjs --check      # checks every post, writes nothing
 *
 * Drafts and posts dated after today (UTC) are left out. BLOG_TODAY=YYYY-MM-DD sets "today", to
 * preview a scheduled post.
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildBlog, isValidDate } from './blog/blog.mjs'

const siteDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'site')
const args = process.argv.slice(2)
const check = args.includes('--check')
const outDir = args.find(arg => !arg.startsWith('--'))
const today = process.env.BLOG_TODAY || new Date().toISOString().slice(0, 10)

if (!isValidDate(today)) {
  console.error(`BLOG_TODAY must be YYYY-MM-DD, got "${today}".`)
  process.exit(1)
}
if (!check && !outDir) {
  console.error('Usage: node scripts/build-blog.mjs <output folder> | --check')
  process.exit(1)
}

try {
  const result = buildBlog({ siteDir, outDir, today, write: !check })
  for (const warning of result.warnings) console.warn(`warning (not published yet): ${warning}`)
  console.log(`Blog: ${result.published.length} post(s) published${check ? ' (check only, nothing written)' : ` into ${outDir}`}.`)
  for (const slug of result.published) console.log(`  /en/blog/${slug}/`)
  for (const { slug, reason } of result.skipped) console.log(`  skipped ${slug} (${reason})`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
