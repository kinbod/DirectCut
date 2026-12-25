// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import {
  buildMediaUrl,
  VIDEO_ASPECT_RATIOS,
  type AdaptAnalysisResult,
  type AdaptDraftScript,
  type AdaptDraftShot,
  type AdaptSampleInfo,
  type ShotMode,
  type VideoAspectRatio
} from '../studioTypes'
import { tStudio, useStudioI18n, type StudioTranslationKey, type UILanguage } from '../../i18nStudio'
import { StudioIcon } from '../../components/Icons'
import { PromptTextarea } from '../../components/PromptInput'
import '../styles/studio-workbenches-a.css'

export interface DramaAdaptViewProps {
  lang?: UILanguage
  busy: boolean
  onRefreshState: () => Promise<void>
  onProjectBuilt: (targetMode: 'canvas' | 'video') => void
  onNotify: (msg: string, err?: boolean) => void
}

const STYLE_PRESET_KEYS: StudioTranslationKey[] = [
  'adaptStylePreset1',
  'adaptStylePreset2',
  'adaptStylePreset3',
  'adaptStylePreset4',
  'adaptStylePreset5'
]

const SHOT_SCALE_KEYS: StudioTranslationKey[] = [
  'adaptScaleEws',
  'adaptScaleWs',
  'adaptScaleMs',
  'adaptScaleMcu',
  'adaptScaleCu',
  'adaptScaleOts'
]

function buildFallbackSamples(lang: UILanguage): AdaptSampleInfo[] {
  const splitPipe = (raw: string): string[] => raw.split('|').filter(Boolean)
  return [
    {
      id: 'sample_rooftop_contract',
      title: tStudio(lang, 'adaptSample1Title'),
      genre: tStudio(lang, 'adaptSample1Genre'),
      aspectRatio: '9:16',
      style: tStudio(lang, 'adaptStylePreset2'),
      durationHint: tStudio(lang, 'adaptSample1Duration'),
      logline: tStudio(lang, 'adaptSample1Logline'),
      storyText: tStudio(lang, 'adaptSample1Story'),
      tags: splitPipe(tStudio(lang, 'adaptSample1Tags'))
    },
    {
      id: 'sample_courtyard_edict',
      title: tStudio(lang, 'adaptSample2Title'),
      genre: tStudio(lang, 'adaptSample2Genre'),
      aspectRatio: '9:16',
      style: tStudio(lang, 'adaptStylePreset3'),
      durationHint: tStudio(lang, 'adaptSample2Duration'),
      logline: tStudio(lang, 'adaptSample2Logline'),
      storyText: tStudio(lang, 'adaptSample2Story'),
      tags: splitPipe(tStudio(lang, 'adaptSample2Tags'))
    },
    {
      id: 'sample_cafe_inheritance',
      title: tStudio(lang, 'adaptSample3Title'),
      genre: tStudio(lang, 'adaptSample3Genre'),
      aspectRatio: '9:16',
      style: tStudio(lang, 'adaptStylePreset1'),
      durationHint: tStudio(lang, 'adaptSample3Duration'),
      logline: tStudio(lang, 'adaptSample3Logline'),
      storyText: tStudio(lang, 'adaptSample3Story'),
      tags: splitPipe(tStudio(lang, 'adaptSample3Tags'))
    },
    {
      id: 'sample_orbital_signal',
      title: tStudio(lang, 'adaptSample4Title'),
      genre: tStudio(lang, 'adaptSample4Genre'),
      aspectRatio: '16:9',
      style: tStudio(lang, 'adaptStylePreset4'),
      durationHint: tStudio(lang, 'adaptSample4Duration'),
      logline: tStudio(lang, 'adaptSample4Logline'),
      storyText: tStudio(lang, 'adaptSample4Story'),
      tags: splitPipe(tStudio(lang, 'adaptSample4Tags'))
    }
  ]
}

export const DramaAdaptView: React.FC<DramaAdaptViewProps> = ({
  lang,
  busy,
  onRefreshState,
  onProjectBuilt,
  onNotify
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)

  const stylePresets = useMemo(() => STYLE_PRESET_KEYS.map((k) => tStudio(activeLang, k)), [activeLang])
  const shotScalePresets = useMemo(() => SHOT_SCALE_KEYS.map((k) => tStudio(activeLang, k)), [activeLang])
  const fallbackSamples = useMemo(() => buildFallbackSamples(activeLang), [activeLang])
  const fallbackById = useMemo(
    () => new Map(fallbackSamples.map((s) => [s.id, s])),
    [fallbackSamples]
  )

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [localBusy, setLocalBusy] = useState(false)

  // Step 1 state
  const [rawSamples, setRawSamples] = useState<AdaptSampleInfo[]>(() => fallbackSamples)
  const [selectedSampleId, setSelectedSampleId] = useState('')
  const [title, setTitle] = useState(() => fallbackSamples[0].title)
  const [storyText, setStoryText] = useState(() => fallbackSamples[0].storyText)
  const [referenceVideoPath, setReferenceVideoPath] = useState('')
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('9:16')
  const [style, setStyle] = useState(() => stylePresets[0])
  const [shotCount, setShotCount] = useState(4)

  // Step 2 state
  const [analysis, setAnalysis] = useState<AdaptAnalysisResult | null>(null)
  const [directionId, setDirectionId] = useState('')
  const [customDirection, setCustomDirection] = useState('')

  // Step 3 & 4 state
  const [draft, setDraft] = useState<AdaptDraftScript | null>(null)
  const [editableShots, setEditableShots] = useState<AdaptDraftShot[]>([])
  const [projectName, setProjectName] = useState('')
  const [targetBuildMode, setTargetBuildMode] = useState<'canvas' | 'video'>('canvas')

  const effectiveBusy = busy || localBusy

  const samples = useMemo(() => {
    const list = rawSamples && rawSamples.length > 0 ? rawSamples : fallbackSamples
    return list.map((s) => {
      const loc = fallbackById.get(s.id)
      if (!loc) return s
      return {
        ...s,
        title: loc.title,
        genre: loc.genre,
        style: loc.style,
        durationHint: loc.durationHint,
        logline: loc.logline,
        storyText: loc.storyText,
        tags: loc.tags
      }
    })
  }, [rawSamples, fallbackSamples, fallbackById])

  useEffect(() => {
    let active = true
    void window.directStudio
      .callTool<{ samples?: AdaptSampleInfo[] }>('adapt_short_drama', { action: 'list_samples' })
      .then((res) => {
        if (!active) return
        if (res?.ok && Array.isArray(res.data?.samples) && res.data.samples.length > 0) {
          setRawSamples(res.data.samples)
          const firstRaw = res.data.samples[0]
          const first = fallbackById.get(firstRaw.id) || firstRaw
          setSelectedSampleId((prev) => prev || first.id)
          setTitle((prev) => (prev === fallbackSamples[0].title ? first.title : prev))
          setStoryText((prev) => (prev === fallbackSamples[0].storyText ? first.storyText : prev))
          setAspectRatio((prev) => (prev === fallbackSamples[0].aspectRatio ? first.aspectRatio || '9:16' : prev))
          setStyle((prev) => (prev === stylePresets[0] ? first.style || stylePresets[0] : prev))
        }
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const handleSelectSample = (sample: AdaptSampleInfo) => {
    setSelectedSampleId(sample.id)
    setTitle(sample.title)
    setStoryText(sample.storyText)
    setAspectRatio(sample.aspectRatio || '9:16')
    setStyle(sample.style || stylePresets[0])
  }

  const handlePickReferenceVideo = async () => {
    const p = await window.directStudio.pickFile({
      title: t('adaptPickVideoTitle'),
      filters: [{ name: 'Videos', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi'] }]
    })
    if (p) setReferenceVideoPath(p)
  }

  const handleAnalyze = async () => {
    if (!storyText.trim() && !referenceVideoPath.trim()) {
      onNotify(t('adaptNotifyInputRequired'), true)
      return
    }
    setLocalBusy(true)
    try {
      const res = await window.directStudio.callTool<AdaptAnalysisResult>('adapt_short_drama', {
        action: 'analyze',
        ...(selectedSampleId ? { sampleId: selectedSampleId } : {}),
        storyText: storyText.trim(),
        ...(referenceVideoPath.trim() ? { referenceVideoPath: referenceVideoPath.trim() } : {}),
        title: title.trim() || t('adaptDefaultProjectTitle'),
        aspectRatio,
        style
      })
      if (!res.ok || !res.data) {
        onNotify(res.error || t('adaptNotifyAnalyzeFailed'), true)
        return
      }
      setAnalysis(res.data)
      if (res.data.directions && res.data.directions.length > 0) {
        setDirectionId(res.data.directions[0].id)
      }
      setStep(2)
      onNotify(
        t('adaptNotifyAnalyzeSuccess', {
          beats: res.data.causalChain?.length || 0,
          chars: res.data.characters?.length || 0
        })
      )
    } finally {
      setLocalBusy(false)
    }
  }

  const handleDraftScript = async () => {
    if (!analysis) return
    setLocalBusy(true)
    try {
      const res = await window.directStudio.callTool<AdaptDraftScript>('adapt_short_drama', {
        action: 'draft_script',
        ...(selectedSampleId ? { sampleId: selectedSampleId } : {}),
        storyText: storyText.trim(),
        ...(referenceVideoPath.trim() ? { referenceVideoPath: referenceVideoPath.trim() } : {}),
        title: analysis.title || title.trim() || t('adaptDefaultProjectTitle'),
        aspectRatio,
        style,
        ...(directionId ? { directionId } : {}),
        ...(customDirection.trim() ? { customDirection: customDirection.trim() } : {}),
        shotCount,
        characters: analysis.characters,
        scenes: analysis.scenes
      })
      if (!res.ok || !res.data) {
        onNotify(res.error || t('adaptNotifyDraftFailed'), true)
        return
      }
      setDraft(res.data)
      setEditableShots(res.data.shots || [])
      setProjectName(
        t('adaptProjectNamePattern', { title: res.data.title || title || t('adaptDefaultProjectTitle') })
      )
      setStep(3)
      onNotify(t('adaptNotifyDraftSuccess', { count: res.data.shots?.length || 0 }))
    } finally {
      setLocalBusy(false)
    }
  }

  const updateShot = (index: number, patch: Partial<AdaptDraftShot>) => {
    setEditableShots((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)))
  }

  const handleAddEditableShot = () => {
    const nextIdx = editableShots.length + 1
    const code = `S${String(nextIdx).padStart(2, '0')}`
    setEditableShots((prev) => [
      ...prev,
      {
        code,
        title: t('adaptNewShotTitle', { index: nextIdx }),
        sceneTag: t('adaptScaleMcu'),
        mode: 'fl2va',
        durationSec: 3,
        speaker: analysis?.characters?.[0]?.name || t('adaptDefaultSpeaker'),
        dialogue: '',
        prompt: 'Bright sunlit cinematic medium close-up, smooth natural facial expression and subtle camera push-in, clean room ambience.',
        audioPrompt: 'Clean natural room tone ambience and crisp dialogue.',
        refNames: [],
        cutToNext: { kind: 'action', leadOut: '', nextFrame: '', match: '' }
      }
    ])
  }

  const handleRemoveEditableShot = (index: number) => {
    if (editableShots.length <= 1) {
      onNotify(t('adaptNotifyMinOneShot'), true)
      return
    }
    setEditableShots((prev) =>
      prev
        .filter((_, i) => i !== index)
        .map((s, idx) => ({ ...s, code: `S${String(idx + 1).padStart(2, '0')}` }))
    )
  }

  const handleMoveEditableShot = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= editableShots.length) return
    setEditableShots((prev) => {
      const copy = [...prev]
      const [item] = copy.splice(index, 1)
      copy.splice(target, 0, item)
      return copy.map((s, idx) => ({ ...s, code: `S${String(idx + 1).padStart(2, '0')}` }))
    })
  }

  const handleBuildProject = async (modeOverride?: 'canvas' | 'video') => {
    const destMode = modeOverride || targetBuildMode
    setLocalBusy(true)
    try {
      const fallbackTitle = t('adaptDefaultProjectTitle')
      const res = await window.directStudio.callTool<{ ok?: boolean; projectName?: string; shotCount?: number }>('adapt_short_drama', {
        action: 'build_project',
        title: draft?.title || title.trim() || fallbackTitle,
        projectName: projectName.trim() || draft?.title || title.trim() || fallbackTitle,
        aspectRatio: draft?.aspectRatio || aspectRatio,
        style: draft?.style || style,
        ...(directionId ? { directionId } : {}),
        ...(customDirection.trim() ? { customDirection: customDirection.trim() } : {}),
        characters: draft?.characters || analysis?.characters || [],
        scenes: draft?.scenes || analysis?.scenes || [],
        shots: editableShots
      })
      if (!res.ok) {
        onNotify(res.error || t('adaptNotifyBuildFailed'), true)
        return
      }
      await onRefreshState()
      onNotify(
        t('adaptNotifyBuildSuccess', {
          name: projectName || title || fallbackTitle,
          count: editableShots.length
        })
      )
      onProjectBuilt(destMode)
    } finally {
      setLocalBusy(false)
    }
  }

  const totalDurationSec = editableShots.reduce((sum, s) => sum + (Number(s.durationSec) || 3), 0)

  return (
    <div className="wb-view-shell" data-testid="view-drama-adapt">
      {/* 4-step progress stepper */}
      <div className="adapt-stepper">
        <button
          type="button"
          className={`adapt-step-btn ${step === 1 ? 'active' : step > 1 ? 'done' : ''}`}
          onClick={() => setStep(1)}
        >
          <span className="adapt-step-num">1</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 12 }}>{t('adaptStep1Title')}</div>
            <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{t('adaptStep1Sub')}</div>
          </div>
        </button>

        <button
          type="button"
          className={`adapt-step-btn ${step === 2 ? 'active' : step > 2 ? 'done' : ''}`}
          disabled={!analysis}
          onClick={() => analysis && setStep(2)}
        >
          <span className="adapt-step-num">2</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 12 }}>{t('adaptStep2Title')}</div>
            <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{t('adaptStep2Sub')}</div>
          </div>
        </button>

        <button
          type="button"
          className={`adapt-step-btn ${step === 3 ? 'active' : step > 3 ? 'done' : ''}`}
          disabled={editableShots.length === 0}
          onClick={() => editableShots.length > 0 && setStep(3)}
        >
          <span className="adapt-step-num">3</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 12 }}>{t('adaptStep3Title')}</div>
            <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{t('adaptStep3Sub')}</div>
          </div>
        </button>

        <button
          type="button"
          className={`adapt-step-btn ${step === 4 ? 'active' : ''}`}
          disabled={editableShots.length === 0}
          onClick={() => editableShots.length > 0 && setStep(4)}
        >
          <span className="adapt-step-num">4</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 12 }}>{t('adaptStep4Title')}</div>
            <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{t('adaptStep4Sub')}</div>
          </div>
        </button>
      </div>

      <div className="wb-scroll-body">
        <div className="wb-container">
          {step === 1 && (
            <div className="adapt-panel" data-testid="adapt-step-1">
              <div className="wb-section-head" style={{ marginBottom: 4 }}>
                <div>
                  <span className="wb-section-title">
                    <StudioIcon name="mask" size={14} /> {t('adaptS1Heading')}
                  </span>
                  <div className="wb-section-sub">{t('adaptS1Sub')}</div>
                </div>
              </div>

              <div className="adapt-sample-grid">
                {samples.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    data-testid={`btn-adapt-sample-${s.id}`}
                    className={`adapt-sample-btn ${selectedSampleId === s.id ? 'active' : ''}`}
                    onClick={() => handleSelectSample(s)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                      <b style={{ fontSize: 12.5 }}>{s.title}</b>
                      <span className="wb-pill">{s.aspectRatio}</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.45 }}>{s.logline}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{s.genre} · {s.durationHint}</div>
                  </button>
                ))}
              </div>

              <div className="grid-3">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">{t('adaptS1FieldTitle')}</label>
                  <input
                    className="input"
                    data-testid="adapt-title-input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t('adaptS1FieldTitlePh')}
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">{t('adaptS1FieldAspect')}</label>
                  <select
                    className="select"
                    data-testid="adapt-aspect-select"
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as VideoAspectRatio)}
                  >
                    {VIDEO_ASPECT_RATIOS.map((r) => (
                      <option key={r.id} value={r.id}>{r.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">{t('adaptS1FieldShotCount')}</label>
                  <select
                    className="select"
                    value={shotCount}
                    onChange={(e) => setShotCount(Number(e.target.value))}
                  >
                    {[3, 4, 5, 6, 8].map((n) => (
                      <option key={n} value={n}>{t('adaptShotCountOption', { count: n })}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field" style={{ marginBottom: 0 }}>
                <label className="field-label">{t('adaptS1FieldStyle')}</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                  {stylePresets.map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`tab-chip ${style === st ? 'active' : ''}`}
                      onClick={() => setStyle(st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <input
                  className="input"
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  placeholder={t('adaptS1FieldStylePh')}
                />
              </div>

              <div className="field" style={{ marginBottom: 0 }}>
                <label className="field-label">{t('adaptS1FieldStory')}</label>
                <PromptTextarea
                  className="textarea"
                  style={{ minHeight: 118 }}
                  data-testid="adapt-story-input"
                  value={storyText}
                  onChange={setStoryText}
                  placeholder={t('adaptS1FieldStoryPh')}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', padding: '10px 12px', borderRadius: 8, background: 'var(--sheet)', border: '1px solid var(--stroke)' }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700 }}>{t('adaptS1RefVideoLabel')}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-faint)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {referenceVideoPath || t('adaptS1RefVideoNone')}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {referenceVideoPath && (
                    <button type="button" className="btn btn-xs" onClick={() => setReferenceVideoPath('')}>
                      {t('adaptBtnClear')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-xs"
                    data-testid="btn-adapt-pick-video"
                    disabled={effectiveBusy}
                    onClick={() => void handlePickReferenceVideo()}
                  >
                    <StudioIcon name="folder" size={12} /> {t('adaptBtnPickVideo')}
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn uxsa-btn-strong"
                  data-testid="btn-adapt-analyze"
                  disabled={effectiveBusy}
                  onClick={() => void handleAnalyze()}
                >
                  <StudioIcon name="search" size={13} /> {t('adaptBtnAnalyze')}
                </button>
              </div>
            </div>
          )}

          {step === 2 && analysis && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }} data-testid="adapt-step-2">
              <div className="adapt-panel">
                <div className="wb-section-head" style={{ marginBottom: 2 }}>
                  <div>
                    <span className="wb-section-title">
                      <StudioIcon name="link" size={14} /> {t('adaptS2Heading', { title: analysis.title })}
                    </span>
                    <div className="wb-section-sub">{analysis.logline}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {analysis.analysisEngine && (
                      <span
                        className={`wb-pill ${analysis.analysisEngine.startsWith('provider_vlm') ? 'green' : ''}`}
                        data-testid="adapt-engine-badge"
                      >
                        {analysis.analysisEngine.startsWith('provider_vlm')
                          ? t('adaptEngineBadgeVlm')
                          : t('adaptEngineBadgeOffline')}
                      </span>
                    )}
                    <span className="wb-pill accent">{analysis.genre}</span>
                  </div>
                </div>

                {analysis.videoMeta && (
                  <div className="wb-pill green" style={{ alignSelf: 'flex-start' }}>
                    {t('adaptS2VideoMeta', {
                      w: analysis.videoMeta.width,
                      h: analysis.videoMeta.height,
                      sec: analysis.videoMeta.durationSec.toFixed(2),
                      fps: analysis.videoMeta.fps
                    })}
                  </div>
                )}

                {analysis.contactSheetPath && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: 11.5, color: 'var(--text-dim)', fontWeight: 600 }}>
                      {t('adaptContactSheetTitle')}
                    </div>
                    <img
                      src={buildMediaUrl(analysis.contactSheetPath)}
                      alt={t('adaptContactSheetTitle')}
                      data-testid="adapt-contact-sheet-img"
                      style={{ maxWidth: 420, borderRadius: 8, border: '1px solid var(--stroke)' }}
                    />
                  </div>
                )}

                <div className="adapt-causal-grid">
                  {analysis.causalChain.map((c) => (
                    <div key={c.step} className="adapt-causal-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <b style={{ fontSize: 12 }}>{t('adaptS2BeatLabel', { step: c.step, beat: c.beat })}</b>
                        <span className="wb-pill">{t('adaptS2Tension', { level: c.tensionLevel })}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.5 }}>
                        <b>{t('adaptS2Cause')}</b>{c.cause}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text)', lineHeight: 1.5 }}>
                        <b>{t('adaptS2Effect')}</b>{c.effect}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid-2">
                <div className="adapt-panel">
                  <span className="wb-section-title" style={{ fontSize: 13 }}>
                    <StudioIcon name="user" size={13} /> {t('adaptS2CharsHeading', { count: analysis.characters.length })}
                  </span>
                  {analysis.characters.map((ch, idx) => (
                    <div key={idx} className="adapt-causal-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <b>{ch.name}</b>
                        <span className="wb-pill">{ch.role} · {ch.archetype}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{ch.visualPrompt}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>
                        {t('adaptS2VoiceStyle', { style: ch.voiceStyle })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="adapt-panel">
                  <span className="wb-section-title" style={{ fontSize: 13 }}>
                    <StudioIcon name="building" size={13} /> {t('adaptS2ScenesHeading', { count: analysis.scenes.length })}
                  </span>
                  {analysis.scenes.map((sc, idx) => (
                    <div key={idx} className="adapt-causal-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <b>{sc.name}</b>
                        <span className="wb-pill">{sc.tag} · {sc.timeOfDay}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{sc.visualPrompt}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="adapt-panel">
                <span className="wb-section-title" style={{ fontSize: 13 }}>
                  <StudioIcon name="compass" size={13} /> {t('adaptS2DirHeading')}
                </span>
                <div className="adapt-direction-grid">
                  {analysis.directions.map((dir) => (
                    <button
                      key={dir.id}
                      type="button"
                      data-testid={`adapt-direction-${dir.id}`}
                      className={`adapt-direction-card ${directionId === dir.id && !customDirection.trim() ? 'active' : ''}`}
                      onClick={() => {
                        setDirectionId(dir.id)
                        setCustomDirection('')
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                        <b style={{ fontSize: 13 }}>{dir.title}</b>
                        <span className="wb-pill accent">{dir.recommendedAspectRatio}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>
                        {t('adaptS2HookStrategy', { strategy: dir.hookStrategy })}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.5 }}>{dir.summary}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 'auto' }}>
                        {t('adaptS2Tone', { tone: dir.tone })}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">{t('adaptS2CustomDirLabel')}</label>
                  <input
                    className="input"
                    data-testid="adapt-custom-direction-input"
                    value={customDirection}
                    onChange={(e) => setCustomDirection(e.target.value)}
                    placeholder={t('adaptS2CustomDirPh')}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button type="button" className="btn" onClick={() => setStep(1)}>
                    {t('adaptBtnBackStep1')}
                  </button>
                  <button
                    type="button"
                    className="btn uxsa-btn-strong"
                    data-testid="btn-adapt-draft"
                    disabled={effectiveBusy}
                    onClick={() => void handleDraftScript()}
                  >
                    <StudioIcon name="edit" size={13} /> {t('adaptBtnDraftScript')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="adapt-panel" data-testid="adapt-step-3">
              <div className="wb-section-head" style={{ marginBottom: 4 }}>
                <div>
                  <span className="wb-section-title">
                    <StudioIcon name="clapper" size={14} /> {t('adaptS3Heading', { count: editableShots.length, sec: totalDurationSec })}
                  </span>
                  <div className="wb-section-sub">{t('adaptS3Sub')}</div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-xs" data-testid="btn-adapt-add-shot" onClick={handleAddEditableShot}>
                    <StudioIcon name="plus" size={12} /> {t('adaptBtnAddShot')}
                  </button>
                  <button type="button" className="btn btn-xs" onClick={() => setStep(2)}>
                    {t('adaptBtnPrevStep')}
                  </button>
                  <button type="button" className="btn btn-xs uxsa-btn-strong" data-testid="btn-adapt-goto-step4" onClick={() => setStep(4)}>
                    {t('adaptBtnGotoStep4')}
                  </button>
                </div>
              </div>

              {editableShots.map((s, idx) => (
                <div key={`${s.code}-${idx}`} className="adapt-shot-row" data-testid={`adapt-shot-row-${idx}`}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="wb-pill accent">{s.code}</span>
                      <b style={{ fontSize: 13 }}>{s.title}</b>
                      <span className="wb-pill">{s.durationSec}s</span>
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button type="button" className="btn btn-xs" disabled={idx === 0} onClick={() => handleMoveEditableShot(idx, -1)}>↑</button>
                      <button type="button" className="btn btn-xs" disabled={idx === editableShots.length - 1} onClick={() => handleMoveEditableShot(idx, 1)}>↓</button>
                      <button
                        type="button"
                        className="btn btn-xs"
                        style={{ color: 'var(--red)' }}
                        onClick={() => handleRemoveEditableShot(idx)}
                      >
                        {t('commonDelete')}
                      </button>
                    </div>
                  </div>

                  <div className="grid-3">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('adaptShotFieldTitle')}</label>
                      <input
                        className="input"
                        value={s.title}
                        onChange={(e) => updateShot(idx, { title: e.target.value })}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('adaptShotFieldScale')}</label>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <input
                          className="input"
                          value={s.sceneTag}
                          onChange={(e) => updateShot(idx, { sceneTag: e.target.value })}
                        />
                        <select
                          className="select"
                          style={{ width: 96 }}
                          value=""
                          onChange={(e) => {
                            if (e.target.value) updateShot(idx, { sceneTag: e.target.value })
                          }}
                        >
                          <option value="">{t('adaptShotScaleOption')}</option>
                          {shotScalePresets.map((sc) => (
                            <option key={sc} value={sc}>{sc}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('adaptShotFieldModeDur')}</label>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <select
                          className="select"
                          value={s.mode}
                          onChange={(e) => updateShot(idx, { mode: e.target.value as ShotMode })}
                        >
                          <option value="i2va">{t('uxsaModeI2va')}</option>
                          <option value="fl2va">{t('uxsaModeFl2va')}</option>
                          <option value="ref2va">{t('uxsaModeRef2va')}</option>
                          <option value="t2va">{t('uxsaModeT2va')}</option>
                        </select>
                        <input
                          className="input"
                          type="number"
                          min={1}
                          max={15}
                          style={{ width: 66 }}
                          value={s.durationSec}
                          onChange={(e) => updateShot(idx, { durationSec: Number(e.target.value) || 3 })}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid-2">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('adaptShotFieldSpeaker')}</label>
                      <input
                        className="input"
                        value={s.speaker}
                        onChange={(e) => updateShot(idx, { speaker: e.target.value })}
                        placeholder={t('adaptShotFieldSpeakerPh')}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('adaptShotFieldDialogue')}</label>
                      <input
                        className="input"
                        value={s.dialogue}
                        onChange={(e) => updateShot(idx, { dialogue: e.target.value })}
                        placeholder={t('adaptShotFieldDialoguePh')}
                      />
                    </div>
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="field-label">{t('adaptShotFieldPrompt')}</label>
                    <PromptTextarea
                      className="textarea"
                      data-testid={`adapt-shot-prompt-${idx}`}
                      style={{ minHeight: 62 }}
                      value={s.prompt}
                      onChange={(value) => updateShot(idx, { prompt: value })}
                    />
                  </div>

                  <div className="grid-3">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('adaptShotFieldCutKind')}</label>
                      <select
                        className="select"
                        value={s.cutToNext?.kind || ''}
                        onChange={(e) =>
                          updateShot(idx, {
                            cutToNext: {
                              kind: e.target.value as '' | 'action' | 'reaction',
                              leadOut: s.cutToNext?.leadOut || '',
                              nextFrame: s.cutToNext?.nextFrame || '',
                              match: s.cutToNext?.match || ''
                            }
                          })
                        }
                      >
                        <option value="">{t('adaptCutNone')}</option>
                        <option value="action">{t('adaptCutAction')}</option>
                        <option value="reaction">{t('adaptCutReaction')}</option>
                      </select>
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('adaptShotFieldLeadOut')}</label>
                      <input
                        className="input"
                        value={s.cutToNext?.leadOut || ''}
                        onChange={(e) =>
                          updateShot(idx, {
                            cutToNext: {
                              kind: s.cutToNext?.kind || 'action',
                              leadOut: e.target.value,
                              nextFrame: s.cutToNext?.nextFrame || '',
                              match: s.cutToNext?.match || ''
                            }
                          })
                        }
                        placeholder={t('adaptShotFieldLeadOutPh')}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('adaptShotFieldMatch')}</label>
                      <input
                        className="input"
                        value={s.cutToNext?.match || ''}
                        onChange={(e) =>
                          updateShot(idx, {
                            cutToNext: {
                              kind: s.cutToNext?.kind || 'action',
                              leadOut: s.cutToNext?.leadOut || '',
                              nextFrame: s.cutToNext?.nextFrame || '',
                              match: e.target.value
                            }
                          })
                        }
                        placeholder={t('adaptShotFieldMatchPh')}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {step === 4 && (
            <div className="adapt-panel" data-testid="adapt-step-4">
              <div className="wb-section-head">
                <div>
                  <span className="wb-section-title">
                    <StudioIcon name="rocket" size={14} /> {t('adaptS4Heading')}
                  </span>
                  <div className="wb-section-sub">{t('adaptS4Sub')}</div>
                </div>
                <button type="button" className="btn btn-xs" onClick={() => setStep(3)}>
                  {t('adaptBtnBackStep3')}
                </button>
              </div>

              <div className="grid-2">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">{t('adaptS4FieldProjectName')}</label>
                  <input
                    className="input"
                    data-testid="adapt-project-name-input"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">{t('adaptS4FieldTargetMode')}</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className={`tab-chip ${targetBuildMode === 'canvas' ? 'active' : ''}`}
                      onClick={() => setTargetBuildMode('canvas')}
                    >
                      <StudioIcon name="graph" size={12} /> {t('adaptTargetCanvas')}
                    </button>
                    <button
                      type="button"
                      className={`tab-chip ${targetBuildMode === 'video' ? 'active' : ''}`}
                      onClick={() => setTargetBuildMode('video')}
                    >
                      <StudioIcon name="clapper" size={12} /> {t('adaptTargetVideo')}
                    </button>
                  </div>
                </div>
              </div>

              <div className="home-kpi-strip">
                <div className="home-kpi-card">
                  <div>
                    <div className="home-kpi-label">{t('adaptKpiTotalShots')}</div>
                    <div className="home-kpi-val">{t('adaptShotCountOption', { count: editableShots.length })}</div>
                  </div>
                </div>
                <div className="home-kpi-card">
                  <div>
                    <div className="home-kpi-label">{t('adaptKpiEstDuration')}</div>
                    <div className="home-kpi-val">{totalDurationSec}s</div>
                  </div>
                </div>
                <div className="home-kpi-card">
                  <div>
                    <div className="home-kpi-label">{t('adaptKpiAspectStyle')}</div>
                    <div className="home-kpi-val" style={{ fontSize: 13 }}>{draft?.aspectRatio || aspectRatio} · {draft?.resolution || '544p'}</div>
                  </div>
                </div>
                <div className="home-kpi-card">
                  <div>
                    <div className="home-kpi-label">{t('adaptKpiAssets')}</div>
                    <div className="home-kpi-val" style={{ fontSize: 13 }}>
                      {t('adaptKpiAssetsValue', {
                        chars: (draft?.characters || analysis?.characters || []).length,
                        scenes: (draft?.scenes || analysis?.scenes || []).length
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {editableShots.map((s) => (
                  <div
                    key={s.code}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '8px 12px',
                      borderRadius: 8,
                      background: 'var(--sheet)',
                      border: '1px solid var(--stroke)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span className="wb-pill accent">{s.code}</span>
                      <b style={{ fontSize: 12 }}>{s.title}</b>
                      <span className="wb-pill" title={s.mode}>
                        {s.mode === 'i2va'
                          ? t('uxsaModeI2va')
                          : s.mode === 'fl2va'
                            ? t('uxsaModeFl2va')
                            : s.mode === 'ref2va'
                              ? t('uxsaModeRef2va')
                              : s.mode === 't2va'
                                ? t('uxsaModeT2va')
                                : s.mode}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {s.dialogue ? `"${s.dialogue}"` : s.prompt}
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-faint)', whiteSpace: 'nowrap' }}>{s.durationSec}s</span>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn"
                  disabled={effectiveBusy}
                  onClick={() => void handleBuildProject('video')}
                >
                  {t('adaptBtnBuildVideo')}
                </button>
                <button
                  type="button"
                  className="btn uxsa-btn-strong"
                  data-testid="btn-adapt-build-project"
                  disabled={effectiveBusy}
                  onClick={() => void handleBuildProject()}
                >
                  <StudioIcon name="bolt" size={13} /> {t('adaptBtnBuildProject')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
