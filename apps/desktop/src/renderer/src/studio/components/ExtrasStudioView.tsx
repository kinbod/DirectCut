// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { StudioIcon } from '../../components/Icons'
import { PromptTextarea, PromptTextInput } from '../../components/PromptInput'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import {
  ALL_GRID_CELL_IDS,
  EXTRAS_GENRE_PRESETS,
  getExtrasPresetById
} from '../../../../shared/extrasPresets'
import {
  compileExtrasPrompt,
  computeRef2vaTargetSize,
  shuffleExtrasRoster,
  validateCellSelectionForVideo
} from '../../../../shared/extrasStudioEngine'
import type {
  ExtrasBuiltInSample,
  ExtrasCategoryId,
  ExtrasCellId,
  ExtrasCellSlot,
  ExtrasCroppedCellResult,
  ExtrasDispatchMode,
  ExtrasImageModel,
  ExtrasLayoutMode,
  ExtrasResolutionPreset
} from '../../../../shared/extrasStudioTypes'
import { buildMediaUrl, type StudioAsset, type StudioShot } from '../studioTypes'

type ExtrasRightTab = 'crop' | 'patch' | 'dispatch'

export interface ExtrasStudioViewProps {
  lang?: UILanguage
  assets: StudioAsset[]
  shots: StudioShot[]
  selectedShotId?: string
  onRefreshState: () => Promise<void>
  onNavigateImageStudio: () => void
  onNavigateVideoStudio: () => void
  onNotify: (msg: string, err?: boolean) => void
}

export const ExtrasStudioView: React.FC<ExtrasStudioViewProps> = ({
  lang,
  assets,
  shots,
  selectedShotId,
  onRefreshState,
  onNavigateImageStudio,
  onNavigateVideoStudio,
  onNotify
}) => {
  const { lang: activeLang, isZh, t } = useStudioI18n(lang)

  const imageAssets = useMemo(
    () =>
      [...assets]
        .filter((a) => a.kind !== 'audio' && a.kind !== 'refmod' && Boolean(a.filePath))
        .reverse(),
    [assets]
  )

  const [categoryFilter, setCategoryFilter] = useState<'all' | ExtrasCategoryId>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [presetId, setPresetId] = useState<string>(EXTRAS_GENRE_PRESETS[0].id)
  const [layoutMode, setLayoutMode] = useState<ExtrasLayoutMode>('grid_2x6')
  const [model, setModel] = useState<ExtrasImageModel>('h3_image')
  const [resolution, setResolution] = useState<ExtrasResolutionPreset>('16mp')
  const [upscaler, setUpscaler] = useState<'none' | 'relayvsr_x2' | 'seedvr2_7b'>('none')
  const [lifelikeSkin, setLifelikeSkin] = useState(true)
  const [sunlitDefault, setSunlitDefault] = useState(true)
  const [styleRefAssetId, setStyleRefAssetId] = useState('')
  const [sheetName, setSheetName] = useState('')
  const [extraNotes, setExtraNotes] = useState('')
  const [customPrompt, setCustomPrompt] = useState('')
  const [promptDirty, setPromptDirty] = useState(false)
  const [rosterOpen, setRosterOpen] = useState(false)
  const [roster, setRoster] = useState<ExtrasCellSlot[]>(() => getExtrasPresetById(EXTRAS_GENRE_PRESETS[0].id).roster.map((r) => ({ ...r })))
  const [shuffleSeed, setShuffleSeed] = useState(1)

  const [selectedSheetId, setSelectedSheetId] = useState('')
  const [localSheetPath, setLocalSheetPath] = useState('')
  const [activeSampleId, setActiveSampleId] = useState('')
  const [builtInSamples, setBuiltInSamples] = useState<ExtrasBuiltInSample[]>([])
  const [showGridOverlay, setShowGridOverlay] = useState(true)
  const [compareBeforePath, setCompareBeforePath] = useState('')
  const [comparePatched, setComparePatched] = useState(false)

  const [focusedCell, setFocusedCell] = useState<ExtrasCellId>('R1C1')
  const [selectedCells, setSelectedCells] = useState<ExtrasCellId[]>(['R1C1', 'R1C2'])
  const [rightTab, setRightTab] = useState<ExtrasRightTab>('crop')

  const [insetPct, setInsetPct] = useState(2)
  const [generateRef2vaCopy, setGenerateRef2vaCopy] = useState(true)
  const [croppedItems, setCroppedItems] = useState<ExtrasCroppedCellResult[]>([])

  const [replaceDescription, setReplaceDescription] = useState('')
  const [targetFraming, setTargetFraming] = useState<'full_body' | 'upper_body' | 'closeup'>('full_body')
  const [patchCandidatePath, setPatchCandidatePath] = useState('')
  const [featherPx, setFeatherPx] = useState(4)

  const [dispatchAssetIds, setDispatchAssetIds] = useState<string[]>([])
  const [dispatchTargetShotId, setDispatchTargetShotId] = useState(selectedShotId || '')
  const [busy, setBusy] = useState(false)

  const preset = useMemo(() => getExtrasPresetById(presetId), [presetId])

  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return EXTRAS_GENRE_PRESETS.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false
      if (!q) return true
      return `${p.id} ${p.nameZh} ${p.nameEn} ${p.taglineZh} ${p.taglineEn}`.toLowerCase().includes(q)
    })
  }, [categoryFilter, searchQuery])

  const handleSelectPreset = useCallback((nextId: string) => {
    const next = getExtrasPresetById(nextId)
    setPresetId(next.id)
    setLayoutMode(next.recommendedLayout)
    setRoster(next.roster.map((r) => ({ ...r })))
    setPromptDirty(false)
    setCustomPrompt('')
    if (next.recommendedLayout === 'acting_1x6_1x6') {
      setSelectedCells(['R1C1', 'R1C2'])
    }
  }, [])

  const compiled = useMemo(
    () =>
      compileExtrasPrompt({
        presetId,
        layoutMode,
        model,
        resolution,
        lifelikeSkin,
        hasStyleReference: Boolean(styleRefAssetId),
        sunlitDefault,
        targetCellId: focusedCell,
        replaceDescription,
        targetCellFraming: targetFraming,
        customRoster: roster,
        extraNotes
      }),
    [
      presetId,
      layoutMode,
      model,
      resolution,
      lifelikeSkin,
      styleRefAssetId,
      sunlitDefault,
      focusedCell,
      replaceDescription,
      targetFraming,
      roster,
      extraNotes
    ]
  )

  const effectivePrompt = promptDirty ? customPrompt : compiled.prompt

  const activeSheetAsset = useMemo(
    () => imageAssets.find((a) => a.id === selectedSheetId) || null,
    [imageAssets, selectedSheetId]
  )

  const activeSheetPath = localSheetPath || activeSheetAsset?.filePath || ''
  const activeBuiltInSample = useMemo(
    () => builtInSamples.find((s) => s.id === activeSampleId) || null,
    [activeSampleId, builtInSamples]
  )
  const fallbackPatchSample = useMemo(
    () => builtInSamples.find((s) => Boolean(s.patchCandidatePath)) || null,
    [builtInSamples]
  )
  const activeSheetDims = useMemo(() => {
    if (activeSheetAsset && activeSheetAsset.width > 0 && activeSheetAsset.height > 0) {
      return { width: activeSheetAsset.width, height: activeSheetAsset.height }
    }
    if (activeBuiltInSample && localSheetPath === activeBuiltInSample.filePath) {
      return { width: activeBuiltInSample.width, height: activeBuiltInSample.height }
    }
    return { width: compiled.width, height: compiled.height }
  }, [activeBuiltInSample, activeSheetAsset, compiled.height, compiled.width, localSheetPath])

  const cellDimsPreview = useMemo(() => {
    const cw = Math.round(activeSheetDims.width / 6)
    const ch = Math.round(activeSheetDims.height / 2)
    const ref = computeRef2vaTargetSize(cw, ch, 1024)
    return { cw, ch, refW: ref.width, refH: ref.height }
  }, [activeSheetDims])

  useEffect(() => {
    if (!selectedSheetId && !localSheetPath && imageAssets.length > 0) {
      const sheetCandidate = imageAssets.find(
        (a) => /extras|2x6|1x6|crowd|sheet/i.test(a.name) || (a.width >= 2048 && a.width / Math.max(1, a.height) > 1.65)
      )
      if (sheetCandidate) {
        setSelectedSheetId(sheetCandidate.id)
      }
    }
  }, [imageAssets, localSheetPath, selectedSheetId])

  useEffect(() => {
    if (selectedShotId) setDispatchTargetShotId(selectedShotId)
  }, [selectedShotId])

  const callExtras = useCallback(async (args: Record<string, unknown>) => {
    const fn = window.directCut?.callMcpTool
    if (!fn) return null
    return fn('manage_extras_studio', args)
  }, [])

  useEffect(() => {
    let alive = true
    void callExtras({ action: 'status' }).then((res) => {
      if (!alive || !res?.ok || !res.data) return
      const d = res.data as Record<string, unknown>
      if (Array.isArray(d.builtInSamples)) {
        setBuiltInSamples(d.builtInSamples as ExtrasBuiltInSample[])
      }
    }).catch(() => {
      // ignore status errors when bridge is unavailable
    })
    return () => {
      alive = false
    }
  }, [callExtras])

  const handleLoadBuiltInSample = useCallback(
    (sample: ExtrasBuiltInSample) => {
      handleSelectPreset(sample.presetId)
      setLayoutMode(sample.layoutMode)
      setLocalSheetPath(sample.filePath)
      setSelectedSheetId('')
      setActiveSampleId(sample.id)
      setComparePatched(false)
      setCompareBeforePath('')
      if (sample.patchCandidatePath) {
        setPatchCandidatePath(sample.patchCandidatePath)
      }
      onNotify(t('extrasSampleLoadedToast', { name: isZh ? sample.nameZh : sample.nameEn }), false)
    },
    [handleSelectPreset, isZh, onNotify, t]
  )

  const toggleCellSelection = useCallback((cid: ExtrasCellId) => {
    setSelectedCells((prev) =>
      prev.includes(cid) ? prev.filter((item) => item !== cid) : [...prev, cid]
    )
  }, [])

  const handleModelChange = useCallback(
    (nextModel: ExtrasImageModel) => {
      setModel(nextModel)
      if (nextModel === 'ideogram_4_6' && (resolution === '16mp' || resolution === '4k')) {
        setResolution('2k')
      }
    },
    [resolution]
  )

  const handleShuffleRoster = useCallback(() => {
    const nextSeed = shuffleSeed + 1
    setShuffleSeed(nextSeed)
    setRoster(shuffleExtrasRoster(presetId, nextSeed))
    setPromptDirty(false)
    onNotify(t('extrasRosterShuffled'), false)
  }, [onNotify, presetId, shuffleSeed, t])

  const handlePickLocalSheet = useCallback(async () => {
    const p = await window.directStudio?.pickFile?.({
      title: t('extrasPickSheetTitle'),
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
    })
    if (p) {
      setLocalSheetPath(p)
      setSelectedSheetId('')
      setComparePatched(false)
      setCompareBeforePath('')
    }
  }, [t])

  const handlePickPatchCandidate = useCallback(async () => {
    const p = await window.directStudio?.pickFile?.({
      title: t('extrasPickPatchTitle'),
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
    })
    if (p) setPatchCandidatePath(p)
  }, [t])

  const handleGenerate = useCallback(async () => {
    if (busy) return
    setBusy(true)
    try {
      const res = await callExtras({
        action: 'generate_sheet',
        preset_id: presetId,
        layout_mode: layoutMode,
        model,
        resolution,
        lifelike_skin: lifelikeSkin,
        sunlit_default: sunlitDefault,
        style_ref_asset_id: styleRefAssetId || undefined,
        cell_id: layoutMode === 'single_replace' ? focusedCell : undefined,
        replace_description: layoutMode === 'single_replace' ? replaceDescription.trim() || undefined : undefined,
        target_cell_framing: layoutMode === 'single_replace' ? targetFraming : undefined,
        name: sheetName.trim() || undefined,
        prompt: effectivePrompt,
        extra_notes: extraNotes.trim() || undefined,
        upscaler: upscaler !== 'none' ? upscaler : undefined
      })
      const d = (res?.data ?? {}) as Record<string, unknown>
      if (!res?.ok || d.ok === false) {
        onNotify(String(d.error || res?.error || t('extrasGenFailed')), true)
        return
      }
      await onRefreshState()
      const newAssetId = typeof d.assetId === 'string' ? d.assetId : ''
      const newPath = typeof d.filePath === 'string' ? d.filePath : ''
      if (layoutMode === 'single_replace') {
        if (newPath) setPatchCandidatePath(newPath)
        setRightTab('patch')
        onNotify(t('extrasSingleCandReady', { cell: focusedCell }), false)
      } else {
        if (newAssetId) {
          setSelectedSheetId(newAssetId)
          setLocalSheetPath('')
        } else if (newPath) {
          setLocalSheetPath(newPath)
        }
        onNotify(t('extrasSheetReady'), false)
      }
    } finally {
      setBusy(false)
    }
  }, [
    busy,
    callExtras,
    effectivePrompt,
    extraNotes,
    focusedCell,
    layoutMode,
    lifelikeSkin,
    model,
    onNotify,
    onRefreshState,
    presetId,
    replaceDescription,
    resolution,
    sheetName,
    styleRefAssetId,
    sunlitDefault,
    t,
    targetFraming,
    upscaler
  ])

  const handleCropSelected = useCallback(async () => {
    if (busy) return
    if (!activeSheetPath) {
      onNotify(t('extrasNoSheetSelected'), true)
      return
    }
    if (selectedCells.length === 0) {
      onNotify(t('extrasNoCellsSelected'), true)
      return
    }
    setBusy(true)
    try {
      const res = await callExtras({
        action: 'crop_cells',
        sheet_path: activeSheetPath,
        preset_id: presetId,
        layout_mode: layoutMode,
        cells: selectedCells,
        inset_ratio: insetPct / 100,
        generate_ref2va_copy: generateRef2vaCopy,
        auto_import: true
      })
      const d = (res?.data ?? {}) as Record<string, unknown>
      if (!res?.ok || d.ok === false) {
        onNotify(String(d.error || res?.error || t('extrasCropFailed')), true)
        return
      }
      const items = Array.isArray(d.items) ? (d.items as ExtrasCroppedCellResult[]) : []
      setCroppedItems(items)
      const autoIds = items
        .map((it) => it.ref2vaAssetId || it.assetId || '')
        .filter(Boolean)
        .slice(0, 3)
      if (autoIds.length > 0) setDispatchAssetIds(autoIds)
      await onRefreshState()
      onNotify(t('extrasCropSuccess', { count: items.length }), false)
    } finally {
      setBusy(false)
    }
  }, [
    activeSheetPath,
    busy,
    callExtras,
    generateRef2vaCopy,
    insetPct,
    layoutMode,
    onNotify,
    onRefreshState,
    presetId,
    selectedCells,
    t
  ])

  const handleDownscale4mp = useCallback(async () => {
    if (busy || !activeSheetPath) {
      if (!activeSheetPath) onNotify(t('extrasNoSheetSelected'), true)
      return
    }
    setBusy(true)
    try {
      const res = await callExtras({
        action: 'downscale_sheet',
        sheet_path: activeSheetPath,
        target_width: 2688,
        target_height: 1536,
        auto_import: true
      })
      const d = (res?.data ?? {}) as Record<string, unknown>
      if (!res?.ok || d.ok === false) {
        onNotify(String(d.error || res?.error || t('extrasDownscaleFailed')), true)
        return
      }
      await onRefreshState()
      onNotify(t('extrasDownscaleSuccess'), false)
    } finally {
      setBusy(false)
    }
  }, [activeSheetPath, busy, callExtras, onNotify, onRefreshState, t])

  const handlePatchCell = useCallback(async () => {
    if (busy) return
    if (!activeSheetPath) {
      onNotify(t('extrasNoSheetSelected'), true)
      return
    }
    if (!patchCandidatePath) {
      onNotify(t('extrasNoPatchCandidate'), true)
      return
    }
    setBusy(true)
    try {
      const beforePath = activeSheetPath
      const res = await callExtras({
        action: 'patch_cell',
        sheet_path: activeSheetPath,
        patch_image_path: patchCandidatePath,
        cell_id: focusedCell,
        feather_px: featherPx,
        auto_import: true
      })
      const d = (res?.data ?? {}) as Record<string, unknown>
      if (!res?.ok || d.ok === false) {
        onNotify(String(d.error || res?.error || t('extrasPatchFailed')), true)
        return
      }
      await onRefreshState()
      setCompareBeforePath(beforePath)
      setComparePatched(true)
      if (typeof d.assetId === 'string' && d.assetId) {
        setSelectedSheetId(d.assetId)
        setLocalSheetPath('')
      } else if (typeof d.outputPath === 'string' && d.outputPath) {
        setLocalSheetPath(d.outputPath)
      }
      onNotify(t('extrasPatchSuccess', { cell: focusedCell }), false)
    } finally {
      setBusy(false)
    }
  }, [
    activeSheetPath,
    busy,
    callExtras,
    featherPx,
    focusedCell,
    onNotify,
    onRefreshState,
    patchCandidatePath,
    t
  ])

  const videoGuard = useMemo(
    () => validateCellSelectionForVideo(layoutMode, selectedCells, { maxSlots: 3 }),
    [layoutMode, selectedCells]
  )

  const handleDispatchToShot = useCallback(
    async (mode: ExtrasDispatchMode) => {
      if (busy) return
      if (dispatchAssetIds.length === 0) {
        onNotify(t('extrasDispatchNeedAssets'), true)
        return
      }
      if (!videoGuard.allowed && selectedCells.length > 0 && layoutMode === 'acting_1x6_1x6' && videoGuard.code === 'M4_VERTICAL_ACTING_PAIR_BLOCKED') {
        onNotify(isZh ? videoGuard.messageZh : videoGuard.messageEn, true)
        return
      }
      setBusy(true)
      try {
        const res = await callExtras({
          action: 'dispatch_to_shot',
          dispatch_mode: mode,
          layout_mode: layoutMode,
          cells: selectedCells.slice(0, 3),
          asset_ids: dispatchAssetIds.slice(0, 3),
          shot_id: dispatchTargetShotId || undefined,
          shot_title: `${isZh ? preset.nameZh : preset.nameEn} · ${mode === 'v3_ref2va' ? 'Ref2VA' : 'I2VA'}`
        })
        const d = (res?.data ?? {}) as Record<string, unknown>
        if (!res?.ok || d.ok === false) {
          onNotify(String((isZh ? d.messageZh : d.error) || d.error || res?.error || t('extrasDispatchFailed')), true)
          return
        }
        await onRefreshState()
        onNotify(t('extrasDispatchSuccess', { mode: mode === 'v3_ref2va' ? 'V3 Ref2VA' : 'V4 I2VA' }), false)
        if (mode === 'v3_ref2va') {
          onNavigateVideoStudio()
        } else {
          onNavigateImageStudio()
        }
      } finally {
        setBusy(false)
      }
    },
    [
      busy,
      callExtras,
      dispatchAssetIds,
      dispatchTargetShotId,
      isZh,
      layoutMode,
      onNavigateImageStudio,
      onNavigateVideoStudio,
      onNotify,
      onRefreshState,
      preset.nameEn,
      preset.nameZh,
      selectedCells,
      t,
      videoGuard
    ]
  )

  const toggleDispatchAsset = useCallback((aid: string) => {
    setDispatchAssetIds((prev) => {
      if (prev.includes(aid)) return prev.filter((id) => id !== aid)
      if (prev.length >= 3) return prev
      return [...prev, aid]
    })
  }, [])

  const characterAssets = useMemo(
    () => imageAssets.filter((a) => a.kind === 'character'),
    [imageAssets]
  )

  const focusedSlot = useMemo(
    () => roster.find((r) => r.cellId === focusedCell) || roster[0],
    [focusedCell, roster]
  )

  const pitfalls = isZh ? preset.pitfallsZh : preset.pitfallsEn
  const shownImagePath = comparePatched && compareBeforePath ? compareBeforePath : activeSheetPath

  return (
    <div className="dc-extras-root" data-testid="view-extras-studio" data-lang={activeLang}>
      {/* Left Column: Casting Presets & Two-Layer Lifelike Prompt Compiler */}
      <aside className="dc-extras-col dc-extras-left" data-testid="extras-controls-panel">
        <div className="dc-extras-col-head">
          <span className="dc-extras-col-title">
            <StudioIcon name="grid" size={13} style={{ marginRight: 5 }} />
            {t('extrasStudioTitle')}
          </span>
          <span className="dc-extras-badge" data-testid="extras-preset-count-badge">
            {t('extrasPresetCount', { count: EXTRAS_GENRE_PRESETS.length })}
          </span>
        </div>

        <div className="dc-extras-scroll">
          {/* 1. Layout Mode Switch */}
          <div className="dc-extras-seg3" data-testid="extras-mode-switch">
            <button
              type="button"
              data-testid="extras-mode-grid"
              className={`dc-extras-seg-btn ${layoutMode === 'grid_2x6' ? 'active' : ''}`}
              onClick={() => {
                setLayoutMode('grid_2x6')
                setPromptDirty(false)
              }}
            >
              {t('extrasModeGrid')}
            </button>
            <button
              type="button"
              data-testid="extras-mode-acting"
              className={`dc-extras-seg-btn ${layoutMode === 'acting_1x6_1x6' ? 'active' : ''}`}
              onClick={() => {
                setLayoutMode('acting_1x6_1x6')
                setPromptDirty(false)
              }}
            >
              {t('extrasModeActing')}
            </button>
            <button
              type="button"
              data-testid="extras-mode-replace"
              className={`dc-extras-seg-btn ${layoutMode === 'single_replace' ? 'active' : ''}`}
              onClick={() => {
                setLayoutMode('single_replace')
                setRightTab('patch')
                setPromptDirty(false)
              }}
            >
              {t('extrasModeReplace')}
            </button>
          </div>

          {/* 2. Category Filter + 28 Presets */}
          <div className="dc-extras-card" data-testid="extras-preset-card">
            <div className="dc-extras-cat-row" data-testid="extras-category-pills">
              {(['all', 'drama', 'commercial', 'lifelike'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  data-testid={`extras-cat-${cat}`}
                  className={`dc-extras-pill ${categoryFilter === cat ? 'active' : ''}`}
                  onClick={() => setCategoryFilter(cat)}
                >
                  {cat === 'all'
                    ? t('extrasCatAll')
                    : cat === 'drama'
                      ? t('extrasCatDrama')
                      : cat === 'commercial'
                        ? t('extrasCatCommercial')
                        : t('extrasCatLifelike')}
                </button>
              ))}
            </div>

            <input
              type="text"
              className="input"
              data-testid="extras-preset-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('extrasSearchPlaceholder')}
            />

            <select
              className="select"
              data-testid="extras-preset-select"
              value={presetId}
              onChange={(e) => handleSelectPreset(e.target.value)}
            >
              {filteredPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {isZh ? p.nameZh : p.nameEn}
                </option>
              ))}
            </select>

            <div className="dc-extras-muted-note">
              {isZh ? preset.taglineZh : preset.taglineEn}
            </div>
          </div>

          {/* 3. Model, 16MP Supersampling & Lifelike Guards */}
          <div className="dc-extras-card">
            <div className="dc-extras-row-2">
              <label className="dc-extras-field">
                <span>{t('extrasModelLabel')}</span>
                <select
                  className="select"
                  data-testid="extras-model-select"
                  value={model}
                  onChange={(e) => handleModelChange(e.target.value as ExtrasImageModel)}
                >
                  <option value="h3_image">H3-Image</option>
                  <option value="ideogram_4_6">Ideogram 4.6</option>
                </select>
              </label>

              <label className="dc-extras-field">
                <span>{t('extrasResLabel')}</span>
                <select
                  className="select"
                  data-testid="extras-resolution-select"
                  value={compiled.resolution}
                  onChange={(e) => setResolution(e.target.value as ExtrasResolutionPreset)}
                >
                  {model === 'h3_image' && <option value="16mp">16MP (5.5K)</option>}
                  {model === 'h3_image' && <option value="4k">4MP (2.7K)</option>}
                  <option value="2k">2K (2048)</option>
                </select>
              </label>
            </div>

            <div className="dc-extras-row-2">
              <label className="dc-extras-field">
                <span>{t('extrasUpscalerLabel')}</span>
                <select
                  className="select"
                  data-testid="extras-upscaler-select"
                  value={upscaler}
                  onChange={(e) => setUpscaler(e.target.value as 'none' | 'relayvsr_x2' | 'seedvr2_7b')}
                >
                  <option value="none">{t('commonNone')}</option>
                  <option value="seedvr2_7b">SeedVR2 7B Int8</option>
                  <option value="relayvsr_x2">RelayVSR 2x</option>
                </select>
              </label>

              <label className="dc-extras-field">
                <span>{t('extrasStyleRefLabel')}</span>
                <select
                  className="select"
                  data-testid="extras-style-ref-select"
                  value={styleRefAssetId}
                  onChange={(e) => setStyleRefAssetId(e.target.value)}
                >
                  <option value="">{t('extrasStyleRefNone')}</option>
                  {imageAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="dc-extras-checks">
              <label className="dc-extras-check">
                <input
                  type="checkbox"
                  data-testid="extras-toggle-lifelike"
                  checked={lifelikeSkin}
                  onChange={(e) => {
                    setLifelikeSkin(e.target.checked)
                    setPromptDirty(false)
                  }}
                />
                <span>{t('extrasLifelikeToggle')}</span>
              </label>
              <label className="dc-extras-check">
                <input
                  type="checkbox"
                  data-testid="extras-toggle-sunlit"
                  checked={sunlitDefault}
                  onChange={(e) => {
                    setSunlitDefault(e.target.checked)
                    setPromptDirty(false)
                  }}
                />
                <span>{t('extrasSunlitToggle')}</span>
              </label>
            </div>
          </div>

          {/* 4. Collapsible 12-Cell Roster Editor */}
          <div className="dc-extras-card">
            <div className="dc-extras-card-head">
              <button
                type="button"
                className="btn btn-xs"
                data-testid="extras-toggle-roster"
                onClick={() => setRosterOpen((v) => !v)}
              >
                <StudioIcon name="user" size={11} style={{ marginRight: 4 }} />
                {t('extrasRosterTitle')} ({roster.length}) {rosterOpen ? '▾' : '▸'}
              </button>
              <button
                type="button"
                className="btn btn-xs"
                data-testid="extras-shuffle-roster"
                onClick={handleShuffleRoster}
              >
                <StudioIcon name="dice" size={11} style={{ marginRight: 4 }} />
                {t('extrasShuffleBtn')}
              </button>
            </div>

            {rosterOpen && (
              <div className="dc-extras-roster-list" data-testid="extras-roster-editor">
                {roster.map((slot, idx) => (
                  <div
                    key={slot.cellId}
                    className={`dc-extras-roster-row ${focusedCell === slot.cellId ? 'is-focused' : ''}`}
                    onClick={() => setFocusedCell(slot.cellId)}
                  >
                    <span className="dc-extras-cell-code">{slot.cellId}</span>
                    <input
                      type="text"
                      className="input dc-extras-mini-input"
                      value={isZh ? slot.roleZh : slot.roleEn}
                      onChange={(e) => {
                        const val = e.target.value
                        setRoster((prev) =>
                          prev.map((item, i) =>
                            i === idx ? (isZh ? { ...item, roleZh: val } : { ...item, roleEn: val }) : item
                          )
                        )
                        setPromptDirty(false)
                      }}
                    />
                    <input
                      type="text"
                      className="input dc-extras-mini-input"
                      value={slot.ageGender}
                      onChange={(e) => {
                        const val = e.target.value
                        setRoster((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, ageGender: val } : item))
                        )
                        setPromptDirty(false)
                      }}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 5. Compiled Prompt & Primary Generate Button */}
          <div className="dc-extras-card">
            <div className="dc-extras-card-head">
              <span className="dc-extras-mini-label">{t('extrasPromptLabel')}</span>
              {promptDirty && (
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => {
                    setPromptDirty(false)
                    setCustomPrompt('')
                  }}
                >
                  {t('commonReset')}
                </button>
              )}
            </div>
            <input
              type="text"
              className="input"
              data-testid="extras-sheet-name"
              value={sheetName}
              onChange={(e) => setSheetName(e.target.value)}
              placeholder={t('extrasSheetNamePlaceholder')}
            />
            <PromptTextInput
              type="text"
              className="input"
              data-testid="extras-extra-notes"
              value={extraNotes}
              onChange={(value) => {
                setExtraNotes(value)
                setPromptDirty(false)
              }}
              placeholder={t('extrasNotesPlaceholder')}
            />
            <PromptTextarea
              className="textarea dc-extras-prompt-box"
              data-testid="extras-compiled-prompt"
              value={effectivePrompt}
              onChange={(value) => {
                setCustomPrompt(value)
                setPromptDirty(true)
              }}
            />

            {compiled.sanitizedTerms.length > 0 && (
              <div className="dc-extras-callout is-info" data-testid="extras-sanitized-banner">
                <StudioIcon name="shield" size={12} style={{ marginRight: 5 }} />
                {t('extrasSanitizedNotice', { terms: compiled.sanitizedTerms.join(', ') })}
              </div>
            )}
            {compiled.warnings.length > 0 && (
              <div className="dc-extras-callout is-warn" data-testid="extras-compile-warnings">
                <StudioIcon name="alert" size={12} style={{ marginRight: 5 }} />
                {compiled.warnings.join(' · ')}
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary dc-extras-primary-btn"
              data-testid="extras-generate-btn"
              disabled={busy}
              onClick={() => void handleGenerate()}
            >
              <StudioIcon name="spark" size={13} style={{ marginRight: 6 }} />
              {busy
                ? t('commonRunning')
                : layoutMode === 'single_replace'
                  ? t('extrasGenReplaceBtn', { cell: focusedCell })
                  : t('extrasGenSheetBtn', { res: compiled.resolution.toUpperCase() })}
            </button>
          </div>
        </div>
      </aside>

      {/* Center Column: Interactive 2x6 Master Sheet Viewport */}
      <section className="dc-extras-center" data-testid="extras-viewport">
        <div className="dc-extras-toolbar">
          <div className="dc-extras-toolbar-group">
            <select
              className="select dc-extras-sheet-select"
              data-testid="extras-sheet-asset-select"
              value={selectedSheetId}
              onChange={(e) => {
                setSelectedSheetId(e.target.value)
                setLocalSheetPath('')
                setActiveSampleId('')
                setComparePatched(false)
                setCompareBeforePath('')
              }}
            >
              <option value="">{t('extrasSheetPickerPlaceholder')}</option>
              {imageAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.width}×{a.height})
                </option>
              ))}
            </select>

            {builtInSamples.length > 0 && (
              <select
                className="select dc-extras-sample-select"
                data-testid="extras-sample-select"
                value={activeSampleId}
                onChange={(e) => {
                  const found = builtInSamples.find((s) => s.id === e.target.value)
                  if (found) handleLoadBuiltInSample(found)
                }}
              >
                <option value="">{t('extrasSamplesPlaceholder')}</option>
                {builtInSamples.map((s) => (
                  <option key={s.id} value={s.id}>
                    {isZh ? s.nameZh : s.nameEn}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              className="btn btn-xs"
              data-testid="extras-import-local-sheet"
              onClick={() => void handlePickLocalSheet()}
            >
              <StudioIcon name="folder" size={12} style={{ marginRight: 4 }} />
              {t('extrasImportSheetBtn')}
            </button>
          </div>

          <div className="dc-extras-toolbar-group">
            <button
              type="button"
              className={`btn btn-xs ${showGridOverlay ? 'is-active' : ''}`}
              data-testid="extras-toggle-grid-overlay"
              onClick={() => setShowGridOverlay((v) => !v)}
            >
              <StudioIcon name="grid" size={12} style={{ marginRight: 4 }} />
              {t('extrasGridOverlayBtn')}
            </button>

            {compareBeforePath && (
              <button
                type="button"
                className={`btn btn-xs ${comparePatched ? 'is-active' : ''}`}
                data-testid="extras-toggle-compare"
                onClick={() => setComparePatched((v) => !v)}
              >
                <StudioIcon name="eye" size={12} style={{ marginRight: 4 }} />
                {comparePatched ? t('extrasShowingBefore') : t('extrasShowingAfter')}
              </button>
            )}

            <button
              type="button"
              className="btn btn-xs"
              data-testid="extras-downscale-4mp-btn"
              disabled={busy || !activeSheetPath}
              onClick={() => void handleDownscale4mp()}
            >
              <StudioIcon name="fit" size={12} style={{ marginRight: 4 }} />
              {t('extrasDownscale4mpBtn')}
            </button>
          </div>
        </div>

        {/* M4 Guard / Resolution Status Strip */}
        <div className="dc-extras-status-strip">
          <span>
            {t('extrasSheetMeta', {
              w: activeSheetDims.width,
              h: activeSheetDims.height,
              cw: cellDimsPreview.cw,
              ch: cellDimsPreview.ch
            })}
          </span>
          {layoutMode === 'acting_1x6_1x6' && (
            <span className="dc-extras-m4-pill" data-testid="extras-m4-guard-badge">
              <StudioIcon name="shield" size={11} style={{ marginRight: 4 }} />
              {t('extrasM4GuardBadge')}
            </span>
          )}
        </div>

        {/* 16:9 Interactive 2x6 Canvas Container */}
        <div className="dc-extras-stage-wrap">
          <div className="dc-extras-stage-frame" data-testid="extras-grid-frame">
            {shownImagePath ? (
              <img
                className="dc-extras-sheet-img"
                src={buildMediaUrl(shownImagePath)}
                alt={activeSheetAsset?.name || preset.nameEn}
              />
            ) : (
              <div className="dc-extras-skeleton-bg" data-testid="extras-empty-blueprint" />
            )}

            {(showGridOverlay || !shownImagePath) && (
              <div className="dc-extras-grid-overlay" data-testid="extras-grid-cells">
                {ALL_GRID_CELL_IDS.map((cid, idx) => {
                  const slot = roster[idx]
                  const isFocused = focusedCell === cid
                  const isChecked = selectedCells.includes(cid)
                  const isActingBottom = layoutMode === 'acting_1x6_1x6' && idx >= 6
                  return (
                    <div
                      key={cid}
                      data-testid={`extras-cell-${cid}`}
                      className={`dc-extras-grid-cell ${isFocused ? 'is-focused' : ''} ${isChecked ? 'is-selected' : ''} ${isActingBottom ? 'is-acting-expr' : ''}`}
                      onClick={() => setFocusedCell(cid)}
                    >
                      <div className="dc-extras-cell-top">
                        <span className="dc-extras-cell-tag">
                          {cid}
                          {layoutMode === 'acting_1x6_1x6'
                            ? isActingBottom
                              ? ` · ${t('extrasRowExprShort')}`
                              : ` · ${t('extrasRowBodyShort')}`
                            : ''}
                        </span>
                        <input
                          type="checkbox"
                          data-testid={`extras-cell-check-${cid}`}
                          checked={isChecked}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleCellSelection(cid)}
                        />
                      </div>
                      {!shownImagePath && slot && (
                        <div className="dc-extras-cell-blueprint">
                          <div className="dc-extras-bp-role">{isZh ? slot.roleZh : slot.roleEn}</div>
                          <div className="dc-extras-bp-meta">{slot.ageGender}</div>
                          <div className="dc-extras-bp-size">
                            {cellDimsPreview.cw}×{cellDimsPreview.ch}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* One-Click Built-In Real Casting Sheet Bar (shown when no sheet is loaded yet) */}
        {!shownImagePath && builtInSamples.length > 0 && (
          <div className="dc-extras-sample-bar" data-testid="extras-sample-bar">
            <span className="dc-extras-sample-bar-label">
              <StudioIcon name="spark" size={11} style={{ marginRight: 4 }} />
              {t('extrasSamplesBarLabel')}
            </span>
            <div className="dc-extras-sample-pills">
              {builtInSamples.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="dc-extras-sample-pill"
                  data-testid={`extras-quick-sample-${s.id}`}
                  title={isZh ? s.descZh : s.descEn}
                  onClick={() => handleLoadBuiltInSample(s)}
                >
                  {isZh ? s.nameZh : s.nameEn}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Focused Cell Footer Inspector */}
        {focusedSlot && (
          <div className="dc-extras-focus-bar" data-testid="extras-focused-cell-bar">
            <span className="dc-extras-cell-code">{focusedSlot.cellId}</span>
            <span className="dc-extras-focus-name">
              {isZh ? focusedSlot.roleZh : focusedSlot.roleEn} · {focusedSlot.ageGender}
            </span>
            <span className="dc-extras-focus-wardrobe">{focusedSlot.wardrobe}</span>
          </div>
        )}
      </section>

      {/* Right Column: Lossless Crop, Feathered Patch-Grid & V3/V4 Dispatch */}
      <aside className="dc-extras-col dc-extras-right" data-testid="extras-right-panel">
        <div className="dc-extras-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === 'crop'}
            data-testid="extras-tab-crop"
            className={`dc-extras-tab ${rightTab === 'crop' ? 'active' : ''}`}
            onClick={() => setRightTab('crop')}
          >
            <StudioIcon name="scissors" size={12} style={{ marginRight: 4 }} />
            {t('extrasTabCrop')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === 'patch'}
            data-testid="extras-tab-patch"
            className={`dc-extras-tab ${rightTab === 'patch' ? 'active' : ''}`}
            onClick={() => setRightTab('patch')}
          >
            <StudioIcon name="layers" size={12} style={{ marginRight: 4 }} />
            {t('extrasTabPatch')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === 'dispatch'}
            data-testid="extras-tab-dispatch"
            className={`dc-extras-tab ${rightTab === 'dispatch' ? 'active' : ''}`}
            onClick={() => setRightTab('dispatch')}
          >
            <StudioIcon name="video" size={12} style={{ marginRight: 4 }} />
            {t('extrasTabDispatch')}
          </button>
        </div>

        <div className="dc-extras-scroll">
          {/* Tab 1: Lossless Cell Crop */}
          {rightTab === 'crop' && (
            <div className="dc-extras-pane" data-testid="extras-pane-crop">
              <div className="dc-extras-card">
                <div className="dc-extras-card-head">
                  <span className="dc-extras-mini-label">
                    {t('extrasSelectedCellsLabel', { count: selectedCells.length })}
                  </span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-xs"
                      data-testid="extras-select-all-cells"
                      onClick={() => setSelectedCells([...ALL_GRID_CELL_IDS])}
                    >
                      {t('extrasSelectAllBtn')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-xs"
                      data-testid="extras-clear-cells"
                      onClick={() => setSelectedCells([])}
                    >
                      {t('extrasClearCellsBtn')}
                    </button>
                  </div>
                </div>

                <div className="dc-extras-chip-wrap">
                  {selectedCells.length === 0 ? (
                    <span className="dc-extras-muted-note">{t('extrasNoCellsSelected')}</span>
                  ) : (
                    selectedCells.map((cid) => (
                      <span key={cid} className="dc-extras-chip">
                        {cid}
                      </span>
                    ))
                  )}
                </div>

                <label className="dc-extras-slider-row">
                  <span>
                    {t('extrasInsetLabel')} <b>{insetPct}%</b>
                  </span>
                  <input
                    type="range"
                    data-testid="extras-inset-slider"
                    min={0}
                    max={6}
                    step={0.5}
                    value={insetPct}
                    onChange={(e) => setInsetPct(Number(e.target.value))}
                  />
                </label>

                <label className="dc-extras-check">
                  <input
                    type="checkbox"
                    data-testid="extras-toggle-ref2va-copy"
                    checked={generateRef2vaCopy}
                    onChange={(e) => setGenerateRef2vaCopy(e.target.checked)}
                  />
                  <span>
                    {t('extrasRef2vaCopyLabel', { w: cellDimsPreview.refW, h: cellDimsPreview.refH })}
                  </span>
                </label>

                <button
                  type="button"
                  className="btn btn-primary dc-extras-primary-btn"
                  data-testid="extras-crop-btn"
                  disabled={busy || !activeSheetPath || selectedCells.length === 0}
                  onClick={() => void handleCropSelected()}
                >
                  <StudioIcon name="scissors" size={13} style={{ marginRight: 6 }} />
                  {busy ? t('commonRunning') : t('extrasCropActionBtn', { count: selectedCells.length })}
                </button>
              </div>

              {croppedItems.length > 0 && (
                <div className="dc-extras-card" data-testid="extras-crop-results">
                  <div className="dc-extras-mini-label">{t('extrasRecentCropsTitle')}</div>
                  <div className="dc-extras-crop-list">
                    {croppedItems.map((it) => (
                      <div key={it.filePath} className="dc-extras-crop-item">
                        <img src={buildMediaUrl(it.filePath)} alt={it.cellId} />
                        <div className="dc-extras-crop-meta">
                          <div className="dc-extras-crop-title">
                            {it.cellId} · {it.width}×{it.height}
                          </div>
                          {it.ref2vaWidth && it.ref2vaHeight && (
                            <div className="dc-extras-muted-note">
                              Ref2VA: {it.ref2vaWidth}×{it.ref2vaHeight}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Single-Cell Feathered Patch-Grid (Depth <= 1) */}
          {rightTab === 'patch' && (
            <div className="dc-extras-pane" data-testid="extras-pane-patch">
              <div className="dc-extras-card">
                <div className="dc-extras-card-head">
                  <span className="dc-extras-mini-label">
                    {t('extrasPatchTargetLabel', { cell: focusedCell })}
                  </span>
                  <span className="dc-extras-badge">{t('extrasDepthLockBadge')}</span>
                </div>

                <label className="dc-extras-field">
                  <span>{t('extrasFramingLabel')}</span>
                  <select
                    className="select"
                    data-testid="extras-framing-select"
                    value={targetFraming}
                    onChange={(e) => setTargetFraming(e.target.value as 'full_body' | 'upper_body' | 'closeup')}
                  >
                    <option value="full_body">{t('extrasFramingFull')}</option>
                    <option value="upper_body">{t('extrasFramingUpper')}</option>
                    <option value="closeup">{t('extrasFramingCloseup')}</option>
                  </select>
                </label>

                <PromptTextarea
                  className="textarea dc-extras-mini-textarea"
                  data-testid="extras-replace-desc"
                  value={replaceDescription}
                  onChange={setReplaceDescription}
                  placeholder={t('extrasReplacePlaceholder')}
                />

                <div className="dc-extras-row-2">
                  <button
                    type="button"
                    className="btn btn-xs"
                    data-testid="extras-pick-patch-file"
                    onClick={() => void handlePickPatchCandidate()}
                  >
                    <StudioIcon name="folder" size={12} style={{ marginRight: 4 }} />
                    {t('extrasPickCandidateBtn')}
                  </button>
                  <select
                    className="select"
                    data-testid="extras-patch-asset-select"
                    value=""
                    onChange={(e) => {
                      const hit = imageAssets.find((a) => a.id === e.target.value)
                      if (hit?.filePath) setPatchCandidatePath(hit.filePath)
                    }}
                  >
                    <option value="">{t('extrasPickFromLibrary')}</option>
                    {imageAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                {patchCandidatePath ? (
                  <div className="dc-extras-patch-preview">
                    <img src={buildMediaUrl(patchCandidatePath)} alt={focusedCell} />
                    <span className="dc-extras-muted-note">{patchCandidatePath.split(/[\\/]/).pop()}</span>
                  </div>
                ) : (
                  fallbackPatchSample?.patchCandidatePath && (
                    <button
                      type="button"
                      className="btn btn-xs"
                      data-testid="extras-use-sample-patch-btn"
                      onClick={() => setPatchCandidatePath(fallbackPatchSample.patchCandidatePath || '')}
                    >
                      <StudioIcon name="user" size={11} style={{ marginRight: 4 }} />
                      {t('extrasLoadSamplePatchBtn')}
                    </button>
                  )
                )}

                <label className="dc-extras-slider-row">
                  <span>
                    {t('extrasFeatherLabel')} <b>{featherPx}px</b>
                  </span>
                  <input
                    type="range"
                    data-testid="extras-feather-slider"
                    min={0}
                    max={16}
                    step={1}
                    value={featherPx}
                    onChange={(e) => setFeatherPx(Number(e.target.value))}
                  />
                </label>

                <button
                  type="button"
                  className="btn btn-primary dc-extras-primary-btn"
                  data-testid="extras-patch-apply-btn"
                  disabled={busy || !activeSheetPath || !patchCandidatePath}
                  onClick={() => void handlePatchCell()}
                >
                  <StudioIcon name="layers" size={13} style={{ marginRight: 6 }} />
                  {busy ? t('commonRunning') : t('extrasPatchApplyBtn', { cell: focusedCell })}
                </button>

                <div className="dc-extras-muted-note">{t('extrasPatchLosslessHint')}</div>
              </div>
            </div>
          )}

          {/* Tab 3: V3 Ref2VA / V4 I2VA Dispatch + Genre Pitfall Radar */}
          {rightTab === 'dispatch' && (
            <div className="dc-extras-pane" data-testid="extras-pane-dispatch">
              <div className="dc-extras-card">
                <div className="dc-extras-card-head">
                  <span className="dc-extras-mini-label">
                    {t('extrasDispatchCastLabel', { count: dispatchAssetIds.length })}
                  </span>
                  <span className="dc-extras-badge">
                    {preset.recommendedDispatch === 'v3_ref2va' ? 'V3 Ref2VA' : 'V4 I2VA'}
                  </span>
                </div>

                <div
                  className={`dc-extras-callout ${videoGuard.allowed ? 'is-ok' : 'is-warn'}`}
                  data-testid="extras-video-guard-status"
                >
                  <StudioIcon name={videoGuard.allowed ? 'check' : 'alert'} size={12} style={{ marginRight: 5 }} />
                  {isZh ? videoGuard.messageZh : videoGuard.messageEn}
                </div>

                <div className="dc-extras-asset-pick-list" data-testid="extras-dispatch-asset-list">
                  {characterAssets.length === 0 ? (
                    <div className="dc-extras-muted-note">{t('extrasDispatchNoChars')}</div>
                  ) : (
                    characterAssets.slice(0, 12).map((a) => {
                      const checked = dispatchAssetIds.includes(a.id)
                      return (
                        <label key={a.id} className={`dc-extras-asset-pick ${checked ? 'is-checked' : ''}`}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDispatchAsset(a.id)}
                          />
                          <img src={buildMediaUrl(a.filePath)} alt={a.name} />
                          <span className="dc-extras-asset-pick-name">{a.name}</span>
                        </label>
                      )
                    })
                  )}
                </div>

                <label className="dc-extras-field">
                  <span>{t('extrasTargetShotLabel')}</span>
                  <select
                    className="select"
                    data-testid="extras-target-shot-select"
                    value={dispatchTargetShotId}
                    onChange={(e) => setDispatchTargetShotId(e.target.value)}
                  >
                    <option value="">{t('extrasCreateNewShotOpt')}</option>
                    {shots.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} · {s.title}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="dc-extras-dispatch-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    data-testid="extras-dispatch-v3-btn"
                    disabled={busy || dispatchAssetIds.length === 0}
                    onClick={() => void handleDispatchToShot('v3_ref2va')}
                  >
                    <StudioIcon name="video" size={12} style={{ marginRight: 5 }} />
                    {t('extrasDispatchV3Btn')}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    data-testid="extras-dispatch-v4-btn"
                    disabled={busy || dispatchAssetIds.length === 0}
                    onClick={() => void handleDispatchToShot('v4_firstframe_i2va')}
                  >
                    <StudioIcon name="palette" size={12} style={{ marginRight: 5 }} />
                    {t('extrasDispatchV4Btn')}
                  </button>
                </div>
              </div>

              {/* Genre Pitfalls Radar */}
              <div className="dc-extras-card" data-testid="extras-pitfalls-card">
                <div className="dc-extras-mini-label">
                  <StudioIcon name="shield" size={12} style={{ marginRight: 5 }} />
                  {t('extrasPitfallsTitle')}
                </div>
                <ul className="dc-extras-pitfall-list">
                  {pitfalls.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
