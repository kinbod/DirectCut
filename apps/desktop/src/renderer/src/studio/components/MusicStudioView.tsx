// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { StudioIcon } from '../../components/Icons'
import type { AppLanguage } from '../../i18n'
import { useStudioI18n, type StudioTranslationKey } from '../../i18nStudio'
import type {
  AbcInspectReport,
  AceFlashBackend,
  AceFlashVariant,
  AceStepMode,
  MusicEnginePresetId,
  MusicEnginePresetMeta,
  MusicInstallRecipeResult,
  Yue2StatusSnapshot
} from '../../../../shared/musicStudioTypes'
import type { StudioAsset, StudioShot } from '../studioTypes'
import type { MvStoryboardPlan } from '../../../../shared/mvPipelineTypes'
import { MV_GENRE_MAPPINGS, MV_STYLE_MOTHER_PRESETS } from '../../../../shared/mvSkillsCatalog'
import type { MvStoryboardAuditResult, MvCompiledShotPrompt } from '../../../../shared/mvH3PromptCompiler'

type MusicCreationMode = 'song' | 'instrumental' | 'cover'
type MusicRightTab = 'abc' | 'stems' | 'karaoke' | 'mv'
type MusicEngineState = 'online' | 'paused' | 'unconfigured' | 'isolated' | 'offline'

interface PendingInstallConfirm {
  engine: string
  model: string
  missingGb?: number
  licenseUrl?: string
}

const PRESET_DEFS: ReadonlyArray<{
  id: MusicEnginePresetId
  testId: string
  labelKey: StudioTranslationKey
  descKey: StudioTranslationKey
  defaultEngine: string
  defaultModel: string
}> = [
  {
    id: 'ace_compose_yue2_render',
    testId: 'music-preset-combo',
    labelKey: 'musicPresetCombo',
    descKey: 'musicPresetComboDesc',
    defaultEngine: 'acemusic-cpp',
    defaultModel: 'acemusic-flash-bf16'
  },
  {
    id: 'ace_flash',
    testId: 'music-preset-ace-flash',
    labelKey: 'musicPresetAceFlash',
    descKey: 'musicPresetAceFlashDesc',
    defaultEngine: 'hotstep',
    defaultModel: 'hotstep-flash-q8_0'
  },
  {
    id: 'yue2',
    testId: 'music-preset-yue2',
    labelKey: 'musicPresetYue2',
    descKey: 'musicPresetYue2Desc',
    defaultEngine: 'yue2-cpp',
    defaultModel: 'local'
  },
  {
    id: 'minimax_music3',
    testId: 'music-preset-minimax',
    labelKey: 'musicPresetMinimax',
    descKey: 'musicPresetMinimaxDesc',
    defaultEngine: 'minimaxmusic-cpp',
    defaultModel: 'default'
  },
  {
    id: 'acestep_1_5',
    testId: 'music-preset-acestep',
    labelKey: 'musicPresetAcestep',
    descKey: 'musicPresetAcestepDesc',
    defaultEngine: 'acestep-cpp',
    defaultModel: 'balanced'
  }
]

interface MusicLoraItem {
  id: string
  name: string
  path?: string
}

interface MusicAbcMetrics {
  notes: number | string
  bars: number | string
  key: string
  duration: string
}

interface MusicStemResultItem {
  kind: string
  label: string
  path: string
}

interface MusicCueItem {
  startSec: number
  endSec: number
  text: string
}

interface MusicStatusPayload {
  configured?: boolean
  reachable?: boolean
  online?: boolean
  paused?: boolean
  vramPaused?: boolean
  install_dir?: string
  installDir?: string
  mcp_url?: string
  mcpUrl?: string
  auto_pause_vram?: boolean
  autoPauseVram?: boolean
  version?: string
}

export interface MusicStudioViewProps {
  lang?: AppLanguage
  assets: StudioAsset[]
  shots: StudioShot[]
  editOnlyMode?: boolean
  onOpenSettings: () => void
  onRefreshState?: () => Promise<void>
  onNotify: (msg: string, err?: boolean) => void
  onApplyRoomJson?: (roomJson: string, toastMsg?: string) => void
}

const LYRIC_TAGS = ['[Intro]', '[Verse]', '[Chorus]', '[Bridge]', '[Outro]'] as const

const DEFAULT_ABC_SAMPLE = [
  'X:1',
  'T:DirectCut Theme',
  'M:4/4',
  'L:1/8',
  'Q:1/4=96',
  'K:C',
  '"C"C2 E2 G2 c2 | "G"B2 G2 D4 | "Am"A2 c2 e2 A2 | "F"F2 A2 c4 |]'
].join('\n')

function extractString(obj: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = obj[k]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return ''
}

function extractNumber(obj: Record<string, unknown>, keys: string[]): number | null {
  for (const k of keys) {
    const v = obj[k]
    if (typeof v === 'number' && Number.isFinite(v)) return v
  }
  return null
}

function parseLoraList(data: Record<string, unknown> | null | undefined): MusicLoraItem[] {
  if (!data) return []
  const raw = Array.isArray(data.loras) ? data.loras : Array.isArray(data.items) ? data.items : []
  const out: MusicLoraItem[] = []
  for (const entry of raw) {
    if (typeof entry === 'string' && entry.trim()) {
      out.push({ id: entry.trim(), name: entry.trim() })
    } else if (entry && typeof entry === 'object') {
      const rec = entry as Record<string, unknown>
      const id = extractString(rec, ['id', 'name', 'filename', 'path'])
      const name = extractString(rec, ['name', 'label', 'id', 'filename']) || id
      if (id) out.push({ id, name, path: extractString(rec, ['path', 'filePath']) || undefined })
    }
  }
  return out
}

function parseAbcMetrics(data: Record<string, unknown> | null | undefined): MusicAbcMetrics | null {
  if (!data) return null
  const inspect = (data.check && typeof data.check === 'object'
    ? data.check
    : data.report && typeof data.report === 'object'
      ? data.report
      : data) as Partial<AbcInspectReport> & Record<string, unknown>

  const voices = inspect.voices && typeof inspect.voices === 'object' ? inspect.voices : undefined
  const vocalNotes = typeof voices?.Vocal?.sounding_notes === 'number' ? voices.Vocal.sounding_notes : 0
  const insNotes = typeof voices?.Ins?.sounding_notes === 'number' ? voices.Ins.sounding_notes : 0
  const totalVoiceNotes = voices ? vocalNotes + insNotes : null

  const vocalBars = typeof voices?.Vocal?.measures === 'number' ? voices.Vocal.measures : 0
  const insBars = typeof voices?.Ins?.measures === 'number' ? voices.Ins.measures : 0
  const maxVoiceBars = voices ? Math.max(vocalBars, insBars) : null

  const firstKey =
    (Array.isArray(voices?.Vocal?.keys) && voices.Vocal.keys[0]?.[1]) ||
    (Array.isArray(voices?.Ins?.keys) && voices.Ins.keys[0]?.[1]) ||
    extractString(inspect, ['key', 'key_signature', 'keySignature']) ||
    '-'

  const notes =
    totalVoiceNotes !== null
      ? totalVoiceNotes
      : extractNumber(inspect, ['note_count', 'notes', 'sounding_notes', 'soundingNotes'])
  const bars =
    maxVoiceBars !== null
      ? maxVoiceBars
      : extractNumber(inspect, ['bar_count', 'bars', 'measures', 'measure_count'])
  const durSec = extractNumber(inspect, [
    'nominal_duration_seconds',
    'duration_sec',
    'durationSec',
    'nominal_duration_sec',
    'nominalDurationSec'
  ])
  const durText = durSec !== null ? `${durSec.toFixed(1)}s` : extractString(inspect, ['duration', 'nominal_duration']) || '-'
  return {
    notes: notes !== null ? notes : '-',
    bars: bars !== null ? bars : '-',
    key: firstKey,
    duration: durText
  }
}

function parseStemResults(data: Record<string, unknown> | null | undefined): MusicStemResultItem[] {
  if (!data) return []
  const items: MusicStemResultItem[] = []
  const pushItem = (kind: string, path: string, label?: string) => {
    const clean = path.trim()
    if (!clean) return
    if (items.some((x) => x.path === clean)) return
    items.push({ kind, label: label || kind, path: clean })
  }
  if (data.stems && typeof data.stems === 'object' && !Array.isArray(data.stems)) {
    for (const [k, v] of Object.entries(data.stems as Record<string, unknown>)) {
      if (typeof v === 'string') pushItem(k, v)
      else if (v && typeof v === 'object') {
        const p = extractString(v as Record<string, unknown>, ['path', 'file_path', 'output_path'])
        if (p) pushItem(k, p)
      }
    }
  }
  if (Array.isArray(data.stems)) {
    for (const entry of data.stems) {
      if (entry && typeof entry === 'object') {
        const rec = entry as Record<string, unknown>
        const kind = extractString(rec, ['kind', 'name', 'stem']) || 'other'
        const p = extractString(rec, ['path', 'file_path', 'output_path'])
        if (p) pushItem(kind, p, extractString(rec, ['label', 'name']) || kind)
      }
    }
  }
  const vocals = extractString(data, ['vocalPath', 'vocals_path', 'vocal_path', 'vocalsPath'])
  if (vocals) pushItem('vocals', vocals)
  const inst = extractString(data, ['instrumentalPath', 'instrumental_path', 'background_path', 'accompaniment_path'])
  if (inst) pushItem('other', inst, 'instrumental')
  const restored = extractString(data, ['restoredPath', 'restored_path', 'output_path', 'outputPath'])
  if (restored) pushItem('restored', restored)
  return items
}

function parseCueList(data: Record<string, unknown> | null | undefined): MusicCueItem[] {
  if (!data) return []
  const raw = Array.isArray(data.cues)
    ? data.cues
    : Array.isArray(data.segments)
      ? data.segments
      : Array.isArray(data.captions)
        ? data.captions
        : []
  const out: MusicCueItem[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const rec = entry as Record<string, unknown>
    const startSec = extractNumber(rec, ['startSec', 'start_sec', 'start']) ?? 0
    const endSec = extractNumber(rec, ['endSec', 'end_sec', 'end']) ?? startSec
    const text = extractString(rec, ['text', 'lyric', 'word', 'content'])
    if (text) out.push({ startSec, endSec, text })
  }
  return out
}

function stemKindLabelKey(kind: string): StudioTranslationKey {
  switch (kind.toLowerCase()) {
    case 'vocals':
    case 'vocal':
      return 'musicStemKindVocals'
    case 'drums':
      return 'musicStemKindDrums'
    case 'bass':
      return 'musicStemKindBass'
    case 'guitar':
      return 'musicStemKindGuitar'
    case 'piano':
      return 'musicStemKindPiano'
    case 'restored':
      return 'musicStemKindRestored'
    default:
      return 'musicStemKindOther'
  }
}

export const MusicStudioView: React.FC<MusicStudioViewProps> = ({
  lang,
  assets,
  shots,
  editOnlyMode = false,
  onOpenSettings,
  onRefreshState,
  onNotify,
  onApplyRoomJson
}) => {
  const { t } = useStudioI18n(lang)
  const isZh = lang === 'zh-CN'

  const [engineState, setEngineState] = useState<MusicEngineState>('unconfigured')
  const [endpointLabel, setEndpointLabel] = useState('http://127.0.0.1:8791/mcp')
  const [probing, setProbing] = useState(false)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null)

  // Left pane: AI songwriting & instrumental BGM
  const [enginePreset, setEnginePreset] = useState<MusicEnginePresetId>('yue2')
  const [enginePresetsMeta, setEnginePresetsMeta] = useState<MusicEnginePresetMeta[]>([])
  const [aceBackend, setAceBackend] = useState<AceFlashBackend>('hotstep')
  const [aceVariant, setAceVariant] = useState<AceFlashVariant>('bf16')
  const [loopDepth, setLoopDepth] = useState<number>(3)
  const [batchSize, setBatchSize] = useState<number>(1)
  const [acestepMode, setAcestepMode] = useState<AceStepMode>('create')
  const [pendingInstall, setPendingInstall] = useState<PendingInstallConfirm | null>(null)
  const [mode, setMode] = useState<MusicCreationMode>('song')
  const [trackTitle, setTrackTitle] = useState('')
  const [styleLang, setStyleLang] = useState('zh-CN')
  const [styleGenre, setStyleGenre] = useState('cinematic pop')
  const [styleVocal, setStyleVocal] = useState('warm expressive vocal')
  const [styleInstruments, setStyleInstruments] = useState('acoustic piano, warm strings, soft drums')
  const [styleMood, setStyleMood] = useState('uplifting, sunlit')
  const [styleBpm, setStyleBpm] = useState('96')
  const [compiledStyle, setCompiledStyle] = useState('')
  const [loras, setLoras] = useState<MusicLoraItem[]>([])
  const [selectedLora, setSelectedLora] = useState('')
  const [lyrics, setLyrics] = useState('[Intro]\n\n[Verse]\n\n[Chorus]\n')
  const [harmonyGuard, setHarmonyGuard] = useState(true)
  const [durationSec, setDurationSec] = useState(60)
  const [autoImportTimeline, setAutoImportTimeline] = useState(true)

  // Right pane tabs
  const [rightTab, setRightTab] = useState<MusicRightTab>('abc')

  // Tab 1: ABC Score Engine
  const [abcText, setAbcText] = useState(DEFAULT_ABC_SAMPLE)
  const [abcMetrics, setAbcMetrics] = useState<MusicAbcMetrics | null>(null)

  // Tab 2: Stems & Audio Restoration
  const [inputAudioPath, setInputAudioPath] = useState('')
  const [stemResults, setStemResults] = useState<MusicStemResultItem[]>([])

  // Tab 3: Karaoke Captions
  const [karaokeLang, setKaraokeLang] = useState<'zh' | 'ja' | 'ko' | 'en'>('zh')
  const [karaokeEngine, setKaraokeEngine] = useState<'auto' | 'qwen3_forced_aligner' | 'crisperwhisper'>('auto')
  const [karaokeVadSnap, setKaraokeVadSnap] = useState(true)
  const [qwenAlignerReady, setQwenAlignerReady] = useState(false)
  const [karaokeVadSummary, setKaraokeVadSummary] = useState<{
    engine: string
    repaired: number
    silCleared: number
    maxShift: number
  } | null>(null)
  const [karaokeCues, setKaraokeCues] = useState<MusicCueItem[]>([])

  // Tab 4: MV Beat-Sync Pipeline (v2.7.0 #144 build_mv_pipeline + agy-mv-studio skills)
  const [mvPlan, setMvPlan] = useState<MvStoryboardPlan | null>(null)
  const [mvBusy, setMvBusy] = useState(false)
  const [mvSkillKey, setMvSkillKey] = useState<string>('lofi_vlog')
  const [mvGenreKey, setMvGenreKey] = useState<string>('coastal_pop')
  const [mvRenderTier, setMvRenderTier] = useState<'fast' | 'balanced' | 'cinema_1344' | 'hero_1088'>('cinema_1344')
  const [mvTwoStep, setMvTwoStep] = useState(true)
  const [mvRealBeats, setMvRealBeats] = useState(true)
  const [mvFilmLook, setMvFilmLook] = useState(true)
  const [mvKaraoke, setMvKaraoke] = useState(true)
  const [mvAudit, setMvAudit] = useState<MvStoryboardAuditResult | null>(null)
  const [mvCompiled, setMvCompiled] = useState<MvCompiledShotPrompt[]>([])

  const audioAssets = useMemo(
    () => assets.filter((a) => a.kind === 'audio' || a.hasAudio || /\.(wav|mp3|flac|m4a|ogg|aac)$/i.test(a.filePath || '')),
    [assets]
  )

  const callMusicTool = useCallback(
    async (args: Record<string, unknown>) => {
      const fn = window.directCut?.callMcpTool
      if (!fn) {
        return { ok: false as const, error: t('musicErrNoBridge'), data: null as Record<string, unknown> | null, updatedRoomJson: undefined as string | undefined }
      }
      try {
        const res = await fn('manage_music_studio', args)
        return {
          ok: Boolean(res?.ok),
          error: res?.error,
          data: (res?.data ?? null) as Record<string, unknown> | null,
          updatedRoomJson: res?.updatedRoomJson
        }
      } catch (err) {
        return {
          ok: false as const,
          error: err instanceof Error ? err.message : String(err),
          data: null as Record<string, unknown> | null,
          updatedRoomJson: undefined as string | undefined
        }
      }
    },
    [t]
  )

  const probeStatusAndLoras = useCallback(async (manual = false) => {
    if (editOnlyMode || !window.directCut?.callMcpTool) return
    if (manual) setProbing(true)
    try {
      const st = await callMusicTool({ action: 'status' })
      if (!st.ok) {
        setEngineState('offline')
        return
      }
      const d = (st.data ?? {}) as Partial<Yue2StatusSnapshot> & MusicStatusPayload
      const url = d.config?.mcpUrl || d.mcp_url || d.mcpUrl
      if (url) setEndpointLabel(url)
      if (d.isolated === true) {
        setEngineState('isolated')
        setLoras([])
        setEnginePresetsMeta([])
        setQwenAlignerReady(false)
        return
      }
      if (typeof d.qwenAlignerReady === 'boolean') {
        setQwenAlignerReady(d.qwenAlignerReady)
      }
      const isConfigured =
        d.configured !== false &&
        Boolean(d.config?.installDir || d.install_dir || d.installDir || d.reachable || d.online)
      if (!isConfigured) {
        setEngineState('unconfigured')
        setLoras([])
        setEnginePresetsMeta([])
        return
      }
      if (d.enginePaused || d.paused || d.vramPaused) {
        setEngineState('paused')
      } else if (d.reachable || d.online) {
        setEngineState('online')
      } else {
        setEngineState('offline')
      }
      const [lr, eng] = await Promise.all([
        callMusicTool({ action: 'list_loras' }),
        callMusicTool({ action: 'list_music_engines' })
      ])
      if (lr.ok) {
        setLoras(parseLoraList(lr.data))
      }
      if (eng.ok && Array.isArray(eng.data?.presets)) {
        setEnginePresetsMeta(eng.data.presets as MusicEnginePresetMeta[])
      }
      if (eng.ok && Array.isArray(eng.data?.profiles)) {
        const qwenProf = (eng.data.profiles as Array<Record<string, unknown>>).find(
          (p) => p.engine === 'qwen3_forced_aligner' || p.model === 'qwen3-align-06b-q8'
        )
        if (qwenProf && typeof qwenProf.ready === 'boolean') {
          setQwenAlignerReady(qwenProf.ready)
        }
      }
    } finally {
      if (manual) setProbing(false)
    }
  }, [callMusicTool, editOnlyMode])

  useEffect(() => {
    if (editOnlyMode) return
    void probeStatusAndLoras(false)
  }, [editOnlyMode, probeStatusAndLoras])

  const statusText = useMemo(() => {
    if (probing) return t('musicStatusChecking')
    if (engineState === 'online') return t('musicStatusOnline')
    if (engineState === 'paused') return t('musicStatusPaused')
    if (engineState === 'isolated') return t('musicStatusIsolated')
    if (engineState === 'offline') return t('musicStatusOffline')
    return t('musicStatusUnconfigured')
  }, [engineState, probing, t])

  const statusClass =
    engineState === 'online'
      ? 'is-online'
      : engineState === 'paused'
        ? 'is-paused'
        : engineState === 'offline'
          ? 'is-offline'
          : ''

  const runMusicAction = useCallback(
    async (
      key: string,
      args: Record<string, unknown>,
      onSuccess?: (data: Record<string, unknown> | null, updatedRoomJson?: string) => void
    ) => {
      if (busyAction) return
      setBusyAction(key)
      setFeedback(null)
      try {
        const res = await callMusicTool(args)
        if (!res.ok) {
          const msg = res.error || t('commonFailed')
          setFeedback({ text: msg, isError: true })
          onNotify(msg, true)
          return
        }
        onSuccess?.(res.data, res.updatedRoomJson)
      } finally {
        setBusyAction(null)
      }
    },
    [busyAction, callMusicTool, onNotify, t]
  )

  const handlePauseVram = () => {
    void runMusicAction('pause', { action: 'engine_pause' }, () => {
      setEngineState('paused')
      const msg = t('musicVramPausedToast')
      setFeedback({ text: msg, isError: false })
      onNotify(msg, false)
    })
  }

  const handleResumeVram = () => {
    void runMusicAction('resume', { action: 'engine_resume' }, () => {
      setEngineState('online')
      const msg = t('musicActionOk')
      setFeedback({ text: msg, isError: false })
      onNotify(msg, false)
    })
  }

  const handleUnloadPair = () => {
    void runMusicAction('unload_pair', { action: 'music_pair_unload' }, () => {
      const msg = t('musicPairUnloadedToast')
      setFeedback({ text: msg, isError: false })
      onNotify(msg, false)
    })
  }

  const activePresetDef = useMemo(
    () => PRESET_DEFS.find((p) => p.id === enginePreset) ?? PRESET_DEFS[2],
    [enginePreset]
  )
  const activePresetMeta = useMemo(
    () => enginePresetsMeta.find((m) => m.id === enginePreset) ?? null,
    [enginePreset, enginePresetsMeta]
  )

  const handleSelectPreset = (nextId: MusicEnginePresetId) => {
    setEnginePreset(nextId)
    setPendingInstall(null)
    if (nextId === 'ace_compose_yue2_render') {
      setAceBackend('acemusic-cpp')
      setAceVariant('bf16')
    } else if (nextId === 'ace_flash') {
      setAceBackend('hotstep')
      setAceVariant('q8_0')
      setLoopDepth(3)
    }
  }

  const handleRequestInstallRecipe = () => {
    const targetEngine = activePresetMeta?.recommendedEngine || activePresetDef.defaultEngine
    const targetModel = activePresetMeta?.recommendedModel || activePresetDef.defaultModel
    void runMusicAction(
      'install_recipe_check',
      {
        action: 'install_music_recipe',
        recipe_engine: targetEngine,
        recipe_model: targetModel,
        confirm_install: false
      },
      (data) => {
        const res = (data ?? {}) as Partial<MusicInstallRecipeResult>
        if (res.status === 'ALREADY_READY') {
          setFeedback({ text: t('musicPresetReady'), isError: false })
          return
        }
        setPendingInstall({
          engine: res.engine || targetEngine,
          model: res.model || targetModel,
          missingGb: res.missingGb,
          licenseUrl: res.licenseUrl
        })
      }
    )
  }

  const handleConfirmInstallRecipe = () => {
    if (!pendingInstall) return
    const { engine, model } = pendingInstall
    void runMusicAction(
      'install_recipe_confirm',
      {
        action: 'install_music_recipe',
        recipe_engine: engine,
        recipe_model: model,
        confirm_install: true
      },
      () => {
        setPendingInstall(null)
        const msg = t('musicInstallStartedToast')
        setFeedback({ text: msg, isError: false })
        onNotify(msg, false)
        if (engine === 'qwen3_forced_aligner') {
          void probeStatusAndLoras(false)
        }
      }
    )
  }

  const buildStyleSpec = () => ({
    language: mode === 'instrumental' ? 'none' : styleLang,
    genre: styleGenre.trim(),
    vocal: mode === 'instrumental' ? 'instrumental' : styleVocal.trim(),
    instruments: styleInstruments.trim(),
    mood: styleMood.trim(),
    bpm: Number(styleBpm) || 96
  })

  const handleCompileStyle = () => {
    void runMusicAction('compile_style', { action: 'compile_style', style_spec: buildStyleSpec(), instrumental: mode === 'instrumental' }, (data) => {
      const text =
        extractString(data ?? {}, ['style', 'compiled_style', 'prompt', 'text']) ||
        [styleLang, styleGenre, mode === 'instrumental' ? 'instrumental' : styleVocal, styleInstruments, styleMood, `${styleBpm} BPM`]
          .filter(Boolean)
          .join(', ')
      setCompiledStyle(text)
    })
  }

  const insertLyricTag = (tag: string) => {
    setLyrics((prev) => {
      const trimmed = prev.replace(/\s+$/, '')
      return trimmed ? `${trimmed}\n\n${tag}\n` : `${tag}\n`
    })
  }

  const handleCreateSong = () => {
    if (mode !== 'instrumental' && !lyrics.trim()) {
      const msg = t('musicErrNeedLyrics')
      setFeedback({ text: msg, isError: true })
      onNotify(msg, true)
      return
    }
    const args: Record<string, unknown> = {
      action: 'create_song',
      engine_preset: enginePreset,
      title: trackTitle.trim() || undefined,
      style_spec: buildStyleSpec(),
      style: compiledStyle.trim() || undefined,
      lyrics: mode === 'instrumental' ? '' : lyrics,
      instrumental: mode === 'instrumental',
      harmony: harmonyGuard ? { strength: 8, follow_lyrics: true, section_strength: 6, outside_bonus: 2 } : false,
      lora: selectedLora || undefined,
      duration_sec: Math.max(10, Math.min(600, Number(durationSec) || 60)),
      target_lufs: -14,
      sample_rate: 48000,
      import_to_timeline: autoImportTimeline,
      add_to_timeline: autoImportTimeline,
      ...(enginePreset === 'ace_compose_yue2_render' || enginePreset === 'ace_flash'
        ? { ace_backend: aceBackend, ace_variant: aceVariant, loop_depth: loopDepth }
        : {}),
      ...(enginePreset === 'minimax_music3' ? { synth_batch_size: batchSize } : {}),
      ...(enginePreset === 'acestep_1_5' ? { acestep_mode: acestepMode } : {}),
      ...(mode === 'cover' && inputAudioPath.trim() ? { input_path: inputAudioPath.trim() } : {})
    }
    void runMusicAction('create_song', args, (data, roomJson) => {
      const composed = extractString(data ?? {}, ['composedAbc', 'composed_abc'])
      if (composed) {
        setAbcText(composed)
        onNotify(t('musicComboSyncedAbcToast'), false)
      }
      const outPath = extractString(data ?? {}, ['wavPath', 'output_path', 'master_path', 'audio_path', 'path'])
      if (outPath) setInputAudioPath(outPath)
      const msg = outPath ? `${t('musicSongCreatedToast')}: ${outPath}` : t('musicSongCreatedToast')
      setFeedback({ text: msg, isError: false })
      if (roomJson && onApplyRoomJson) onApplyRoomJson(roomJson, msg)
      else onNotify(msg, false)
      void onRefreshState?.()
    })
  }

  const handleAbcInspect = () => {
    if (!abcText.trim()) {
      onNotify(t('musicErrNeedAbc'), true)
      return
    }
    void runMusicAction('abc_inspect', { action: 'abc_inspect', abc: abcText }, (data) => {
      setAbcMetrics(parseAbcMetrics(data))
      setFeedback({ text: t('musicActionOk'), isError: false })
    })
  }

  const handleAbcInstrumentalize = () => {
    if (!abcText.trim()) {
      onNotify(t('musicErrNeedAbc'), true)
      return
    }
    void runMusicAction('abc_instrumentalize', { action: 'abc_instrumentalize', abc: abcText }, (data) => {
      const next = extractString(data ?? {}, ['abc', 'abc_after', 'score', 'result'])
      if (next) setAbcText(next)
      setAbcMetrics(parseAbcMetrics(data) ?? abcMetrics)
      setFeedback({ text: t('musicActionOk'), isError: false })
    })
  }

  const handleAbcStripChords = () => {
    if (!abcText.trim()) {
      onNotify(t('musicErrNeedAbc'), true)
      return
    }
    void runMusicAction('abc_strip_chords', { action: 'abc_strip_chords', abc: abcText }, (data) => {
      const next = extractString(data ?? {}, ['abc', 'abc_after', 'score', 'result'])
      if (next) setAbcText(next)
      setFeedback({ text: t('musicActionOk'), isError: false })
    })
  }

  const handleComposeScore = () => {
    void runMusicAction(
      'compose_score',
      {
        action: 'compose_score',
        title: trackTitle.trim() || undefined,
        style_spec: buildStyleSpec(),
        style: compiledStyle.trim() || undefined,
        lyrics: mode === 'instrumental' ? '' : lyrics,
        instrumental: mode === 'instrumental',
        harmony: harmonyGuard ? { strength: 8, follow_lyrics: true, section_strength: 6, outside_bonus: 2 } : false
      },
      (data) => {
        const next = extractString(data ?? {}, ['abc', 'score', 'result'])
        if (next) setAbcText(next)
        const metrics = parseAbcMetrics(data)
        if (metrics) setAbcMetrics(metrics)
        setFeedback({ text: t('musicActionOk'), isError: false })
      }
    )
  }

  const handleTranscribeScore = () => {
    if (!inputAudioPath.trim()) {
      onNotify(t('musicErrNeedAudio'), true)
      return
    }
    void runMusicAction('transcribe_score', { action: 'transcribe_score', input_path: inputAudioPath.trim() }, (data) => {
      const next = extractString(data ?? {}, ['abc', 'score', 'result'])
      if (next) setAbcText(next)
      const metrics = parseAbcMetrics(data)
      if (metrics) setAbcMetrics(metrics)
      setFeedback({ text: t('musicActionOk'), isError: false })
    })
  }

  const handleSplitStems = (engine: 'bsroformer' | 'htdemucs_6stems') => {
    if (!inputAudioPath.trim()) {
      onNotify(t('musicErrNeedAudio'), true)
      return
    }
    void runMusicAction(
      `split_${engine}`,
      {
        action: 'split_stems',
        input_path: inputAudioPath.trim(),
        stem_engine: engine,
        export_6stems: engine === 'htdemucs_6stems',
        import_to_timeline: false
      },
      (data) => {
        const parsed = parseStemResults(data)
        setStemResults(parsed)
        setFeedback({ text: t('musicActionOk'), isError: false })
        onNotify(t('musicActionOk'), false)
      }
    )
  }

  const handleRestoreAudio = () => {
    if (!inputAudioPath.trim()) {
      onNotify(t('musicErrNeedAudio'), true)
      return
    }
    void runMusicAction(
      'restore_audio',
      {
        action: 'restore_audio',
        input_path: inputAudioPath.trim(),
        sample_rate: 48000
      },
      (data) => {
        const parsed = parseStemResults(data)
        if (parsed.length > 0) setStemResults((prev) => [...parsed, ...prev])
        setFeedback({ text: t('musicActionOk'), isError: false })
        onNotify(t('musicActionOk'), false)
      }
    )
  }

  const handlePushStemsToTimeline = () => {
    if (!inputAudioPath.trim()) {
      onNotify(t('musicErrNeedAudio'), true)
      return
    }
    void runMusicAction(
      'push_stems',
      {
        action: 'split_stems',
        input_path: inputAudioPath.trim(),
        stem_engine: stemResults.length > 2 ? 'htdemucs_6stems' : 'bsroformer',
        export_6stems: stemResults.length > 2,
        import_to_timeline: true,
        add_to_timeline: true
      },
      (_data, roomJson) => {
        const msg = t('musicStemsPushedToast')
        setFeedback({ text: msg, isError: false })
        if (roomJson && onApplyRoomJson) onApplyRoomJson(roomJson, msg)
        else onNotify(msg, false)
        void onRefreshState?.()
      }
    )
  }

  const handleSliceVocalsForShots = () => {
    const vocalStem = stemResults.find((x) => x.kind.toLowerCase().includes('vocal'))
    const vocalPath = vocalStem?.path || inputAudioPath.trim()
    if (!vocalPath) {
      onNotify(t('musicErrNeedAudio'), true)
      return
    }
    void runMusicAction(
      'slice_vocals',
      {
        action: 'slice_vocals_for_shots',
        vocal_path: vocalPath,
        input_path: inputAudioPath.trim() || vocalPath,
        shot_ids: shots.map((s) => s.id),
        bind_to_shots: true
      },
      (_data, roomJson) => {
        const msg = t('musicSliceVocalsDone')
        setFeedback({ text: msg, isError: false })
        if (roomJson && onApplyRoomJson) onApplyRoomJson(roomJson, msg)
        else onNotify(msg, false)
        void onRefreshState?.()
      }
    )
  }

  const handleRequestInstallQwen = () => {
    void runMusicAction(
      'install_qwen_check',
      {
        action: 'install_music_recipe',
        recipe_engine: 'qwen3_forced_aligner',
        recipe_model: 'qwen3-align-06b-q8',
        confirm_install: false
      },
      (data) => {
        const res = (data ?? {}) as Partial<MusicInstallRecipeResult>
        if (res.status === 'ALREADY_READY') {
          setQwenAlignerReady(true)
          setFeedback({ text: t('musicKaraokeQwenReady'), isError: false })
          return
        }
        setPendingInstall({
          engine: 'qwen3_forced_aligner',
          model: 'qwen3-align-06b-q8',
          missingGb: res.missingGb ?? 1.14,
          licenseUrl: res.licenseUrl
        })
      }
    )
  }

  const handleAlignKaraoke = () => {
    const vocalStem = stemResults.find((x) => x.kind.toLowerCase().includes('vocal'))
    const targetAudio = vocalStem?.path || inputAudioPath.trim()
    if (!targetAudio) {
      onNotify(t('musicErrNeedAudio'), true)
      return
    }
    void runMusicAction(
      'align_karaoke',
      {
        action: 'align_karaoke_to_captions',
        vocal_path: targetAudio,
        input_path: targetAudio,
        lyrics,
        language: karaokeLang,
        align_engine: karaokeEngine,
        vad_snap: karaokeVadSnap,
        apply_captions: true,
        import_to_timeline: true
      },
      (data, roomJson) => {
        setKaraokeCues(parseCueList(data))
        if (data && typeof data.qwenReady === 'boolean') {
          setQwenAlignerReady(data.qwenReady)
        }
        const vr = data?.vadReport && typeof data.vadReport === 'object' ? (data.vadReport as Record<string, unknown>) : null
        if (vr && vr.applied === true) {
          const silBefore = typeof vr.silenceCharsBefore === 'number' ? vr.silenceCharsBefore : 0
          const silAfter = typeof vr.silenceCharsAfter === 'number' ? vr.silenceCharsAfter : 0
          setKaraokeVadSummary({
            engine: typeof data?.alignEngineUsed === 'string' ? data.alignEngineUsed : karaokeEngine,
            repaired: typeof vr.repairedLines === 'number' ? vr.repairedLines : 0,
            silCleared: Math.max(0, silBefore - silAfter),
            maxShift: typeof vr.maxShiftSec === 'number' ? vr.maxShiftSec : 0
          })
        } else {
          setKaraokeVadSummary(null)
        }
        const msg = t('musicActionOk')
        setFeedback({ text: msg, isError: false })
        if (roomJson && onApplyRoomJson) onApplyRoomJson(roomJson, msg)
        else onNotify(msg, false)
        void onRefreshState?.()
      }
    )
  }

  const isBusy = Boolean(busyAction)

  return (
    <div className="music-studio-shell" data-testid="view-music-studio">
      {/* Top status and VRAM control bar */}
      <div className="music-studio-topbar">
        <div className="music-studio-status-group">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700 }}>
            <StudioIcon name="music" size={14} />
            <span>{t('musicStatusLabel')}</span>
          </span>
          <span className={`music-studio-status-badge ${statusClass}`} data-testid="music-status-badge">
            <span className="music-studio-dot" aria-hidden="true" />
            <span>{statusText}</span>
          </span>
          <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
            {endpointLabel}
          </span>
        </div>

        <div className="music-studio-topbar-actions">
          <button
            type="button"
            className="tool-btn"
            data-testid="music-btn-probe"
            disabled={probing || isBusy}
            onClick={() => void probeStatusAndLoras(true)}
          >
            <StudioIcon name="refresh" size={12} />
            <span>{t('musicBtnProbe')}</span>
          </button>
          <button
            type="button"
            className="tool-btn"
            data-testid="music-btn-unload-pair"
            disabled={isBusy}
            onClick={handleUnloadPair}
          >
            <StudioIcon name="layers" size={12} />
            <span>{t('musicBtnUnloadPair')}</span>
          </button>
          <button
            type="button"
            className="tool-btn"
            data-testid="music-btn-pause-vram"
            title={t('musicBtnPauseVramTitle')}
            disabled={isBusy}
            onClick={handlePauseVram}
          >
            <StudioIcon name="pause" size={12} />
            <span>{t('musicBtnPauseVram')}</span>
          </button>
          <button
            type="button"
            className="tool-btn"
            data-testid="music-btn-resume-vram"
            disabled={isBusy}
            onClick={handleResumeVram}
          >
            <StudioIcon name="play" size={12} />
            <span>{t('musicBtnResumeVram')}</span>
          </button>
          <button
            type="button"
            className="pill-btn"
            data-testid="music-btn-open-settings"
            onClick={onOpenSettings}
          >
            <StudioIcon name="gear" size={12} />
            <span>{t('musicBtnOpenSettings')}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`music-feedback-banner ${feedback.isError ? 'is-error' : ''}`}
          data-testid="music-feedback-banner"
        >
          {feedback.text}
        </div>
      )}

      {/* Main dual-column workbench */}
      <div className="music-studio-grid">
        {/* Left Pane: AI Songwriting & Instrumental BGM */}
        <section className="music-studio-pane">
          <div className="music-studio-pane-head">
            <div className="music-studio-pane-title">
              <StudioIcon name="spark" size={13} />
              <span>{t('musicLeftTitle')}</span>
            </div>
            <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
              {t('musicTargetSpec')}
            </span>
          </div>

          <div className="music-studio-pane-body">
            {/* Five-tier Engine & Combo Presets */}
            <div className="music-studio-box">
              <div className="music-studio-box-head">
                <span>{t('musicPresetBarLabel')}</span>
                <span className={`music-preset-badge ${activePresetMeta?.ready ? 'is-ready' : ''}`}>
                  {activePresetMeta?.ready
                    ? t('musicPresetReady')
                    : activePresetMeta?.missingBytes
                      ? `${t('musicPresetNeedsInstall')} · ${(activePresetMeta.missingBytes / 1e9).toFixed(2)} GB`
                      : t('musicPresetNeedsInstall')}
                </span>
              </div>
              <div className="music-preset-bar" data-testid="music-engine-preset-bar" role="radiogroup">
                {PRESET_DEFS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={enginePreset === p.id}
                    data-testid={p.testId}
                    className={`music-preset-pill ${enginePreset === p.id ? 'active' : ''}`}
                    onClick={() => handleSelectPreset(p.id)}
                  >
                    <span>{t(p.labelKey)}</span>
                  </button>
                ))}
              </div>
              <span className="music-hint">{t(activePresetDef.descKey)}</span>

              {(enginePreset === 'ace_compose_yue2_render' || enginePreset === 'ace_flash') && (
                <div className="music-preset-controls">
                  <label className="music-field">
                    <span className="music-field-label">{t('musicAceBackendLabel')}</span>
                    <select
                      className="music-select"
                      data-testid="music-ace-backend-select"
                      value={aceBackend}
                      onChange={(e) => setAceBackend(e.target.value as AceFlashBackend)}
                    >
                      <option value="acemusic-cpp">acemusic-cpp (ABC)</option>
                      <option value="hotstep">hotstep (depth=3)</option>
                      <option value="audio.cpp">audio.cpp</option>
                    </select>
                  </label>
                  <label className="music-field">
                    <span className="music-field-label">{t('musicAceVariantLabel')}</span>
                    <select
                      className="music-select"
                      data-testid="music-ace-variant-select"
                      value={aceVariant}
                      onChange={(e) => setAceVariant(e.target.value as AceFlashVariant)}
                    >
                      <option value="bf16">BF16</option>
                      <option value="q8_0">Q8_0</option>
                      <option value="q6_k">Q6_K</option>
                      <option value="q4_k_m">Q4_K_M</option>
                    </select>
                  </label>
                  <label className="music-field">
                    <span className="music-field-label">{t('musicLoopDepthLabel')}</span>
                    <select
                      className="music-select mono"
                      data-testid="music-loop-depth-select"
                      value={String(loopDepth)}
                      onChange={(e) => setLoopDepth(Number(e.target.value) || 3)}
                    >
                      <option value="1">1</option>
                      <option value="2">2</option>
                      <option value="3">3</option>
                    </select>
                  </label>
                </div>
              )}

              {enginePreset === 'minimax_music3' && (
                <div className="music-preset-controls">
                  <label className="music-field">
                    <span className="music-field-label">{t('musicBatchSizeLabel')}</span>
                    <select
                      className="music-select mono"
                      data-testid="music-batch-size-select"
                      value={String(batchSize)}
                      onChange={(e) => setBatchSize(Number(e.target.value) || 1)}
                    >
                      <option value="1">1</option>
                      <option value="2">2</option>
                      <option value="3">3</option>
                      <option value="4">4</option>
                    </select>
                  </label>
                </div>
              )}

              {enginePreset === 'acestep_1_5' && (
                <div className="music-preset-controls">
                  <label className="music-field">
                    <span className="music-field-label">{t('musicAcestepModeLabel')}</span>
                    <select
                      className="music-select"
                      data-testid="music-acestep-mode-select"
                      value={acestepMode}
                      onChange={(e) => setAcestepMode(e.target.value as AceStepMode)}
                    >
                      <option value="create">{t('musicAcestepModeCreate')}</option>
                      <option value="plan">{t('musicAcestepModePlan')}</option>
                      <option value="understand">{t('musicAcestepModeUnderstand')}</option>
                    </select>
                  </label>
                </div>
              )}

              {enginePreset !== 'yue2' && !activePresetMeta?.ready && (
                <div className="music-inline-row">
                  <button
                    type="button"
                    className="tool-btn"
                    data-testid="music-btn-install-recipe"
                    disabled={isBusy}
                    onClick={handleRequestInstallRecipe}
                  >
                    <StudioIcon name="package" size={11} />
                    <span>{t('musicBtnInstallRecipe')}</span>
                  </button>
                </div>
              )}

              {pendingInstall && (
                <div className="music-install-confirm" data-testid="music-install-confirm-bar">
                  <span style={{ fontSize: 11, fontWeight: 600 }}>
                    {t('musicInstallConfirmTitle')} ({pendingInstall.engine}/{pendingInstall.model}
                    {pendingInstall.missingGb !== undefined ? ` · ~${pendingInstall.missingGb} GB` : ''})
                  </span>
                  <div className="music-inline-row">
                    <button
                      type="button"
                      className="pill-btn"
                      data-testid="music-install-confirm-btn"
                      disabled={isBusy}
                      onClick={handleConfirmInstallRecipe}
                    >
                      <span>{t('musicInstallConfirmBtn')}</span>
                    </button>
                    <button
                      type="button"
                      className="tool-btn"
                      onClick={() => setPendingInstall(null)}
                    >
                      <span>{t('musicInstallCancelBtn')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mode Switch */}
            <div className="music-studio-mode-seg" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'song'}
                data-testid="music-mode-song"
                className={`music-studio-mode-btn ${mode === 'song' ? 'active' : ''}`}
                onClick={() => setMode('song')}
              >
                <StudioIcon name="mic" size={12} />
                <span>{t('musicModeSong')}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'instrumental'}
                data-testid="music-mode-instrumental"
                className={`music-studio-mode-btn ${mode === 'instrumental' ? 'active' : ''}`}
                onClick={() => setMode('instrumental')}
              >
                <StudioIcon name="waves" size={12} />
                <span>{t('musicModeInstrumental')}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'cover'}
                data-testid="music-mode-cover"
                className={`music-studio-mode-btn ${mode === 'cover' ? 'active' : ''}`}
                onClick={() => setMode('cover')}
              >
                <StudioIcon name="refresh" size={12} />
                <span>{t('musicModeCover')}</span>
              </button>
            </div>

            {/* Track title + Duration */}
            <div className="music-style-grid">
              <label className="music-field">
                <span className="music-field-label">{t('musicTitleLabel')}</span>
                <input
                  type="text"
                  className="music-input"
                  data-testid="music-title-input"
                  value={trackTitle}
                  placeholder={t('musicTitlePh')}
                  onChange={(e) => setTrackTitle(e.target.value)}
                />
              </label>
              <label className="music-field">
                <span className="music-field-label">{t('musicDurationLabel')}</span>
                <input
                  type="number"
                  min={10}
                  max={600}
                  className="music-input mono"
                  data-testid="music-duration-input"
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value) || 60)}
                />
              </label>
            </div>

            {/* 6-Part Style Formula Builder */}
            <div className="music-studio-box">
              <div className="music-studio-box-head">
                <span>{t('musicStyleSection')}</span>
                <button
                  type="button"
                  className="tool-btn"
                  data-testid="music-style-compile-btn"
                  disabled={isBusy}
                  onClick={handleCompileStyle}
                >
                  <StudioIcon name="bolt" size={11} />
                  <span>{t('musicStyleCompileBtn')}</span>
                </button>
              </div>
              <div className="music-style-grid">
                <label className="music-field">
                  <span className="music-field-label">{t('musicStyleLanguage')}</span>
                  <select
                    className="music-select"
                    value={styleLang}
                    disabled={mode === 'instrumental'}
                    onChange={(e) => setStyleLang(e.target.value)}
                  >
                    <option value="zh-CN">zh-CN</option>
                    <option value="en">en</option>
                    <option value="ja">ja</option>
                    <option value="ko">ko</option>
                    <option value="none">instrumental</option>
                  </select>
                </label>
                <label className="music-field">
                  <span className="music-field-label">{t('musicStyleGenre')}</span>
                  <input
                    type="text"
                    className="music-input"
                    value={styleGenre}
                    placeholder={t('musicStyleGenrePh')}
                    onChange={(e) => setStyleGenre(e.target.value)}
                  />
                </label>
                <label className="music-field">
                  <span className="music-field-label">{t('musicStyleVocal')}</span>
                  <input
                    type="text"
                    className="music-input"
                    value={styleVocal}
                    disabled={mode === 'instrumental'}
                    placeholder={t('musicStyleVocalPh')}
                    onChange={(e) => setStyleVocal(e.target.value)}
                  />
                </label>
                <label className="music-field">
                  <span className="music-field-label">{t('musicStyleInstruments')}</span>
                  <input
                    type="text"
                    className="music-input"
                    value={styleInstruments}
                    placeholder={t('musicStyleInstrumentsPh')}
                    onChange={(e) => setStyleInstruments(e.target.value)}
                  />
                </label>
                <label className="music-field">
                  <span className="music-field-label">{t('musicStyleMood')}</span>
                  <input
                    type="text"
                    className="music-input"
                    value={styleMood}
                    placeholder={t('musicStyleMoodPh')}
                    onChange={(e) => setStyleMood(e.target.value)}
                  />
                </label>
                <label className="music-field">
                  <span className="music-field-label">{t('musicStyleBpm')}</span>
                  <input
                    type="number"
                    min={40}
                    max={220}
                    className="music-input mono"
                    value={styleBpm}
                    onChange={(e) => setStyleBpm(e.target.value)}
                  />
                </label>
              </div>
              {compiledStyle && (
                <div className="music-style-preview mono" data-testid="music-style-preview">
                  <strong style={{ color: 'var(--text)' }}>{t('musicStylePreviewLabel')}: </strong>
                  {compiledStyle}
                </div>
              )}
            </div>

            {/* LoRA Selector */}
            <label className="music-field">
              <span className="music-field-label">{t('musicLoraLabel')}</span>
              <select
                className="music-select"
                data-testid="music-lora-select"
                value={selectedLora}
                onChange={(e) => setSelectedLora(e.target.value)}
              >
                <option value="">{t('musicLoraNone')}</option>
                {loras.length === 0 && (
                  <option value="" disabled>
                    {t('musicLoraEmpty')}
                  </option>
                )}
                {loras.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            {/* Lyrics Editor with Standard Section Buttons */}
            <div className="music-studio-box">
              <div className="music-studio-box-head">
                <span>{t('musicLyricsLabel')}</span>
                <div className="music-tag-row">
                  <span className="music-hint">{t('musicLyricsQuickInsert')}:</span>
                  {LYRIC_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className="music-tag-btn"
                      onClick={() => insertLyricTag(tag)}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                className="music-textarea"
                data-testid="music-lyrics-editor"
                value={lyrics}
                placeholder={t('musicLyricsPh')}
                onChange={(e) => setLyrics(e.target.value)}
              />
            </div>

            {/* Harmony anti-loop & auto import toggles */}
            <div className="music-studio-box">
              <label className="music-check-row">
                <input
                  type="checkbox"
                  data-testid="music-harmony-toggle"
                  checked={harmonyGuard}
                  onChange={(e) => setHarmonyGuard(e.target.checked)}
                />
                <span>{t('musicHarmonyToggle')}</span>
              </label>
              <span className="music-hint">{t('musicHarmonyHint')}</span>
              <label className="music-check-row">
                <input
                  type="checkbox"
                  data-testid="music-auto-import-toggle"
                  checked={autoImportTimeline}
                  onChange={(e) => setAutoImportTimeline(e.target.checked)}
                />
                <span>{t('musicImportToTimeline')}</span>
              </label>
            </div>
          </div>

          <div className="music-footer-bar">
            <span className="music-hint">{t('musicAutoPauseNote')}</span>
            <button
              type="button"
              className="music-primary-btn"
              data-testid="music-btn-create-song"
              disabled={isBusy}
              onClick={handleCreateSong}
            >
              <StudioIcon name="music" size={13} />
              <span>{busyAction === 'create_song' ? t('musicBtnCreating') : t('musicBtnCreateSong')}</span>
            </button>
          </div>
        </section>

        {/* Right Pane: 3 Tabbed Workbenches */}
        <section className="music-studio-pane">
          <div className="music-studio-pane-head">
            <div className="music-tabs-bar" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'abc'}
                data-testid="music-tab-abc"
                className={`music-tab-btn ${rightTab === 'abc' ? 'active' : ''}`}
                onClick={() => setRightTab('abc')}
              >
                <StudioIcon name="edit" size={12} />
                <span>{t('musicTabAbc')}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'stems'}
                data-testid="music-tab-stems"
                className={`music-tab-btn ${rightTab === 'stems' ? 'active' : ''}`}
                onClick={() => setRightTab('stems')}
              >
                <StudioIcon name="layers" size={12} />
                <span>{t('musicTabStems')}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'karaoke'}
                data-testid="music-tab-karaoke"
                className={`music-tab-btn ${rightTab === 'karaoke' ? 'active' : ''}`}
                onClick={() => setRightTab('karaoke')}
              >
                <StudioIcon name="message" size={12} />
                <span>{t('musicTabKaraoke')}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'mv'}
                data-testid="music-tab-mv"
                className={`music-tab-btn ${rightTab === 'mv' ? 'active' : ''}`}
                onClick={() => setRightTab('mv')}
              >
                <StudioIcon name="film" size={12} />
                <span>{t('musicTabMv')}</span>
              </button>
            </div>
          </div>

          <div className="music-studio-pane-body">
            {rightTab === 'abc' && (
              <>
                <span className="music-hint">{t('musicAbcDesc')}</span>

                <div className="music-inline-row">
                  <button
                    type="button"
                    className="pill-btn"
                    data-testid="music-btn-compose-score"
                    disabled={isBusy}
                    onClick={handleComposeScore}
                  >
                    <StudioIcon name="spark" size={11} />
                    <span>{t('musicBtnComposeScore')}</span>
                  </button>
                  <button
                    type="button"
                    className="pill-btn"
                    data-testid="music-btn-transcribe-score"
                    disabled={isBusy}
                    onClick={handleTranscribeScore}
                  >
                    <StudioIcon name="mic" size={11} />
                    <span>{t('musicBtnTranscribeScore')}</span>
                  </button>
                  <button
                    type="button"
                    className="tool-btn"
                    data-testid="music-abc-inspect-btn"
                    disabled={isBusy}
                    onClick={handleAbcInspect}
                  >
                    <StudioIcon name="check" size={11} />
                    <span>{t('musicAbcInspectBtn')}</span>
                  </button>
                  <button
                    type="button"
                    className="tool-btn"
                    data-testid="music-abc-instrumentalize-btn"
                    disabled={isBusy}
                    onClick={handleAbcInstrumentalize}
                  >
                    <StudioIcon name="waves" size={11} />
                    <span>{t('musicAbcInstrumentalizeBtn')}</span>
                  </button>
                  <button
                    type="button"
                    className="tool-btn"
                    data-testid="music-abc-strip-btn"
                    disabled={isBusy}
                    onClick={handleAbcStripChords}
                  >
                    <StudioIcon name="scissors" size={11} />
                    <span>{t('musicAbcStripBtn')}</span>
                  </button>
                </div>

                <label className="music-field">
                  <span className="music-field-label">{t('musicAbcRefAudioLabel')}</span>
                  <input
                    type="text"
                    className="music-input mono"
                    value={inputAudioPath}
                    placeholder={t('musicAudioPathPh')}
                    onChange={(e) => setInputAudioPath(e.target.value)}
                  />
                </label>

                <textarea
                  className="music-textarea is-mono"
                  data-testid="music-abc-editor"
                  value={abcText}
                  placeholder={t('musicAbcEditorPh')}
                  onChange={(e) => setAbcText(e.target.value)}
                />

                <div className="music-studio-box">
                  {abcMetrics ? (
                    <div className="music-metrics-grid" data-testid="music-abc-metrics">
                      <div className="music-metric-card">
                        <span>{t('musicAbcMetricNotes')}</span>
                        <b>{abcMetrics.notes}</b>
                      </div>
                      <div className="music-metric-card">
                        <span>{t('musicAbcMetricBars')}</span>
                        <b>{abcMetrics.bars}</b>
                      </div>
                      <div className="music-metric-card">
                        <span>{t('musicAbcMetricKey')}</span>
                        <b>{abcMetrics.key}</b>
                      </div>
                      <div className="music-metric-card">
                        <span>{t('musicAbcMetricDuration')}</span>
                        <b>{abcMetrics.duration}</b>
                      </div>
                    </div>
                  ) : (
                    <span className="music-hint">{t('musicAbcInspectEmpty')}</span>
                  )}
                </div>
              </>
            )}

            {rightTab === 'stems' && (
              <>
                <span className="music-hint">{t('musicStemsDesc')}</span>

                <div className="music-studio-box">
                  <div className="music-style-grid">
                    <label className="music-field">
                      <span className="music-field-label">{t('musicAudioPathLabel')}</span>
                      <input
                        type="text"
                        className="music-input mono"
                        data-testid="music-audio-path-input"
                        value={inputAudioPath}
                        placeholder={t('musicAudioPathPh')}
                        onChange={(e) => setInputAudioPath(e.target.value)}
                      />
                    </label>
                    <label className="music-field">
                      <span className="music-field-label">{t('musicPickAssetLabel')}</span>
                      <select
                        className="music-select"
                        data-testid="music-audio-asset-select"
                        value=""
                        onChange={(e) => {
                          if (e.target.value) setInputAudioPath(e.target.value)
                        }}
                      >
                        <option value="">{audioAssets.length > 0 ? t('musicPickAssetLabel') : t('musicPickAssetEmpty')}</option>
                        {audioAssets.map((a) => (
                          <option key={a.id} value={a.filePath}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="music-inline-row">
                    <button
                      type="button"
                      className="pill-btn"
                      data-testid="music-stems-bsroformer-btn"
                      disabled={isBusy}
                      onClick={() => handleSplitStems('bsroformer')}
                    >
                      <StudioIcon name="mic" size={11} />
                      <span>{t('musicStemsBsRoformerBtn')}</span>
                    </button>
                    <button
                      type="button"
                      className="pill-btn"
                      data-testid="music-stems-6stems-btn"
                      disabled={isBusy}
                      onClick={() => handleSplitStems('htdemucs_6stems')}
                    >
                      <StudioIcon name="layers" size={11} />
                      <span>{t('musicStems6StemsBtn')}</span>
                    </button>
                    <button
                      type="button"
                      className="tool-btn"
                      data-testid="music-btn-restore-audio"
                      disabled={isBusy}
                      onClick={handleRestoreAudio}
                    >
                      <StudioIcon name="spark" size={11} />
                      <span>{t('musicBtnRestoreAudio')}</span>
                    </button>
                  </div>
                </div>

                <div className="music-studio-box">
                  <div className="music-studio-box-head">
                    <span>{t('musicStemsResultTitle')}</span>
                    <div className="music-inline-row">
                      <button
                        type="button"
                        className="tool-btn"
                        data-testid="music-stems-push-timeline-btn"
                        disabled={isBusy}
                        onClick={handlePushStemsToTimeline}
                      >
                        <StudioIcon name="plus" size={11} />
                        <span>{t('musicStemsPushTimelineBtn')}</span>
                      </button>
                      <button
                        type="button"
                        className="pill-btn"
                        data-testid="music-slice-vocals-btn"
                        disabled={isBusy}
                        onClick={handleSliceVocalsForShots}
                      >
                        <StudioIcon name="scissors" size={11} />
                        <span>{t('musicSliceVocalsBtn')}</span>
                      </button>
                    </div>
                  </div>

                  {stemResults.length === 0 ? (
                    <span className="music-hint">{t('musicStemsResultEmpty')}</span>
                  ) : (
                    <div className="music-stem-list" data-testid="music-stems-result-list">
                      {stemResults.map((item) => (
                        <div key={`${item.kind}:${item.path}`} className="music-stem-row">
                          <div className="music-stem-meta">
                            <strong style={{ fontSize: 11.5 }}>{t(stemKindLabelKey(item.kind))}</strong>
                            <span className="music-stem-path mono" title={item.path}>
                              {item.path}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {rightTab === 'karaoke' && (
              <>
                <span className="music-hint">{t('musicKaraokeDesc')}</span>

                <div className="music-cjk-notice" data-testid="music-karaoke-cjk-hint">
                  <StudioIcon name="shield" size={14} />
                  <span>{t('musicKaraokeCjkLockHint')}</span>
                </div>

                <div className="music-studio-box">
                  <div className="music-style-grid">
                    <label className="music-field">
                      <span className="music-field-label">{t('musicAudioPathLabel')}</span>
                      <input
                        type="text"
                        className="music-input mono"
                        value={inputAudioPath}
                        placeholder={t('musicAudioPathPh')}
                        onChange={(e) => setInputAudioPath(e.target.value)}
                      />
                    </label>
                    <label className="music-field">
                      <span className="music-field-label">{t('musicKaraokeLangLabel')}</span>
                      <select
                        className="music-select"
                        data-testid="music-karaoke-lang-select"
                        value={karaokeLang}
                        onChange={(e) => setKaraokeLang(e.target.value as 'zh' | 'ja' | 'ko' | 'en')}
                      >
                        <option value="zh">zh-CN</option>
                        <option value="ja">ja</option>
                        <option value="ko">ko</option>
                        <option value="en">en</option>
                      </select>
                    </label>
                    <label className="music-field">
                      <span className="music-field-label">{t('musicKaraokeEngineLabel')}</span>
                      <select
                        className="music-select"
                        data-testid="music-karaoke-engine-select"
                        value={karaokeEngine}
                        onChange={(e) => setKaraokeEngine(e.target.value as 'auto' | 'qwen3_forced_aligner' | 'crisperwhisper')}
                      >
                        <option value="auto">{t('musicKaraokeEngineAuto')}</option>
                        <option value="qwen3_forced_aligner">{t('musicKaraokeEngineQwen')}</option>
                        <option value="crisperwhisper">{t('musicKaraokeEngineCrisper')}</option>
                      </select>
                    </label>
                  </div>

                  <div className="music-inline-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        data-testid="music-karaoke-vad-toggle"
                        checked={karaokeVadSnap}
                        onChange={(e) => setKaraokeVadSnap(e.target.checked)}
                      />
                      <span>{t('musicKaraokeVadSnapLabel')}</span>
                    </label>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span
                        data-testid="music-karaoke-qwen-status"
                        style={{
                          fontSize: 11,
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: qwenAlignerReady ? 'rgba(34,197,94,0.14)' : 'rgba(148,163,184,0.14)',
                          color: qwenAlignerReady ? 'var(--accent-ok, #22c55e)' : 'var(--text-dim)'
                        }}
                      >
                        {qwenAlignerReady ? t('musicKaraokeQwenReady') : t('musicKaraokeQwenMissing')}
                      </span>
                      {!qwenAlignerReady && (
                        <button
                          type="button"
                          className="tool-btn"
                          data-testid="music-karaoke-qwen-install-btn"
                          disabled={isBusy}
                          onClick={handleRequestInstallQwen}
                        >
                          <span>{t('musicKaraokeInstallQwenBtn')}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="music-inline-row">
                    <button
                      type="button"
                      className="music-primary-btn"
                      data-testid="music-karaoke-align-btn"
                      disabled={isBusy}
                      onClick={handleAlignKaraoke}
                    >
                      <StudioIcon name="message" size={12} />
                      <span>{t('musicKaraokeAlignBtn')}</span>
                    </button>
                  </div>
                </div>

                <div className="music-studio-box">
                  <div className="music-studio-box-head">
                    <span>{t('musicKaraokeResultTitle')}</span>
                    {karaokeVadSummary && (
                      <span
                        data-testid="music-karaoke-vad-badge"
                        className="mono"
                        style={{ fontSize: 10.5, color: 'var(--accent-ok, #22c55e)' }}
                      >
                        {t('musicKaraokeVadBadge')
                          .replace('{repaired}', String(karaokeVadSummary.repaired))
                          .replace('{sil}', String(karaokeVadSummary.silCleared))
                          .replace('{shift}', karaokeVadSummary.maxShift.toFixed(2))}
                      </span>
                    )}
                  </div>
                  {karaokeCues.length === 0 ? (
                    <span className="music-hint">{t('musicKaraokeResultEmpty')}</span>
                  ) : (
                    <div className="music-cue-list" data-testid="music-karaoke-cue-list">
                      {karaokeCues.map((cue, idx) => (
                        <div key={`${cue.startSec}-${idx}`} className="music-cue-row">
                          <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)', flexShrink: 0 }}>
                            {cue.startSec.toFixed(2)}s - {cue.endSec.toFixed(2)}s
                          </span>
                          <span style={{ fontSize: 11.5, flex: 1, minWidth: 0 }}>{cue.text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {rightTab === 'mv' && (
              <div data-testid="music-pane-mv" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span className="music-hint">{t('musicMvDesc')}</span>

                <div className="music-studio-box" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="music-inline-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, flex: 1, minWidth: 160 }}>
                      <span style={{ color: 'var(--text-dim)', flexShrink: 0 }}>{t('musicMvGenreLabel')}</span>
                      <select
                        className="music-input"
                        data-testid="music-mv-genre-select"
                        value={mvGenreKey}
                        onChange={(e) => {
                          const gk = e.target.value
                          setMvGenreKey(gk)
                          const g = MV_GENRE_MAPPINGS.find((x) => x.genreKey === gk)
                          if (g) {
                            setMvSkillKey(g.skillKey)
                            setMvKaraoke(g.recommendedCaptionStyle === 'karaoke')
                          }
                        }}
                      >
                        {MV_GENRE_MAPPINGS.map((g) => (
                          <option key={g.genreKey} value={g.genreKey}>
                            {isZh ? g.nameZh : g.nameEn}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, flex: 1, minWidth: 160 }}>
                      <span style={{ color: 'var(--text-dim)', flexShrink: 0 }}>{t('musicMvSkillLabel')}</span>
                      <select
                        className="music-input"
                        data-testid="music-mv-skill-select"
                        value={mvSkillKey}
                        onChange={(e) => setMvSkillKey(e.target.value)}
                      >
                        {MV_STYLE_MOTHER_PRESETS.map((p) => (
                          <option key={p.skillKey} value={p.skillKey}>
                            {isZh ? p.nameZh : p.nameEn}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, minWidth: 150 }}>
                      <span style={{ color: 'var(--text-dim)', flexShrink: 0 }}>{t('musicMvTierLabel')}</span>
                      <select
                        className="music-input"
                        data-testid="music-mv-tier-select"
                        value={mvRenderTier}
                        onChange={(e) => setMvRenderTier(e.target.value as 'fast' | 'balanced' | 'cinema_1344' | 'hero_1088')}
                      >
                        <option value="fast">960×544 (Fast)</option>
                        <option value="balanced">1280×720</option>
                        <option value="cinema_1344">1344×768 (Cinema)</option>
                        <option value="hero_1088">1920×1088 (Hero)</option>
                      </select>
                    </label>
                  </div>

                  {(() => {
                    const activeMother = MV_STYLE_MOTHER_PRESETS.find((p) => p.skillKey === mvSkillKey) ?? MV_STYLE_MOTHER_PRESETS[5]
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {activeMother.paletteHex.map((hx) => (
                          <span
                            key={hx}
                            title={hx}
                            style={{
                              width: 16,
                              height: 16,
                              borderRadius: 4,
                              background: hx,
                              border: '1px solid rgba(255,255,255,0.2)'
                            }}
                          />
                        ))}
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                          Look: {activeMother.recommendedLookId} · {activeMother.defaultRoute}
                        </span>
                      </div>
                    )
                  })()}

                  <div className="music-inline-row" style={{ gap: 10, flexWrap: 'wrap', fontSize: 11 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <input type="checkbox" checked={mvTwoStep} onChange={(e) => setMvTwoStep(e.target.checked)} />
                      <span>{t('musicMvTwoStepLabel')}</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <input type="checkbox" checked={mvRealBeats} onChange={(e) => setMvRealBeats(e.target.checked)} />
                      <span>{t('musicMvRealBeatsLabel')}</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <input type="checkbox" checked={mvFilmLook} onChange={(e) => setMvFilmLook(e.target.checked)} />
                      <span>{t('musicMvFilmLookLabel')}</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <input type="checkbox" checked={mvKaraoke} onChange={(e) => setMvKaraoke(e.target.checked)} />
                      <span>{t('musicMvUseKaraokeLabel')}</span>
                    </label>
                  </div>
                </div>

                <div className="music-inline-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <button
                    type="button"
                    className="music-primary-btn"
                    data-testid="music-mv-plan-btn"
                    disabled={mvBusy}
                    onClick={async () => {
                      const fn = window.directCut?.callMcpTool
                      if (!fn) {
                        onNotify(t('musicErrNoBridge'), true)
                        return
                      }
                      setMvBusy(true)
                      try {
                        const res = await fn('build_mv_pipeline', {
                          action: 'plan_storyboard',
                          title: trackTitle.trim() || undefined,
                          abc_score: abcText.trim() || undefined,
                          lyrics: lyrics.trim() || undefined,
                          bpm: Number(styleBpm) || 108,
                          duration_sec: durationSec || 48,
                          aspect_ratio: '16:9',
                          skill_key: mvSkillKey,
                          genre_key: mvGenreKey,
                          render_tier: mvRenderTier,
                          use_real_beats: mvRealBeats,
                          song_path: inputAudioPath.trim() || undefined,
                          caption_style: mvKaraoke ? 'karaoke' : 'cinema'
                        })
                        const plan = (res?.data as { plan?: MvStoryboardPlan } | undefined)?.plan
                        if (res?.ok && plan) {
                          setMvPlan(plan)
                          setMvAudit(null)
                          setMvCompiled([])
                          onNotify(t('musicMvSummary', { shots: plan.shotCount, lip: plan.lipSyncShotCount, bpm: plan.bpm }), false)
                        } else {
                          onNotify(res?.error || t('commonFailed'), true)
                        }
                      } finally {
                        setMvBusy(false)
                      }
                    }}
                  >
                    <StudioIcon name="film" size={12} />
                    <span>{t('musicMvPlanBtn')}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-xs"
                    data-testid="music-mv-check-btn"
                    disabled={mvBusy || !mvPlan}
                    onClick={async () => {
                      const fn = window.directCut?.callMcpTool
                      if (!fn) return
                      setMvBusy(true)
                      try {
                        const res = await fn('build_mv_pipeline', {
                          action: 'check_storyboard',
                          skill_key: mvSkillKey,
                          storyboard: mvPlan?.shots ?? []
                        })
                        const aud = res?.data as unknown as MvStoryboardAuditResult | undefined
                        if (aud && typeof aud.score === 'number') {
                          setMvAudit(aud)
                          onNotify(
                            t('musicMvGateSummary', {
                              score: aud.score,
                              errors: aud.errorCount,
                              warnings: aud.warningCount
                            }),
                            !aud.ok
                          )
                        } else {
                          onNotify(res?.error || t('commonFailed'), true)
                        }
                      } finally {
                        setMvBusy(false)
                      }
                    }}
                  >
                    <StudioIcon name="check" size={11} />
                    <span>{t('musicMvCheckBtn')}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-xs"
                    data-testid="music-mv-compile-btn"
                    disabled={mvBusy || !mvPlan}
                    onClick={async () => {
                      const fn = window.directCut?.callMcpTool
                      if (!fn) return
                      setMvBusy(true)
                      try {
                        const res = await fn('build_mv_pipeline', {
                          action: 'compile_prompts',
                          skill_key: mvSkillKey,
                          render_tier: mvRenderTier,
                          storyboard: mvPlan?.shots ?? []
                        })
                        const prompts = (res?.data as { prompts?: MvCompiledShotPrompt[] } | undefined)?.prompts
                        if (res?.ok && Array.isArray(prompts)) {
                          setMvCompiled(prompts)
                          onNotify(t('musicMvPromptsTitle', { count: prompts.length }), false)
                        } else {
                          onNotify(res?.error || t('commonFailed'), true)
                        }
                      } finally {
                        setMvBusy(false)
                      }
                    }}
                  >
                    <StudioIcon name="spark" size={11} />
                    <span>{t('musicMvCompileBtn')}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-xs"
                    data-testid="music-mv-render-plan-btn"
                    disabled={mvBusy || !mvPlan}
                    onClick={async () => {
                      const fn = window.directCut?.callMcpTool
                      if (!fn) return
                      setMvBusy(true)
                      try {
                        const res = await fn('build_mv_pipeline', {
                          action: 'render_mv_shots',
                          skill_key: mvSkillKey,
                          render_tier: mvRenderTier,
                          two_step_keyframes: mvTwoStep,
                          storyboard: mvPlan?.shots ?? [],
                          dry_run: true
                        })
                        if (res?.ok) onNotify(t('musicActionOk'), false)
                        else onNotify(res?.error || t('commonFailed'), true)
                      } finally {
                        setMvBusy(false)
                      }
                    }}
                  >
                    <StudioIcon name="video" size={11} />
                    <span>{t('musicMvRenderPlanBtn')}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-xs"
                    data-testid="music-mv-slice-btn"
                    disabled={mvBusy || !mvPlan}
                    onClick={async () => {
                      const fn = window.directCut?.callMcpTool
                      if (!fn) return
                      setMvBusy(true)
                      try {
                        const res = await fn('build_mv_pipeline', {
                          action: 'slice_vocals',
                          song_path: inputAudioPath.trim() || undefined,
                          storyboard: mvPlan?.shots ?? [],
                          dry_run: !inputAudioPath.trim()
                        })
                        if (res?.ok) onNotify(t('musicActionOk'), false)
                        else onNotify(res?.error || t('commonFailed'), true)
                      } finally {
                        setMvBusy(false)
                      }
                    }}
                  >
                    <StudioIcon name="scissors" size={11} />
                    <span>{t('musicMvSliceBtn')}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-xs"
                    data-testid="music-mv-assemble-btn"
                    disabled={mvBusy || !mvPlan}
                    onClick={async () => {
                      const fn = window.directCut?.callMcpTool
                      if (!fn) return
                      setMvBusy(true)
                      try {
                        const res = await fn('build_mv_pipeline', {
                          action: 'assemble_beat_cut',
                          song_path: inputAudioPath.trim() || undefined,
                          skill_key: mvSkillKey,
                          apply_film_look: mvFilmLook,
                          caption_style: mvKaraoke ? 'karaoke' : 'cinema',
                          storyboard: mvPlan?.shots ?? [],
                          dry_run: true
                        })
                        if (res?.ok) onNotify(t('musicActionOk'), false)
                        else onNotify(res?.error || t('commonFailed'), true)
                      } finally {
                        setMvBusy(false)
                      }
                    }}
                  >
                    <StudioIcon name="layers" size={11} />
                    <span>{t('musicMvAssembleBtn')}</span>
                  </button>
                </div>

                {mvAudit && (
                  <div className="music-studio-box" data-testid="music-mv-audit-box" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div className="music-studio-box-head">
                      <span>{t('musicMvGateSummary', { score: mvAudit.score, errors: mvAudit.errorCount, warnings: mvAudit.warningCount })}</span>
                    </div>
                    {mvAudit.gates.map((g) => (
                      <div key={g.gate} style={{ fontSize: 10.5, display: 'flex', gap: 6 }}>
                        <span className="mono" style={{ fontWeight: 700, color: g.passed ? 'var(--accent-ok, #34d399)' : g.severity === 'error' ? '#f87171' : '#fbbf24' }}>
                          {g.passed ? 'PASS' : g.severity.toUpperCase()}
                        </span>
                        <span className="mono" style={{ color: 'var(--text-dim)' }}>{g.gate}</span>
                        <span style={{ color: 'var(--text-faint)' }}>{g.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                {mvCompiled.length > 0 && (
                  <div className="music-studio-box" data-testid="music-mv-prompts-box" style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
                    <div className="music-studio-box-head">
                      <span>{t('musicMvPromptsTitle', { count: mvCompiled.length })}</span>
                    </div>
                    {mvCompiled.slice(0, 4).map((cp) => (
                      <div key={cp.shotId} style={{ fontSize: 10.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <span className="mono" style={{ fontWeight: 700 }}>{cp.shotId} · {cp.mode} · {cp.route} · {cp.wordCount}w</span>
                        <span style={{ color: 'var(--text-faint)', whiteSpace: 'pre-wrap' }}>{cp.prompt.slice(0, 220)}</span>
                      </div>
                    ))}
                  </div>
                )}

                {!mvPlan ? (
                  <div className="music-studio-box">
                    <span className="music-hint">{t('musicMvEmptyHint')}</span>
                  </div>
                ) : (
                  <div className="music-studio-box" data-testid="music-mv-storyboard-list" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div className="music-studio-box-head">
                      <span>{t('musicMvSummary', { shots: mvPlan.shotCount, lip: mvPlan.lipSyncShotCount, bpm: mvPlan.bpm })}</span>
                    </div>
                    {mvPlan.shots.map((shot) => (
                      <div key={shot.shotId} className="music-cue-row" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="mono" style={{ fontSize: 10.5, fontWeight: 700 }}>{shot.shotId}</span>
                        <span style={{ fontSize: 10.5, color: 'var(--text-dim)', minWidth: 60 }}>{shot.section}</span>
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                          {shot.startSec.toFixed(1)}s-{shot.endSec.toFixed(1)}s
                        </span>
                        <span className="mono" style={{ fontSize: 10 }}>{shot.shotScale}</span>
                        {shot.recommendedRoute && (
                          <span className="mono" style={{ fontSize: 9.5, color: 'var(--text-faint)' }}>{shot.recommendedRoute}</span>
                        )}
                        {shot.lipSync && (
                          <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 999, border: '1px solid var(--border)', color: 'var(--accent)' }}>
                            {t('musicMvLipSyncBadge')}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
