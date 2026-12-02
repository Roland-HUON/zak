// @ts-check
/**
 * The front matter of a blog post: a small subset of YAML between two `---` lines (see
 * site/blog/README.md). One `key: value` per line; values are strings (bare, "double" or 'single'
 * quoted), true / false, or lists ([a, b] on one line, or `- item` lines under the key).
 */

/**
 * @param {string} source the whole file
 * @returns {{ data: Record<string, string | boolean | string[]>, body: string }}
 */
export function parseFrontMatter(source) {
  const text = source.replace(/^﻿/, '').replace(/\r\n?/g, '\n')
  const lines = text.split('\n')
  if (lines[0].trim() !== '---') throw new Error('The file must start with a front matter block (a line "---").')
  const end = lines.indexOf('---', 1)
  const close = end !== -1 ? end : lines.findIndex((line, index) => index > 0 && line.trim() === '---')
  if (close === -1) throw new Error('The front matter block is not closed (a second line "---").')

  /** @type {Record<string, string | boolean | string[]>} */
  const data = {}
  /** @type {string | null} */
  let listKey = null
  for (let i = 1; i < close; i++) {
    const line = lines[i]
    if (!line.trim() || line.trimStart().startsWith('#')) continue
    const item = /^\s+-\s+(.*)$/.exec(line) ?? /^-\s+(.*)$/.exec(line)
    if (item && listKey) {
      /** @type {string[]} */ (data[listKey]).push(String(scalar(item[1], i + 1)))
      continue
    }
    const pair = /^([a-z][a-z0-9_]*):(?:\s+(.*?))?\s*$/.exec(line)
    if (!pair) throw new Error(`Front matter line ${i + 1}: expected "key: value", got "${line.trim()}".`)
    const [, key, raw = ''] = pair
    if (key in data) throw new Error(`Front matter line ${i + 1}: "${key}" is given twice.`)
    listKey = null
    if (raw === '') {
      data[key] = []
      listKey = key
    } else if (raw.startsWith('[')) {
      if (!raw.endsWith(']')) throw new Error(`Front matter line ${i + 1}: a list must end with "]".`)
      data[key] = splitList(raw.slice(1, -1)).map(value => String(scalar(value, i + 1)))
    } else {
      data[key] = scalar(raw, i + 1)
    }
  }
  return { data, body: lines.slice(close + 1).join('\n') }
}

/** Splits "a, 'b, c', d" on the commas outside quotes. */
function splitList(inner) {
  const values = []
  let current = ''
  let quote = ''
  for (const char of inner) {
    if (quote) { if (char === quote) quote = ''; current += char; continue }
    if (char === '"' || char === "'") { quote = char; current += char; continue }
    if (char === ',') { values.push(current.trim()); current = ''; continue }
    current += char
  }
  if (current.trim()) values.push(current.trim())
  return values.filter(value => value !== '')
}

function scalar(raw, lineNumber) {
  const value = raw.trim()
  if (value.startsWith('"')) {
    if (!value.endsWith('"') || value.length < 2) throw new Error(`Front matter line ${lineNumber}: unclosed double quote.`)
    try { return JSON.parse(value) } catch { throw new Error(`Front matter line ${lineNumber}: invalid escape in a double-quoted string.`) }
  }
  if (value.startsWith("'")) {
    if (!value.endsWith("'") || value.length < 2) throw new Error(`Front matter line ${lineNumber}: unclosed single quote.`)
    return value.slice(1, -1).replace(/''/g, "'")
  }
  if (value === 'true') return true
  if (value === 'false') return false
  // A bare value ends at " #" (a YAML comment).
  return value.replace(/\s+#.*$/, '')
}
