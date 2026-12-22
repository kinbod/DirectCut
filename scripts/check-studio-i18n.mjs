#!/usr/bin/env node
// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * Static i18n & icon gate for `apps/desktop/src/renderer/src/studio/**`.
 *
 * Scans every `.ts` and `.tsx` source file under `apps/desktop/src/renderer/src/studio/`
 * (excluding `__tests__`, comments, and regex literals) and fails with exit code 1 if:
 *   1. Any hardcoded Han (Chinese) character `[\u4e00-\u9fff]` appears in code / JSX / strings.
 *   2. Any functional emoji icon (Extended_Pictographic or UI symbol emoji) remains in code / JSX / strings.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const studioRoots = [
  path.join(repoRoot, 'apps', 'desktop', 'src', 'renderer', 'src', 'studio'),
  path.join(repoRoot, 'apps', 'desktop', 'src', 'renderer', 'src', 'stages', 'music')
]

const HAN_RE = /[\u4e00-\u9fff]/
// Match Unicode Extended_Pictographic emojis and legacy symbol icons used as UI buttons in DirectStudio.
// Allows normal typographic glyphs (·, —, …, ×, ✓, ▾, ▸, ›, ‹, ⌘, ←, →, ↑, ↓, ±, °, °C).
const EMOJI_RE = /(\p{Extended_Pictographic}\uFE0F?|[▶◀⏹⏳⚡⚠✨⚙⚖✂➕☀♪⛶↗↙])/gu

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue
      walkFiles(full, out)
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts') && !entry.name.endsWith('.test.tsx')) {
      out.push(full)
    }
  }
  return out
}

/**
 * Strips single-line comments (`// ...`), block comments (`/* ... * /`), and regex literals (`/pattern/flags`)
 * while preserving exact line & column positions (replacing stripped content with spaces, preserving newlines).
 */
function stripCommentsAndRegex(source) {
  const len = source.length
  const out = new Array(len)
  let i = 0
  let prevSig = '' // last non-whitespace char or token hint for regex disambiguation

  const pushSpace = (idx) => {
    out[idx] = source[idx] === '\n' || source[idx] === '\r' ? source[idx] : ' '
  }

  const canStartRegex = (ch) => {
    if (!ch) return true
    return '=(,[!&|?:;{}\n+*-~^%<>'.includes(ch)
  }

  while (i < len) {
    const c = source[i]
    const next = source[i + 1]

    // Line comment
    if (c === '/' && next === '/') {
      while (i < len && source[i] !== '\n') {
        pushSpace(i)
        i++
      }
      continue
    }

    // Block comment
    if (c === '/' && next === '*') {
      pushSpace(i++)
      pushSpace(i++)
      while (i < len) {
        if (source[i] === '*' && source[i + 1] === '/') {
          pushSpace(i++)
          pushSpace(i++)
          break
        }
        pushSpace(i++)
      }
      continue
    }

    // Single or double quoted string (keep intact!)
    if (c === "'" || c === '"') {
      const quote = c
      out[i] = source[i++]
      while (i < len) {
        const ch = source[i]
        out[i] = ch
        i++
        if (ch === '\\' && i < len) {
          out[i] = source[i++]
          continue
        }
        if (ch === quote) break
      }
      prevSig = 'S'
      continue
    }

    // Template literal (keep intact; note expressions inside `${...}` also remain intact)
    if (c === '`') {
      out[i] = source[i++]
      let depth = 0
      while (i < len) {
        const ch = source[i]
        if (ch === '\\' && i + 1 < len) {
          out[i] = source[i++]
          out[i] = source[i++]
          continue
        }
        if (ch === '$' && source[i + 1] === '{') {
          depth++
          out[i] = source[i++]
          out[i] = source[i++]
          continue
        }
        if (ch === '}' && depth > 0) {
          depth--
          out[i] = source[i++]
          continue
        }
        out[i] = source[i++]
        if (ch === '`' && depth === 0) break
      }
      prevSig = 'S'
      continue
    }

    // Regex literal (strip pattern so regex matching CJK/punctuation does not trigger false positives)
    if (c === '/' && next !== '/' && next !== '*' && canStartRegex(prevSig)) {
      let j = i + 1
      let inClass = false
      let validRegex = false
      while (j < len) {
        const ch = source[j]
        if (ch === '\n' || ch === '\r') break
        if (ch === '\\') {
          j += 2
          continue
        }
        if (ch === '[') inClass = true
        else if (ch === ']') inClass = false
        else if (ch === '/' && !inClass) {
          validRegex = true
          j++
          while (j < len && /[a-z]/i.test(source[j])) j++
          break
        }
        j++
      }
      if (validRegex) {
        while (i < j) {
          pushSpace(i++)
        }
        prevSig = 'R'
        continue
      }
    }

    out[i] = c
    if (!/\s/.test(c)) {
      prevSig = c
    }
    i++
  }

  return out.join('')
}

const files = studioRoots.flatMap((dir) => walkFiles(dir))
if (files.length === 0) {
  console.error(`[check-studio-i18n] ERROR: No source files found under ${studioRoots.join(', ')}`)
  process.exit(1)
}

const hanViolations = []
const emojiViolations = []

for (const file of files) {
  const raw = fs.readFileSync(file, 'utf8')
  const cleaned = stripCommentsAndRegex(raw)
  const lines = cleaned.split(/\r?\n/)
  const rel = path.relative(repoRoot, file).replace(/\\/g, '/')

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx]
    const hanMatch = line.match(HAN_RE)
    if (hanMatch) {
      hanViolations.push({
        file: rel,
        line: idx + 1,
        col: (hanMatch.index ?? 0) + 1,
        snippet: line.trim().slice(0, 120)
      })
    }
    const emojiMatches = [...line.matchAll(EMOJI_RE)]
    if (emojiMatches.length > 0) {
      emojiViolations.push({
        file: rel,
        line: idx + 1,
        emojis: [...new Set(emojiMatches.map((m) => m[0]))].join(' '),
        snippet: line.trim().slice(0, 120)
      })
    }
  }
}

console.log(
  `[check-studio-i18n] Scanned ${files.length} files under apps/desktop/src/renderer/src/studio/ — ` +
    `hardcoded Chinese: ${hanViolations.length}, functional emojis: ${emojiViolations.length}`
)

if (hanViolations.length > 0) {
  console.error('\n[HARDCODED CHINESE VIOLATIONS]')
  for (const v of hanViolations.slice(0, 80)) {
    console.error(`  ${v.file}:${v.line}:${v.col}  ${v.snippet}`)
  }
  if (hanViolations.length > 80) {
    console.error(`  ... and ${hanViolations.length - 80} more`)
  }
}

if (emojiViolations.length > 0) {
  console.error('\n[FUNCTIONAL EMOJI VIOLATIONS]')
  for (const v of emojiViolations.slice(0, 80)) {
    console.error(`  ${v.file}:${v.line} [${v.emojis}]  ${v.snippet}`)
  }
  if (emojiViolations.length > 80) {
    console.error(`  ... and ${emojiViolations.length - 80} more`)
  }
}

if (hanViolations.length > 0 || emojiViolations.length > 0) {
  process.exit(1)
}

console.log('[check-studio-i18n] OK — 0 hardcoded Chinese strings, 0 functional emojis.')
