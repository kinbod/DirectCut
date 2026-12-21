// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * DirectCut v2.5.0+ 本地配音与声纹工坊调度器（VoxCPM2 48kHz + IndexTTS 2.5 常驻 Worker）。
 *
 * 原则：
 * - 零捆绑 Python 环境与任何大模型权重；零硬编码本机盘符绝对路径；
 * - 配置持久化在 `<configDir>/tela.json`（兼容顶层 `indexttsDir` / `voxcpm2Dir` 供 C++ 引擎同源读取，
 *   并在 `voice` 节点保存 `autoUnloadVram` / `workerIdleTimeoutSec` / `defaultEngine`）；
 * - 严格尊重 `DIRECTCUT_VOICE_CONFIG_PATH=none` 与 `DIRECTCUT_TELA_CONFIG_PATH=none` 隔离零探测；
 * - 常驻按需 NDJSON Python Worker（单次加载、连续多句秒出、空闲自动卸载、显式 `unload()` 释显存）；
 * - 零 Electron 顶层依赖，可在纯 Node 22 `--experimental-strip-types` 下独立单测。
 */

import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import * as readline from 'node:readline'
import { promisify } from 'node:util'
import {
  analyzeVoiceQcFromBuffer,
  clampIndexTtsEmoVector,
  clampKokoroSpeed
} from '../shared/voiceQcEngine'
import type {
  VoiceBatchResult,
  VoiceBatchShotInput,
  VoiceBatchShotItemResult,
  VoiceCloneRequest,
  VoiceDesignRequest,
  VoiceDesignResult,
  VoiceEngineMode,
  VoiceQcReport,
  VoiceReverbPreset,
  VoiceReverbResult,
  VoiceStatusSnapshot,
  VoiceStudioConfig,
  VoiceStudioConfigPatch,
  VoiceSynthesizeRequest,
  VoiceSynthesizeResult,
  VoiceTargetGender
} from '../shared/voiceStudioTypes'

const execFileAsync = promisify(execFile)

const VOXCPM2_WORKER_SCRIPT = [
  'import json, os, sys, traceback',
  'import soundfile as sf',
  'cfg = json.loads(sys.argv[1])',
  'os.makedirs(cfg["tmpDir"], exist_ok=True)',
  'os.makedirs(cfg["hfCache"], exist_ok=True)',
  'os.makedirs(cfg["msCache"], exist_ok=True)',
  'os.environ["TMP"] = cfg["tmpDir"]',
  'os.environ["TEMP"] = cfg["tmpDir"]',
  'os.environ["HF_HOME"] = cfg["hfCache"]',
  'os.environ["MODELSCOPE_CACHE"] = cfg["msCache"]',
  'os.environ["TOKENIZERS_PARALLELISM"] = "false"',
  'model = None',
  'def ensure_model():',
  '    global model',
  '    if model is None:',
  '        from voxcpm import VoxCPM',
  '        model = VoxCPM.from_pretrained(cfg["modelDir"], load_denoiser=False, cache_dir=cfg["hfCache"], local_files_only=True, optimize=False)',
  '    return model',
  'def send(obj):',
  '    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\\n")',
  '    sys.stdout.flush()',
  'send({"event": "ready", "engine": "voxcpm2"})',
  'for line in sys.stdin:',
  '    line = line.strip()',
  '    if not line: continue',
  '    req = {}',
  '    try:',
  '        req = json.loads(line)',
  '        rid = req.get("id")',
  '        op = req.get("op", "generate")',
  '        if op == "shutdown":',
  '            send({"id": rid, "ok": True, "shutdown": True})',
  '            break',
  '        if op == "ping":',
  '            send({"id": rid, "ok": True, "loaded": model is not None})',
  '            continue',
  '        m = ensure_model()',
  '        text = str(req.get("text") or "").strip()',
  '        desc = str(req.get("voiceDesc") or "").strip()',
  '        prompt_wav = str(req.get("promptWav") or "").strip() or None',
  '        prompt_text = str(req.get("promptText") or "").strip() or None',
  '        ref_wav = str(req.get("refWav") or "").strip() or None',
  '        if desc and not prompt_wav:',
  '            full_text = f"({desc}){text}"',
  '        else:',
  '            full_text = text',
  '        kwargs = {',
  '            "text": full_text,',
  '            "cfg_value": float(req.get("cfgValue") or 2.2),',
  '            "inference_timesteps": int(req.get("inferenceTimesteps") or 15),',
  '        }',
  '        if prompt_wav:',
  '            kwargs["prompt_wav_path"] = prompt_wav',
  '            if prompt_text:',
  '                kwargs["prompt_text"] = prompt_text',
  '        elif ref_wav:',
  '            kwargs["reference_wav_path"] = ref_wav',
  '        wav = m.generate(**kwargs)',
  '        out_wav = req["outWav"]',
  '        os.makedirs(os.path.dirname(os.path.abspath(out_wav)), exist_ok=True)',
  '        sr = 48000',
  '        sf.write(out_wav, wav, sr)',
  '        dur = float(len(wav)) / float(sr)',
  '        send({"id": rid, "ok": True, "outWav": out_wav, "sampleRate": sr, "durationSec": round(dur, 3)})',
  '    except Exception as e:',
  '        send({"id": req.get("id"), "ok": False, "error": str(e), "trace": traceback.format_exc()[-600:]})'
].join('\n')

const INDEXTTS_WORKER_SCRIPT = [
  'import json, os, sys, traceback',
  'cfg = json.loads(sys.argv[1])',
  'os.makedirs(cfg["hfCache"], exist_ok=True)',
  'os.makedirs(cfg["tmpDir"], exist_ok=True)',
  'os.environ["TMP"] = cfg["tmpDir"]',
  'os.environ["TEMP"] = cfg["tmpDir"]',
  'os.environ["HF_HOME"] = cfg["hfCache"]',
  'os.environ["TOKENIZERS_PARALLELISM"] = "false"',
  'model = None',
  'loaded_qwen = False',
  'def ensure_model(need_qwen):',
  '    global model, loaded_qwen',
  '    if model is not None and (not need_qwen or loaded_qwen):',
  '        return model',
  '    from indextts.infer_v2_5 import IndexTTS2',
  '    model = IndexTTS2(',
  '        cfg_path=os.path.join(cfg["modelDir"], "config.yaml"),',
  '        model_dir=cfg["modelDir"],',
  '        use_bf16=True,',
  '        use_cuda_kernel=False,',
  '        use_qwen_emo=bool(need_qwen),',
  '    )',
  '    loaded_qwen = bool(need_qwen)',
  '    return model',
  'def send(obj):',
  '    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\\n")',
  '    sys.stdout.flush()',
  'send({"event": "ready", "engine": "indextts"})',
  'for line in sys.stdin:',
  '    line = line.strip()',
  '    if not line: continue',
  '    req = {}',
  '    try:',
  '        req = json.loads(line)',
  '        rid = req.get("id")',
  '        op = req.get("op", "generate")',
  '        if op == "shutdown":',
  '            send({"id": rid, "ok": True, "shutdown": True})',
  '            break',
  '        if op == "ping":',
  '            send({"id": rid, "ok": True, "loaded": model is not None})',
  '            continue',
  '        use_emo_text = bool(req.get("useEmoText"))',
  '        m = ensure_model(use_emo_text)',
  '        out_wav = req["outWav"]',
  '        os.makedirs(os.path.dirname(os.path.abspath(out_wav)), exist_ok=True)',
  '        kwargs = {',
  '            "spk_audio_prompt": req["spkWav"],',
  '            "text": str(req.get("text") or "").strip(),',
  '            "output_path": out_wav,',
  '            "lang": str(req.get("lang") or "zh"),',
  '            "interval_silence": int(req.get("intervalSilenceMs") or 200),',
  '            "duration_factor": float(req.get("durationFactor") or 1.0),',
  '        }',
  '        if req.get("emoAudioPrompt"):',
  '            kwargs["emo_audio_prompt"] = req["emoAudioPrompt"]',
  '            kwargs["emo_alpha"] = float(req.get("emoAlpha") if req.get("emoAlpha") is not None else 0.55)',
  '        elif req.get("emoVector"):',
  '            kwargs["emo_vector"] = req["emoVector"]',
  '        elif use_emo_text and req.get("emoText"):',
  '            kwargs["use_emo_text"] = True',
  '            kwargs["emo_text"] = str(req["emoText"])',
  '        m.infer(**kwargs)',
  '        send({"id": rid, "ok": True, "outWav": out_wav, "sampleRate": 22050})',
  '    except Exception as e:',
  '        send({"id": req.get("id"), "ok": False, "error": str(e), "trace": traceback.format_exc()[-600:]})'
].join('\n')

function isDisabledSentinel(val: string | undefined): boolean {
  const low = String(val || '').trim().toLowerCase()
  return low === 'none' || low === 'disabled' || low === 'off'
}

function resolveDefaultTelaConfigPath(env: NodeJS.ProcessEnv): string {
  if (process.platform === 'win32') {
    const appData = env.APPDATA?.trim() || join(homedir(), 'AppData', 'Roaming')
    return join(appData, 'DirectCut', 'engines', 'tela.json')
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'DirectCut', 'engines', 'tela.json')
  }
  const xdg = env.XDG_CONFIG_HOME?.trim() || join(homedir(), '.config')
  return join(xdg, 'DirectCut', 'engines', 'tela.json')
}

function readJsonFileSafe(filePath: string): Record<string, unknown> {
  try {
    if (!filePath || !existsSync(filePath)) return {}
    const parsed = JSON.parse(readFileSync(filePath, 'utf-8')) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    // ignore corrupt config json
  }
  return {}
}

function writeJsonAtomic(filePath: string, data: Record<string, unknown>): void {
  const dir = dirname(resolve(filePath))
  mkdirSync(dir, { recursive: true })
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf-8')
  renameSync(tmp, filePath)
}

function isFileSafe(filePath: string): boolean {
  try {
    return Boolean(filePath) && existsSync(filePath) && statSync(filePath).isFile()
  } catch {
    return false
  }
}

function isDirSafe(dirPath: string): boolean {
  try {
    return Boolean(dirPath) && existsSync(dirPath) && statSync(dirPath).isDirectory()
  } catch {
    return false
  }
}

function sanitizeFileSegment(raw: string, fallback: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)
  return cleaned || fallback
}

function resolveVenvPython(baseDir: string): string {
  if (!baseDir) return ''
  const win = join(baseDir, '.venv', 'Scripts', 'python.exe')
  if (isFileSafe(win)) return win
  const unix = join(baseDir, '.venv', 'bin', 'python')
  if (isFileSafe(unix)) return unix
  return win
}

interface PendingRpc {
  resolve: (res: Record<string, unknown>) => void
  reject: (err: Error) => void
  timer: NodeJS.Timeout
}

interface WorkerSlot {
  engine: 'voxcpm2' | 'indextts'
  child: ChildProcessWithoutNullStreams | null
  rl: readline.Interface | null
  readyPromise: Promise<void> | null
  pending: Map<number, PendingRpc>
  seq: number
  modelLoaded: boolean
  useQwenEmo?: boolean
  lastUsedAt?: number
  requestCount: number
  idleTimer: NodeJS.Timeout | null
}

export interface VoiceStudioManagerOptions {
  env?: NodeJS.ProcessEnv
  resolveFfmpegPath?: () => string | undefined
  /** 单元测试可选注入：替代真实 Python 子进程启动命令 */
  workerLauncher?: (
    engine: 'voxcpm2' | 'indextts',
    cfg: Record<string, string>
  ) => { command: string; args: string[]; cwd?: string; env?: NodeJS.ProcessEnv }
  /** 单次请求默认超时毫秒数 */
  requestTimeoutMs?: number
}

export class VoiceStudioManager {
  private readonly env: NodeJS.ProcessEnv
  private readonly resolveFfmpegPathFn?: () => string | undefined
  private readonly workerLauncher?: VoiceStudioManagerOptions['workerLauncher']
  private readonly requestTimeoutMs: number
  private readonly cacheDir: string
  private readonly slots: Record<'voxcpm2' | 'indextts', WorkerSlot>

  constructor(opts: VoiceStudioManagerOptions = {}) {
    this.env = opts.env ?? process.env
    this.resolveFfmpegPathFn = opts.resolveFfmpegPath
    this.workerLauncher = opts.workerLauncher
    this.requestTimeoutMs = opts.requestTimeoutMs ?? 300_000
    this.cacheDir = join(tmpdir(), 'directcut-voice-workers')
    this.slots = {
      voxcpm2: this.createSlot('voxcpm2'),
      indextts: this.createSlot('indextts')
    }
  }

  private createSlot(engine: 'voxcpm2' | 'indextts'): WorkerSlot {
    return {
      engine,
      child: null,
      rl: null,
      readyPromise: null,
      pending: new Map(),
      seq: 0,
      modelLoaded: false,
      requestCount: 0,
      idleTimer: null
    }
  }

  getFfmpegBin(): string {
    const custom = this.resolveFfmpegPathFn?.()
    if (custom && isFileSafe(custom)) return custom
    const envFf = this.env.DIRECTCUT_FFMPEG?.trim()
    if (envFf) return envFf
    return 'ffmpeg'
  }

  resolveConfig(): {
    isolated: boolean
    configSource: 'tela_json' | 'env' | 'none'
    configPath: string
    config: VoiceStudioConfig
  } {
    const voiceCfgEnv = this.env.DIRECTCUT_VOICE_CONFIG_PATH?.trim()
    const telaCfgEnv = this.env.DIRECTCUT_TELA_CONFIG_PATH?.trim() || this.env.DIRECTSTUDIO_TELA_CONFIG_PATH?.trim()
    const envIndextts = this.env.DIRECTCUT_INDEXTTS_DIR?.trim() || this.env.DIRECTSTUDIO_INDEXTTS_DIR?.trim() || ''
    const envVoxcpm = this.env.DIRECTCUT_VOXCPM2_DIR?.trim() || this.env.DIRECTSTUDIO_VOXCPM2_DIR?.trim() || ''

    if (isDisabledSentinel(voiceCfgEnv) || isDisabledSentinel(telaCfgEnv)) {
      const hasExplicitEnvDir = Boolean(envIndextts || envVoxcpm)
      return {
        isolated: !hasExplicitEnvDir,
        configSource: hasExplicitEnvDir ? 'env' : 'none',
        configPath: '',
        config: {
          indexttsDir: envIndextts,
          voxcpm2Dir: envVoxcpm,
          autoUnloadVram: true,
          workerIdleTimeoutSec: 120,
          defaultEngine: 'voxcpm2_indextts'
        }
      }
    }

    const configPath = telaCfgEnv ? resolve(telaCfgEnv) : resolveDefaultTelaConfigPath(this.env)
    const rootJson = readJsonFileSafe(configPath)
    const voiceNode =
      rootJson.voice && typeof rootJson.voice === 'object' && !Array.isArray(rootJson.voice)
        ? (rootJson.voice as Record<string, unknown>)
        : {}

    const cfgIndextts =
      typeof voiceNode.indexttsDir === 'string' && voiceNode.indexttsDir.trim()
        ? voiceNode.indexttsDir.trim()
        : typeof rootJson.indexttsDir === 'string' && rootJson.indexttsDir.trim()
          ? rootJson.indexttsDir.trim()
          : typeof rootJson.indextts_dir === 'string'
            ? rootJson.indextts_dir.trim()
            : ''
    const cfgVoxcpm =
      typeof voiceNode.voxcpm2Dir === 'string' && voiceNode.voxcpm2Dir.trim()
        ? voiceNode.voxcpm2Dir.trim()
        : typeof rootJson.voxcpm2Dir === 'string' && rootJson.voxcpm2Dir.trim()
          ? rootJson.voxcpm2Dir.trim()
          : typeof rootJson.voxcpm2_dir === 'string'
            ? rootJson.voxcpm2_dir.trim()
            : ''

    const indexttsDir = envIndextts || cfgIndextts
    const voxcpm2Dir = envVoxcpm || cfgVoxcpm
    const autoUnloadVram = typeof voiceNode.autoUnloadVram === 'boolean' ? voiceNode.autoUnloadVram : true
    const rawIdle = Number(voiceNode.workerIdleTimeoutSec)
    const workerIdleTimeoutSec =
      Number.isFinite(rawIdle) && rawIdle >= 15 && rawIdle <= 3600 ? Math.round(rawIdle) : 120
    const rawDef = typeof voiceNode.defaultEngine === 'string' ? voiceNode.defaultEngine.trim() : 'voxcpm2_indextts'
    const defaultEngine: VoiceEngineMode =
      rawDef === 'auto' || rawDef === 'voxcpm2_indextts' || rawDef === 'indextts' || rawDef === 'voxcpm2' || rawDef === 'kokoro'
        ? rawDef
        : 'voxcpm2_indextts'

    const configSource: 'tela_json' | 'env' | 'none' =
      envIndextts || envVoxcpm ? 'env' : cfgIndextts || cfgVoxcpm || Object.keys(voiceNode).length > 0 ? 'tela_json' : 'none'

    return {
      isolated: false,
      configSource,
      configPath,
      config: { indexttsDir, voxcpm2Dir, autoUnloadVram, workerIdleTimeoutSec, defaultEngine }
    }
  }

  /** 将配置原子写入 `<configDir>/tela.json`，保留其他节点并同步顶层路径字段供 C++ 同源读取 */
  configure(patch: VoiceStudioConfigPatch): VoiceStatusSnapshot {
    const resolved = this.resolveConfig()
    if (!resolved.configPath) {
      return this.getStatus()
    }
    const rootJson = readJsonFileSafe(resolved.configPath)
    const prevVoice =
      rootJson.voice && typeof rootJson.voice === 'object' && !Array.isArray(rootJson.voice)
        ? (rootJson.voice as Record<string, unknown>)
        : {}

    const nextIndextts = patch.indexttsDir !== undefined ? patch.indexttsDir.trim() : resolved.config.indexttsDir
    const nextVoxcpm = patch.voxcpm2Dir !== undefined ? patch.voxcpm2Dir.trim() : resolved.config.voxcpm2Dir
    const nextAutoUnload =
      patch.autoUnloadVram !== undefined ? Boolean(patch.autoUnloadVram) : resolved.config.autoUnloadVram
    const nextIdle =
      patch.workerIdleTimeoutSec !== undefined && Number.isFinite(patch.workerIdleTimeoutSec)
        ? Math.max(15, Math.min(3600, Math.round(patch.workerIdleTimeoutSec)))
        : resolved.config.workerIdleTimeoutSec
    const nextDefault = patch.defaultEngine ?? resolved.config.defaultEngine

    rootJson.indexttsDir = nextIndextts
    rootJson.voxcpm2Dir = nextVoxcpm
    rootJson.voice = {
      ...prevVoice,
      indexttsDir: nextIndextts,
      voxcpm2Dir: nextVoxcpm,
      autoUnloadVram: nextAutoUnload,
      workerIdleTimeoutSec: nextIdle,
      defaultEngine: nextDefault
    }
    writeJsonAtomic(resolved.configPath, rootJson)
    return this.getStatus()
  }

  getStatus(): VoiceStatusSnapshot {
    const res = this.resolveConfig()
    if (res.isolated) {
      return {
        ok: true,
        configured: false,
        isolated: true,
        configSource: 'none',
        configPath: '',
        config: res.config,
        indexttsReady: false,
        voxcpm2Ready: false,
        workers: {
          voxcpm2: this.slotState('voxcpm2'),
          indextts: this.slotState('indextts')
        },
        statusText: 'isolated',
        zeroBundledWeights: true
      }
    }

    const itPy = resolveVenvPython(res.config.indexttsDir)
    const itCkpt25 = res.config.indexttsDir ? join(res.config.indexttsDir, 'checkpoints') : ''
    const itCkpt20 = res.config.indexttsDir ? join(res.config.indexttsDir, 'checkpoints_2') : ''
    const itReady25 = Boolean(isFileSafe(itPy) && isDirSafe(itCkpt25) && isFileSafe(join(itCkpt25, 'config.yaml')))
    const itReady20 = Boolean(!itReady25 && isFileSafe(itPy) && isDirSafe(itCkpt20) && isFileSafe(join(itCkpt20, 'config.yaml')))
    const indexttsReady = itReady25 || itReady20

    const vxPy = resolveVenvPython(res.config.voxcpm2Dir)
    const vxCkpt = res.config.voxcpm2Dir ? join(res.config.voxcpm2Dir, 'checkpoints', 'VoxCPM2') : ''
    const voxcpm2Ready = Boolean(isFileSafe(vxPy) && isDirSafe(vxCkpt))

    const configured = Boolean(res.config.indexttsDir || res.config.voxcpm2Dir)
    const statusText =
      indexttsReady && voxcpm2Ready
        ? 'ready'
        : indexttsReady || voxcpm2Ready
          ? 'partial'
          : 'unconfigured'

    return {
      ok: true,
      configured,
      isolated: false,
      configSource: res.configSource,
      configPath: res.configPath,
      config: res.config,
      indexttsReady,
      indexttsVersion: itReady25 ? '2.5' : itReady20 ? '2.0' : undefined,
      voxcpm2Ready,
      workers: {
        voxcpm2: this.slotState('voxcpm2'),
        indextts: this.slotState('indextts')
      },
      statusText,
      zeroBundledWeights: true
    }
  }

  private slotState(engine: 'voxcpm2' | 'indextts') {
    const s = this.slots[engine]
    return {
      running: Boolean(s.child && s.child.exitCode === null && !s.child.killed),
      pid: s.child?.pid,
      modelLoaded: s.modelLoaded,
      useQwenEmo: s.useQwenEmo,
      lastUsedAt: s.lastUsedAt,
      requestCount: s.requestCount
    }
  }

  private clearIdleTimer(slot: WorkerSlot): void {
    if (slot.idleTimer) {
      clearTimeout(slot.idleTimer)
      slot.idleTimer = null
    }
  }

  private scheduleIdleUnload(slot: WorkerSlot): void {
    this.clearIdleTimer(slot)
    const cfg = this.resolveConfig().config
    if (!cfg.autoUnloadVram) return
    const ms = Math.max(15, cfg.workerIdleTimeoutSec) * 1000
    slot.idleTimer = setTimeout(() => {
      void this.unload(slot.engine)
    }, ms)
    slot.idleTimer.unref?.()
  }

  private failAllPending(slot: WorkerSlot, reason: string): void {
    for (const [id, p] of slot.pending) {
      clearTimeout(p.timer)
      p.reject(new Error(reason))
      slot.pending.delete(id)
    }
  }

  private async ensureWorker(engine: 'voxcpm2' | 'indextts'): Promise<{ slot: WorkerSlot; spawned: boolean }> {
    const slot = this.slots[engine]
    if (slot.child && slot.child.exitCode === null && !slot.child.killed && slot.readyPromise) {
      await slot.readyPromise
      return { slot, spawned: false }
    }

    const st = this.getStatus()
    if (st.isolated) {
      throw new Error('Voice Studio bridge is isolated (DIRECTCUT_VOICE_CONFIG_PATH=none).')
    }

    const baseDir = engine === 'voxcpm2' ? st.config.voxcpm2Dir : st.config.indexttsDir
    if (!this.workerLauncher) {
      if (engine === 'voxcpm2' && !st.voxcpm2Ready) {
        throw new Error('VoxCPM2 environment or checkpoints/VoxCPM2 weights not found.')
      }
      if (engine === 'indextts' && !st.indexttsReady) {
        throw new Error('IndexTTS 2.5 environment or checkpoints/config.yaml not found.')
      }
    }

    mkdirSync(this.cacheDir, { recursive: true })
    const scriptPath = join(this.cacheDir, `${engine}_worker_v25.py`)
    writeFileSync(scriptPath, engine === 'voxcpm2' ? VOXCPM2_WORKER_SCRIPT : INDEXTTS_WORKER_SCRIPT, 'utf-8')

    const workerCfg: Record<string, string> =
      engine === 'voxcpm2'
        ? {
            modelDir: join(baseDir, 'checkpoints', 'VoxCPM2'),
            hfCache: join(baseDir, 'hf_cache'),
            msCache: join(baseDir, 'ms_cache'),
            tmpDir: join(baseDir, 'tmp')
          }
        : {
            modelDir: join(baseDir, 'checkpoints'),
            hfCache: join(baseDir, 'checkpoints', 'hf_cache'),
            tmpDir: join(baseDir, 'tmp')
          }

    const launch = this.workerLauncher
      ? this.workerLauncher(engine, workerCfg)
      : {
          command: resolveVenvPython(baseDir),
          args: ['-u', scriptPath, JSON.stringify(workerCfg)],
          cwd: engine === 'indextts' ? baseDir : undefined,
          env: {
            ...this.env,
            PYTHONIOENCODING: 'utf-8',
            PYTHONUTF8: '1',
            TMP: workerCfg.tmpDir,
            TEMP: workerCfg.tmpDir,
            HF_HOME: workerCfg.hfCache,
            ...(engine === 'voxcpm2' ? { MODELSCOPE_CACHE: workerCfg.msCache } : {})
          }
        }

    const child = spawn(launch.command, launch.args, {
      cwd: launch.cwd,
      env: launch.env ?? this.env,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe']
    })
    slot.child = child
    slot.modelLoaded = false
    slot.lastUsedAt = Date.now()

    const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity })
    slot.rl = rl

    let readyResolve: (() => void) | null = null
    let readyReject: ((err: Error) => void) | null = null
    let isReady = false
    const stderrTail: string[] = []

    slot.readyPromise = new Promise<void>((res, rej) => {
      readyResolve = res
      readyReject = rej
    })

    const readyTimer = setTimeout(() => {
      if (!isReady) {
        readyReject?.(new Error(`${engine} worker failed to emit ready signal within 30s. stderr=${stderrTail.join('')}`))
      }
    }, 30_000)
    readyTimer.unref?.()

    child.stderr.on('data', (chunk) => {
      const s = String(chunk)
      stderrTail.push(s)
      if (stderrTail.length > 20) stderrTail.shift()
    })

    rl.on('line', (line) => {
      const trimmed = line.trim()
      if (!trimmed || !trimmed.startsWith('{')) return
      let msg: Record<string, unknown>
      try {
        msg = JSON.parse(trimmed) as Record<string, unknown>
      } catch {
        return
      }
      if (msg.event === 'ready') {
        if (!isReady) {
          isReady = true
          clearTimeout(readyTimer)
          readyResolve?.()
        }
        return
      }
      const rid = Number(msg.id)
      const pending = slot.pending.get(rid)
      if (pending) {
        slot.pending.delete(rid)
        clearTimeout(pending.timer)
        if (msg.ok === false) {
          pending.reject(new Error(String(msg.error || `${engine} worker error`)))
        } else {
          pending.resolve(msg)
        }
      }
    })

    child.on('exit', (code, signal) => {
      clearTimeout(readyTimer)
      this.clearIdleTimer(slot)
      const reason = `${engine} worker exited (code=${code}, signal=${signal}). ${stderrTail.slice(-3).join('').trim()}`
      if (!isReady) {
        readyReject?.(new Error(reason))
      }
      this.failAllPending(slot, reason)
      if (slot.child === child) {
        slot.child = null
        slot.rl = null
        slot.readyPromise = null
        slot.modelLoaded = false
        slot.useQwenEmo = undefined
      }
    })

    child.on('error', (err) => {
      clearTimeout(readyTimer)
      if (!isReady) readyReject?.(err)
      this.failAllPending(slot, err.message)
    })

    await slot.readyPromise
    return { slot, spawned: true }
  }

  private async sendWorkerRequest(
    engine: 'voxcpm2' | 'indextts',
    payload: Record<string, unknown>
  ): Promise<{ result: Record<string, unknown>; reusedWorker: boolean }> {
    const { slot, spawned } = await this.ensureWorker(engine)
    this.clearIdleTimer(slot)
    const id = ++slot.seq
    const child = slot.child
    if (!child || !child.stdin.writable) {
      throw new Error(`${engine} worker stdin is not writable`)
    }
    const resp = await new Promise<Record<string, unknown>>((resolveRpc, rejectRpc) => {
      const timer = setTimeout(() => {
        slot.pending.delete(id)
        rejectRpc(new Error(`${engine} worker request #${id} timed out after ${this.requestTimeoutMs}ms`))
      }, this.requestTimeoutMs)
      slot.pending.set(id, { resolve: resolveRpc, reject: rejectRpc, timer })
      child.stdin.write(`${JSON.stringify({ ...payload, id })}\n`)
    })
    slot.modelLoaded = true
    slot.requestCount += 1
    slot.lastUsedAt = Date.now()
    if (engine === 'indextts' && payload.useEmoText) {
      slot.useQwenEmo = true
    }
    this.scheduleIdleUnload(slot)
    return { result: resp, reusedWorker: !spawned }
  }

  /** 卸载指定或全部常驻 Python Worker 释放显存 */
  async unload(target: 'all' | 'voxcpm2' | 'indextts' = 'all'): Promise<{ ok: boolean; unloadedEngines: string[] }> {
    const engines: Array<'voxcpm2' | 'indextts'> =
      target === 'all' ? ['voxcpm2', 'indextts'] : [target]
    const unloaded: string[] = []
    for (const eng of engines) {
      const slot = this.slots[eng]
      this.clearIdleTimer(slot)
      const child = slot.child
      if (!child) continue
      unloaded.push(eng)
      try {
        if (child.stdin.writable) {
          child.stdin.write(`${JSON.stringify({ id: ++slot.seq, op: 'shutdown' })}\n`)
        }
      } catch {
        // ignore write failure during shutdown
      }
      await new Promise<void>((res) => {
        const killTimer = setTimeout(() => {
          try {
            child.kill('SIGKILL')
          } catch {
            // ignore
          }
          res()
        }, 1500)
        child.once('exit', () => {
          clearTimeout(killTimer)
          res()
        })
      })
      slot.rl?.close()
      slot.child = null
      slot.rl = null
      slot.readyPromise = null
      slot.modelLoaded = false
      slot.useQwenEmo = undefined
    }
    return { ok: true, unloadedEngines: unloaded }
  }

  /** 48kHz 黄金参考母带后处理：消直流 + -42dB 裁首尾静音 + 15ms 淡入淡出 + 80ms 呼吸留白 + -1.5 dBFS 归一 */
  async masterGoldenReferenceWav(inWav: string, outWav: string): Promise<void> {
    const ffmpeg = this.getFfmpegBin()
    mkdirSync(dirname(resolve(outWav)), { recursive: true })
    const filter = [
      'highpass=f=20',
      'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.04',
      'areverse',
      'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.08',
      'afade=t=in:st=0:d=0.015',
      'areverse',
      'afade=t=in:st=0:d=0.015',
      'adelay=80|80',
      'apad=pad_dur=0.08',
      'loudnorm=I=-16:TP=-1.5:LRA=7',
      'aresample=48000',
      'aformat=sample_fmts=s16:sample_rates=48000:channel_layouts=stereo'
    ].join(',')
    await execFileAsync(ffmpeg, ['-y', '-i', inWav, '-af', filter, '-c:a', 'pcm_s16le', outWav], {
      timeout: 60_000,
      windowsHide: true
    })
  }

  /** 将原始 WAV 规范化为 48000 Hz 立体声 PCM16（不做暴力 atempo 加速） */
  async normalizeTo48kStereo(inWav: string, outWav: string): Promise<void> {
    const ffmpeg = this.getFfmpegBin()
    mkdirSync(dirname(resolve(outWav)), { recursive: true })
    await execFileAsync(
      ffmpeg,
      [
        '-y',
        '-i',
        inWav,
        '-af',
        'aresample=48000,aformat=sample_fmts=s16:sample_rates=48000:channel_layouts=stereo',
        '-c:a',
        'pcm_s16le',
        outWav
      ],
      { timeout: 60_000, windowsHide: true }
    )
  }

  /** 场景立体声空间混响（禁止 < 13.5kHz 砖墙低通） */
  async applySceneReverb(
    inputPath: string,
    preset: VoiceReverbPreset,
    outWavPath?: string
  ): Promise<VoiceReverbResult> {
    const resolvedIn = resolve(inputPath)
    if (!isFileSafe(resolvedIn)) {
      return { ok: false, preset, inputPath: resolvedIn, sampleRate: 48000, channels: 2, error: `Input WAV not found: ${resolvedIn}` }
    }
    const targetOut = outWavPath
      ? resolve(outWavPath)
      : join(dirname(resolvedIn), `${sanitizeFileSegment(resolvedIn.replace(/\.wav$/i, '').split(/[\\/]/).pop() || 'voice', 'voice')}_${preset}.wav`)
    mkdirSync(dirname(targetOut), { recursive: true })

    if (preset === 'none') {
      await this.normalizeTo48kStereo(resolvedIn, targetOut)
    } else {
      const ffmpeg = this.getFfmpegBin()
      // 保留全频宽 125Hz-15.5kHz，避免闷罐低通；使用立体声轻延时模拟自然房感/舞台 PA
      const af =
        preset === 'room_045s'
          ? 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,highpass=f=80,aecho=0.8:0.88:28|46:0.18|0.12,alimiter=limit=0.84,aformat=sample_fmts=s16:sample_rates=48000:channel_layouts=stereo'
          : 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,highpass=f=125,lowpass=f=15500,aecho=0.82:0.9:55|112|175:0.26|0.19|0.13,alimiter=limit=0.84,aformat=sample_fmts=s16:sample_rates=48000:channel_layouts=stereo'
      await execFileAsync(ffmpeg, ['-y', '-i', resolvedIn, '-af', af, '-c:a', 'pcm_s16le', targetOut], {
        timeout: 60_000,
        windowsHide: true
      })
    }

    const qc = this.analyzeVoiceQc({ audioPath: targetOut })
    return {
      ok: true,
      preset,
      inputPath: resolvedIn,
      outputPath: targetOut,
      sampleRate: qc.sampleRate ?? 48000,
      channels: qc.channels ?? 2,
      durationSec: qc.durationSec
    }
  }

  /** 对指定 WAV 与文本执行零依赖 Voice QC */
  analyzeVoiceQc(opts: {
    audioPath?: string
    text?: string
    language?: string
    targetGender?: VoiceTargetGender
    durationSecOverride?: number
  }): VoiceQcReport {
    let wavBuf: Uint8Array | null = null
    if (opts.audioPath && isFileSafe(opts.audioPath)) {
      wavBuf = readFileSync(opts.audioPath)
    }
    return analyzeVoiceQcFromBuffer(wavBuf, opts)
  }

  /** 使用 VoxCPM2 零版权捏制 48kHz 角色干声母带 */
  async designVoice(req: VoiceDesignRequest): Promise<VoiceDesignResult> {
    const t0 = Date.now()
    const outDir = req.outputDir ? resolve(req.outputDir) : join(tmpdir(), 'directcut-voice-exports')
    mkdirSync(outDir, { recursive: true })
    const stem = `${sanitizeFileSegment(req.speaker || 'voice', 'voice')}_master_${Date.now()}`
    const rawWav = join(outDir, `${stem}_raw.wav`)
    const finalWav = req.outWavPath ? resolve(req.outWavPath) : join(outDir, `${stem}.wav`)
    const postprocess = req.masterPostprocess !== false

    try {
      const { reusedWorker } = await this.sendWorkerRequest('voxcpm2', {
        op: 'generate',
        text: req.sampleText.trim(),
        voiceDesc: req.voiceDescription.trim(),
        cfgValue: req.cfgValue ?? 2.2,
        inferenceTimesteps: req.inferenceTimesteps ?? 15,
        outWav: rawWav
      })
      if (postprocess) {
        await this.masterGoldenReferenceWav(rawWav, finalWav)
      } else {
        await this.normalizeTo48kStereo(rawWav, finalWav)
      }
      const qc = this.analyzeVoiceQc({
        audioPath: finalWav,
        text: req.sampleText,
        language: req.language ?? 'zh',
        targetGender: req.targetGender ?? 'female_adult'
      })
      return {
        ok: true,
        engine: 'voxcpm2',
        wavPath: finalWav,
        rawWavPath: rawWav,
        speaker: req.speaker,
        sampleRate: qc.sampleRate ?? 48000,
        durationSec: qc.durationSec,
        masterPostprocessed: postprocess,
        qc,
        reusedWorker,
        elapsedMs: Date.now() - t0
      }
    } catch (err) {
      return {
        ok: false,
        engine: 'voxcpm2',
        speaker: req.speaker,
        sampleRate: 48000,
        masterPostprocessed: postprocess,
        reusedWorker: false,
        elapsedMs: Date.now() - t0,
        error: err instanceof Error ? err.message : String(err)
      }
    }
  }

  /** 使用 VoxCPM2 48kHz 零样本克隆（0 变调保留 11-16kHz 空气感） */
  async cloneVoice(req: VoiceCloneRequest): Promise<VoiceSynthesizeResult> {
    const t0 = Date.now()
    const displayText = req.text.trim()
    const spokenText = (req.ttsText || req.text).trim()
    const outDir = req.outputDir ? resolve(req.outputDir) : join(tmpdir(), 'directcut-voice-exports')
    mkdirSync(outDir, { recursive: true })
    const stem = `${sanitizeFileSegment(req.speaker || 'clone', 'clone')}_${Date.now()}`
    const rawWav = join(outDir, `${stem}_raw.wav`)
    const normWav = join(outDir, `${stem}_48k.wav`)
    const finalWav = req.outWavPath ? resolve(req.outWavPath) : normWav

    try {
      const { reusedWorker } = await this.sendWorkerRequest('voxcpm2', {
        op: 'generate',
        text: spokenText,
        promptWav: resolve(req.promptWavPath),
        promptText: req.promptText?.trim() || '',
        voiceDesc: req.voiceDescription?.trim() || '',
        cfgValue: req.cfgValue ?? 2.2,
        inferenceTimesteps: req.inferenceTimesteps ?? 15,
        outWav: rawWav
      })
      if (req.reverbPreset && req.reverbPreset !== 'none') {
        const rev = await this.applySceneReverb(rawWav, req.reverbPreset, finalWav)
        if (!rev.ok) throw new Error(rev.error || 'Scene reverb failed')
      } else {
        await this.normalizeTo48kStereo(rawWav, finalWav)
      }
      const qc = this.analyzeVoiceQc({
        audioPath: finalWav,
        text: displayText,
        language: req.language ?? 'zh',
        targetGender: req.targetGender ?? 'female_adult'
      })
      return {
        ok: true,
        engineUsed: 'voxcpm2',
        wavPath: finalWav,
        rawWavPath: rawWav,
        speaker: req.speaker,
        displayText,
        spokenText,
        sampleRate: qc.sampleRate ?? 48000,
        durationSec: qc.durationSec,
        reverbApplied: req.reverbPreset ?? 'none',
        reusedWorker,
        elapsedMs: Date.now() - t0,
        qc
      }
    } catch (err) {
      return {
        ok: false,
        engineUsed: 'voxcpm2',
        speaker: req.speaker,
        displayText,
        spokenText,
        sampleRate: 48000,
        reusedWorker: false,
        elapsedMs: Date.now() - t0,
        error: err instanceof Error ? err.message : String(err)
      }
    }
  }

  /** 单句台词合成（支持 voxcpm2_indextts 一键串联、IndexTTS 2.5 多情绪/多音字分离、VoxCPM2 克隆与 Voice QC） */
  async synthesizeLine(req: VoiceSynthesizeRequest): Promise<VoiceSynthesizeResult> {
    const t0 = Date.now()
    const st = this.getStatus()
    const displayText = req.text.trim()
    const spokenText = (req.ttsText || req.text).trim()
    const lang = (req.language || 'zh').toLowerCase().slice(0, 2) || 'zh'
    const requestedEngine: VoiceEngineMode = req.engine || st.config.defaultEngine || 'auto'

    const outDir = req.outputDir ? resolve(req.outputDir) : join(tmpdir(), 'directcut-voice-exports')
    mkdirSync(outDir, { recursive: true })
    const stem = `${sanitizeFileSegment(req.speaker || 'line', 'line')}_${Date.now()}`
    const rawWav = join(outDir, `${stem}_raw.wav`)
    const finalWav = req.outWavPath ? resolve(req.outWavPath) : join(outDir, `${stem}.wav`)

    if (requestedEngine === 'kokoro') {
      const clamped = clampKokoroSpeed(req.durationFactor ? 1 / req.durationFactor : undefined, lang)
      return {
        ok: false,
        engineUsed: 'kokoro',
        speaker: req.speaker,
        displayText,
        spokenText,
        sampleRate: 48000,
        reusedWorker: false,
        elapsedMs: Date.now() - t0,
        error: `Kokoro runs via DirectCut native ONNX (#93 generate_speech). Recommended natural speed=${clamped.speed} (max=${clamped.maxAllowed}).`
      }
    }

    let speakerAudioPath = req.speakerAudioPath?.trim() || ''
    let designedMasterPath: string | undefined

    let effectiveEngine: 'voxcpm2' | 'indextts'
    if (requestedEngine === 'voxcpm2') {
      effectiveEngine = 'voxcpm2'
    } else if (requestedEngine === 'indextts') {
      effectiveEngine = 'indextts'
    } else if (requestedEngine === 'voxcpm2_indextts') {
      if (!speakerAudioPath && req.voiceDescription?.trim() && st.voxcpm2Ready) {
        const designed = await this.designVoice({
          speaker: req.speaker,
          voiceDescription: req.voiceDescription,
          sampleText: displayText.length >= 12 ? displayText : `${displayText}，很高兴认识你，今天我们一起出发。`,
          language: lang,
          targetGender: req.targetGender ?? 'female_adult',
          cfgValue: req.cfgValue,
          inferenceTimesteps: req.inferenceTimesteps,
          masterPostprocess: req.masterPostprocess ?? true,
          outputDir: outDir
        })
        if (!designed.ok || !designed.wavPath) {
          return {
            ok: false,
            engineUsed: 'voxcpm2_indextts',
            speaker: req.speaker,
            displayText,
            spokenText,
            sampleRate: 48000,
            reusedWorker: false,
            elapsedMs: Date.now() - t0,
            error: designed.error || 'VoxCPM2 voice design stage failed'
          }
        }
        speakerAudioPath = designed.wavPath
        designedMasterPath = designed.wavPath
      }
      effectiveEngine = 'indextts'
    } else {
      // auto
      if (speakerAudioPath && st.indexttsReady) effectiveEngine = 'indextts'
      else if (st.voxcpm2Ready) effectiveEngine = 'voxcpm2'
      else effectiveEngine = 'indextts'
    }

    if (effectiveEngine === 'voxcpm2') {
      const cloned = await this.cloneVoice({
        speaker: req.speaker,
        text: displayText,
        ttsText: spokenText,
        promptWavPath: req.promptWavPath || speakerAudioPath,
        promptText: req.promptText,
        voiceDescription: req.voiceDescription,
        language: lang,
        targetGender: req.targetGender,
        cfgValue: req.cfgValue,
        inferenceTimesteps: req.inferenceTimesteps,
        reverbPreset: req.reverbPreset,
        outWavPath: finalWav,
        outputDir: outDir
      })
      return { ...cloned, designedMasterPath }
    }

    if (!speakerAudioPath || !isFileSafe(speakerAudioPath)) {
      return {
        ok: false,
        engineUsed: designedMasterPath ? 'voxcpm2_indextts' : 'indextts',
        speaker: req.speaker,
        displayText,
        spokenText,
        sampleRate: 48000,
        reusedWorker: false,
        elapsedMs: Date.now() - t0,
        error: 'IndexTTS 2.5 requires an existing speakerAudioPath (or provide voiceDescription in voxcpm2_indextts combo mode).'
      }
    }

    const emoMode = req.emoMode ?? 'inherit'
    const emoClamp =
      emoMode === 'vector' ? clampIndexTtsEmoVector(req.emoVector) : { vector: undefined, clamped: false }

    const workerPayload: Record<string, unknown> = {
      op: 'generate',
      spkWav: resolve(speakerAudioPath),
      text: spokenText,
      lang,
      outWav: rawWav,
      intervalSilenceMs: req.intervalSilenceMs ?? 200,
      durationFactor: typeof req.durationFactor === 'number' && Number.isFinite(req.durationFactor) ? req.durationFactor : 1.0
    }
    if (emoMode === 'audio' && req.emoAudioPrompt && isFileSafe(req.emoAudioPrompt)) {
      workerPayload.emoAudioPrompt = resolve(req.emoAudioPrompt)
      workerPayload.emoAlpha = req.emoAlpha ?? 0.55
    } else if (emoMode === 'vector' && emoClamp.vector) {
      workerPayload.emoVector = emoClamp.vector
    } else if (emoMode === 'text' && req.emoText?.trim()) {
      workerPayload.useEmoText = true
      workerPayload.emoText = req.emoText.trim()
    }

    try {
      const { reusedWorker } = await this.sendWorkerRequest('indextts', workerPayload)
      if (req.reverbPreset && req.reverbPreset !== 'none') {
        const rev = await this.applySceneReverb(rawWav, req.reverbPreset, finalWav)
        if (!rev.ok) throw new Error(rev.error || 'Scene reverb failed')
      } else {
        await this.normalizeTo48kStereo(rawWav, finalWav)
      }
      const qc = this.analyzeVoiceQc({
        audioPath: finalWav,
        text: displayText,
        language: lang,
        targetGender: req.targetGender ?? 'female_adult'
      })
      return {
        ok: true,
        engineUsed: designedMasterPath ? 'voxcpm2_indextts' : 'indextts',
        wavPath: finalWav,
        rawWavPath: rawWav,
        designedMasterPath,
        speaker: req.speaker,
        displayText,
        spokenText,
        sampleRate: qc.sampleRate ?? 48000,
        durationSec: qc.durationSec,
        emoVectorClamped: emoClamp.vector,
        emoClampedReason: emoClamp.reason,
        reverbApplied: req.reverbPreset ?? 'none',
        reusedWorker,
        elapsedMs: Date.now() - t0,
        qc
      }
    } catch (err) {
      return {
        ok: false,
        engineUsed: designedMasterPath ? 'voxcpm2_indextts' : 'indextts',
        designedMasterPath,
        speaker: req.speaker,
        displayText,
        spokenText,
        sampleRate: 48000,
        reusedWorker: false,
        elapsedMs: Date.now() - t0,
        error: err instanceof Error ? err.message : String(err)
      }
    }
  }

  /** 批量分镜配音（复用常驻 Worker 显著提速） */
  async batchSynthesizeShots(
    shots: VoiceBatchShotInput[],
    opts: { engine?: VoiceEngineMode; language?: string; outputDir?: string; reverbPreset?: VoiceReverbPreset } = {}
  ): Promise<VoiceBatchResult> {
    const t0 = Date.now()
    const items: VoiceBatchShotItemResult[] = []
    let succeeded = 0
    let failed = 0
    for (const shot of shots) {
      const sRes = await this.synthesizeLine({
        engine: opts.engine ?? 'indextts',
        speaker: shot.speaker,
        text: shot.text,
        ttsText: shot.ttsText,
        language: opts.language ?? 'zh',
        speakerAudioPath: shot.speakerAudioPath,
        voiceDescription: shot.voiceDescription,
        emoMode: shot.emoMode,
        emoVector: shot.emoVector,
        emoAudioPrompt: shot.emoAudioPrompt,
        emoAlpha: shot.emoAlpha,
        durationFactor: shot.durationFactor,
        reverbPreset: shot.reverbPreset ?? opts.reverbPreset,
        outputDir: opts.outputDir
      })
      if (sRes.ok) succeeded++
      else failed++
      items.push({
        shotId: shot.shotId,
        ok: sRes.ok,
        speaker: shot.speaker,
        wavPath: sRes.wavPath,
        engineUsed: sRes.engineUsed,
        durationSec: sRes.durationSec,
        qcVerdict: sRes.qc?.verdict,
        reusedWorker: sRes.reusedWorker,
        elapsedMs: sRes.elapsedMs,
        error: sRes.error
      })
    }
    return {
      ok: failed === 0,
      total: shots.length,
      succeeded,
      failed,
      items,
      elapsedMs: Date.now() - t0
    }
  }
}
