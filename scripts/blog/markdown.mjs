// @ts-check
/**
 * A small, safe Markdown converter for the website's blog (site/blog/README.md is the contract).
 * No dependency: the site is built with plain Node. Everything that is not Markdown syntax is
 * escaped, so raw HTML in a post shows as text and can't inject anything into the page.
 *
 * Supported: headings h2–h4 (with ids), paragraphs, hard line breaks, **bold**, *italic*, links,
 * images, `inline code`, fenced code blocks, blockquotes, ordered and unordered lists (nested by
 * indentation), GitHub-style tables and horizontal rules.
 */

const ESCAPES = /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })

/** Escapes text for HTML content and attribute values. */
export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ESCAPES[char])
}

/** Lower-case words joined by hyphens: heading ids. */
export function slugify(text) {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * The link or image address if it is safe to put in an attribute: http(s), mailto, a path or an
 * anchor. Anything else (javascript:, data:…) gives null.
 */
export function safeUrl(url) {
  const value = url.trim()
  if (!value || /[\u0000-\u001f\s]/.test(value)) return null
  if (/^(https?:\/\/|mailto:)/i.test(value)) return value
  const colon = value.indexOf(':')
  const slash = value.search(/[/?#]/)
  if (colon === -1 || (slash !== -1 && slash < colon)) return value
  return null
}

/** The visible text of an HTML fragment (tags removed, entities decoded). */
export function htmlToText(html) {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
}

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/
const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*?))?\s*#*\s*$/
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/
const QUOTE = /^ {0,3}>\s?/
const LIST_ITEM = /^( *)([-*+]|\d{1,9}[.)])( +|$)(.*)$/
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/

/**
 * Converts Markdown to HTML.
 * @param {string} markdown
 * @param {{ imageSize?: (src: string) => { width: number, height: number } | null }} [options]
 *   imageSize gives an image's dimensions, written on the <img> so the page doesn't jump as it loads.
 * @returns {{ html: string, headings: {level: number, id: string, text: string}[], links: string[], images: {src: string, alt: string}[], errors: string[] }}
 */
export function markdownToHtml(markdown, options = {}) {
  /** @type {{ headings: {level: number, id: string, text: string}[], links: string[], images: {src: string, alt: string}[], errors: string[], ids: Map<string, number>, imageSize?: (src: string) => { width: number, height: number } | null }} */
  const state = { headings: [], links: [], images: [], errors: [], ids: new Map(), imageSize: options.imageSize }
  const lines = markdown.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')
  const html = renderBlocks(lines, state)
  return { html, headings: state.headings, links: state.links, images: state.images, errors: state.errors }
}

/** Whether a line starts a block other than a paragraph (and so ends a paragraph). */
function startsBlock(line) {
  if (FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line)) return true
  const item = LIST_ITEM.exec(line)
  // Like CommonMark, an ordered list only interrupts a paragraph when it starts at 1.
  return Boolean(item && item[4].trim() && (/^[-*+]$/.test(item[2]) || /^1[.)]$/.test(item[2])))
}

function renderBlocks(lines, state) {
  const out = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }

    const fence = FENCE.exec(line)
    if (fence) {
      const marker = fence[1]
      const body = []
      i++
      while (i < lines.length && !new RegExp(`^ {0,3}${marker[0]}{${marker.length},}\\s*$`).test(lines[i])) body.push(lines[i++])
      if (i >= lines.length) state.errors.push(`Unclosed code block (opened with ${marker}).`)
      i++
      const lang = fence[2] ? ` class="language-${escapeHtml(fence[2])}"` : ''
      out.push(`<pre><code${lang}>${escapeHtml(body.join('\n'))}${body.length ? '\n' : ''}</code></pre>`)
      continue
    }

    const heading = HEADING.exec(line)
    if (heading) {
      const level = heading[1].length
      const content = renderInline(heading[2] ?? '', state)
      if (level === 1) state.errors.push(`No H1 in the body (the title is the page's H1): "${line.trim()}".`)
      if (level > 4) state.errors.push(`Headings go from ## to ####: "${line.trim()}".`)
      const text = htmlToText(content)
      const tag = `h${Math.min(Math.max(level, 2), 4)}`
      let id = slugify(text) || 'section'
      const seen = state.ids.get(id) ?? 0
      state.ids.set(id, seen + 1)
      if (seen) id = `${id}-${seen + 1}`
      state.headings.push({ level, id, text })
      out.push(`<${tag} id="${id}">${content}</${tag}>`)
      i++
      continue
    }

    if (RULE.test(line)) { out.push('<hr>'); i++; continue }

    if (QUOTE.test(line)) {
      const body = []
      // Lazy continuation: a plain line right after a quoted one stays in the quote.
      while (i < lines.length && lines[i].trim() && (QUOTE.test(lines[i]) || !startsBlock(lines[i]))) body.push(lines[i++].replace(QUOTE, ''))
      out.push(`<blockquote>\n${renderBlocks(body, state)}\n</blockquote>`)
      continue
    }

    const item = LIST_ITEM.exec(line)
    if (item && (item[4].trim() || i + 1 < lines.length)) {
      i = renderList(lines, i, state, out)
      continue
    }

    if (line.includes('|') && i + 1 < lines.length && TABLE_SEPARATOR.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      i = renderTable(lines, i, state, out)
      continue
    }

    const paragraph = [line]
    i++
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) paragraph.push(lines[i++])
    out.push(renderParagraph(paragraph, state))
  }
  return out.join('\n')
}

function renderParagraph(lines, state) {
  const text = lines.map(line => line.trimStart()).join('\n').trimEnd()
  // A paragraph holding one image alone becomes a figure, its title (if any) the caption.
  const figure = /^!\[([^\]]*)\]\(\s*(<[^>]*>|[^\s)]+)(?:\s+"([^"]*)")?\s*\)$/.exec(text)
  if (figure) {
    const img = renderImage(figure[1], figure[2].replace(/^<|>$/g, ''), undefined, state)
    const caption = figure[3] ? `<figcaption>${renderInline(figure[3], state)}</figcaption>` : ''
    return `<figure>${img}${caption}</figure>`
  }
  return `<p>${renderInline(text, state)}</p>`
}

function renderList(lines, start, state, out) {
  const first = /** @type {RegExpExecArray} */ (LIST_ITEM.exec(lines[start]))
  const indent = first[1].length
  const ordered = /\d/.test(first[2])
  const bullet = first[2].slice(-1)
  const items = []
  let i = start
  let loose = false
  /** Whether a line is an item of this list (same indentation, same kind of marker). */
  const continues = line => {
    const match = LIST_ITEM.exec(line)
    return Boolean(match && match[1].length === indent && /\d/.test(match[2]) === ordered && match[2].slice(-1) === bullet)
  }
  while (i < lines.length) {
    if (!continues(lines[i])) break
    const match = /** @type {RegExpExecArray} */ (LIST_ITEM.exec(lines[i]))
    const contentIndent = indent + match[2].length + Math.max(1, Math.min(match[3].length, 4))
    const body = [match[4]]
    i++
    let blankBefore = false
    while (i < lines.length) {
      const next = lines[i]
      if (!next.trim()) { body.push(''); blankBefore = true; i++; continue }
      const leading = next.length - next.trimStart().length
      if (leading >= contentIndent || (leading > indent && LIST_ITEM.test(next))) {
        body.push(next.slice(Math.min(leading, contentIndent)))
        blankBefore = false
        i++
        continue
      }
      // A lazy continuation line of the item's paragraph.
      if (!blankBefore && !startsBlock(next) && !LIST_ITEM.test(next)) { body.push(next.trim()); i++; continue }
      break
    }
    let trailingBlank = false
    while (body.length && !body[body.length - 1].trim()) { body.pop(); trailingBlank = true }
    // Loose list (items wrapped in <p>): a blank line between two items, or between two paragraphs
    // of one item. A blank line before a nested list doesn't count.
    if (trailingBlank && i < lines.length && continues(lines[i])) loose = true
    if (body.some((line, index) => !line.trim() && index > 0 && !LIST_ITEM.test(body[index + 1] ?? ''))) loose = true
    items.push(body)
  }
  const rendered = items.map(body => {
    let html = renderBlocks(body, state)
    if (!loose) html = html.replace(/^<p>([\s\S]*?)<\/p>(?=\n|$)/, '$1')
    return `<li>${html}</li>`
  })
  const number = ordered ? parseInt(first[2], 10) : 1
  const tag = ordered ? 'ol' : 'ul'
  const startAttr = ordered && number !== 1 ? ` start="${number}"` : ''
  out.push(`<${tag}${startAttr}>\n${rendered.join('\n')}\n</${tag}>`)
  return i
}

function splitRow(line) {
  let row = line.trim()
  if (row.startsWith('|')) row = row.slice(1)
  if (row.endsWith('|') && !row.endsWith('\\|')) row = row.slice(0, -1)
  const cells = []
  let current = ''
  let inCode = false
  for (let k = 0; k < row.length; k++) {
    const char = row[k]
    if (char === '\\' && row[k + 1] === '|') { current += '|'; k++; continue }
    if (char === '`') inCode = !inCode
    if (char === '|' && !inCode) { cells.push(current.trim()); current = ''; continue }
    current += char
  }
  cells.push(current.trim())
  return cells
}

function renderTable(lines, start, state, out) {
  const header = splitRow(lines[start])
  const aligns = splitRow(lines[start + 1]).map(cell => {
    const left = cell.startsWith(':')
    const right = cell.endsWith(':')
    return left && right ? 'center' : right ? 'right' : left ? 'left' : ''
  })
  const cell = (tag, content, index) => {
    const align = aligns[index] ? ` style="text-align:${aligns[index]}"` : ''
    return `<${tag}${align}>${renderInline(content, state)}</${tag}>`
  }
  let i = start + 2
  const rows = []
  while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
    const cells = splitRow(lines[i])
    rows.push(`<tr>${header.map((_, index) => cell('td', cells[index] ?? '', index)).join('')}</tr>`)
    i++
  }
  const head = `<thead>\n<tr>${header.map((content, index) => cell('th', content, index)).join('')}</tr>\n</thead>`
  const body = rows.length ? `\n<tbody>\n${rows.join('\n')}\n</tbody>` : ''
  out.push(`<div class="table-wrap"><table>\n${head}${body}\n</table></div>`)
  return i
}

function renderImage(alt, src, title, state) {
  const url = safeUrl(src)
  const altText = htmlToText(alt)
  state.images.push({ src, alt: altText })
  if (!url) { state.errors.push(`Unsafe image address: "${src}".`); return escapeHtml(altText) }
  if (!altText.trim()) state.errors.push(`Image without alt text: "${src}".`)
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : ''
  const size = state.imageSize?.(src)
  const sizeAttr = size ? ` width="${size.width}" height="${size.height}"` : ''
  return `<img src="${escapeHtml(url)}" alt="${escapeHtml(altText)}"${sizeAttr}${titleAttr} loading="lazy" decoding="async">`
}

/**
 * Inline Markdown: code spans, images, links and autolinks are cut out first (their content must
 * not be read as emphasis), the rest is escaped, then emphasis and line breaks are applied.
 */
function renderInline(text, state) {
  /** @type {string[]} */
  const slots = []
  const hold = html => `\u0000${slots.push(html) - 1}\u0000`
  let rest = ''
  let i = 0
  while (i < text.length) {
    const char = text[i]
    if (char === '\\' && i + 1 < text.length && /[!-/:-@[-`{-~]/.test(text[i + 1])) {
      rest += hold(escapeHtml(text[i + 1]))
      i += 2
      continue
    }
    if (char === '`') {
      const run = /^`+/.exec(text.slice(i))?.[0] ?? '`'
      const end = text.indexOf(run, i + run.length)
      if (end !== -1) {
        let code = text.slice(i + run.length, end).replace(/\n/g, ' ')
        if (/^ .* $/.test(code) && code.trim()) code = code.slice(1, -1)
        rest += hold(`<code>${escapeHtml(code)}</code>`)
        i = end + run.length
        continue
      }
      rest += run
      i += run.length
      continue
    }
    const image = char === '!' ? /^!\[((?:\\.|[^\]\\])*)\]\(\s*(<[^>]*>|[^\s)]+)(?:\s+"([^"]*)")?\s*\)/.exec(text.slice(i)) : null
    if (image) {
      rest += hold(renderImage(image[1].replace(/\\(.)/g, '$1'), image[2].replace(/^<|>$/g, ''), image[3], state))
      i += image[0].length
      continue
    }
    const link = char === '[' ? /^\[((?:\\.|`[^`]*`|[^\]\\`])*)\]\(\s*(<[^>]*>|[^\s)]+)(?:\s+"([^"]*)")?\s*\)/.exec(text.slice(i)) : null
    if (link) {
      const href = link[2].replace(/^<|>$/g, '')
      const url = safeUrl(href)
      const label = renderInline(link[1], state)
      state.links.push(href)
      if (!url) {
        state.errors.push(`Unsafe link address: "${href}".`)
        rest += hold(label)
      } else {
        const titleAttr = link[3] ? ` title="${escapeHtml(link[3])}"` : ''
        rest += hold(`<a href="${escapeHtml(url)}"${titleAttr}>${label}</a>`)
      }
      i += link[0].length
      continue
    }
    const auto = char === '<' ? /^<(https?:\/\/[^\s<>]+)>/.exec(text.slice(i)) : null
    if (auto) {
      state.links.push(auto[1])
      rest += hold(`<a href="${escapeHtml(auto[1])}">${escapeHtml(auto[1])}</a>`)
      i += auto[0].length
      continue
    }
    rest += char
    i++
  }
  let html = escapeHtml(rest)
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w])__(?=\S)([\s\S]*?\S)__(?!\w)/g, '$1<strong>$2</strong>')
    .replace(/\*(?=[^\s*])([\s\S]*?[^\s*])\*/g, '<em>$1</em>')
    .replace(/(^|[^\w])_(?=[^\s_])([\s\S]*?[^\s_])_(?!\w)/g, '$1<em>$2</em>')
    .replace(/(?: {2,}|\\)\n/g, '<br>\n')
  // Placeholders may nest (a link's label holds code): restore until none is left.
  while (/\u0000\d+\u0000/.test(html)) html = html.replace(/\u0000(\d+)\u0000/g, (_, index) => slots[Number(index)])
  return html
}
