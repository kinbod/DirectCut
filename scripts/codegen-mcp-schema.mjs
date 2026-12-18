#!/usr/bin/env node
// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial
/**
 * DirectCut MCP Unified SSOT Schema Code Generator & Parity Checker (v2.0.0: 135 Tools, 5 Groups, 14 Aliases).
 *
 * Single Source of Truth:
 *   schemas/mcp-tools.ssot.json
 *
 * Generated Artifacts (zero-drift, deterministic LF output):
 *   1. native/mcp/include/directcut/mcp_generated_catalog.hpp
 *   2. apps/desktop/src/shared/mcpGeneratedCatalog.ts
 *
 * Usage:
 *   node scripts/codegen-mcp-schema.mjs --write
 *   node scripts/codegen-mcp-schema.mjs --check
 *   node scripts/codegen-mcp-schema.mjs --check-generated
 *   node scripts/codegen-mcp-schema.mjs --check --strict-cpp
 *   node scripts/codegen-mcp-schema.mjs --check-cpp
 *
 * Pure Node 22 ESM, zero third-party dependencies.
 */

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const DEFAULT_ROOT = resolve(__dirname, '..')

const SSOT_REL_PATH = join('schemas', 'mcp-tools.ssot.json')
const CPP_HEADER_REL_PATH = join('native', 'mcp', 'include', 'directcut', 'mcp_generated_catalog.hpp')
const TS_CATALOG_REL_PATH = join('apps', 'desktop', 'src', 'shared', 'mcpGeneratedCatalog.ts')
const CPP_SCHEMAS_REL_PATH = join('native', 'mcp', 'src', 'mcp_schemas.cpp')

const WAVE6_HELPER_TOOLS = ['separate_vocals', 'generate_speech', 'interactive_matte', 'manage_fx_packages']
const WAVE6_NEW_TOOLS = ['interactive_matte', 'manage_fx_packages']
// Strict per-literal byte guard (< 8000 B) well below MSVC C2026's 16,380 B limit
const MAX_SINGLE_TOOL_JSON_BYTES = 8000

function normalizeLf(text) {
  return String(text).replace(/\r\n/g, '\n')
}

export function computeSsotSha256(rawText) {
  return createHash('sha256').update(normalizeLf(rawText), 'utf8').digest('hex')
}

function escapeCppString(str) {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
}

function escapeTsSingleQuoted(str) {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
}

function toCppRawStringLiteral(text, delimiter = 'DC_SSOT') {
  const s = String(text)
  const closing = `)${delimiter}"`
  if (s.includes(closing)) {
    throw new Error(`Raw string literal payload unexpectedly contains delimiter ${closing}`)
  }
  return `R"${delimiter}(${s})${delimiter}"`
}

export function validateSsotSchema(ssot) {
  const errors = []
  if (!ssot || typeof ssot !== 'object') {
    return ['SSOT root must be a JSON object']
  }
  if (typeof ssot.version !== 'string' || ssot.version.trim().length === 0) {
    errors.push('Missing non-empty top-level "version"')
  }
  if (!Array.isArray(ssot.categories) || ssot.categories.length === 0) {
    errors.push('Missing non-empty top-level "categories" array')
  }
  if (!Array.isArray(ssot.groups) || ssot.groups.length === 0) {
    errors.push('Missing non-empty top-level "groups" array')
  }
  if (!Array.isArray(ssot.tools) || ssot.tools.length === 0) {
    errors.push('Missing non-empty top-level "tools" array')
    return errors
  }
  if (ssot.total !== ssot.tools.length) {
    errors.push(`Top-level total (${ssot.total}) does not match tools.length (${ssot.tools.length})`)
  }

  const catSet = new Set(Array.isArray(ssot.categories) ? ssot.categories : [])
  const groupSet = new Set(Array.isArray(ssot.groups) ? ssot.groups : [])
  const seenNames = new Set()

  for (let i = 0; i < ssot.tools.length; i++) {
    const t = ssot.tools[i]
    const label = `tools[${i}] (${t?.name || 'unnamed'})`
    if (!t || typeof t !== 'object') {
      errors.push(`${label}: entry must be an object`)
      continue
    }
    if (t.index !== i + 1) {
      errors.push(`${label}: expected index ${i + 1}, got ${t.index}`)
    }
    if (typeof t.name !== 'string' || !/^[a-z][a-z0-9_]*$/.test(t.name)) {
      errors.push(`${label}: invalid tool name`)
    } else if (seenNames.has(t.name)) {
      errors.push(`${label}: duplicate tool name "${t.name}"`)
    } else {
      seenNames.add(t.name)
    }
    if (typeof t.title !== 'string' || t.title.trim().length === 0) {
      errors.push(`${label}: missing title`)
    }
    if (typeof t.description !== 'string' || t.description.trim().length === 0) {
      errors.push(`${label}: missing description`)
    }
    if (!catSet.has(t.category)) {
      errors.push(`${label}: unknown category "${t.category}"`)
    }
    if (!groupSet.has(t.group)) {
      errors.push(`${label}: unknown group "${t.group}"`)
    }
    const schema = t.inputSchema
    if (!schema || schema.type !== 'object' || !schema.properties || typeof schema.properties !== 'object') {
      errors.push(`${label}: invalid inputSchema (must have type="object" and properties)`)
    }
    if (!Array.isArray(schema?.required)) {
      errors.push(`${label}: inputSchema.required must be an array`)
    } else if (schema?.properties) {
      for (const reqKey of schema.required) {
        if (!(reqKey in schema.properties)) {
          errors.push(`${label}: required property "${reqKey}" is not declared in properties`)
        }
      }
    }
    if (!t.annotations || typeof t.annotations.readOnlyHint !== 'boolean') {
      errors.push(`${label}: missing annotations.readOnlyHint boolean`)
    }
  }

  if (ssot.aliases !== undefined) {
    if (!Array.isArray(ssot.aliases)) {
      errors.push('Top-level "aliases" must be an array when present')
    } else {
      const seenAliases = new Set()
      for (let i = 0; i < ssot.aliases.length; i++) {
        const a = ssot.aliases[i]
        const alabel = `aliases[${i}] (${a?.oldName || 'unnamed'})`
        if (!a || typeof a !== 'object') {
          errors.push(`${alabel}: entry must be an object`)
          continue
        }
        if (typeof a.oldName !== 'string' || !/^[a-z][a-z0-9_]*$/.test(a.oldName)) {
          errors.push(`${alabel}: invalid oldName`)
        } else if (seenNames.has(a.oldName)) {
          errors.push(`${alabel}: alias oldName "${a.oldName}" collides with primary tool name`)
        } else if (seenAliases.has(a.oldName)) {
          errors.push(`${alabel}: duplicate alias oldName "${a.oldName}"`)
        } else {
          seenAliases.add(a.oldName)
        }
        if (typeof a.targetName !== 'string' || !seenNames.has(a.targetName)) {
          errors.push(`${alabel}: targetName "${a.targetName}" is not a declared primary tool`)
        }
        if (typeof a.removeIn !== 'string' || a.removeIn.trim().length === 0) {
          errors.push(`${alabel}: missing removeIn`)
        }
        if (typeof a.hint !== 'string' || a.hint.trim().length === 0) {
          errors.push(`${alabel}: missing hint`)
        }
      }
    }
  }

  return errors
}

export function loadSsotSchema(rootDir = DEFAULT_ROOT) {
  const ssotPath = join(rootDir, SSOT_REL_PATH)
  if (!existsSync(ssotPath)) {
    throw new Error(`SSOT file not found: ${ssotPath}`)
  }
  const rawText = normalizeLf(readFileSync(ssotPath, 'utf8'))
  const ssot = JSON.parse(rawText)
  const errors = validateSsotSchema(ssot)
  if (errors.length > 0) {
    throw new Error(`Invalid SSOT schema (${ssotPath}):\n  - ${errors.join('\n  - ')}`)
  }
  const sha256 = computeSsotSha256(rawText)
  return { ssot, sha256, ssotPath }
}

function buildMcpWireToolDefinition(tool) {
  return {
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: tool.inputSchema,
    annotations: {
      readOnlyHint: Boolean(tool.annotations.readOnlyHint),
      destructiveHint: Boolean(tool.annotations.destructiveHint),
      openWorldHint: Boolean(tool.annotations.openWorldHint)
    }
  }
}

export function measureToolJsonSizes(ssot) {
  let maxBytes = 0
  let maxToolName = ''
  const sizes = []
  for (const t of ssot.tools) {
    const wireDefJson = JSON.stringify(buildMcpWireToolDefinition(t))
    const bytes = Buffer.byteLength(wireDefJson, 'utf8')
    if (bytes >= MAX_SINGLE_TOOL_JSON_BYTES) {
      throw new Error(
        `Tool #${t.index} "${t.name}" wire JSON (${bytes} bytes) exceeds strict ${MAX_SINGLE_TOOL_JSON_BYTES}-byte MSVC C2026 safety limit`
      )
    }
    sizes.push({ index: t.index, name: t.name, bytes })
    if (bytes > maxBytes) {
      maxBytes = bytes
      maxToolName = t.name
    }
  }
  return { maxBytes, maxToolName, sizes }
}

export function renderCppHeader(ssot, sha256) {
  const tools = ssot.tools
  const groups = Array.isArray(ssot.groups) ? ssot.groups : []
  const aliases = Array.isArray(ssot.aliases) ? ssot.aliases : []
  const toolByName = new Map(tools.map((t, idx) => [t.name, { tool: t, arrayIndex: idx }]))

  const groupLines = groups
    .map((g, idx) => `    "${escapeCppString(g)}"${idx + 1 < groups.length ? ',' : ''}`)
    .join('\n')

  const nameLines = tools
    .map((t, idx) => {
      const comma = idx + 1 < tools.length ? ',' : ''
      return `    "${escapeCppString(t.name)}"${comma} // #${t.index}`
    })
    .join('\n')

  const catalogLines = tools
    .map((t, idx) => {
      const comma = idx + 1 < tools.length ? ',' : ''
      const ro = t.annotations.readOnlyHint ? 'true' : 'false'
      return `    ToolCatalogMeta{${t.index}u, "${escapeCppString(t.name)}", "${escapeCppString(t.title)}", "${escapeCppString(t.category)}", "${escapeCppString(t.group)}", ${ro}}${comma}`
    })
    .join('\n')

  const aliasLines = aliases
    .map((a, idx) => {
      const comma = idx + 1 < aliases.length ? ',' : ''
      return `    ToolAliasMeta{"${escapeCppString(a.oldName)}", "${escapeCppString(a.targetName)}", "${escapeCppString(a.removeIn)}", "${escapeCppString(a.hint)}"}${comma}`
    })
    .join('\n')

  const allToolJsonLines = tools
    .map((t, idx) => {
      const comma = idx + 1 < tools.length ? ',' : ''
      const wireDefJson = JSON.stringify(buildMcpWireToolDefinition(t))
      const bytes = Buffer.byteLength(wireDefJson, 'utf8')
      if (bytes >= MAX_SINGLE_TOOL_JSON_BYTES) {
        throw new Error(
          `Tool #${t.index} "${t.name}" wire JSON (${bytes} bytes) exceeds strict ${MAX_SINGLE_TOOL_JSON_BYTES}-byte MSVC C2026 safety limit`
        )
      }
      return `    // #${t.index} ${t.name} (${bytes} B)\n    ${toCppRawStringLiteral(wireDefJson)}${comma}`
    })
    .join('\n')

  const helperBlocks = []
  for (const name of WAVE6_HELPER_TOOLS) {
    const entry = toolByName.get(name)
    if (!entry) continue
    const { tool: t, arrayIndex } = entry
    const inputSchemaJson = JSON.stringify(t.inputSchema)
    helperBlocks.push(
      `// #${t.index} ${t.name} — canonical MCP tool definition & inputSchema JSON from SSOT\n` +
        `inline constexpr std::string_view kToolDefinitionJson_${name} =\n` +
        `    kSsotAllToolDefinitionJsons[${arrayIndex}u];\n` +
        `inline constexpr std::string_view kInputSchemaJson_${name} =\n` +
        `    ${toCppRawStringLiteral(inputSchemaJson)};`
    )
  }

  const newToolArrayEntries = WAVE6_NEW_TOOLS.filter((n) => toolByName.has(n))
    .map((n) => `    kToolDefinitionJson_${n}`)
    .join(',\n')

  return [
    '// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut',
    '// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial',
    '//',
    '// AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY.',
    '// Source of Truth: schemas/mcp-tools.ssot.json',
    '// Regenerate via:  node scripts/codegen-mcp-schema.mjs --write',
    '',
    '#pragma once',
    '',
    '#include <array>',
    '#include <cstddef>',
    '#include <string_view>',
    '',
    'namespace directcut::mcp_ssot {',
    '',
    `inline constexpr const char* kSsotVersion = "${escapeCppString(ssot.version)}";`,
    `inline constexpr std::size_t kSsotMcpToolCount = ${tools.length}u;`,
    `inline constexpr std::size_t kSsotGroupCount = ${groups.length}u;`,
    `inline constexpr std::size_t kSsotAliasCount = ${aliases.length}u;`,
    `inline constexpr const char* kSsotSchemaSha256 = "${sha256}";`,
    '',
    'inline constexpr std::array<std::string_view, kSsotGroupCount> kSsotGroups = {',
    groupLines,
    '};',
    '',
    'inline constexpr std::array<std::string_view, kSsotMcpToolCount> kSsotToolNames = {',
    nameLines,
    '};',
    '',
    'struct ToolCatalogMeta {',
    '    std::size_t index;',
    '    std::string_view name;',
    '    std::string_view title;',
    '    std::string_view category;',
    '    std::string_view group;',
    '    bool read_only;',
    '};',
    '',
    'inline constexpr std::array<ToolCatalogMeta, kSsotMcpToolCount> kSsotToolCatalog = {',
    catalogLines,
    '};',
    '',
    'struct ToolAliasMeta {',
    '    std::string_view old_name;',
    '    std::string_view target_name;',
    '    std::string_view remove_in;',
    '    std::string_view hint;',
    '};',
    '',
    'inline constexpr std::array<ToolAliasMeta, kSsotAliasCount> kSsotToolAliases = {',
    aliasLines,
    '};',
    '',
    'inline constexpr const ToolCatalogMeta* find_ssot_tool(std::string_view name) noexcept {',
    '    for (const auto& entry : kSsotToolCatalog) {',
    '        if (entry.name == name) return &entry;',
    '    }',
    '    return nullptr;',
    '}',
    '',
    'inline constexpr bool is_ssot_tool_name(std::string_view name) noexcept {',
    '    return find_ssot_tool(name) != nullptr;',
    '}',
    '',
    'inline constexpr const ToolAliasMeta* find_ssot_alias(std::string_view old_name) noexcept {',
    '    for (const auto& entry : kSsotToolAliases) {',
    '        if (entry.old_name == old_name) return &entry;',
    '    }',
    '    return nullptr;',
    '}',
    '',
    'inline constexpr std::size_t count_ssot_tools_in_group(std::string_view group) noexcept {',
    '    std::size_t n = 0;',
    '    for (const auto& entry : kSsotToolCatalog) {',
    '        if (entry.group == group) ++n;',
    '    }',
    '    return n;',
    '}',
    '',
    '// Full 100% SSOT compact MCP wire tool definitions (each literal strictly < 8000 B for MSVC C2026 safety)',
    'inline constexpr std::array<std::string_view, kSsotMcpToolCount> kSsotAllToolDefinitionJsons = {',
    allToolJsonLines,
    '};',
    '',
    'inline constexpr std::string_view get_ssot_tool_definition_json(std::size_t index) noexcept {',
    '    return (index < kSsotAllToolDefinitionJsons.size()) ? kSsotAllToolDefinitionJsons[index] : std::string_view{};',
    '}',
    '',
    'inline constexpr std::string_view find_ssot_tool_definition_json(std::string_view name) noexcept {',
    '    for (std::size_t i = 0; i < kSsotMcpToolCount; ++i) {',
    '        if (kSsotToolNames[i] == name) {',
    '            return kSsotAllToolDefinitionJsons[i];',
    '        }',
    '    }',
    '    return std::string_view{};',
    '}',
    '',
    ...helperBlocks,
    '',
    `inline constexpr std::array<std::string_view, ${WAVE6_NEW_TOOLS.length}u> kWave6NewToolDefinitionJsons = {`,
    newToolArrayEntries,
    '};',
    '',
    '} // namespace directcut::mcp_ssot',
    '',
    'namespace directcut {',
    'using mcp_ssot::kSsotVersion;',
    'using mcp_ssot::kSsotMcpToolCount;',
    'using mcp_ssot::kSsotGroupCount;',
    'using mcp_ssot::kSsotAliasCount;',
    'using mcp_ssot::kSsotSchemaSha256;',
    'using mcp_ssot::kSsotGroups;',
    'using mcp_ssot::kSsotToolNames;',
    'using mcp_ssot::kSsotToolCatalog;',
    'using mcp_ssot::kSsotToolAliases;',
    'using mcp_ssot::find_ssot_tool;',
    'using mcp_ssot::find_ssot_alias;',
    'using mcp_ssot::count_ssot_tools_in_group;',
    'using mcp_ssot::kSsotAllToolDefinitionJsons;',
    'using mcp_ssot::get_ssot_tool_definition_json;',
    'using mcp_ssot::find_ssot_tool_definition_json;',
    '} // namespace directcut',
    ''
  ].join('\n')
}

export function renderTsCatalog(ssot, sha256) {
  const tools = ssot.tools
  const categories = ssot.categories
  const groups = Array.isArray(ssot.groups) ? ssot.groups : []
  const aliases = Array.isArray(ssot.aliases) ? ssot.aliases : []

  const catTupleLines = categories
    .map((c, idx) => `  '${escapeTsSingleQuoted(c)}'${idx + 1 < categories.length ? ',' : ''}`)
    .join('\n')

  const groupTupleLines = groups
    .map((g, idx) => `  '${escapeTsSingleQuoted(g)}'${idx + 1 < groups.length ? ',' : ''}`)
    .join('\n')

  const toolNameUnion = tools.map((t) => `  | '${escapeTsSingleQuoted(t.name)}'`).join('\n')

  const toolMetaLines = tools
    .map((t, idx) => {
      const comma = idx + 1 < tools.length ? ',' : ''
      const reqList = (t.inputSchema.required || []).map((k) => `'${escapeTsSingleQuoted(k)}'`).join(', ')
      const paramList = Object.keys(t.inputSchema.properties || {})
        .map((k) => `'${escapeTsSingleQuoted(k)}'`)
        .join(', ')
      return [
        '  {',
        `    index: ${t.index},`,
        `    name: '${escapeTsSingleQuoted(t.name)}',`,
        `    title: '${escapeTsSingleQuoted(t.title)}',`,
        `    category: '${escapeTsSingleQuoted(t.category)}',`,
        `    group: '${escapeTsSingleQuoted(t.group)}',`,
        `    description: '${escapeTsSingleQuoted(t.description)}',`,
        `    readOnlyHint: ${t.annotations.readOnlyHint ? 'true' : 'false'},`,
        `    requiredParams: [${reqList}],`,
        `    paramNames: [${paramList}]`,
        `  }${comma}`
      ].join('\n')
    })
    .join('\n')

  const aliasMetaLines = aliases
    .map((a, idx) => {
      const comma = idx + 1 < aliases.length ? ',' : ''
      return [
        '  {',
        `    oldName: '${escapeTsSingleQuoted(a.oldName)}',`,
        `    targetName: '${escapeTsSingleQuoted(a.targetName)}',`,
        `    removeIn: '${escapeTsSingleQuoted(a.removeIn)}',`,
        `    hint: '${escapeTsSingleQuoted(a.hint)}'`,
        `  }${comma}`
      ].join('\n')
    })
    .join('\n')

  const byCategoryEntries = categories
    .map((cat, idx) => {
      const comma = idx + 1 < categories.length ? ',' : ''
      return `  ${cat}: MCP_SSOT_TOOLS.filter((tool) => tool.category === '${escapeTsSingleQuoted(cat)}')${comma}`
    })
    .join('\n')

  const byGroupEntries = groups
    .map((grp, idx) => {
      const comma = idx + 1 < groups.length ? ',' : ''
      return `  ${grp}: MCP_SSOT_TOOLS.filter((tool) => tool.group === '${escapeTsSingleQuoted(grp)}')${comma}`
    })
    .join('\n')

  return [
    '// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut',
    '// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial',
    '//',
    '// AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY.',
    '// Source of Truth: schemas/mcp-tools.ssot.json',
    '// Regenerate via:  node scripts/codegen-mcp-schema.mjs --write',
    '',
    '/**',
    ' * DirectCut SSOT MCP Tool Catalog (Zero-Drift Generated Metadata).',
    ' * Zero Electron/DOM/runtime dependencies so Node 22 `--experimental-strip-types`,',
    ' * Vite, and TypeScript (`strict: true`) all load cleanly.',
    ' */',
    '',
    `export const MCP_SSOT_VERSION = '${escapeTsSingleQuoted(ssot.version)}' as const`,
    `export const MCP_SSOT_TOOL_COUNT = ${tools.length} as const`,
    `export const MCP_SSOT_GROUP_COUNT = ${groups.length} as const`,
    `export const MCP_SSOT_ALIAS_COUNT = ${aliases.length} as const`,
    `export const MCP_SSOT_SHA256 = '${sha256}' as const`,
    '',
    'export const MCP_TOOL_CATEGORIES = [',
    catTupleLines,
    '] as const',
    '',
    'export type McpToolCategory = (typeof MCP_TOOL_CATEGORIES)[number]',
    '',
    'export const MCP_TOOL_GROUPS = [',
    groupTupleLines,
    '] as const',
    '',
    'export type McpToolGroup = (typeof MCP_TOOL_GROUPS)[number]',
    '',
    'export type McpToolName =',
    toolNameUnion,
    '',
    'export interface McpSsotToolMeta {',
    '  readonly index: number',
    '  readonly name: McpToolName',
    '  readonly title: string',
    '  readonly category: McpToolCategory',
    '  readonly group: McpToolGroup',
    '  readonly description: string',
    '  readonly readOnlyHint: boolean',
    '  readonly requiredParams: readonly string[]',
    '  readonly paramNames: readonly string[]',
    '}',
    '',
    'export interface McpToolAliasMeta {',
    '  readonly oldName: string',
    '  readonly targetName: McpToolName',
    '  readonly removeIn: string',
    '  readonly hint: string',
    '}',
    '',
    'export const MCP_SSOT_TOOLS: readonly McpSsotToolMeta[] = [',
    toolMetaLines,
    '] as const',
    '',
    'export const MCP_SSOT_TOOL_NAMES: readonly McpToolName[] = MCP_SSOT_TOOLS.map((tool) => tool.name)',
    '',
    'export const MCP_SSOT_TOOL_MAP: Readonly<Record<string, McpSsotToolMeta>> = Object.fromEntries(',
    '  MCP_SSOT_TOOLS.map((tool) => [tool.name, tool])',
    ')',
    '',
    'export const MCP_SSOT_TOOLS_BY_CATEGORY: Readonly<Record<McpToolCategory, readonly McpSsotToolMeta[]>> = {',
    byCategoryEntries,
    '}',
    '',
    'export const MCP_SSOT_TOOLS_BY_GROUP: Readonly<Record<McpToolGroup, readonly McpSsotToolMeta[]>> = {',
    byGroupEntries,
    '}',
    '',
    'export const MCP_TOOL_ALIASES: readonly McpToolAliasMeta[] = [',
    aliasMetaLines,
    '] as const',
    '',
    'export const MCP_TOOL_ALIAS_MAP: Readonly<Record<string, McpToolAliasMeta>> = Object.fromEntries(',
    '  MCP_TOOL_ALIASES.map((alias) => [alias.oldName, alias])',
    ')',
    '',
    'export function isMcpSsotToolName(name: string): name is McpToolName {',
    '  return Object.prototype.hasOwnProperty.call(MCP_SSOT_TOOL_MAP, name)',
    '}',
    '',
    'export function resolveMcpToolAlias(name: string): McpToolAliasMeta | undefined {',
    '  return Object.prototype.hasOwnProperty.call(MCP_TOOL_ALIAS_MAP, name) ? MCP_TOOL_ALIAS_MAP[name] : undefined',
    '}',
    ''
  ].join('\n')
}

function stripCppComments(cppSource) {
  return String(cppSource || '')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
}

export function isCppSchemaFullSsotDriven(cppSource) {
  const code = stripCppComments(cppSource)
  return /\bkSsotAllToolDefinitionJsons\b/.test(code)
}

export function extractCppSchemaToolNames(cppSource, ssotTools = null) {
  const src = String(cppSource || '')
  const code = stripCppComments(src)
  const found = new Set()

  // Full SSOT-driven mode: mcp_schemas.cpp iterates over kSsotAllToolDefinitionJsons
  if (isCppSchemaFullSsotDriven(src) && Array.isArray(ssotTools)) {
    for (const t of ssotTools) {
      if (t && typeof t.name === 'string') {
        found.add(t.name)
      }
    }
  }

  // Match explicit make_tool("tool_name", ...) definitions (also detects any stray extra tools)
  const makeToolRe = /make_tool\(\s*"([a-z][a-z0-9_]*)"/g
  let m
  while ((m = makeToolRe.exec(code)) !== null) {
    found.add(m[1])
  }

  // Match SSOT helper references kToolDefinitionJson_<tool_name>
  const helperRe = /kToolDefinitionJson_([a-z][a-z0-9_]*)/g
  while ((m = helperRe.exec(code)) !== null) {
    found.add(m[1])
  }

  // Match bulk loop over kWave6NewToolDefinitionJsons
  if (/\bkWave6NewToolDefinitionJsons\b/.test(code)) {
    for (const name of WAVE6_NEW_TOOLS) {
      found.add(name)
    }
  }

  return Array.from(found)
}

export function checkCppSchemaParity(rootDir = DEFAULT_ROOT, ssot) {
  const cppPath = join(rootDir, CPP_SCHEMAS_REL_PATH)
  if (!existsSync(cppPath)) {
    return {
      ok: false,
      cppPath,
      ssotFullDriven: false,
      implementedCount: 0,
      expectedCount: ssot.tools.length,
      missing: ssot.tools.map((t) => t.name),
      extra: []
    }
  }
  const cppSrc = readFileSync(cppPath, 'utf8')
  const ssotFullDriven = isCppSchemaFullSsotDriven(cppSrc)
  const cppNames = new Set(extractCppSchemaToolNames(cppSrc, ssot.tools))
  const ssotNames = new Set(ssot.tools.map((t) => t.name))

  const missing = ssot.tools.map((t) => t.name).filter((name) => !cppNames.has(name))
  const extra = Array.from(cppNames).filter((name) => !ssotNames.has(name))

  return {
    ok: missing.length === 0 && extra.length === 0,
    cppPath,
    ssotFullDriven,
    implementedCount: ssot.tools.length - missing.length,
    expectedCount: ssot.tools.length,
    missing,
    extra
  }
}

export function runCodegen({ rootDir = DEFAULT_ROOT, write = false, check = false, strictCpp = false } = {}) {
  const { ssot, sha256 } = loadSsotSchema(rootDir)
  const sizeStats = measureToolJsonSizes(ssot)
  const expectedCpp = normalizeLf(renderCppHeader(ssot, sha256))
  const expectedTs = normalizeLf(renderTsCatalog(ssot, sha256))

  const cppOutPath = join(rootDir, CPP_HEADER_REL_PATH)
  const tsOutPath = join(rootDir, TS_CATALOG_REL_PATH)

  if (write) {
    mkdirSync(dirname(cppOutPath), { recursive: true })
    mkdirSync(dirname(tsOutPath), { recursive: true })
    writeFileSync(cppOutPath, expectedCpp, 'utf8')
    writeFileSync(tsOutPath, expectedTs, 'utf8')
    return {
      ok: true,
      mode: 'write',
      version: ssot.version,
      total: ssot.total,
      sha256,
      maxToolJsonBytes: sizeStats.maxBytes,
      maxToolJsonName: sizeStats.maxToolName,
      written: [CPP_HEADER_REL_PATH, TS_CATALOG_REL_PATH]
    }
  }

  const diffs = []
  if (!existsSync(cppOutPath)) {
    diffs.push(`Missing generated file: ${CPP_HEADER_REL_PATH}`)
  } else {
    const actualCpp = normalizeLf(readFileSync(cppOutPath, 'utf8'))
    if (actualCpp !== expectedCpp) {
      diffs.push(`Out-of-sync generated file: ${CPP_HEADER_REL_PATH} (run --write to update)`)
    }
  }

  if (!existsSync(tsOutPath)) {
    diffs.push(`Missing generated file: ${TS_CATALOG_REL_PATH}`)
  } else {
    const actualTs = normalizeLf(readFileSync(tsOutPath, 'utf8'))
    if (actualTs !== expectedTs) {
      diffs.push(`Out-of-sync generated file: ${TS_CATALOG_REL_PATH} (run --write to update)`)
    }
  }

  const cppParity = checkCppSchemaParity(rootDir, ssot)
  if (strictCpp && !cppParity.ok) {
    if (cppParity.missing.length > 0) {
      diffs.push(`native/mcp/src/mcp_schemas.cpp missing SSOT tool(s): ${cppParity.missing.join(', ')}`)
    }
    if (cppParity.extra.length > 0) {
      diffs.push(`native/mcp/src/mcp_schemas.cpp has undeclared tool(s) not in SSOT: ${cppParity.extra.join(', ')}`)
    }
  }

  return {
    ok: diffs.length === 0,
    mode: strictCpp ? 'check+strict-cpp' : check ? 'check' : 'check',
    version: ssot.version,
    total: ssot.total,
    sha256,
    maxToolJsonBytes: sizeStats.maxBytes,
    maxToolJsonName: sizeStats.maxToolName,
    diffs,
    cppParity
  }
}

function parseFlags(argv) {
  const flags = {
    write: false,
    check: false,
    strictCpp: false
  }
  for (const a of argv) {
    if (a === '--write') flags.write = true
    else if (a === '--check' || a === '--check-generated') flags.check = true
    else if (a === '--strict-cpp' || a === '--check-cpp') {
      flags.check = true
      flags.strictCpp = true
    } else if (a === '--help' || a === '-h') {
      console.log(
        'Usage: node scripts/codegen-mcp-schema.mjs [--write | --check | --check-generated | --check --strict-cpp | --check-cpp]'
      )
      process.exit(0)
    } else {
      throw new Error(`Unknown flag: ${a}`)
    }
  }
  if (!flags.write && !flags.check) {
    flags.check = true
  }
  return flags
}

function main() {
  const flags = parseFlags(process.argv.slice(2))
  const res = runCodegen({
    rootDir: DEFAULT_ROOT,
    write: flags.write,
    check: flags.check,
    strictCpp: flags.strictCpp
  })

  if (res.mode === 'write') {
    console.log(
      `[codegen-mcp-schema] WROTE ${res.total} tools (v${res.version}, sha256=${res.sha256.slice(0, 12)}, max_tool_json=${res.maxToolJsonBytes}B [${res.maxToolJsonName}]): ` +
        res.written.join(', ')
    )
    return
  }

  if (!res.ok) {
    console.error(`[codegen-mcp-schema] PARITY CHECK FAILED (${res.mode}):`)
    for (const d of res.diffs) console.error(`  - ${d}`)
    process.exitCode = 1
    return
  }

  const cppInfo = res.cppParity.ok
    ? `mcp_schemas.cpp=${res.cppParity.implementedCount}/${res.cppParity.expectedCount} (100% synced, ssot_full_driven=${res.cppParity.ssotFullDriven})`
    : `mcp_schemas.cpp=${res.cppParity.implementedCount}/${res.cppParity.expectedCount} (ssot_full_driven=${res.cppParity.ssotFullDriven}, pending: ${res.cppParity.missing.join(', ')})`

  console.log(
    `[codegen-mcp-schema] OK (${res.mode}): total=${res.total} v${res.version} sha256=${res.sha256.slice(0, 12)} max_tool_json=${res.maxToolJsonBytes}B [${res.maxToolJsonName}] | ${cppInfo}`
  )
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(__filename)) {
  try {
    main()
  } catch (err) {
    console.error(`[codegen-mcp-schema] ERROR: ${err instanceof Error ? err.message : String(err)}`)
    process.exitCode = 1
  }
}
