#!/usr/bin/env node
// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * Static `data-testid` conflict gate for `apps/desktop/src/renderer/src/**`.
 *
 * Scans every `.ts` and `.tsx` source file under `apps/desktop/src/renderer/src/`
 * (excluding `__tests__`, `*.test.*`, and comments) for static JSX `data-testid="..."`
 * / `data-testid={'...'}` definitions (ignoring CSS attribute selectors like
 * `[data-testid="..."]`).
 *
 * Fails with exit code 1 if:
 *   1. Any static `data-testid` appears in both `studio/` and non-`studio/` components.
 *   2. Any static `data-testid` appears in 2+ distinct components outside the explicitly
 *      verified mutually-exclusive legacy-compatibility table below (where the legacy
 *      v1.x component is unmounted or strictly mutually exclusive with the active v2.0
 *      component, and existing stable DC/shell E2E selectors are intentionally preserved).
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const srcRoot = path.join(repoRoot, 'apps', 'desktop', 'src', 'renderer', 'src')
const verbose = process.argv.includes('--verbose')

/**
 * Exact two-file legacy-compat pairs verified to never co-mount on screen.
 * Adding a 3rd file or any studio/ overlap immediately fails this gate.
 */
const VERIFIED_MUTUALLY_EXCLUSIVE_ALLOWLIST = new Map([
  [
    'top-bar-mcp',
    {
      files: ['components/TopTitleBar.tsx', 'shell/StatusBar.tsx'],
      reason: 'v1.x TopTitleBar is unmounted; v2.0 StatusBar preserves stable DC E2E testid'
    }
  ],
  [
    'top-bar-settings',
    {
      files: ['components/TopTitleBar.tsx', 'shell/StageRail.tsx'],
      reason: 'v1.x TopTitleBar is unmounted; v2.0 StageRail preserves stable DC E2E testid'
    }
  ],
  [
    'media-library-pane',
    {
      files: ['components/MediaLibraryPane.tsx', 'components/ResourceDockPane.tsx'],
      reason: 'ResourceDockPane renders MediaLibraryPane with embedded=true (omitting its outer testid)'
    }
  ],
  [
    'magic-bar-input',
    {
      files: ['components/MagicBar.tsx', 'shell/CommandPalette.tsx'],
      reason: 'Legacy MagicBar and v2.0 CommandPalette are mutually exclusive modals preserving stable E2E selector'
    }
  ],
  [
    'magic-effort-chip',
    {
      files: ['components/MagicBar.tsx', 'shell/CommandPalette.tsx'],
      reason: 'Legacy MagicBar and v2.0 CommandPalette are mutually exclusive modals preserving stable E2E selector'
    }
  ],
  [
    'magic-engine-mode',
    {
      files: ['components/MagicBar.tsx', 'shell/CommandPalette.tsx'],
      reason: 'Legacy MagicBar and v2.0 CommandPalette are mutually exclusive modals preserving stable E2E selector'
    }
  ],
  [
    'magic-engine-local',
    {
      files: ['components/MagicBar.tsx', 'shell/CommandPalette.tsx'],
      reason: 'Legacy MagicBar and v2.0 CommandPalette are mutually exclusive modals preserving stable E2E selector'
    }
  ],
  [
    'magic-engine-cli',
    {
      files: ['components/MagicBar.tsx', 'shell/CommandPalette.tsx'],
      reason: 'Legacy MagicBar and v2.0 CommandPalette are mutually exclusive modals preserving stable E2E selector'
    }
  ],
  [
    'magic-engine-api',
    {
      files: ['components/MagicBar.tsx', 'shell/CommandPalette.tsx'],
      reason: 'Legacy MagicBar and v2.0 CommandPalette are mutually exclusive modals preserving stable E2E selector'
    }
  ]
])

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

function stripCommentsPreservingLines(source) {
  const len = source.length
  const out = new Array(len)
  let i = 0
  const pushSpace = (idx) => {
    out[idx] = source[idx] === '\n' || source[idx] === '\r' ? source[idx] : ' '
  }
  while (i < len) {
    const c = source[i]
    const next = source[i + 1]
    if (c === '/' && next === '/') {
      while (i < len && source[i] !== '\n') pushSpace(i++)
      continue
    }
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
    if (c === "'" || c === '"') {
      const q = c
      out[i] = source[i++]
      while (i < len) {
        const ch = source[i]
        out[i] = ch
        i++
        if (ch === '\\' && i < len) {
          out[i] = source[i++]
          continue
        }
        if (ch === q) break
      }
      continue
    }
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
      continue
    }
    out[i] = c
    i++
  }
  return out.join('')
}

const files = walkFiles(srcRoot)
if (files.length === 0) {
  console.error(`[check-testid-conflicts] ERROR: No source files found under ${srcRoot}`)
  process.exit(1)
}

/** @type {Map<string, Array<{ file: string, line: number }>>} */
const testidMap = new Map()
const STATIC_TESTID_RE = /(?<![\[a-zA-Z0-9_-])data-testid\s*=\s*(?:["']([^"']+)["']|\{\s*["']([^"']+)["']\s*\})/g

for (const file of files) {
  const raw = fs.readFileSync(file, 'utf8')
  const cleaned = stripCommentsPreservingLines(raw)
  const lines = cleaned.split(/\r?\n/)
  const rel = path.relative(srcRoot, file).replace(/\\/g, '/')

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx]
    STATIC_TESTID_RE.lastIndex = 0
    let match
    while ((match = STATIC_TESTID_RE.exec(line)) !== null) {
      const id = match[1] || match[2]
      if (!id) continue
      if (!testidMap.has(id)) testidMap.set(id, [])
      testidMap.get(id).push({ file: rel, line: idx + 1 })
    }
  }
}

const conflicts = []
const verifiedCompat = []

for (const [id, locs] of testidMap.entries()) {
  const uniqueFiles = [...new Set(locs.map((l) => l.file))].sort()
  if (uniqueFiles.length < 2) continue

  const hasStudio = uniqueFiles.some((f) => f.startsWith('studio/'))
  const hasNonStudio = uniqueFiles.some((f) => !f.startsWith('studio/'))

  const allow = VERIFIED_MUTUALLY_EXCLUSIVE_ALLOWLIST.get(id)
  const exactAllowMatch =
    !hasStudio &&
    allow &&
    allow.files.length === uniqueFiles.length &&
    [...allow.files].sort().every((f, idx) => f === uniqueFiles[idx])

  if (exactAllowMatch) {
    verifiedCompat.push({ id, files: uniqueFiles, locs, reason: allow.reason })
  } else {
    conflicts.push({
      id,
      files: uniqueFiles,
      locs,
      crossDomain: hasStudio && hasNonStudio
    })
  }
}

conflicts.sort((a, b) => a.id.localeCompare(b.id))
verifiedCompat.sort((a, b) => a.id.localeCompare(b.id))

console.log(
  `[check-testid-conflicts] Scanned ${files.length} files, ${testidMap.size} unique static data-testid values — ` +
    `conflicts: ${conflicts.length} (verified mutually-exclusive legacy compat pairs: ${verifiedCompat.length})`
)

if (verbose && verifiedCompat.length > 0) {
  console.log('\n[VERIFIED MUTUALLY-EXCLUSIVE COMPATIBILITY PAIRS]')
  for (const item of verifiedCompat) {
    console.log(`  ${item.id}: ${item.locs.map((l) => `${l.file}:${l.line}`).join(', ')} (${item.reason})`)
  }
}

if (conflicts.length > 0) {
  console.error('\n[DATA-TESTID CONFLICTS]')
  for (const c of conflicts) {
    const tag = c.crossDomain ? '[STUDIO/EDIT COLLISION]' : '[DUPLICATE]'
    console.error(`  ${tag} ${c.id} => ${c.locs.map((l) => `${l.file}:${l.line}`).join(', ')}`)
  }
  process.exit(1)
}

console.log('[check-testid-conflicts] OK — 0 data-testid conflicts.')
