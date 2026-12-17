#!/usr/bin/env node
/**
 * DirectCut MCP connectivity & 83-tool health probe.
 * Zero external dependencies (Node 22+).
 *
 * Usage:
 *   node check_directcut_mcp.mjs [--url http://127.0.0.1:47920/mcp]
 *   node check_directcut_mcp.mjs --cli path/to/directcut-cli
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function parseArgs(argv) {
  const opts = { url: 'http://127.0.0.1:47920/mcp', cli: '', json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--url' && argv[i + 1]) opts.url = argv[++i];
    else if (a === '--cli' && argv[i + 1]) opts.cli = argv[++i];
    else if (a === '--json') opts.json = true;
    else if (a === '--help' || a === '-h') {
      console.log('Usage: node check_directcut_mcp.mjs [--url <mcp-url>] [--cli <directcut-cli-path>] [--json]');
      process.exit(0);
    }
  }
  return opts;
}

export async function startHeadlessCli(cliPath) {
  const absCli = resolve(cliPath);
  if (!existsSync(absCli)) {
    throw new Error(`CLI binary not found: ${absCli}`);
  }
  return new Promise((resolveStart, rejectStart) => {
    // CRITICAL: Keep stdin as an open pipe so directcut-cli --mcp-serve stays alive until "quit\n".
    const child = spawn(absCli, ['--mcp-serve', '--port', '0'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let stderrBuf = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { child.kill(); } catch {}
        rejectStart(new Error(`Timed out waiting for headless MCP server endpoint. stderr:\n${stderrBuf}`));
      }
    }, 15000);

    const checkBuf = (chunk) => {
      stderrBuf += chunk.toString('utf8');
      const m = stderrBuf.match(/listening at (http:\/\/127\.0\.0\.1:\d+\/mcp)/i);
      if (m && !settled) {
        settled = true;
        clearTimeout(timer);
        resolveStart({
          endpoint: m[1],
          stop: async () => {
            try {
              child.stdin.write('quit\n');
              child.stdin.end();
            } catch {}
            await new Promise((r) => {
              const t = setTimeout(() => { try { child.kill(); } catch {} r(); }, 2000);
              child.once('exit', () => { clearTimeout(t); r(); });
            });
          },
        });
      }
    };
    child.stderr.on('data', checkBuf);
    child.stdout.on('data', checkBuf);
    child.once('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        rejectStart(err);
      }
    });
    child.once('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        rejectStart(new Error(`Headless CLI exited prematurely with code ${code}. stderr:\n${stderrBuf}`));
      }
    });
  });
}

export class DirectCutMcpClient {
  constructor(endpoint) {
    this.endpoint = endpoint;
    this.sessionId = '';
    this.nextId = 1;
  }

  async rpc(method, params = {}, draftToken = '') {
    const url = draftToken
      ? `${this.endpoint}?draft=${encodeURIComponent(draftToken)}`
      : this.endpoint;
    const headers = { 'Content-Type': 'application/json' };
    if (this.sessionId) headers['Mcp-Session-Id'] = this.sessionId;
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: this.nextId++, method, params }),
    });
    const sid = res.headers.get('mcp-session-id');
    if (sid) this.sessionId = sid;
    const data = await res.json();
    if (!res.ok || data.error) {
      throw new Error(`MCP ${method} failed (HTTP ${res.status}): ${JSON.stringify(data.error || data)}`);
    }
    return data.result;
  }

  async initialize() {
    return this.rpc('initialize', {
      protocolVersion: '2025-06-18',
      clientInfo: { name: 'directcut-editor-skill', version: '1.2.0' },
    });
  }

  async listTools() {
    const r = await this.rpc('tools/list', {});
    return r?.tools || [];
  }

  async callTool(name, args = {}, draftToken = '') {
    const r = await this.rpc('tools/call', { name, arguments: args }, draftToken);
    const content = r?.content || [];
    const textItem = content.find((c) => c.type === 'text');
    const text = textItem?.text || '';
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    if (r?.isError) {
      throw new Error(`Tool ${name} returned error: ${text}`);
    }
    return { text, parsed, content };
  }

  /**
   * Collapse multiple independent editing steps (up to 64 per call) into 1 HTTP round-trip
   * and 1 atomic undo entry via DirectCut's built-in batch_edit tool.
   */
  async batch(steps, { stopOnError = true, draftToken = '' } = {}) {
    if (!Array.isArray(steps) || steps.length === 0) return { parsed: { results: [] } };
    return this.callTool(
      'batch_edit',
      {
        stop_on_error: stopOnError,
        steps: steps.map((s) => ({
          tool: s.tool,
          arguments: s.arguments || s.args || {},
        })),
      },
      draftToken
    );
  }

  /**
   * Unified clip ID parser across all three creation tools:
   * - add_clip  -> { added: [{ id, ... }] }
   * - add_title -> { clip_id, added: { id, ... }, clips: [...] }
   * - add_solid -> [{ id, ... }]
   */
  static extractClipId(parsed) {
    if (!parsed) return '';
    if (Array.isArray(parsed)) return parsed[0]?.id || '';
    if (Array.isArray(parsed.added)) return parsed.added[0]?.id || '';
    return parsed.clip_id || parsed.added?.id || parsed.id || '';
  }

  /**
   * Unified split_clip parser: split_clip returns { left: [{ id, ... }], right: [{ id, ... }] }.
   */
  static extractSplitIds(parsed) {
    const pick = (v) => (Array.isArray(v) ? (v.find((c) => String(c.track || '').startsWith('V'))?.id || v[0]?.id || '') : (v?.id || ''));
    return {
      leftId: pick(parsed?.left),
      rightId: pick(parsed?.right),
    };
  }
}

/**
 * Fast connection helper: reuses an already running MCP endpoint if reachable within timeoutMs,
 * otherwise lazily spawns headless `directcut-cli --mcp-serve --port 0` when `cli` is provided.
 */
export async function connectDirectCut({ url = 'http://127.0.0.1:47920/mcp', cli = '', timeoutMs = 600 } = {}) {
  const tryEndpoint = async (ep) => {
    const client = new DirectCutMcpClient(ep);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-06-18',
            clientInfo: { name: 'directcut-editor-skill', version: '1.2.1' },
          },
        }),
        signal: ctrl.signal,
      });
      if (!res.ok) return null;
      const sid = res.headers.get('mcp-session-id');
      if (sid) client.sessionId = sid;
      const data = await res.json();
      if (data?.error) return null;
      client.nextId = 2;
      return { client, endpoint: ep, init: data.result, reused: true, stop: async () => {} };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  if (url && !cli) {
    const client = new DirectCutMcpClient(url);
    const init = await client.initialize();
    return { client, endpoint: url, init, reused: true, stop: async () => {} };
  }
  if (url) {
    const existing = await tryEndpoint(url);
    if (existing) return existing;
  }
  if (!cli) {
    throw new Error(`DirectCut MCP endpoint unreachable (${url}) and no --cli fallback provided.`);
  }
  const headless = await startHeadlessCli(cli);
  const client = new DirectCutMcpClient(headless.endpoint);
  const init = await client.initialize();
  return { client, endpoint: headless.endpoint, init, reused: false, stop: headless.stop };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  let headless = null;
  let endpoint = opts.url;

  try {
    if (opts.cli) {
      headless = await startHeadlessCli(opts.cli);
      endpoint = headless.endpoint;
    }

    const client = new DirectCutMcpClient(endpoint);
    const init = await client.initialize();
    const tools = await client.listTools();
    const names = tools.map((t) => t.name);
    const expectedCore = [
      'get_workspace_state',
      'verify_export_qa',
      'view_contact_sheet',
      'set_fx_stack',
      'manage_keyframes',
      'apply_layout_and_reframe',
      'track_and_safe_zones',
      'multicam_edit',
      'ffmpeg_filter',
    ];
    const missing = expectedCore.filter((t) => !names.includes(t));
    const ws = await client.callTool('get_workspace_state', {});

    const summary = {
      ok: names.length >= 83 && missing.length === 0,
      endpoint,
      server: init?.serverInfo?.name || 'DirectCut',
      version: init?.serverInfo?.version || 'unknown',
      sessionIdPresent: Boolean(client.sessionId),
      tools: names.length,
      missingCore: missing,
      projectTitle: ws.parsed?.project?.title || ws.parsed?.title || null,
    };

    if (opts.json) {
      console.log(JSON.stringify(summary, null, 2));
    } else {
      console.log(
        `[DirectCut MCP Probe] server=${summary.server} version=${summary.version} tools=${summary.tools} session=${summary.sessionIdPresent ? 'ok' : 'missing'} endpoint=${endpoint}`
      );
      if (!summary.ok) {
        console.error(`Probe check failed: tools=${summary.tools} missingCore=${missing.join(',')}`);
      }
    }

    process.exitCode = summary.ok ? 0 : 1;
  } finally {
    if (headless) await headless.stop();
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  main().catch((err) => {
    console.error(`[DirectCut MCP Probe ERROR] ${err.message}`);
    process.exit(1);
  });
}
