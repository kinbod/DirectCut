// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useMemo, useState } from 'react'
import {
  buildMediaUrl,
  isVideoPath,
  type StudioAsset,
  type StudioShot,
  type TelaHardwareStatus,
  type ViggleQuantMode
} from '../../studioTypes'
import { ASSET_DRAG_MIME } from '../../dragConstants'
import { useStudioI18n, type UILanguage } from '../../../i18nStudio'
import { StudioIcon, type StudioIconName } from '../../../components/Icons'
import { PromptTextarea } from '../../../components/PromptInput'

interface T2vaTemplateItem {
  id: string
  icon: StudioIconName
  labelKey: 'inspVisTplStreet' | 'inspVisTplOcean' | 'inspVisTplLoft'
  prompt: string
}

const T2VA_TEMPLATES: T2vaTemplateItem[] = [
  {
    id: 'street',
    icon: 'sun',
    labelKey: 'inspVisTplStreet',
    prompt:
      'Golden morning sunlight gliding down a warm stone cafe street, gentle breeze swaying tree leaves, smooth dolly forward camera movement, crisp outdoor ambient birdsong.'
  },
  {
    id: 'ocean',
    icon: 'waves',
    labelKey: 'inspVisTplOcean',
    prompt:
      'Sunlit coastal breeze gently lifting hair of a smiling young traveler looking toward the shimmering ocean horizon, natural 35mm film color, gentle ocean surf ambient sound.'
  },
  {
    id: 'loft',
    icon: 'clapper',
    labelKey: 'inspVisTplLoft',
    prompt:
      'Warm sunlit studio loft with soft window light, smooth lateral tracking shot past wooden desk and ceramic mug, clean room tone ambience.'
  }
]

export interface VisualTabProps {
  shot: StudioShot
  shots: StudioShot[]
  assets: StudioAsset[]
  hwStatus?: TelaHardwareStatus | null
  prompt: string
  warnings: string[]
  lang?: UILanguage
  onChangePrompt: (next: string) => void
  onCommitPrompt: () => void
  onPatchShot: (shotId: string, patch: Record<string, unknown>) => Promise<void>
  onBindRefs: (shotId: string, refs: Array<{ assetId: string; role: string; sizeMode: string; strength: number }>) => Promise<void>
  onClearRef: (shotId: string, role: 'first_frame' | 'last_frame' | 'motion' | 'ref_index', index?: number) => Promise<void>
  onPickAndBindImage?: (shotId: string, role: 'first_frame' | 'last_frame' | 'ref') => Promise<void>
  onPickMotionVideo?: (shotId: string) => Promise<void>
}

export const VisualTab: React.FC<VisualTabProps> = ({
  shot,
  shots,
  assets,
  hwStatus,
  prompt,
  warnings,
  lang,
  onChangePrompt,
  onCommitPrompt,
  onPatchShot,
  onBindRefs,
  onClearRef,
  onPickAndBindImage,
  onPickMotionVideo
}) => {
  const { t } = useStudioI18n(lang)
  const [addRefId, setAddRefId] = useState('')
  const [activeDropSlot, setActiveDropSlot] = useState<string | null>(null)

  const imageAssets = useMemo(
    () => assets.filter((a) => a.kind !== 'audio' && a.kind !== 'refmod' && !isVideoPath(a.filePath)),
    [assets]
  )
  const refCapableAssets = useMemo(
    () => assets.filter((a) => a.kind !== 'audio' && !isVideoPath(a.filePath)),
    [assets]
  )
  const videoAssets = useMemo(() => assets.filter((a) => isVideoPath(a.filePath)), [assets])
  const takeVideos = useMemo(() => {
    const out: Array<{ key: string; label: string; path: string }> = []
    for (const s of shots) {
      const tk = s.takes.find((x) => x.id === s.activeTakeId) || s.takes[s.takes.length - 1]
      if (tk?.outputPath && isVideoPath(tk.outputPath)) {
        out.push({
          key: `${s.id}:${tk.id}`,
          label: `${s.code} · ${s.title} (${tk.width}×${tk.height})`,
          path: tk.outputPath
        })
      }
    }
    return out
  }, [shots])

  const assetById = (id?: string) => (id ? assets.find((a) => a.id === id) : undefined)
  const assetName = (id?: string) => assetById(id)?.name || id || t('inspVisUnbound')

  const insertPromptToken = (tok: string) => {
    const sep = prompt.trim().length > 0 && !prompt.endsWith(' ') ? ' ' : ''
    const next = `${prompt}${sep}${tok} `
    onChangePrompt(next)
    void onPatchShot(shot.id, { prompt: next })
  }

  const addRefBinding = async (assetId: string) => {
    if (!assetId) return
    if (shot.refs.some((r) => r.assetId === assetId)) return
    const asset = assetById(assetId)
    const nextRefs = [
      ...shot.refs,
      {
        assetId,
        role: asset?.kind === 'refmod' ? 'refmod' : 'ref',
        sizeMode: 'match',
        strength: asset?.kind === 'refmod' ? 0.85 : 1.0
      }
    ]
    await onBindRefs(shot.id, nextRefs)
    setAddRefId('')
  }

  const readDraggedAssetId = (e: React.DragEvent): string => {
    const custom = e.dataTransfer.getData(ASSET_DRAG_MIME)
    if (custom) return custom.trim()
    const plain = e.dataTransfer.getData('text/plain')
    return plain ? plain.trim() : ''
  }

  const makeDropHandlers = (slotKey: string, onAssetDrop: (asset: StudioAsset) => Promise<void> | void) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
      if (activeDropSlot !== slotKey) setActiveDropSlot(slotKey)
    },
    onDragLeave: () => {
      if (activeDropSlot === slotKey) setActiveDropSlot(null)
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      setActiveDropSlot(null)
      const assetId = readDraggedAssetId(e)
      if (!assetId) return
      const found = assetById(assetId)
      if (found) {
        void onAssetDrop(found)
      }
    }
  })

  const firstFrameAsset = assetById(shot.firstFrameAssetId)
  const lastFrameAsset = assetById(shot.lastFrameAssetId)
  const resolvedMotionPath = shot.motionVideoPath || assetById(shot.motionVideoAssetId)?.filePath || ''
  const motionEngine = shot.motionEngine || 'omniref_motion'
  const motionStrength = shot.motionStrength ?? 0.9
  const motionEndPct = shot.motionEndPct ?? 0.65
  const motionAudioMode = shot.motionAudioMode || 'forced'

  return (
    <div className="inspector-tab-content" data-testid="inspector-panel-visual">
      {/* 1. Director prompt and positive static lint */}
      <div className="field">
        <label className="field-label">
          <span>{t('inspVisPromptLabel')}</span>
          <span style={{ color: 'var(--text-faint)' }}>{t('inspVisPromptChars', { count: prompt.length })}</span>
        </label>
        <PromptTextarea
          className="textarea"
          data-testid="inspector-prompt"
          value={prompt}
          onChange={onChangePrompt}
          onBlur={onCommitPrompt}
          placeholder={t('inspVisPromptPh')}
        />
        {warnings.length > 0 ? (
          <div className="lint-box" data-testid="prompt-lint-warn">
            {warnings.map((w, i) => (
              <div key={i}>• {w}</div>
            ))}
          </div>
        ) : (
          <div className="lint-ok" data-testid="prompt-lint-ok">
            {t('inspVisLintOk')}
          </div>
        )}
      </div>

      {/* 2. Mode-specific reference slots (drag-and-drop via ASSET_DRAG_MIME) */}
      {shot.mode === 't2va' && (
        <div className="edit-box" data-testid="t2va-controls">
          <div className="field-label" style={{ marginBottom: 4 }}>
            <span>{t('inspVisT2vaTemplatesTitle')}</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
            {T2VA_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                className="btn btn-xs"
                onClick={() => {
                  onChangePrompt(tpl.prompt)
                  void onPatchShot(shot.id, { prompt: tpl.prompt })
                }}
              >
                <StudioIcon name={tpl.icon} size={12} style={{ marginRight: 4 }} />
                {t(tpl.labelKey)}
              </button>
            ))}
          </div>
          <div
            data-testid="drop-slot-first-frame"
            className={`inspector-drop-slot ${activeDropSlot === 'first_frame' ? 'drop-active' : ''}`}
            {...makeDropHandlers('first_frame', async (asset) => {
              if (asset.kind === 'audio' || isVideoPath(asset.filePath)) return
              await onPatchShot(shot.id, {
                firstFrameAssetId: asset.id,
                mode: shot.lastFrameAssetId ? 'fl2va' : 'i2va'
              })
            })}
          >
            <span
              className="inspector-drop-hint"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <StudioIcon name="bulb" size={12} />
              {t('inspVisT2vaDropHint')}
            </span>
          </div>
        </div>
      )}

      {(shot.mode === 'i2va' || shot.mode === 'fl2va' || shot.mode === 'image' || shot.mode === 'upscale_only') && (
        <div className="edit-box" data-testid="i2va-controls">
          <div
            data-testid="drop-slot-first-frame"
            className={`inspector-drop-slot ${activeDropSlot === 'first_frame' ? 'drop-active' : ''}`}
            {...makeDropHandlers('first_frame', async (asset) => {
              if (asset.kind === 'audio' || isVideoPath(asset.filePath)) return
              await onPatchShot(shot.id, {
                firstFrameAssetId: asset.id,
                mode:
                  shot.mode === 'image' || shot.mode === 'upscale_only'
                    ? shot.mode
                    : shot.lastFrameAssetId
                      ? 'fl2va'
                      : 'i2va'
              })
            })}
          >
            <div className="field-label" style={{ marginBottom: 5 }}>
              <span title={shot.mode === 'fl2va' ? 'FL2VA' : 'I2VA'}>
                {t('inspVisFirstFrameLabel', {
                  mode: shot.mode === 'fl2va' ? t('uxcpVisModeFl2va') : t('uxcpVisModeI2va')
                })}
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                {shot.firstFrameAssetId && (
                  <button type="button" className="btn btn-xs" onClick={() => void onClearRef(shot.id, 'first_frame')}>
                    {t('inspVisClear')}
                  </button>
                )}
                {onPickAndBindImage && (
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() => void onPickAndBindImage(shot.id, 'first_frame')}
                  >
                    <StudioIcon name="folder" size={12} style={{ marginRight: 3 }} />
                    {t('inspVisPickFirstFrame')}
                  </button>
                )}
              </div>
            </div>

            {firstFrameAsset && (
              <div className="inspector-slot-preview">
                <img src={buildMediaUrl(firstFrameAsset.filePath)} alt={firstFrameAsset.name} />
                <div className="inspector-slot-meta">
                  <b>{firstFrameAsset.name}</b>
                  <span>
                    {firstFrameAsset.width}×{firstFrameAsset.height}
                  </span>
                </div>
              </div>
            )}

            <select
              className="select"
              data-testid="select-first-frame"
              value={shot.firstFrameAssetId || ''}
              onChange={(e) => void onPatchShot(shot.id, { firstFrameAssetId: e.target.value })}
            >
              <option value="">{t('inspVisSelectFirstFramePh')}</option>
              {imageAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.width}×{a.height})
                </option>
              ))}
            </select>
          </div>

          <div
            data-testid="drop-slot-last-frame"
            className={`inspector-drop-slot ${activeDropSlot === 'last_frame' ? 'drop-active' : ''}`}
            style={{ marginTop: 8 }}
            {...makeDropHandlers('last_frame', async (asset) => {
              if (asset.kind === 'audio' || isVideoPath(asset.filePath)) return
              await onPatchShot(shot.id, { lastFrameAssetId: asset.id, mode: 'fl2va' })
            })}
          >
            <div className="field-label" style={{ marginBottom: 4 }}>
              <span title="FL2VA">{t('uxcpVisLastFrameLabel')}</span>
              {shot.lastFrameAssetId && (
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => {
                    void onClearRef(shot.id, 'last_frame')
                    void onPatchShot(shot.id, { mode: 'i2va' })
                  }}
                >
                  {t('inspVisClearLastFrame')}
                </button>
              )}
            </div>

            {lastFrameAsset && (
              <div className="inspector-slot-preview">
                <img src={buildMediaUrl(lastFrameAsset.filePath)} alt={lastFrameAsset.name} />
                <div className="inspector-slot-meta">
                  <b>{lastFrameAsset.name}</b>
                  <span>
                    {lastFrameAsset.width}×{lastFrameAsset.height}
                  </span>
                </div>
              </div>
            )}

            <select
              className="select"
              data-testid="select-last-frame"
              value={shot.lastFrameAssetId || ''}
              onChange={(e) => {
                const v = e.target.value
                void onPatchShot(shot.id, { lastFrameAssetId: v, mode: v ? 'fl2va' : 'i2va' })
              }}
            >
              <option value="">{t('inspVisSelectLastFramePh')}</option>
              {imageAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.width}×{a.height})
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {shot.mode === 'ref2va' && (
        <div
          className={`edit-box inspector-drop-slot ${activeDropSlot === 'ref' ? 'drop-active' : ''}`}
          data-testid="ref2va-controls"
          {...makeDropHandlers('ref', async (asset) => {
            if (asset.kind === 'audio' || isVideoPath(asset.filePath)) return
            await addRefBinding(asset.id)
          })}
        >
          <div className="field-label" style={{ marginBottom: 6 }}>
            <span title={t('uxcpVisRefTip')}>{t('uxcpVisRefTitle')}</span>
            {onPickAndBindImage && (
              <button
                type="button"
                className="btn btn-xs"
                onClick={() => void onPickAndBindImage(shot.id, 'ref')}
              >
                <StudioIcon name="folder" size={12} style={{ marginRight: 3 }} />
                {t('inspVisImportRef')}
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
            <select
              className="select"
              data-testid="select-add-ref-asset"
              value={addRefId}
              onChange={(e) => void addRefBinding(e.target.value)}
            >
              <option value="">{t('uxcpVisAddRefPh')}</option>
              {refCapableAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  [{a.kind === 'refmod' ? t('uxcpRefModShort') : a.kind}] {a.name}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 6 }} data-testid="drop-slot-ref">
            {shot.refs.length === 0 ? (
              <div style={{ fontSize: 10, color: 'var(--text-faint)' }}>{t('inspVisRefEmpty')}</div>
            ) : (
              shot.refs.map((r, idx) => (
                <div
                  key={`${r.assetId}-${idx}`}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 11,
                    background: 'var(--panel)',
                    padding: '3px 6px',
                    borderRadius: 4
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-xs"
                    title={t('inspVisInsertTokenTip')}
                    onClick={() => insertPromptToken(`<Picture ${idx + 1}>`)}
                  >
                    &lt;Picture {idx + 1}&gt;
                  </button>
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {assetName(r.assetId)}
                  </span>
                  <button type="button" className="btn btn-xs" onClick={() => void onClearRef(shot.id, 'ref_index', idx)}>
                    {t('inspVisDeleteShort')}
                  </button>
                </div>
              ))
            )}
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, cursor: 'pointer' }}>
            <input
              type="checkbox"
              data-testid="toggle-ref-cache-dna"
              checked={Boolean(shot.refCacheDna)}
              onChange={(e) => void onPatchShot(shot.id, { refCacheDna: e.target.checked })}
            />
            <span>{t('inspVisRefCacheDna')}</span>
          </label>
        </div>
      )}

      {shot.mode === 'motion2va' && (
        <div className="edit-box" data-testid="motion2va-controls">
          <div
            data-testid="drop-slot-motion"
            className={`inspector-drop-slot ${activeDropSlot === 'motion' ? 'drop-active' : ''}`}
            {...makeDropHandlers('motion', async (asset) => {
              if (!isVideoPath(asset.filePath)) return
              await onPatchShot(shot.id, { motionVideoAssetId: asset.id, motionVideoPath: asset.filePath })
            })}
          >
            <div className="field-label" style={{ marginBottom: 6 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <StudioIcon name="motion" size={12} />
                {t('inspVisMotionVideoTitle')}
              </span>
              {onPickMotionVideo && (
                <button
                  type="button"
                  className="btn btn-xs"
                  data-testid="btn-pick-motion-video"
                  onClick={() => void onPickMotionVideo(shot.id)}
                >
                  <StudioIcon name="folder" size={12} style={{ marginRight: 3 }} />
                  {t('inspVisPickLocalVideo')}
                </button>
              )}
            </div>

            {resolvedMotionPath && (
              <div className="edit-source-row" style={{ marginBottom: 6 }}>
                <video
                  className="edit-source-thumb"
                  src={buildMediaUrl(resolvedMotionPath)}
                  muted
                  loop
                  playsInline
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {resolvedMotionPath.split(/[\\/]/).pop()}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 2 }} title={motionEngine === 'controlnet_canny' ? 'ControlNet Canny' : 'OmniRef 0.25MP'}>
                    {motionEngine === 'controlnet_canny'
                      ? t('inspVisMotionDescControlnet')
                      : t('uxcpVisMotionDescOmniref')}
                  </div>
                </div>
                <button type="button" className="btn btn-xs" onClick={() => void onClearRef(shot.id, 'motion')}>
                  {t('inspVisClear')}
                </button>
              </div>
            )}

            <select
              className="select"
              data-testid="select-motion-source"
              value={shot.motionVideoAssetId || shot.motionVideoPath || ''}
              onChange={(e) => {
                const v = e.target.value
                if (!v) return
                const va = videoAssets.find((x) => x.id === v)
                if (va) {
                  void onPatchShot(shot.id, { motionVideoAssetId: va.id, motionVideoPath: va.filePath })
                } else {
                  void onPatchShot(shot.id, { motionVideoAssetId: '', motionVideoPath: v })
                }
              }}
            >
              <option value="">{t('inspVisSelectMotionPh')}</option>
              {videoAssets.map((v) => (
                <option key={v.id} value={v.id}>
                  {t('inspVisAssetTag')} {v.name} ({v.width}×{v.height})
                </option>
              ))}
              {takeVideos.map((tv) => (
                <option key={tv.key} value={tv.path}>
                  {t('inspVisTakeTag')} {tv.label}
                </option>
              ))}
            </select>
          </div>

          <div
            data-testid="drop-slot-motion-ref"
            className={`inspector-drop-slot ${activeDropSlot === 'motion_ref' ? 'drop-active' : ''}`}
            style={{ marginTop: 8 }}
            {...makeDropHandlers('motion_ref', async (asset) => {
              if (asset.kind === 'audio' || isVideoPath(asset.filePath)) return
              await onBindRefs(shot.id, [{ assetId: asset.id, role: 'ref', sizeMode: 'match', strength: 1.0 }])
            })}
          >
            <label className="field-label">
              <span>{t('inspVisMotionCharRefLabel')}</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="btn btn-xs" onClick={() => insertPromptToken('<Picture 1>')}>
                  +&lt;Picture 1&gt;
                </button>
                <button type="button" className="btn btn-xs" onClick={() => insertPromptToken('<Video 1>')}>
                  +&lt;Video 1&gt;
                </button>
              </div>
            </label>
            <select
              className="select"
              data-testid="select-motion-char-ref"
              value={shot.refs[0]?.assetId || shot.firstFrameAssetId || ''}
              onChange={(e) => {
                const id = e.target.value
                if (!id) {
                  void onBindRefs(shot.id, [])
                } else {
                  void onBindRefs(shot.id, [{ assetId: id, role: 'ref', sizeMode: 'match', strength: 1.0 }])
                }
              }}
            >
              <option value="">{t('inspVisMotionCharRefPh')}</option>
              {refCapableAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.width}×{a.height})
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ marginTop: 8, marginBottom: 6 }}>
            <label className="field-label">
              <span>{t('inspVisMotionEngineLabel')}</span>
              <span
                style={{
                  fontSize: 11,
                  color:
                    motionEngine === 'controlnet_canny'
                      ? hwStatus?.videoCapabilities?.motion2vaControlnet
                        ? 'var(--green)'
                        : 'var(--amber)'
                      : 'var(--green)'
                }}
                title={motionEngine === 'controlnet_canny' ? 'ControlNet Canny' : 'OmniRef'}
              >
                {motionEngine === 'controlnet_canny'
                  ? hwStatus?.videoCapabilities?.motion2vaControlnet
                    ? t('inspVisControlnetReady')
                    : t('inspVisControlnetMissing')
                  : t('uxcpVisOmnirefReady')}
              </span>
            </label>
            <select
              className="select"
              data-testid="select-motion-engine"
              value={motionEngine}
              onChange={(e) => void onPatchShot(shot.id, { motionEngine: e.target.value })}
              title="OmniRef / ControlNet Canny"
            >
              <option value="omniref_motion">{t('uxcpVisOptMotionOmniref')}</option>
              <option value="controlnet_canny">{t('inspVisOptMotionControlnet')}</option>
            </select>
          </div>

          {motionEngine === 'omniref_motion' ? (
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="field-label">{t('inspVisMotionAudioLabel')}</label>
              <select
                className="select"
                data-testid="select-motion-audio"
                value={motionAudioMode}
                onChange={(e) => void onPatchShot(shot.id, { motionAudioMode: e.target.value })}
              >
                <option value="forced">{t('inspVisMotionAudioForced')}</option>
                <option value="generate">{t('inspVisMotionAudioGenerate')}</option>
                <option value="none">{t('inspVisMotionAudioNone')}</option>
              </select>
            </div>
          ) : (
            <div className="grid-2">
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="field-label">
                  {t('inspVisControlStrength', { val: motionStrength.toFixed(2) })}
                </label>
                <input
                  type="range"
                  data-testid="input-motion-strength"
                  min={0.3}
                  max={1.3}
                  step={0.05}
                  value={motionStrength}
                  onChange={(e) => void onPatchShot(shot.id, { motionStrength: Number(e.target.value) })}
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="field-label">{t('inspVisControlEndPct', { val: motionEndPct.toFixed(2) })}</label>
                <input
                  type="range"
                  data-testid="input-motion-end-pct"
                  min={0.3}
                  max={1.0}
                  step={0.05}
                  value={motionEndPct}
                  onChange={(e) => void onPatchShot(shot.id, { motionEndPct: Number(e.target.value) })}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {(shot.mode === 'viggle_swap' || shot.mode === 'viggle_edit') && (
        <div className="edit-box" data-testid="viggle-controls">
          <div className="field-label" style={{ marginBottom: 6 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <StudioIcon name={shot.mode === 'viggle_swap' ? 'mask' : 'spark'} size={12} />
              {shot.mode === 'viggle_swap' ? t('inspVisViggleSwapTitle') : t('inspVisViggleEditTitle')}
            </span>
            <span
              style={{
                fontSize: 10,
                color: (
                  shot.mode === 'viggle_swap'
                    ? hwStatus?.videoCapabilities?.viggleSwap
                    : hwStatus?.videoCapabilities?.viggleEdit
                )
                  ? 'var(--green)'
                  : 'var(--amber)'
              }}
            >
              {(
                shot.mode === 'viggle_swap'
                  ? hwStatus?.videoCapabilities?.viggleSwap
                  : hwStatus?.videoCapabilities?.viggleEdit
              )
                ? t('inspVisViggleReady')
                : t('inspVisViggleMissing')}
            </span>
          </div>

          <div
            data-testid="drop-slot-viggle-source"
            className={`inspector-drop-slot ${activeDropSlot === 'viggle_src' ? 'drop-active' : ''}`}
            {...makeDropHandlers('viggle_src', async (asset) => {
              if (!isVideoPath(asset.filePath)) return
              await onPatchShot(shot.id, { motionVideoAssetId: asset.id, motionVideoPath: asset.filePath })
            })}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
              <span style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>{t('inspVisViggleSourceLabel')}</span>
              {onPickMotionVideo && (
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => void onPickMotionVideo(shot.id)}
                >
                  <StudioIcon name="folder" size={12} style={{ marginRight: 3 }} />
                  {t('inspVisSelectLocalVideo')}
                </button>
              )}
            </div>

            {resolvedMotionPath && (
              <div className="edit-source-row" style={{ marginBottom: 6 }}>
                <video
                  className="edit-source-thumb"
                  src={buildMediaUrl(resolvedMotionPath)}
                  muted
                  loop
                  playsInline
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {resolvedMotionPath.split(/[\\/]/).pop()}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-faint)' }}>{t('inspVisSourceAnchored')}</div>
                </div>
                <button type="button" className="btn btn-xs" onClick={() => void onClearRef(shot.id, 'motion')}>
                  {t('inspVisClear')}
                </button>
              </div>
            )}

            <select
              className="select"
              data-testid="select-viggle-source-video"
              value={shot.motionVideoAssetId || shot.motionVideoPath || ''}
              onChange={(e) => {
                const v = e.target.value
                if (!v) return
                const va = videoAssets.find((x) => x.id === v)
                if (va) {
                  void onPatchShot(shot.id, { motionVideoAssetId: va.id, motionVideoPath: va.filePath })
                } else {
                  void onPatchShot(shot.id, { motionVideoAssetId: '', motionVideoPath: v })
                }
              }}
            >
              <option value="">{t('inspVisSelectViggleSourcePh')}</option>
              {videoAssets.map((v) => (
                <option key={v.id} value={v.id}>
                  {t('inspVisAssetTag')} {v.name} ({v.width}×{v.height})
                </option>
              ))}
              {takeVideos.map((tv) => (
                <option key={tv.key} value={tv.path}>
                  {t('inspVisTakeTag')} {tv.label}
                </option>
              ))}
            </select>
          </div>

          <div
            data-testid="drop-slot-viggle-char"
            className={`inspector-drop-slot ${activeDropSlot === 'viggle_char' ? 'drop-active' : ''}`}
            style={{ marginTop: 8, marginBottom: 6 }}
            {...makeDropHandlers('viggle_char', async (asset) => {
              if (asset.kind === 'audio' || isVideoPath(asset.filePath)) return
              await onBindRefs(shot.id, [{ assetId: asset.id, role: 'ref', sizeMode: 'match', strength: 1.0 }])
            })}
          >
            <label className="field-label">
              <span>{shot.mode === 'viggle_swap' ? t('inspVisViggleTargetChar') : t('inspVisViggleEditRef')}</span>
            </label>
            <select
              className="select"
              data-testid="select-viggle-char-ref"
              value={shot.refs[0]?.assetId || shot.firstFrameAssetId || ''}
              onChange={(e) => {
                const id = e.target.value
                if (!id) {
                  void onBindRefs(shot.id, [])
                } else {
                  void onBindRefs(shot.id, [{ assetId: id, role: 'ref', sizeMode: 'match', strength: 1.0 }])
                }
              }}
            >
              <option value="">{t('inspVisSelectViggleCharPh')}</option>
              {refCapableAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.width}×{a.height})
                </option>
              ))}
            </select>
          </div>

          <div className="grid-2" style={{ marginBottom: 6 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="field-label">{t('inspVisViggleQuantLabel')}</label>
              <select
                className="select"
                data-testid="select-viggle-quant"
                value={shot.viggleQuant || 'nvfp4'}
                onChange={(e) => void onPatchShot(shot.id, { viggleQuant: e.target.value as ViggleQuantMode })}
              >
                <option value="auto">{t('engViggleQuantAuto')}</option>
                <option value="nvfp4">{t('inspVisViggleQuantNvfp4')}</option>
                <option value="nvfp4a8">{t('inspVisViggleQuantNvfp4a8')}</option>
                <option value="int8">{t('engViggleQuantInt8')}</option>
                <option value="int4">{t('engViggleQuantInt4')}</option>
                <option value="w4a8">{t('engViggleQuantW4a8')}</option>
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="field-label">{t('inspVisVigglePinsLabel')}</label>
              <input
                className="input"
                data-testid="input-viggle-pins"
                value={shot.vigglePins ?? '12'}
                placeholder={t('inspVisVigglePinsPh')}
                onChange={(e) => void onPatchShot(shot.id, { vigglePins: e.target.value })}
              />
            </div>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label className="field-label">
              <span>{t('inspVisViggleMpLabel')}</span>
              <span>{(shot.viggleMegapixels ?? 0.38).toFixed(2)} MP</span>
            </label>
            <input
              type="range"
              data-testid="input-viggle-megapixels"
              min={0.25}
              max={0.75}
              step={0.01}
              value={shot.viggleMegapixels ?? 0.38}
              onChange={(e) => void onPatchShot(shot.id, { viggleMegapixels: Number(e.target.value) })}
            />
          </div>
        </div>
      )}

      {/* 3. Audio and Spark quick toggles */}
      <div className="inspector-inline-toggles">
        <label>
          <input
            type="checkbox"
            checked={shot.generateAudio}
            onChange={(e) => void onPatchShot(shot.id, { generateAudio: e.target.checked })}
          />
          <span>{t('inspVisToggleAudio')}</span>
        </label>
        <label>
          <input
            type="checkbox"
            checked={shot.spark}
            onChange={(e) => void onPatchShot(shot.id, { spark: e.target.checked })}
          />
          <span>{t('inspVisToggleSpark')}</span>
        </label>
      </div>
    </div>
  )
}
