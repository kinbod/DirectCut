#!/usr/bin/env node
/**
 * DirectCut Dual-Review QA Runner
 * Runs verify_export_qa + view_contact_sheet on any exported MP4/MOV file,
 * writes qa_report.json and review_sheet_01.jpg..NN.jpg into output_dir.
 * Zero external dependencies (Node 22+).
 *
 * Usage:
 *   node dual_review_runner.mjs --file <video> [--out <dir>] [--preset review_36|review_108]
 *                               [--url <mcp-url>] [--cli <directcut-cli>]
 *                               [--width <px>] [--height <px>] [--fps <n>] [--lufs <db>]
 *                               [--max-static <sec>] [--overexposure <pct>] [--subtitle-jump <ratio>]
 *                               [--strict]
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDirectCut } from './check_directcut_mcp.mjs';

function parseArgs(argv) {
  const opts = {
    file: '',
    out: '',
    preset: 'review_36',
    url: '',
    cli: '',
    width: null,
    height: null,
    fps: null,
    lufs: null,
    maxStatic: null,
    overexposure: null,
    subtitleJump: null,
    strict: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--file' && argv[i + 1]) opts.file = argv[++i];
    else if (a === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (a === '--preset' && argv[i + 1]) opts.preset = argv[++i];
    else if (a === '--url' && argv[i + 1]) opts.url = argv[++i];
    else if (a === '--cli' && argv[i + 1]) opts.cli = argv[++i];
    else if (a === '--width' && argv[i + 1]) opts.width = Number(argv[++i]);
    else if (a === '--height' && argv[i + 1]) opts.height = Number(argv[++i]);
    else if (a === '--fps' && argv[i + 1]) opts.fps = Number(argv[++i]);
    else if (a === '--lufs' && argv[i + 1]) opts.lufs = Number(argv[++i]);
    else if (a === '--max-static' && argv[i + 1]) opts.maxStatic = Number(argv[++i]);
    else if (a === '--overexposure' && argv[i + 1]) opts.overexposure = Number(argv[++i]);
    else if (a === '--subtitle-jump' && argv[i + 1]) opts.subtitleJump = Number(argv[++i]);
    else if (a === '--strict') opts.strict = true;
    else if (a === '--help' || a === '-h') {
      console.log(
        'Usage: node dual_review_runner.mjs --file <video> [--out <dir>] [--preset review_36|review_108] [--url <mcp-url>] [--cli <directcut-cli>] [--strict]'
      );
      process.exit(0);
    }
  }
  return opts;
}

/**
 * Programmatic Dual-Review runner reusing an existing DirectCutMcpClient session
 * (zero subprocess cold-start or duplicate MCP handshake overhead).
 */
export async function runDualReview(client, opts) {
  const t0 = performance.now();
  if (!opts?.file) {
    throw new Error('runDualReview requires opts.file');
  }
  const absFile = resolve(opts.file);
  if (!existsSync(absFile)) {
    throw new Error(`Input video file not found: ${absFile}`);
  }
  const preset = opts.preset || 'review_36';
  if (!['review_36', 'review_108', 'custom'].includes(preset)) {
    throw new Error(`Unsupported preset "${preset}". Expected review_36 or review_108.`);
  }

  const outDir = opts.out
    ? resolve(opts.out)
    : join(dirname(absFile), `dual_review_${basename(absFile).replace(/[^a-zA-Z0-9._-]/g, '_')}`);
  mkdirSync(outDir, { recursive: true });

  const normFile = absFile.replace(/\\/g, '/');
  const qaArgs = { path: normFile };
  if (Number.isFinite(opts.width)) qaArgs.expected_width = opts.width;
  if (Number.isFinite(opts.height)) qaArgs.expected_height = opts.height;
  if (Number.isFinite(opts.fps)) qaArgs.expected_fps = opts.fps;
  if (Number.isFinite(opts.lufs)) qaArgs.target_lufs = opts.lufs;
  if (Number.isFinite(opts.maxStatic)) qaArgs.max_static_shot_sec = opts.maxStatic;
  if (Number.isFinite(opts.overexposure)) qaArgs.overexposure_luma_pct = opts.overexposure;
  if (Number.isFinite(opts.subtitleJump)) qaArgs.subtitle_jump_ratio = opts.subtitleJump;

  const tQa0 = performance.now();
  const qaRes = await client.callTool('verify_export_qa', qaArgs);
  const qaMs = Math.round(performance.now() - tQa0);

  const tSh0 = performance.now();
  const sheetRes = await client.callTool('view_contact_sheet', {
    source: 'file',
    path: normFile,
    preset,
    output_dir: outDir.replace(/\\/g, '/'),
  });
  const sheetMs = Math.round(performance.now() - tSh0);
  const totalMs = Math.round(performance.now() - t0);

  const qa = qaRes.parsed || {};
  const sheetsMeta = sheetRes.parsed || {};
  const report = {
    generatedAt: new Date().toISOString(),
    file: absFile,
    preset,
    outputDir: outDir,
    timingsMs: { qaMs, sheetMs, totalMs },
    qa,
    contactSheet: {
      sheetCount: sheetsMeta.sheet_count ?? 0,
      sheets: sheetsMeta.sheets || [],
      tilesCount: Array.isArray(sheetsMeta.tiles) ? sheetsMeta.tiles.length : 0,
    },
  };

  const reportPath = join(outDir, 'qa_report.json');
  writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  return { report, reportPath };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.file) {
    throw new Error('--file <video_path> is required');
  }

  const conn = await connectDirectCut({
    url: opts.url || 'http://127.0.0.1:47920/mcp',
    cli: opts.cli,
  });
  try {
    const { report, reportPath } = await runDualReview(conn.client, opts);
    const { qa, timingsMs } = report;
    const issueCount = Array.isArray(qa.issues) ? qa.issues.length : 0;
    const patchCount = Array.isArray(qa.repair_patches) ? qa.repair_patches.length : 0;
    console.log(
      `[DirectCut Dual-Review] score=${qa.score ?? 'n/a'} passed=${Boolean(qa.passed)} issues=${issueCount} repair_patches=${patchCount} sheets=${report.contactSheet.sheetCount} (${timingsMs.totalMs}ms: qa=${timingsMs.qaMs}ms sheet=${timingsMs.sheetMs}ms reused=${conn.reused})`
    );
    console.log(`[DirectCut Dual-Review] report=${reportPath}`);
    for (const s of report.contactSheet.sheets) {
      if (s.path) console.log(`[DirectCut Dual-Review] sheet[${s.sheet_index}]=${s.path}`);
    }

    if (opts.strict && !qa.passed) {
      process.exitCode = 2;
    }
  } finally {
    await conn.stop();
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  main().catch((err) => {
    console.error(`[DirectCut Dual-Review ERROR] ${err.message}`);
    process.exit(1);
  });
}
