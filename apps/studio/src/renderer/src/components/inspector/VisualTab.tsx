// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useMemo, useState } from 'react'
import {
  buildMediaUrl,
  isVideoPath,
  type StudioAsset,
  type StudioShot,
  type TelaHardwareStatus,
  type ViggleQuantMode
} from '@shared/studioTypes'
import { ASSET_DRAG_MIME } from '../../shell/stages'

const T2VA_TEMPLATES = [
  { label: '☀ 日光街景', prompt: 'Golden morning sunlight gliding down a warm stone cafe street, gentle breeze swaying tree leaves, smooth dolly forward camera movement, crisp outdoor ambient birdsong.' },
  { label: '🌊 海风特写', prompt: 'Sunlit coastal breeze gently lifting hair of a smiling young traveler looking toward the shimmering ocean horizon, natural 35mm film color, gentle ocean surf ambient sound.' },
  { label: '🎬 室内交谈', prompt: 'Warm sunlit studio loft with soft window light, smooth lateral tracking shot past wooden desk and ceramic mug, clean room tone ambience.' }
]

export interface VisualTabProps {
  shot: StudioShot
  shots: StudioShot[]
  assets: StudioAsset[]
  hwStatus?: TelaHardwareStatus | null
  prompt: string
  warnings: string[]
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
  onChangePrompt,
  onCommitPrompt,
  onPatchShot,
  onBindRefs,
  onClearRef,
  onPickAndBindImage,
  onPickMotionVideo
}) => {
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
  const videoAssets = useMemo(
    () => assets.filter((a) => isVideoPath(a.filePath)),
    [assets]
  )
  const takeVideos = useMemo(() => {
    const out: Array<{ key: string; label: string; path: string }> = []
    for (const s of shots) {
      const t = s.takes.find((x) => x.id === s.activeTakeId) || s.takes[s.takes.length - 1]
      if (t?.outputPath && isVideoPath(t.outputPath)) {
        out.push({ key: `${s.id}:${t.id}`, label: `${s.code} · ${s.title} (${t.width}×${t.height})`, path: t.outputPath })
      }
    }
    return out
  }, [shots])

  const assetById = (id?: string) => (id ? assets.find((a) => a.id === id) : undefined)
  const assetName = (id?: string) => assetById(id)?.name || id || '未绑定'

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
      {/* 1. 导演提示词与正向静态门禁 */}
      <div className="field">
        <label className="field-label">
          <span>导演提示词 (H3 CFG=1.0 正向语法)</span>
          <span style={{ color: 'var(--text-2)' }}>{prompt.length} chars</span>
        </label>
        <textarea
          className="textarea"
          data-testid="inspector-prompt"
          value={prompt}
          onChange={(e) => onChangePrompt(e.target.value)}
          onBlur={onCommitPrompt}
          placeholder="描述主体、动作、光影与现场声学氛围（禁写 no music 等否定词）..."
        />
        {warnings.length > 0 ? (
          <div className="lint-box" data-testid="prompt-lint-warn">
            {warnings.map((w, i) => <div key={i}>• {w}</div>)}
          </div>
        ) : (
          <div className="lint-ok" data-testid="prompt-lint-ok">✓ 通过 H3 正向词静态门禁</div>
        )}
      </div>

      {/* 2. 模态专属插槽区（支持从 AssetBrowser 拖入 MIME） */}
      {shot.mode === 't2va' && (
        <div className="edit-box" data-testid="t2va-controls">
          <div className="field-label" style={{ marginBottom: 4 }}>
            <span>文生视频模板（零参考图纯描述驱动）</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
            {T2VA_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                className="btn btn-xs"
                onClick={() => {
                  onChangePrompt(tpl.prompt)
                  void onPatchShot(shot.id, { prompt: tpl.prompt })
                }}
              >
                {tpl.label}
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
            <span className="inspector-drop-hint">💡 将图片资产拖到此处，可一键转入图生首帧驱动 (I2VA)</span>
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
                mode: shot.mode === 'image' || shot.mode === 'upscale_only'
                  ? shot.mode
                  : shot.lastFrameAssetId ? 'fl2va' : 'i2va'
              })
            })}
          >
            <div className="field-label" style={{ marginBottom: 5 }}>
              <span>首帧锚定 ({shot.mode === 'fl2va' ? 'FL2VA 首尾双锚' : 'I2VA 单首帧'})</span>
              <div style={{ display: 'flex', gap: 4 }}>
                {shot.firstFrameAssetId && (
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() => void onClearRef(shot.id, 'first_frame')}
                  >
                    清除
                  </button>
                )}
                {onPickAndBindImage && (
                  <button
                    type="button"
                    className="btn btn-xs btn-accent"
                    onClick={() => void onPickAndBindImage(shot.id, 'first_frame')}
                  >
                    📂 本地首帧
                  </button>
                )}
              </div>
            </div>

            {firstFrameAsset && (
              <div className="inspector-slot-preview">
                <img src={buildMediaUrl(firstFrameAsset.filePath)} alt={firstFrameAsset.name} />
                <div className="inspector-slot-meta">
                  <b>{firstFrameAsset.name}</b>
                  <span>{firstFrameAsset.width}×{firstFrameAsset.height}</span>
                </div>
              </div>
            )}

            <select
              className="select"
              data-testid="select-first-frame"
              value={shot.firstFrameAssetId || ''}
              onChange={(e) => void onPatchShot(shot.id, { firstFrameAssetId: e.target.value })}
            >
              <option value="">-- 选择或拖入首帧图片 --</option>
              {imageAssets.map((a) => (
                <option key={a.id} value={a.id}>{a.name} ({a.width}×{a.height})</option>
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
              <span>可选尾帧（拖入或绑定后自动切 FL2VA）</span>
              {shot.lastFrameAssetId && (
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => {
                    void onClearRef(shot.id, 'last_frame')
                    void onPatchShot(shot.id, { mode: 'i2va' })
                  }}
                >
                  清除尾帧
                </button>
              )}
            </div>

            {lastFrameAsset && (
              <div className="inspector-slot-preview">
                <img src={buildMediaUrl(lastFrameAsset.filePath)} alt={lastFrameAsset.name} />
                <div className="inspector-slot-meta">
                  <b>{lastFrameAsset.name}</b>
                  <span>{lastFrameAsset.width}×{lastFrameAsset.height}</span>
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
              <option value="">-- 无尾帧 (I2VA 模式) --</option>
              {imageAssets.map((a) => (
                <option key={a.id} value={a.id}>{a.name} ({a.width}×{a.height})</option>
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
            <span>多参考图与 RefMod (`&lt;Picture N&gt;`)</span>
            {onPickAndBindImage && (
              <button
                type="button"
                className="btn btn-xs btn-accent"
                onClick={() => void onPickAndBindImage(shot.id, 'ref')}
              >
                📂 导入参考图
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
              <option value="">+ 选择或拖入角色/道具/场景/RefMod...</option>
              {refCapableAssets.map((a) => (
                <option key={a.id} value={a.id}>
                  [{a.kind === 'refmod' ? 'RefMod' : a.kind}] {a.name}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 6 }} data-testid="drop-slot-ref">
            {shot.refs.length === 0 ? (
              <div style={{ fontSize: 10, color: 'var(--text-2)' }}>暂未添加参考图，请拖入资产或从上方下拉添加</div>
            ) : (
              shot.refs.map((r, idx) => (
                <div key={`${r.assetId}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, fontSize: 11, background: 'var(--bg-1)', padding: '3px 6px', borderRadius: 4 }}>
                  <button
                    type="button"
                    className="btn btn-xs"
                    title="点击将标签插入提示词"
                    onClick={() => insertPromptToken(`<Picture ${idx + 1}>`)}
                  >
                    &lt;Picture {idx + 1}&gt;
                  </button>
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {assetName(r.assetId)}
                  </span>
                  <button type="button" className="btn btn-xs" onClick={() => void onClearRef(shot.id, 'ref_index', idx)}>删</button>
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
            <span>启用 `--ref-cache dna` 参考编码缓存提速</span>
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
              <span>🕺 参考动作视频 (`&lt;Video 1&gt;`)</span>
              {onPickMotionVideo && (
                <button
                  type="button"
                  className="btn btn-xs btn-accent"
                  data-testid="btn-pick-motion-video"
                  onClick={() => void onPickMotionVideo(shot.id)}
                >
                  📂 本地视频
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
                  <div style={{ fontSize: 11, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {resolvedMotionPath.split(/[\\/]/).pop()}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-2)', marginTop: 2 }}>
                    {motionEngine === 'controlnet_canny' ? '自动提取 Canny 边缘控制' : '0.25MP 视频动作特征驱动'}
                  </div>
                </div>
                <button type="button" className="btn btn-xs" onClick={() => void onClearRef(shot.id, 'motion')}>清除</button>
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
              <option value="">-- 选择或拖入视频资产 / 镜头 Take --</option>
              {videoAssets.map((v) => (
                <option key={v.id} value={v.id}>[资产] {v.name} ({v.width}×{v.height})</option>
              ))}
              {takeVideos.map((tv) => (
                <option key={tv.key} value={tv.path}>[Take] {tv.label}</option>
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
              <span>主体/角色参考图 (`&lt;Picture 1&gt;`)</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="btn btn-xs" onClick={() => insertPromptToken('<Picture 1>')}>+&lt;Picture 1&gt;</button>
                <button type="button" className="btn btn-xs" onClick={() => insertPromptToken('<Video 1>')}>+&lt;Video 1&gt;</button>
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
              <option value="">-- 可选：拖入或选择主角/场景图 --</option>
              {refCapableAssets.map((a) => (
                <option key={a.id} value={a.id}>{a.name} ({a.width}×{a.height})</option>
              ))}
            </select>
          </div>

          <div className="field" style={{ marginTop: 8, marginBottom: 6 }}>
            <label className="field-label">
              <span>动作驱动引擎</span>
              <span style={{ fontSize: 10, color: motionEngine === 'controlnet_canny' ? (hwStatus?.videoCapabilities?.motion2vaControlnet ? 'var(--green)' : 'var(--amber)') : 'var(--green)' }}>
                {motionEngine === 'controlnet_canny'
                  ? (hwStatus?.videoCapabilities?.motion2vaControlnet ? '● ControlNet 就绪' : '● 未检出 Union 权重')
                  : '● OmniRef 就绪'}
              </span>
            </label>
            <select
              className="select"
              data-testid="select-motion-engine"
              value={motionEngine}
              onChange={(e) => void onPatchShot(shot.id, { motionEngine: e.target.value })}
            >
              <option value="omniref_motion">OmniRef 视频动作驱动 (0.25mp · 推荐)</option>
              <option value="controlnet_canny">Fun ControlNet Union (自动提取 Canny 轮廓)</option>
            </select>
          </div>

          {motionEngine === 'omniref_motion' ? (
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="field-label">参考动作音轨路由</label>
              <select
                className="select"
                data-testid="select-motion-audio"
                value={motionAudioMode}
                onChange={(e) => void onPatchShot(shot.id, { motionAudioMode: e.target.value })}
              >
                <option value="forced">跟随参考动作视频节奏/原声 (forced)</option>
                <option value="generate">由提示词全新生成现场声 (generate)</option>
                <option value="none">静音输出 (none)</option>
              </select>
            </div>
          ) : (
            <div className="grid-2">
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="field-label">控制强度 ({motionStrength.toFixed(2)})</label>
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
                <label className="field-label">截止步占比 ({motionEndPct.toFixed(2)})</label>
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
            <span>{shot.mode === 'viggle_swap' ? '🎭 Viggle-Remake NVFP4 角色替换' : '✨ Viggle-Remake NVFP4 视频编辑'}</span>
            <span style={{ fontSize: 10, color: (shot.mode === 'viggle_swap' ? hwStatus?.videoCapabilities?.viggleSwap : hwStatus?.videoCapabilities?.viggleEdit) ? 'var(--green)' : 'var(--amber)' }}>
              {(shot.mode === 'viggle_swap' ? hwStatus?.videoCapabilities?.viggleSwap : hwStatus?.videoCapabilities?.viggleEdit)
                ? '● NVFP4 权重就绪'
                : '● 待放置权重'}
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
              <span style={{ fontSize: 10.5, color: 'var(--text-1)' }}>源参考视频</span>
              {onPickMotionVideo && (
                <button
                  type="button"
                  className="btn btn-xs btn-accent"
                  onClick={() => void onPickMotionVideo(shot.id)}
                >
                  📂 选择本地视频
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
                  <div style={{ fontSize: 11, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {resolvedMotionPath.split(/[\\/]/).pop()}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-2)' }}>源视频已锚定</div>
                </div>
                <button type="button" className="btn btn-xs" onClick={() => void onClearRef(shot.id, 'motion')}>清除</button>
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
              <option value="">-- 选择或拖入资产库源视频 / Take --</option>
              {videoAssets.map((v) => (
                <option key={v.id} value={v.id}>[资产] {v.name} ({v.width}×{v.height})</option>
              ))}
              {takeVideos.map((tv) => (
                <option key={tv.key} value={tv.path}>[Take] {tv.label}</option>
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
              <span>{shot.mode === 'viggle_swap' ? '目标替换角色参考图' : '编辑/风格参考图（可选）'}</span>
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
              <option value="">-- 选择或拖入角色卡或场景图 --</option>
              {refCapableAssets.map((a) => (
                <option key={a.id} value={a.id}>{a.name} ({a.width}×{a.height})</option>
              ))}
            </select>
          </div>

          <div className="grid-2" style={{ marginBottom: 6 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="field-label">DiT 量化精度</label>
              <select
                className="select"
                data-testid="select-viggle-quant"
                value={shot.viggleQuant || 'nvfp4'}
                onChange={(e) => void onPatchShot(shot.id, { viggleQuant: e.target.value as ViggleQuantMode })}
              >
                <option value="nvfp4">nvfp4 (Blackwell 极速)</option>
                <option value="nvfp4a8">nvfp4a8 (高精混量化)</option>
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="field-label">关键帧锚点 (--pins)</label>
              <input
                className="input"
                data-testid="input-viggle-pins"
                value={shot.vigglePins ?? '12'}
                placeholder="如 12 或 0,12"
                onChange={(e) => void onPatchShot(shot.id, { vigglePins: e.target.value })}
              />
            </div>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label className="field-label">
              <span>采样像素预算 (--megapixels)</span>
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

      {/* 3. 高频音频与 Spark 开关 */}
      <div className="inspector-inline-toggles">
        <label>
          <input
            type="checkbox"
            checked={shot.generateAudio}
            onChange={(e) => void onPatchShot(shot.id, { generateAudio: e.target.checked })}
          />
          <span>原生现场声</span>
        </label>
        <label>
          <input
            type="checkbox"
            checked={shot.spark}
            onChange={(e) => void onPatchShot(shot.id, { spark: e.target.checked })}
          />
          <span>Spark 细节增强</span>
        </label>
      </div>
    </div>
  )
}
