#!/usr/bin/env node
// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(__dirname, '..')
export const DEFAULT_HTTP_ENDPOINT = 'http://127.0.0.1:47920/mcp'
export const MCP_SERVER_NAME = 'directcut'
export const LEGACY_MCP_SERVER_NAME = 'directstudio'

export const SUPPORTED_HOSTS = [
  { id: 'agy', label: 'Antigravity', key: 'mcpServers', format: 'json' },
  { id: 'codex', label: 'Codex CLI (GPT-6.3 Astra)', key: 'mcp_servers', format: 'toml' },
  { id: 'claude', label: 'Claude Code', key: 'mcpServers', format: 'json' },
  { id: 'claude-desktop', label: 'Claude Desktop', key: 'mcpServers', format: 'json' },
  { id: 'dsh', label: 'DeepSeek Harness (DSH)', key: 'mcpServers', format: 'json' },
  { id: 'workbuddy', label: 'WorkBuddy', key: 'mcpServers', format: 'json' },
  { id: 'cursor', label: 'Cursor', key: 'mcpServers', format: 'json' },
  { id: 'opencode', label: 'OpenCode', key: 'mcp', format: 'json' },
  { id: 'gemini', label: 'Gemini CLI', key: 'mcpServers', format: 'json' },
  { id: 'kimi', label: 'Kimi Code', key: 'mcpServers', format: 'json' },
  { id: 'hermes', label: 'Hermes', key: 'mcpServers', format: 'json' },
  { id: 'qwen', label: 'Qwen Code', key: 'mcpServers', format: 'json' }
]

export function normalizeHost(raw = '') {
  const k = String(raw).trim().toLowerCase()
  if (k === 'antigravity') return 'agy'
  if (k === 'claude-code' || k === 'claudecode') return 'claude'
  if (k === 'claudedesktop' || k === 'claude_desktop') return 'claude-desktop'
  if (k === 'deepseek' || k === 'deepseek-harness') return 'dsh'
  if (k === 'kimi-code' || k === 'kimicode') return 'kimi'
  if (k === 'qwen-code' || k === 'qwencode') return 'qwen'
  if (k === 'gemini-cli') return 'gemini'
  if (k === 'cursor-agent') return 'cursor'
  return k
}

export function locateCliExe(customCliPath) {
  if (customCliPath && existsSync(customCliPath)) return path.resolve(customCliPath)
  const exeName = process.platform === 'win32' ? 'directcut-cli.exe' : 'directcut-cli'
  const cands = [
    path.join(REPO_ROOT, 'native', 'build', 'cli', 'Release', exeName),
    path.join(REPO_ROOT, 'native', 'build', 'cli', exeName),
    path.join(REPO_ROOT, 'dist', 'win-unpacked', 'resources', 'native', exeName)
  ]
  for (const c of cands) {
    if (existsSync(c)) return c
  }
  return cands[0]
}

export function defaultHostConfigPath(host, homeDir = os.homedir(), appDataDir = process.env.APPDATA || path.join(homeDir, 'AppData', 'Roaming')) {
  const h = normalizeHost(host)
  switch (h) {
    case 'agy':
      return path.join(homeDir, '.gemini', 'antigravity', 'mcp_config.json')
    case 'claude':
      return path.join(homeDir, '.claude.json')
    case 'claude-desktop':
      return process.platform === 'darwin'
        ? path.join(homeDir, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')
        : path.join(appDataDir, 'Claude', 'claude_desktop_config.json')
    case 'codex':
      return path.join(homeDir, '.codex', 'config.toml')
    case 'dsh':
      return path.join(homeDir, '.dsh', 'mcp.json')
    case 'workbuddy':
      return path.join(homeDir, '.workbuddy', 'mcp.json')
    case 'cursor':
      return path.join(homeDir, '.cursor', 'mcp.json')
    case 'opencode':
      return path.join(homeDir, '.config', 'opencode', 'opencode.json')
    case 'gemini':
      return path.join(homeDir, '.gemini', 'settings.json')
    case 'kimi':
      return path.join(homeDir, '.kimi', 'mcp.json')
    case 'hermes':
      return path.join(homeDir, '.hermes', 'config.json')
    case 'qwen':
      return path.join(homeDir, '.qwen', 'settings.json')
    default:
      throw new Error(`Unsupported host "${host}". Supported: ${SUPPORTED_HOSTS.map((x) => x.id).join(', ')}`)
  }
}

export function defaultHostSkillsDir(host, homeDir = os.homedir()) {
  const h = normalizeHost(host)
  switch (h) {
    case 'agy':
      return path.join(homeDir, '.gemini', 'antigravity', 'skills')
    case 'codex':
      return path.join(homeDir, '.codex', 'skills')
    case 'claude':
    case 'claude-desktop':
      return path.join(homeDir, '.claude', 'skills')
    case 'dsh':
      return path.join(homeDir, '.dsh', 'skills')
    case 'workbuddy':
      return path.join(homeDir, '.workbuddy', 'skills')
    case 'cursor':
      return path.join(homeDir, '.cursor', 'skills')
    case 'opencode':
      return path.join(homeDir, '.config', 'opencode', 'skills')
    case 'gemini':
      return path.join(homeDir, '.gemini', 'skills')
    case 'kimi':
      return path.join(homeDir, '.kimi', 'skills')
    case 'hermes':
      return path.join(homeDir, '.hermes', 'skills')
    case 'qwen':
      return path.join(homeDir, '.qwen', 'skills')
    default:
      return path.join(homeDir, '.agents', 'skills')
  }
}

function copyDirRecursiveSync(srcDir, dstDir) {
  mkdirSync(dstDir, { recursive: true })
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name)
    const dstPath = path.join(dstDir, entry.name)
    if (entry.isDirectory()) {
      copyDirRecursiveSync(srcPath, dstPath)
    } else if (entry.isFile()) {
      copyFileSync(srcPath, dstPath)
    }
  }
}

export function installDirectCutSkills(host, opts = {}) {
  const skillsSrcRoot = opts.skillsRoot || path.join(REPO_ROOT, 'skills')
  const homeDir = opts.homeDir || os.homedir()
  const destRoot = opts.skillsDest || defaultHostSkillsDir(host, homeDir)
  const dryRun = Boolean(opts.dryRun)
  const skillNames = ['directcut-editor', 'directstudio-director', 'directstudio-short-drama']
  const installed = []
  for (const name of skillNames) {
    const src = path.join(skillsSrcRoot, name)
    if (!existsSync(src)) continue
    const dst = path.join(destRoot, name)
    if (!dryRun) {
      copyDirRecursiveSync(src, dst)
    }
    installed.push(dst)
  }
  return { ok: true, host: normalizeHost(host), destRoot, installed }
}

// Backward-compatible export alias
export const installDirectStudioSkills = installDirectCutSkills

export function buildDirectCutEntry(host, transport = 'stdio', opts = {}) {
  const h = normalizeHost(host)
  const baseEndpoint = opts.endpoint || DEFAULT_HTTP_ENDPOINT
  const groups = typeof opts.groups === 'string' && opts.groups.trim() ? opts.groups.trim() : ''
  const endpoint = groups && !baseEndpoint.includes('groups=')
    ? `${baseEndpoint}${baseEndpoint.includes('?') ? '&' : '?'}groups=${encodeURIComponent(groups)}`
    : baseEndpoint
  const cliExe = locateCliExe(opts.cliExe)
  const cliArgs = groups ? ['--mcp', `--groups=${groups}`] : ['--mcp']
  if (h === 'opencode') {
    return transport === 'http'
      ? { type: 'remote', url: endpoint, enabled: true }
      : { type: 'local', command: [cliExe, ...cliArgs], enabled: true }
  }
  if (transport === 'http') {
    return { url: endpoint }
  }
  return { command: cliExe, args: cliArgs }
}

// Backward-compatible export alias
export const buildDirectStudioEntry = buildDirectCutEntry

export function patchJsonMcpFile(rawText, rootKey, serverName, entry, uninstall = false, migrateLegacy = true) {
  let obj = {}
  const trimmed = String(rawText || '').trim()
  if (trimmed.length > 0) {
    obj = JSON.parse(trimmed)
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new Error('Existing JSON config root must be an object')
    }
  }
  if (!obj[rootKey] || typeof obj[rootKey] !== 'object' || Array.isArray(obj[rootKey])) {
    if (uninstall) {
      return JSON.stringify(obj, null, 2) + '\n'
    }
    obj[rootKey] = {}
  }
  if (uninstall) {
    delete obj[rootKey][serverName]
  } else {
    obj[rootKey][serverName] = entry
    if (migrateLegacy && serverName === MCP_SERVER_NAME && obj[rootKey][LEGACY_MCP_SERVER_NAME]) {
      delete obj[rootKey][LEGACY_MCP_SERVER_NAME]
    }
  }
  return JSON.stringify(obj, null, 2) + '\n'
}

function escapeTomlString(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

export function patchCodexToml(rawText, serverName, entry, uninstall = false, migrateLegacy = true) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n')
  const targets = [serverName]
  if (!uninstall && migrateLegacy && serverName === MCP_SERVER_NAME) {
    targets.push(LEGACY_MCP_SERVER_NAME)
  }
  const kept = []
  let skipping = false
  for (const line of lines) {
    const t = line.trim()
    if (t.startsWith('[') && t.endsWith(']')) {
      const matched = targets.some(
        (srv) => t === `[mcp_servers.${srv}]` || t.startsWith(`[mcp_servers.${srv}.`)
      )
      if (matched) {
        skipping = true
        continue
      }
      skipping = false
    }
    if (!skipping) kept.push(line)
  }

  while (kept.length > 0 && kept[kept.length - 1].trim() === '') {
    kept.pop()
  }

  if (!uninstall) {
    if (kept.length > 0) kept.push('')
    kept.push(`[mcp_servers.${serverName}]`)
    if (entry.url) {
      kept.push(`url = "${escapeTomlString(entry.url)}"`)
    } else {
      kept.push(`command = "${escapeTomlString(entry.command)}"`)
      const argsList = (entry.args || []).map((a) => `"${escapeTomlString(a)}"`).join(', ')
      kept.push(`args = [${argsList}]`)
    }
    kept.push('tool_timeout_sec = 1200')
  }

  return kept.join('\n') + (kept.length > 0 ? '\n' : '')
}

export function atomicWriteFile(filePath, content) {
  const dir = path.dirname(filePath)
  mkdirSync(dir, { recursive: true })
  const tmp = `${filePath}.tmp_${process.pid}_${Date.now()}`
  writeFileSync(tmp, content, 'utf-8')
  renameSync(tmp, filePath)
}

export function hasConfiguredEntry(rawText, host, serverName = MCP_SERVER_NAME) {
  const h = normalizeHost(host)
  const meta = SUPPORTED_HOSTS.find((x) => x.id === h)
  if (!meta || !rawText) return { configured: false, mode: '', hasLegacyDirectStudio: false }
  if (meta.format === 'toml') {
    const hasLegacy = rawText.includes(`[mcp_servers.${LEGACY_MCP_SERVER_NAME}]`) || rawText.includes(':47921/mcp')
    const has = rawText.includes(`[mcp_servers.${serverName}]`)
    if (!has) return { configured: false, mode: '', hasLegacyDirectStudio: hasLegacy }
    const section = rawText.split(`[mcp_servers.${serverName}]`)[1]?.split('\n[')[0] || ''
    return { configured: true, mode: section.includes('url =') ? 'http' : 'stdio', hasLegacyDirectStudio: hasLegacy }
  }
  try {
    const parsed = JSON.parse(rawText)
    const root = parsed?.[meta.key]
    const legacyEntry = root?.[LEGACY_MCP_SERVER_NAME]
    const hasLegacy = Boolean(legacyEntry && typeof legacyEntry === 'object') || rawText.includes(':47921/mcp')
    const entry = root?.[serverName]
    if (!entry || typeof entry !== 'object') return { configured: false, mode: '', hasLegacyDirectStudio: hasLegacy }
    return {
      configured: true,
      mode: entry.url || entry.type === 'remote' ? 'http' : 'stdio',
      hasLegacyDirectStudio: hasLegacy
    }
  } catch {
    return { configured: false, mode: '', hasLegacyDirectStudio: false }
  }
}

export function detectAgentHosts(opts = {}) {
  const homeDir = opts.homeDir || os.homedir()
  const appDataDir = opts.appDataDir || process.env.APPDATA || path.join(homeDir, 'AppData', 'Roaming')
  return SUPPORTED_HOSTS.map((meta) => {
    const configPath = defaultHostConfigPath(meta.id, homeDir, appDataDir)
    const exists = existsSync(configPath)
    const dirExists = existsSync(path.dirname(configPath))
    let status = { configured: false, mode: '', hasLegacyDirectStudio: false }
    if (exists) {
      try {
        status = hasConfiguredEntry(readFileSync(configPath, 'utf-8'), meta.id)
      } catch {
        status = { configured: false, mode: '', hasLegacyDirectStudio: false }
      }
    }
    return {
      host: meta.id,
      label: meta.label,
      configPath,
      detected: exists || dirExists,
      configExists: exists,
      configured: status.configured,
      transportMode: status.mode,
      legacyDirectStudioDetected: status.hasLegacyDirectStudio
    }
  })
}

export function setupAgentHost(rawHost, opts = {}) {
  const host = normalizeHost(rawHost)
  const meta = SUPPORTED_HOSTS.find((x) => x.id === host)
  if (!meta) {
    throw new Error(`Unsupported host "${rawHost}"`)
  }
  const transport = opts.transport === 'http' ? 'http' : 'stdio'
  const uninstall = Boolean(opts.uninstall)
  const dryRun = Boolean(opts.dryRun)
  const migrateLegacy = opts.migrateLegacy !== false
  const configPath = opts.configFile
    ? path.resolve(opts.configFile)
    : defaultHostConfigPath(host, opts.homeDir, opts.appDataDir)

  const existing = existsSync(configPath) ? readFileSync(configPath, 'utf-8') : ''
  const hadLegacy = hasConfiguredEntry(existing, host).hasLegacyDirectStudio
  const entry = buildDirectCutEntry(host, transport, opts)
  const updated = meta.format === 'toml'
    ? patchCodexToml(existing, MCP_SERVER_NAME, entry, uninstall, migrateLegacy)
    : patchJsonMcpFile(existing, meta.key, MCP_SERVER_NAME, entry, uninstall, migrateLegacy)

  if (!dryRun) {
    atomicWriteFile(configPath, updated)
  }

  let skillsResult = null
  if (!uninstall && opts.installSkills) {
    skillsResult = installDirectCutSkills(host, opts)
  }

  return {
    ok: true,
    host,
    label: meta.label,
    serverName: MCP_SERVER_NAME,
    action: uninstall ? 'uninstalled' : 'configured',
    transport: uninstall ? '' : transport,
    migratedLegacyDirectStudio: !uninstall && migrateLegacy && hadLegacy,
    configPath,
    dryRun,
    skillsInstalled: Boolean(skillsResult?.installed?.length),
    preview: updated
  }
}

function parseCliArgs(argv) {
  const out = {
    host: '',
    transport: 'stdio',
    endpoint: DEFAULT_HTTP_ENDPOINT,
    groups: '',
    cliExe: '',
    configFile: '',
    auto: false,
    detect: false,
    installSkills: false,
    dryRun: false,
    uninstall: false,
    migrateLegacy: true,
    json: false,
    help: false
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const eq = a.startsWith('--') ? a.indexOf('=') : -1
    const flag = eq >= 0 ? a.slice(0, eq) : a
    const val = () => (eq >= 0 ? a.slice(eq + 1) : argv[++i] || '')
    switch (flag) {
      case '-h':
      case '--help':
        out.help = true
        break
      case '--host':
        out.host = val()
        break
      case '--transport':
        out.transport = val() === 'http' ? 'http' : 'stdio'
        break
      case '--endpoint':
        out.endpoint = val()
        break
      case '--groups':
        out.groups = val()
        break
      case '--cli':
        out.cliExe = val()
        break
      case '--config-file':
        out.configFile = val()
        break
      case '--auto':
        out.auto = true
        break
      case '--detect':
        out.detect = true
        break
      case '--install-skills':
        out.installSkills = true
        break
      case '--dry-run':
        out.dryRun = true
        break
      case '--uninstall':
        out.uninstall = true
        break
      case '--keep-legacy':
        out.migrateLegacy = false
        break
      case '--json':
        out.json = true
        break
      default:
        break
    }
  }
  return out
}

function isMainScript() {
  if (!process.argv[1]) return false
  try {
    return pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
  } catch {
    return false
  }
}

if (isMainScript()) {
  const args = parseCliArgs(process.argv.slice(2))
  if (args.help) {
    console.log(
      `DirectCut v2.3.0 Unified MCP Setup (12 Hosts, 140 Tools, 9 Resources, port 47920)\n\n` +
        `Usage:\n` +
        `  node scripts/setup-mcp.mjs --host <${SUPPORTED_HOSTS.map((h) => h.id).join('|')}> [--transport stdio|http] [--groups all|edit,media,export,system] [--install-skills] [--dry-run] [--uninstall]\n` +
        `  node scripts/setup-mcp.mjs --detect [--json]\n` +
        `  node scripts/setup-mcp.mjs --auto [--transport stdio|http] [--groups all] [--install-skills] [--dry-run]`
    )
    process.exit(0)
  }

  if (args.detect) {
    const hosts = detectAgentHosts()
    if (args.json) {
      console.log(JSON.stringify(hosts, null, 2))
    } else {
      for (const h of hosts) {
        const legacyTag = h.legacyDirectStudioDetected ? ' [legacy:directstudio]' : ''
        console.log(
          `${h.host.padEnd(15)} detected=${String(h.detected).padEnd(5)} configured=${String(h.configured).padEnd(5)} ${(h.transportMode || '-').padEnd(5)} ${h.configPath}${legacyTag}`
        )
      }
    }
    process.exit(0)
  }

  if (args.auto) {
    const detected = detectAgentHosts().filter((h) => h.detected)
    const results = detected.map((h) => setupAgentHost(h.host, args))
    if (args.json) {
      console.log(JSON.stringify(results, null, 2))
    } else if (results.length === 0) {
      console.log('No local AI agent config directory detected.')
    } else {
      for (const r of results) {
        const mig = r.migratedLegacyDirectStudio ? ' (migrated legacy directstudio)' : ''
        console.log(`[${r.action}] ${r.label} (${r.transport}) -> ${r.configPath}${mig}`)
      }
    }
    process.exit(0)
  }

  if (!args.host) {
    console.error(`Missing --host <${SUPPORTED_HOSTS.map((h) => h.id).join('|')}> (or --detect / --auto)`)
    process.exit(1)
  }

  const res = setupAgentHost(args.host, args)
  if (args.json) {
    console.log(JSON.stringify(res, null, 2))
  } else {
    const mig = res.migratedLegacyDirectStudio ? ' (migrated legacy directstudio)' : ''
    console.log(`[${res.action}] ${res.label} (${res.transport}) -> ${res.configPath}${mig}`)
  }
}
