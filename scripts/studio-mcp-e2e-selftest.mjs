#!/usr/bin/env node
// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial
/**
 * DirectStudio Phase 2 E2E Selftest
 * Verifies:
 *  - Streamable HTTP MCP server (:47921 / --port 0) + DNS Rebinding 403 guard
 *  - 100% tool coverage assertion (called=53/53 missing=none)
 *  - Real Tela calls: Ideogram still gen, tela serve worker, RefMod,
 *    H3 Draft 544p -> Refine LatentUpscaler 1088p, RelayVSR x2 2D upscale
 *  - Real FFmpeg/FFprobe QA: inspect frame, 3x2 contact sheet, hstack take compare,
 *    48kHz zero-drift concat rough cut, -xerror decode verification
 *  - Lossless DirectCut .room export & roundtrip verification
 *  - Stdio (--mcp) handshake & tools/list parity check
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CLI_EXE = path.join(ROOT, 'native', 'build-studio', 'studio_cli', 'Release', 'directstudio-cli.exe');
const WORKSPACE = path.join(ROOT, 'outputs', 'studio_mcp_e2e');
const EXPECTED_STUDIO_TOOL_COUNT = 53;
const MIN_STUDIO_BUILTIN_TEMPLATE_COUNT = 26;

function rawHttpRequest({ port, method, reqPath, headers = {}, body = '' }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method, path: reqPath, headers },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode || 0, body: Buffer.concat(chunks).toString('utf8') }));
      }
    );
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function waitForServeReady(proc) {
  return new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error(`directstudio-cli --serve startup timeout; buf=${buf}`)), 20000);
    proc.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const m = buf.match(/READY\s+url=(\S+)\s+port=(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ url: m[1], port: Number(m[2]) });
      }
    });
    proc.stderr.on('data', (chunk) => {
      buf += chunk.toString('utf8');
    });
    proc.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`directstudio-cli exited early code=${code}; out=${buf}`));
    });
  });
}

async function stdioSmokeTest() {
  return new Promise((resolve, reject) => {
    const p = spawn(CLI_EXE, ['--mcp', '--workspace', WORKSPACE], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    const timer = setTimeout(() => {
      p.kill();
      reject(new Error('Stdio MCP smoke test timed out'));
    }, 15000);

    const completeLines = [];
    p.stdout.on('data', (d) => {
      out += d.toString('utf8');
      while (true) {
        const nl = out.indexOf('\n');
        if (nl < 0) break;
        const line = out.slice(0, nl).trim();
        out = out.slice(nl + 1);
        if (line) completeLines.push(line);
      }
      if (completeLines.length >= 2) {
        clearTimeout(timer);
        p.stdin.end();
        p.kill();
        const r1 = JSON.parse(completeLines[0]);
        const r2 = JSON.parse(completeLines[1]);
        assert.equal(r1.result.serverInfo.name, 'directstudio');
        assert.equal(r2.result.tools.length, EXPECTED_STUDIO_TOOL_COUNT);
        resolve();
      }
    });
    p.on('error', reject);

    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' }) + '\n');
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) + '\n');
  });
}

function safeCleanDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    try {
      fs.rmSync(full, { recursive: true, force: true });
    } catch (err) {
      if (err && (err.code === 'EBUSY' || err.code === 'EPERM')) {
        console.warn(`[E2E WARN] Skipping locked file during clean: ${full}`);
      } else {
        throw err;
      }
    }
  }
}

async function main() {
  assert.ok(fs.existsSync(CLI_EXE), `Missing CLI binary: ${CLI_EXE}`);
  safeCleanDir(WORKSPACE);
  fs.mkdirSync(WORKSPACE, { recursive: true });

  console.log(`[E2E] Launching ${CLI_EXE} --serve --port 0 --workspace ${WORKSPACE}`);
  const srvProc = spawn(CLI_EXE, ['--serve', '--port', '0', '--workspace', WORKSPACE], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const calledTools = new Set();
  let nextId = 1;

  try {
    const { url, port } = await waitForServeReady(srvProc);
    console.log(`[E2E] Server ready at ${url}`);

    const rpc = async (method, params = {}) => {
      const id = nextId++;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
      });
      assert.equal(res.status, 200, `RPC ${method} HTTP status ${res.status}`);
      return res.json();
    };

    const callTool = async (name, args = {}, allowError = false) => {
      calledTools.add(name);
      const t0 = performance.now();
      const j = await rpc('tools/call', { name, arguments: args });
      assert.ok(j.result, `Missing result for tool ${name}: ${JSON.stringify(j)}`);
      const isErr = Boolean(j.result.isError);
      const txt = j.result.content?.[0]?.text || '{}';
      const payload = JSON.parse(txt);
      const dt = ((performance.now() - t0) / 1000).toFixed(2);
      if (!allowError && isErr) {
        throw new Error(`Tool ${name} failed in ${dt}s: ${txt}`);
      }
      console.log(`  [${isErr ? 'ERR-OK' : 'OK'}] ${name.padEnd(28)} (${dt}s)`);
      return { isError: isErr, payload, content: j.result.content || [] };
    };

    // 1. /health + DNS Rebinding 403 Guard + initialize + tools/list
    const hOk = await rawHttpRequest({ port, method: 'GET', reqPath: '/health', headers: { Host: `127.0.0.1:${port}` } });
    assert.equal(hOk.status, 200);
    const hEvil = await rawHttpRequest({ port, method: 'GET', reqPath: '/health', headers: { Host: 'evil.attacker.com' } });
    assert.equal(hEvil.status, 403, 'DNS rebinding Host guard must return 403');
    const oEvil = await rawHttpRequest({
      port, method: 'POST', reqPath: '/mcp',
      headers: { Host: `127.0.0.1:${port}`, Origin: 'https://evil.attacker.com', 'Content-Type': 'application/json' },
      body: '{}'
    });
    assert.equal(oEvil.status, 403, 'DNS rebinding Origin guard must return 403');

    const initRes = await rpc('initialize', { clientInfo: { name: 'e2e', version: '1.0' } });
    assert.equal(initRes.result.serverInfo.name, 'directstudio');
    const listRes = await rpc('tools/list');
    const expectedTools = listRes.result.tools.map((t) => t.name);
    assert.equal(expectedTools.length, EXPECTED_STUDIO_TOOL_COUNT, `Expected ${EXPECTED_STUDIO_TOOL_COUNT} MCP tools, got ${expectedTools.length}`);
    console.log(`[E2E] Handshake & DNS Rebinding guard OK (${expectedTools.length} tools advertised)`);

    // 2. Project & Hardware Status
    const projectFile = path.join(WORKSPACE, 'e2e_pilot.dstudio');
    await callTool('new_studio_project', {
      name: 'DirectStudio E2E Pilot',
      width: 1920,
      height: 1088,
      fps: 24,
      workspaceDir: WORKSPACE,
      projectPath: projectFile,
    });
    const st0 = await callTool('get_studio_state');
    assert.equal(st0.payload.project.name, 'DirectStudio E2E Pilot');

    const hw = await callTool('get_hardware_and_tela_status');
    assert.ok(hw.payload.gpu.ok && hw.payload.gpu.totalVramMiB > 0, 'Tela doctor GPU must be healthy');
    console.log(`[E2E] GPU: ${hw.payload.gpu.name} (${hw.payload.gpu.totalVramMiB} MiB) -> plan=${hw.payload.executionPlan.mode}`);

    // 3. Persistent Serve Worker lifecycle (start ideogram -> list -> stop to free VRAM)
    const srvStart = await callTool('manage_tela_workers', { action: 'start', workerId: 'ideo_e2e', preset: 'ideogram', port: 18791 });
    assert.equal(srvStart.payload.ready, true);
    const srvList = await callTool('manage_tela_workers', { action: 'list' });
    assert.equal(srvList.payload.workers.length, 1);
    await callTool('manage_tela_workers', { action: 'stop', workerId: 'ideo_e2e' });

    // 4. Real Ideogram 4.6 dev Image Gen + Asset CRUD + Frame Inspect + RefMod
    const genChar = await callTool('generate_asset_image', {
      kind: 'character',
      name: 'LinZhixia_Hero',
      prompt: 'Close-up bright daylight portrait of a 27-year-old East Asian woman smiling softly in an off-white linen shirt against a sunlit warm plaster wall, 85mm lens, clear eyes, natural skin texture., skntxtr',
      width: 1024,
      height: 1024,
      steps: 8,
      seed: 20261215,
      useSkinLora: true,
    });
    const charId = genChar.payload.assetId;
    assert.ok(fs.existsSync(genChar.payload.outputPath), 'Generated character PNG missing');

    // Upscale the 1024 still to 2048 via isolated RelayVSR x2
    const upImg = await callTool('upscale_media', {
      inputPath: genChar.payload.outputPath,
      engine: 'relayvsr_x2',
    });
    assert.equal(upImg.payload.width, 2048);
    assert.equal(upImg.payload.height, 2048);
    assert.equal(upImg.payload.deloadSafe, true);

    const impUp = await callTool('import_asset', {
      path: upImg.payload.outputPath,
      kind: 'scene',
      name: 'Hero_2K_Still',
      tags: ['2k', 'relayvsr'],
    });
    const impId = impUp.payload.assetId;

    await callTool('update_asset', { assetId: charId, patch: { tags: ['hero', 'sunlit'] } });
    const listAss = await callTool('list_assets');
    assert.ok(listAss.payload.count >= 2);
    const inspAsset = await callTool('inspect_asset_frame', { assetId: charId });
    assert.ok(fs.existsSync(inspAsset.payload.outputPath));

    // Real tela refmod baking
    const rmRes = await callTool('bake_refmod', {
      refAssetId: charId,
      name: 'e2e_linzhixia',
      description: 'Smiling East Asian woman in sunlit linen shirt',
      conceptType: 'character',
    });
    const refmodId = rmRes.payload.assetId;
    assert.ok(fs.existsSync(rmRes.payload.refmodPath) && rmRes.payload.fileBytes > 10000);

    // 5. Storyboard, H3 Lint Guard & Ref Bindings
    const s1 = await callTool('add_shot', {
      title: 'Morning Turn',
      mode: 'i2va',
      preferredTier: 'balanced_latent_up',
      prompt: 'Warm morning sunlight fills the room as the smiling woman slowly turns her head toward the window, soft breeze moving loose hair strands, crisp natural room ambience.',
      width: 960,
      height: 544,
      frames: 22,
      fps: 24,
      seed: 20261215,
      spark: true,
      generateAudio: true,
      firstFrameAssetId: charId,
    });
    const s1Id = s1.payload.shotId;

    const s2 = await callTool('add_shot', {
      title: 'Still Ending Card',
      mode: 'image',
      prompt: 'Clean minimalist sunlit window curtain shadow on warm plaster wall, Kodak Portra 400 daylight.',
      width: 1024,
      height: 1024,
      steps: 8,
      seed: 20261215,
    });
    const s2Id = s2.payload.shotId;

    // Give S2 an existing take from upImg for rough cut + take test
    await callTool('manage_takes', {
      shotId: s2Id,
      action: 'add',
      take: { tier: 'draft', outputPath: upImg.payload.outputPath, width: 2048, height: 2048, durationSec: 2.0, hasAudio: false },
    });

    await callTool('list_shots');
    await callTool('update_shot', { shotId: s1Id, patch: { notes: 'Main hero opening shot' } });
    await callTool('reorder_shots', { orderedShotIds: [s2Id, s1Id] });
    await callTool('reorder_shots', { orderedShotIds: [s1Id, s2Id] });
    await callTool('bind_shot_refs', {
      shotId: s1Id,
      firstFrameAssetId: charId,
      refs: [{ assetId: refmodId, role: 'ref', sizeMode: 'match', strength: 0.7 }],
    });

    const badLint = await callTool('lint_h3_prompt', {
      prompt: 'A quiet room with no music and no crying.',
      mode: 'i2va',
      frames: 49,
      width: 480,
      height: 272,
    });
    assert.equal(badLint.payload.ok, false);
    assert.equal(badLint.payload.alignedFrames, 56);
    assert.equal(badLint.payload.alignedHeight, 288);

    const badSet = await callTool('set_shot_prompt', { shotId: s1Id, prompt: 'Silent shot with no music', strictLint: true }, true);
    assert.equal(badSet.isError, true, 'strictLint must reject negative phrases');
    await callTool('set_shot_prompt', {
      shotId: s1Id,
      prompt: 'Warm morning sunlight fills the room as the smiling woman turns gracefully toward the sunlit window, soft breeze gently lifting loose hair strands, crisp quiet room ambience.',
      strictLint: true,
    });

    // 6. Real H3 Draft (544p turbo4) -> Refine (LatentUpscaler 1088p)
    const draftRes = await callTool('render_shot_draft', { shotId: s1Id, async: false });
    const draftTakeId = draftRes.payload.activeTakeId;
    assert.ok(fs.existsSync(draftRes.payload.outputPath));
    assert.equal(draftRes.payload.take.width, 960);
    assert.equal(draftRes.payload.take.height, 544);

    // Unbind refmod for clean FL2VA/I2VA latent-upscaler comparison if needed, or keep I2VA first-frame
    await callTool('bind_shot_refs', { shotId: s1Id, firstFrameAssetId: charId, refs: [] });
    const refRes = await callTool('refine_shot', { shotId: s1Id, tier: 'balanced_latent_up', async: true });
    const refJobId = refRes.payload.jobId;
    await callTool('get_job_queue', { jobId: refJobId });
    await callTool('wait_for_jobs');

    const takesAfter = await callTool('manage_takes', { shotId: s1Id, action: 'list' });
    assert.equal(takesAfter.payload.takes.length, 2);
    const refineTakeId = takesAfter.payload.activeTakeId;
    const refineTake = takesAfter.payload.takes.find((t) => t.id === refineTakeId);
    assert.equal(refineTake.width, 1920, 'LatentUpscaler refine must output 1920px width');
    assert.equal(refineTake.height, 1088, 'LatentUpscaler refine must output 1088px height');

    // Test batch_render_shots + cancel_job path on disposable shot
    const sTmp = await callTool('add_shot', {
      title: 'Disposable', mode: 'image', prompt: 'Sunny cup on oak table', width: 512, height: 512, steps: 6,
    });
    const sTmpId = sTmp.payload.shotId;
    const bRes = await callTool('batch_render_shots', { shotIds: [sTmpId], tier: 'draft', wait: false });
    await callTool('cancel_job', { jobId: bRes.payload.jobIds[0] });
    await callTool('wait_for_jobs');
    await callTool('delete_shots', { shotIds: [sTmpId] });

    // 7. Visual QA (contact sheet + take compare + verify_media_qa) & Rough Cut & DirectCut Interop
    const cs = await callTool('get_shot_contact_sheet', {
      shotId: s1Id,
      cols: 3,
      rows: 2,
      includeImage: true,
      maxImageWidth: 640,
      outPath: path.join(WORKSPACE, 'qa_s01_contact_sheet.png'),
    });
    assert.ok(fs.existsSync(cs.payload.outputPath) && cs.payload.width > 800);
    assert.equal(cs.payload.imageAttached, true);
    assert.equal(cs.content?.[1]?.type, 'image');
    assert.ok((cs.content?.[1]?.data || '').length > 100);

    const cmp = await callTool('compare_takes', {
      shotId: s1Id,
      leftTakeId: draftTakeId,
      rightTakeId: refineTakeId,
      outPath: path.join(WORKSPACE, 'qa_s01_draft_vs_refine.png'),
    });
    assert.ok(fs.existsSync(cmp.payload.outputPath) && cmp.payload.width >= 1500);

    const qa = await callTool('verify_media_qa', { shotId: s1Id, maxAvDriftMs: 30.0 });
    assert.equal(qa.payload.pass, true);
    assert.equal(qa.payload.decodeXerrorOk, true);

    const rough = await callTool('export_rough_cut', {
      outPath: path.join(WORKSPACE, 'e2e_rough_cut_1080p.mp4'),
      width: 1920,
      height: 1088,
    });
    assert.equal(rough.payload.ok, true);
    assert.equal(rough.payload.decodeXerrorOk, true);
    assert.equal(rough.payload.audioSr, 48000);
    assert.ok(rough.payload.avDriftMs <= 30.0, `Expected avDriftMs <= 30, got ${rough.payload.avDriftMs}`);

    const roomPath = path.join(WORKSPACE, 'e2e_to_directcut.room');
    const dcExp = await callTool('export_to_directcut', { roomPath, verifyRoundtrip: true });
    assert.equal(dcExp.payload.verifiedRoundtrip, true);
    assert.equal(dcExp.payload.exportedVideoClips, 2);

    // Test open_in_directcut against an isolated ephemeral HTTP MCP stub (never touch production :47920)
    const dcStub = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: { isError: false, content: [{ type: 'text', text: JSON.stringify({ ok: true, opened: true }) }] }
        }));
      });
    });
    await new Promise((r) => dcStub.listen(0, '127.0.0.1', r));
    const dcStubPort = dcStub.address().port;
    try {
      const openDc = await callTool('open_in_directcut', { roomPath, mcpUrl: `http://127.0.0.1:${dcStubPort}/mcp` });
      assert.equal(openDc.payload.directcutReachable, true);
    } finally {
      dcStub.close();
    }

    // 8. Save/Open, Atomic Batch Rollback, History, UI, Cleanup
    await callTool('save_studio_project', { path: projectFile });
    await callTool('open_studio_project', { path: projectFile });

    const batchOk = await callTool('batch_studio_ops', {
      ops: [
        { tool: 'set_studio_ui', arguments: { viewMode: 'timeline', selectedShotId: s1Id, leftTakeId: draftTakeId, rightTakeId: refineTakeId } },
        { tool: 'update_shot', arguments: { shotId: s1Id, patch: { notes: 'Updated inside atomic batch' } } },
      ],
    });
    assert.equal(batchOk.payload.executed, 2);

    const batchFail = await callTool('batch_studio_ops', {
      ops: [
        { tool: 'add_shot', arguments: { title: 'ShouldNotExistAfterRollback' } },
        { tool: 'update_shot', arguments: { shotId: 'NON_EXISTENT_ID', patch: { title: 'boom' } } },
      ],
    }, true);
    assert.equal(batchFail.isError, true);
    const shotsNow = await callTool('list_shots');
    assert.equal(shotsNow.payload.count, 2, 'Atomic batch rollback must revert partial add_shot');

    await callTool('history', { action: 'status' });
    await callTool('set_studio_ui', { viewMode: 'storyboard', selectedAssetId: charId });
    await callTool('delete_asset', { assetId: impId });

    // 8.5 BYOA Short-Drama Workflow, Canvas DAG, Voiceover, Lip-Sync, Subtitles & Burned Rough Cut
    const dramaWf = await callTool('build_drama_workflow', {
      projectName: 'E2E BYOA Short Drama',
      aspectRatio: '9:16',
      resolution: '544p',
      resetProject: false,
      characters: [{ name: 'BYOA_Det', prompt: 'Clean sunlit portrait' }],
      shots: [{
        code: 'S03',
        title: 'BYOA Dialogue Cut',
        mode: 't2va',
        durationSec: 2.0,
        speaker: 'BYOA_Det',
        dialogue: '真相就在这扇门背后。',
        prompt: 'Bright daylight hallway leading to an open wooden door with soft breeze.',
        refNames: ['BYOA_Det'],
      }],
      autoGenerateSubtitles: true,
    });
    const byoaShotId = dramaWf.payload.createdShotIds[0];
    const cg1 = await callTool('get_canvas_graph', { autoSync: true });
    assert.ok(cg1.payload.nodes.length >= 4 && cg1.payload.edges.length >= 2);
    const cgMut = await callTool('mutate_canvas_graph', {
      expectedRevision: cg1.payload.revision,
      addNodes: [{ id: 'byoa_note', kind: 'script', label: 'Agent Note', x: 80, y: 420 }],
    });
    assert.equal(cgMut.payload.revision, cg1.payload.revision + 1);

    const voRes = await callTool('synthesize_voiceover', {
      text: '真相就在这扇门背后。',
      speaker: 'BYOA_Det',
      engine: 'sapi',
      shotId: byoaShotId,
      bindToShot: true,
      updateSubtitle: true,
    });
    assert.equal(voRes.payload.ok, true);
    assert.ok(fs.existsSync(voRes.payload.outputPath));

    const lsRes = await callTool('apply_lip_sync', {
      shotId: byoaShotId,
      tier: 'draft',
      dryRun: true,
      alignFramesToAudio: true,
    });
    assert.equal(lsRes.payload.ok, true);
    assert.equal(lsRes.payload.dryRun, true);
    assert.ok(lsRes.payload.compiledTelaArgs.includes('--audio'));

    const subGen = await callTool('manage_subtitles', { action: 'auto_from_shots' });
    assert.ok(subGen.payload.cueCount >= 1);
    const srtPath = path.join(WORKSPACE, 'e2e_byoa_subs.srt');
    const subExp = await callTool('manage_subtitles', { action: 'export_srt', srtPath });
    assert.ok(fs.existsSync(srtPath) && subExp.payload.srtText.includes('真相就在这扇门背后'));

    const subRough = await callTool('export_rough_cut', {
      outPath: path.join(WORKSPACE, 'e2e_rough_cut_subtitled.mp4'),
      width: 1280,
      height: 736,
      srtPath,
      burnSubtitles: true,
      embedSubtitles: true,
      normalizeLoudness: true,
    });
    assert.equal(subRough.payload.ok, true);
    assert.equal(subRough.payload.burnedSubtitles, true);
    assert.equal(subRough.payload.embeddedSubtitles, true);

    // 8.6 OpenTV-Grade Templates (26+ built-in + custom), Stage3D, Short-Drama Adapt & Recent/Share Manifest
    const tplList = await callTool('manage_templates', { action: 'list' });
    assert.ok(tplList.payload.builtinCount >= MIN_STUDIO_BUILTIN_TEMPLATE_COUNT, `Expected at least ${MIN_STUDIO_BUILTIN_TEMPLATE_COUNT} built-in templates, got ${tplList.payload.builtinCount}`);
    const tplSaved = await callTool('manage_templates', {
      action: 'save_current',
      name: 'E2E_Custom_Tpl',
      category: 'short-drama',
      badge: 'E2E',
    });
    const customTplId = tplSaved.payload.template.id;
    assert.ok(fs.existsSync(tplSaved.payload.filePath));
    const tplGet = await callTool('manage_templates', { action: 'get', templateId: customTplId });
    assert.equal(tplGet.payload.template.id, customTplId);
    const tplExp = await callTool('manage_templates', { action: 'export_json', templateId: customTplId });
    await callTool('manage_templates', { action: 'delete', templateId: customTplId });
    const tplImp = await callTool('manage_templates', { action: 'import_json', templateJson: tplExp.payload.templateJson });
    const impTplId = tplImp.payload.template.id;
    const tplInst = await callTool('manage_templates', { action: 'instantiate', templateId: impTplId, projectName: 'E2E_Tpl_Clone' });
    assert.equal(tplInst.payload.ok, true);
    await callTool('manage_templates', { action: 'delete', templateId: impTplId });

    const s3dGet = await callTool('manage_stage3d', { action: 'get' });
    assert.equal(s3dGet.payload.presets.length, 6);
    const s3dPreset = await callTool('manage_stage3d', { action: 'load_preset', presetId: 'tang_courtyard' });
    assert.equal(s3dPreset.payload.stage3d.presetId, 'tang_courtyard');
    const s3dCap = await callTool('manage_stage3d', {
      action: 'capture_to_shot',
      presetId: 'tang_courtyard',
      cameraId: 'cam_hero',
      createNewShot: true,
      capturedImagePath: genChar.payload.outputPath,
    });
    assert.equal(s3dCap.payload.ok, true);
    assert.ok(s3dCap.payload.shotId && s3dCap.payload.assetId);

    const adSamples = await callTool('adapt_short_drama', { action: 'list_samples' });
    assert.equal(adSamples.payload.count, 4);
    const adAnalyze = await callTool('adapt_short_drama', {
      action: 'analyze',
      referenceVideoPath: rough.payload.outputPath,
      storyText: '清晨天台来电揭开三年前档案秘密，旧搭档在晨光中递出密封卷宗。',
    });
    assert.ok(adAnalyze.payload.videoMeta && adAnalyze.payload.causalChain.length >= 3);
    const adDraft = await callTool('adapt_short_drama', {
      action: 'draft_script',
      sampleId: 'sample_rooftop_betrayal',
      directionId: 'dir_suspense_hook',
      shotCount: 3,
    });
    assert.equal(adDraft.payload.shots.length, 3);
    const adBuild = await callTool('adapt_short_drama', {
      action: 'build_project',
      projectName: 'E2E_Adapt_Built',
      aspectRatio: adDraft.payload.aspectRatio,
      characters: adDraft.payload.characters,
      scenes: adDraft.payload.scenes,
      shots: adDraft.payload.shots,
    });
    assert.equal(adBuild.payload.shotCount, 3);

    // 8.7 Round-2: Interactive Story, Sculta 3D (.glb) & Multi-Language Localization
    const istLoad = await callTool('manage_interactive_story', { action: 'load_preset', presetId: 'urban_suspense' });
    assert.equal(istLoad.payload.ok, true);
    const istVal = await callTool('manage_interactive_story', { action: 'validate' });
    assert.equal(istVal.payload.ok, true);
    const istSim = await callTool('manage_interactive_story', { action: 'simulate', choices: ['c1', 'c3'] });
    assert.equal(istSim.payload.isEnding, true);
    const istHtml = await callTool('manage_interactive_story', {
      action: 'export_html',
      outputPath: path.join(WORKSPACE, 'e2e_interactive.html'),
    });
    assert.ok(fs.existsSync(istHtml.payload.outputPath));

    const scStatus = await callTool('manage_sculta_3d', { action: 'status' });
    assert.equal(scStatus.payload.builtinScultaPipeReady, true);
    const scBuild = await callTool('manage_sculta_3d', {
      action: 'build_glb',
      presetId: 'hero_prop_pedestal',
    });
    assert.ok(fs.existsSync(scBuild.payload.glbPath) && scBuild.payload.triangleCount > 0);
    const scImp = await callTool('manage_sculta_3d', {
      action: 'import_glb',
      outputPath: scBuild.payload.glbPath,
      name: 'E2E_Pedestal_GLB',
    });
    assert.equal(scImp.payload.ok, true);

    await callTool('manage_localization', { action: 'auto_init_locale', locale: 'en-US' });
    await callTool('manage_localization', { action: 'upsert_locale', locale: 'en-US', label: 'English (US)' });
    const locSrt = await callTool('manage_localization', {
      action: 'export_srt_bundle',
      outputDir: path.join(WORKSPACE, 'e2e_i18n_srt'),
    });
    assert.ok(locSrt.payload.count >= 1);

    // 8.8 Providers (zero bundled weights) + Series Bible idempotent mount & bundle roundtrip
    const providerList = await callTool('manage_providers', { action: 'list' });
    assert.ok(Array.isArray(providerList.payload.providers));
    const providerPresets = await callTool('manage_providers', { action: 'list_presets' });
    assert.equal(providerPresets.payload.count, 5);
    assert.equal(providerPresets.payload.zeroBundledWeights, true);

    const sbCreate = await callTool('manage_series_bible', {
      action: 'create',
      bibleId: 'e2e-series-bible',
      title: 'E2E Drama Series',
      visualStyleLock: 'natural daylight 5600K matte skin',
      characters: [{
        id: 'hero',
        name: 'Lin',
        basePrompt: 'East Asian investigator',
        wardrobes: [
          { id: 'look_a', label: 'Look A', promptFragment: 'charcoal coat', isDefault: true },
          { id: 'look_b', label: 'Look B', promptFragment: 'navy blazer', isDefault: false },
        ],
      }],
    });
    assert.equal(sbCreate.payload.ok, true);
    const sbMount1 = await callTool('manage_series_bible', {
      action: 'mount_to_project', bibleId: 'e2e-series-bible', applyStyleLock: true,
    });
    assert.equal(sbMount1.payload.addedCount, 1);
    const sbMount2 = await callTool('manage_series_bible', {
      action: 'mount_to_project', bibleId: 'e2e-series-bible', wardrobeOverrides: { hero: 'look_b' }, applyStyleLock: true,
    });
    assert.equal(sbMount2.payload.addedCount, 0);
    assert.equal(sbMount2.payload.updatedCount, 1);
    const sbSync = await callTool('manage_series_bible', { action: 'check_sync' });
    assert.equal(sbSync.payload.inSync, true);
    const sbExport = await callTool('manage_series_bible', {
      action: 'export_bundle', bibleId: 'e2e-series-bible', outputPath: path.join(WORKSPACE, 'e2e_series_bible'),
    });
    assert.ok(fs.existsSync(sbExport.payload.markdownPath));
    const sbImport = await callTool('manage_series_bible', {
      action: 'import_bundle',
      bundleJson: { ...sbExport.payload.bundle, id: 'e2e-series-bible-copy', title: 'E2E Drama Series Copy' },
    });
    assert.equal(sbImport.payload.bible.id, 'e2e-series-bible-copy');
    const sbList = await callTool('manage_series_bible', { action: 'list' });
    assert.ok(sbList.payload.count >= 2);
    await callTool('manage_series_bible', { action: 'delete', bibleId: 'e2e-series-bible-copy' });
    await callTool('manage_series_bible', { action: 'delete', bibleId: 'e2e-series-bible' });

    // Restore tidy saved pilot project for downstream UI E2E tests
    await callTool('open_studio_project', { path: projectFile });
    await callTool('list_recent_projects', {
      action: 'record',
      projectPath: projectFile,
      name: 'DirectStudio E2E Pilot',
      outputPath: rough.payload.outputPath,
    });
    const recentList = await callTool('list_recent_projects', { action: 'list' });
    assert.ok(recentList.payload.count >= 1);
    const shareManifest = await callTool('list_recent_projects', {
      action: 'export_share_manifest',
      outputPath: rough.payload.outputPath,
      platformPreset: 'bilibili',
    });
    assert.equal(shareManifest.payload.ok, true);
    assert.ok(fs.existsSync(shareManifest.payload.markdownPath) && fs.existsSync(shareManifest.payload.jsonPath));

    // 9. Assert full advertised tool coverage
    const missing = expectedTools.filter((t) => !calledTools.has(t));
    console.log(`\n[E2E COVERAGE] called=${calledTools.size}/${expectedTools.length} missing=${missing.length === 0 ? 'none' : missing.join(',')}`);
    assert.equal(missing.length, 0, `Missing MCP tools: ${missing.join(', ')}`);

    // 10. Stdio (--mcp) parity check
    await stdioSmokeTest();
    console.log(`[E2E STDIO] --mcp initialize + tools/list (${EXPECTED_STUDIO_TOOL_COUNT} tools) OK`);
    console.log(`\nDIRECTSTUDIO MCP E2E PASS (${EXPECTED_STUDIO_TOOL_COUNT}/${EXPECTED_STUDIO_TOOL_COUNT} tools + real Tela + FFmpeg QA + Subtitles + DirectCut .room)`);
  } finally {
    srvProc.kill();
  }
}

main().catch((err) => {
  console.error('\n[E2E FAIL]', err);
  process.exit(1);
});
