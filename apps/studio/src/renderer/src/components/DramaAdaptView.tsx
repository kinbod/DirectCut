// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import {
  VIDEO_ASPECT_RATIOS,
  type AdaptAnalysisResult,
  type AdaptDraftScript,
  type AdaptDraftShot,
  type AdaptSampleInfo,
  type ShotMode,
  type VideoAspectRatio
} from '@shared/studioTypes'
import '../styles/studio-workbenches-a.css'

export interface DramaAdaptViewProps {
  busy: boolean
  onRefreshState: () => Promise<void>
  onProjectBuilt: (targetMode: 'canvas' | 'video') => void
  onNotify: (msg: string, err?: boolean) => void
}

const STYLE_PRESETS = [
  '现代都市爽剧 · 阳光高亮',
  '悬疑反转 · 冷暖强反差',
  '古风言情 · 清透晨光',
  '科幻微电影 · 精密冷调',
  '国风漫剧 · 锐利墨线'
]

const FALLBACK_SAMPLES: AdaptSampleInfo[] = [
  {
    id: 'sample_rooftop_contract',
    title: '天台密约反转',
    genre: '都市悬疑',
    aspectRatio: '9:16',
    style: '悬疑反转 · 冷暖强反差',
    durationHint: '15s / 4镜',
    logline: '暴雨前夕的天台交接，旧搭档亮出加密U盘揭穿幕后真相。',
    storyText: '林汐在天台等待失联三年的搭档周墨，周墨现身却将一份标注绝密的蓝色档案袋推到她面前：“当年那场事故，真正签字的人就在楼下宴会厅。”',
    tags: ['9:16', '3秒钩子', '反转']
  },
  {
    id: 'sample_courtyard_edict',
    title: '朱廊密信重逢',
    genre: '古装言情',
    aspectRatio: '9:16',
    style: '古风言情 · 清透晨光',
    durationHint: '16s / 4镜',
    logline: '晨露朱廊下，昔日世家女将半枚玉佩递回，反客为主掌控局面。',
    storyText: '清晨竹影洒在朱漆长廊，沈清晏拦住正欲离府的顾长风，拿出半枚缺角白玉：“三年前你借我沈家商路北上，今日这笔旧账，该连本带利清算了。”',
    tags: ['古装', '正反打', '爽点']
  },
  {
    id: 'sample_cafe_inheritance',
    title: '咖啡馆百亿继承牌',
    genre: '都市逆袭',
    aspectRatio: '9:16',
    style: '现代都市爽剧 · 阳光高亮',
    durationHint: '15s / 4镜',
    logline: '被当众退婚的实习设计师，在阳光咖啡馆亮出总部并购授权书。',
    storyText: '上午十点的阳光玻璃咖啡馆，前男友将辞退信甩在桌上嘲讽她一辈子只能端盘子。苏念微笑着放下咖啡杯，接通法务电话：“通知收购组，现在起这家公司归我管。”',
    tags: ['逆袭', '阳光实拍', '强台词']
  },
  {
    id: 'sample_orbital_signal',
    title: '轨道站三分钟抉择',
    genre: '科幻悬疑',
    aspectRatio: '16:9',
    style: '科幻微电影 · 精密冷调',
    durationHint: '18s / 4镜',
    logline: '近地观测舱捕获倒计时脉冲，领航员违抗指令开启隐藏舱门。',
    storyText: '近地轨道观测舱主控台突然亮起琥珀色脉冲告警，副官要求立刻切断下行链路，但女舰长陈星从舷窗外看到了正在缓缓苏醒的休眠舱编号。',
    tags: ['16:9', '科幻', '高张力']
  }
]

const SHOT_SCALE_PRESETS = ['大远景', '全景', '中景', '中近景', '近景特写', '过肩正反打']

export const DramaAdaptView: React.FC<DramaAdaptViewProps> = ({
  busy,
  onRefreshState,
  onProjectBuilt,
  onNotify
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [localBusy, setLocalBusy] = useState(false)

  // Step 1 state
  const [samples, setSamples] = useState<AdaptSampleInfo[]>(FALLBACK_SAMPLES)
  const [selectedSampleId, setSelectedSampleId] = useState('')
  const [title, setTitle] = useState(FALLBACK_SAMPLES[0].title)
  const [storyText, setStoryText] = useState(FALLBACK_SAMPLES[0].storyText)
  const [referenceVideoPath, setReferenceVideoPath] = useState('')
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('9:16')
  const [style, setStyle] = useState(STYLE_PRESETS[0])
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

  useEffect(() => {
    let active = true
    void window.directStudio
      .callTool<{ samples?: AdaptSampleInfo[] }>('adapt_short_drama', { action: 'list_samples' })
      .then((res) => {
        if (!active) return
        if (res?.ok && Array.isArray(res.data?.samples) && res.data.samples.length > 0) {
          setSamples(res.data.samples)
          const first = res.data.samples[0]
          setSelectedSampleId((prev) => prev || first.id)
          setTitle((prev) => (prev === FALLBACK_SAMPLES[0].title ? first.title : prev))
          setStoryText((prev) => (prev === FALLBACK_SAMPLES[0].storyText ? first.storyText : prev))
          setAspectRatio((prev) => (prev === FALLBACK_SAMPLES[0].aspectRatio ? first.aspectRatio || '9:16' : prev))
          setStyle((prev) => (prev === STYLE_PRESETS[0] ? first.style || STYLE_PRESETS[0] : prev))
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
    setStyle(sample.style || STYLE_PRESETS[0])
  }

  const handlePickReferenceVideo = async () => {
    const p = await window.directStudio.pickFile({
      title: '选择本地参考拉片视频 (MP4 / MOV / MKV)',
      filters: [{ name: 'Videos', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi'] }]
    })
    if (p) setReferenceVideoPath(p)
  }

  const handleAnalyze = async () => {
    if (!storyText.trim() && !referenceVideoPath.trim()) {
      onNotify('请先输入剧情/小说文本或选择本地参考视频', true)
      return
    }
    setLocalBusy(true)
    try {
      const res = await window.directStudio.callTool<AdaptAnalysisResult>('adapt_short_drama', {
        action: 'analyze',
        ...(selectedSampleId ? { sampleId: selectedSampleId } : {}),
        storyText: storyText.trim(),
        ...(referenceVideoPath.trim() ? { referenceVideoPath: referenceVideoPath.trim() } : {}),
        title: title.trim() || '短剧改编工程',
        aspectRatio,
        style
      })
      if (!res.ok || !res.data) {
        onNotify(res.error || '因果链拆解失败', true)
        return
      }
      setAnalysis(res.data)
      if (res.data.directions && res.data.directions.length > 0) {
        setDirectionId(res.data.directions[0].id)
      }
      setStep(2)
      onNotify(`已完成因果链拆解：提取 ${res.data.causalChain?.length || 0} 个核心节拍与 ${res.data.characters?.length || 0} 名角色`)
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
        title: analysis.title || title.trim() || '短剧改编工程',
        aspectRatio,
        style,
        ...(directionId ? { directionId } : {}),
        ...(customDirection.trim() ? { customDirection: customDirection.trim() } : {}),
        shotCount,
        characters: analysis.characters,
        scenes: analysis.scenes
      })
      if (!res.ok || !res.data) {
        onNotify(res.error || '生成分镜剧本失败', true)
        return
      }
      setDraft(res.data)
      setEditableShots(res.data.shots || [])
      setProjectName(`${res.data.title || title || '短剧改编'} · 制片工程`)
      setStep(3)
      onNotify(`已生成 ${res.data.shots?.length || 0} 镜可编辑分镜剧本`)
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
        title: `新增分镜 ${nextIdx}`,
        sceneTag: '中近景',
        mode: 'fl2va',
        durationSec: 3,
        speaker: analysis?.characters?.[0]?.name || '主角',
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
      onNotify('至少需保留 1 个分镜镜头', true)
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
      const res = await window.directStudio.callTool<{ ok?: boolean; projectName?: string; shotCount?: number }>('adapt_short_drama', {
        action: 'build_project',
        title: draft?.title || title.trim() || '短剧改编工程',
        projectName: projectName.trim() || draft?.title || title.trim() || '短剧改编工程',
        aspectRatio: draft?.aspectRatio || aspectRatio,
        style: draft?.style || style,
        ...(directionId ? { directionId } : {}),
        ...(customDirection.trim() ? { customDirection: customDirection.trim() } : {}),
        characters: draft?.characters || analysis?.characters || [],
        scenes: draft?.scenes || analysis?.scenes || [],
        shots: editableShots
      })
      if (!res.ok) {
        onNotify(res.error || '创建短剧工程失败', true)
        return
      }
      await onRefreshState()
      onNotify(`已落地完整短剧工程：${projectName || title}（${editableShots.length} 镜）`)
      onProjectBuilt(destMode)
    } finally {
      setLocalBusy(false)
    }
  }

  const totalDurationSec = editableShots.reduce((sum, s) => sum + (Number(s.durationSec) || 3), 0)

  return (
    <div className="wb-view-shell" data-testid="view-drama-adapt">
      {/* 4 步进度导航条 */}
      <div className="adapt-stepper">
        <button
          type="button"
          className={`adapt-step-btn ${step === 1 ? 'active' : step > 1 ? 'done' : ''}`}
          onClick={() => setStep(1)}
        >
          <span className="adapt-step-num">1</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 12 }}>输入源与样本</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-2)' }}>文本 / 样本 / 本地参考视频</div>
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
            <div style={{ fontWeight: 700, fontSize: 12 }}>因果链与改编方向</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-2)' }}>冲突拆解 · 3 方向 + 自定义</div>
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
            <div style={{ fontWeight: 700, fontSize: 12 }}>可编辑分镜剧本</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-2)' }}>模式 / 提示词 / 台词 / 连戏</div>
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
            <div style={{ fontWeight: 700, fontSize: 12 }}>一键落地工程</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-2)' }}>生成三卡 / 分镜 / 字幕 / DAG</div>
          </div>
        </button>
      </div>

      <div className="wb-scroll-body">
        <div className="wb-container">
          {step === 1 && (
            <div className="adapt-panel" data-testid="adapt-step-1">
              <div className="wb-section-head" style={{ marginBottom: 4 }}>
                <div>
                  <span className="wb-section-title">🎭 Step 1 · 选择短剧拆解样本或输入原创小说/拉片视频</span>
                  <div className="wb-section-sub">支持直接加载 4 套内置爆款短剧样本，或导入本地参考视频结合剧情大纲拆解因果链。</div>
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
                    <div style={{ fontSize: 11, color: 'var(--text-1)', lineHeight: 1.45 }}>{s.logline}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-2)' }}>{s.genre} · {s.durationHint}</div>
                  </button>
                ))}
              </div>

              <div className="grid-3">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">短剧项目标题</label>
                  <input
                    className="input"
                    data-testid="adapt-title-input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="输入剧名或改编企划标题..."
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">目标画幅</label>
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
                  <label className="field-label">目标分镜数</label>
                  <select
                    className="select"
                    value={shotCount}
                    onChange={(e) => setShotCount(Number(e.target.value))}
                  >
                    {[3, 4, 5, 6, 8].map((n) => (
                      <option key={n} value={n}>{n} 镜</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field" style={{ marginBottom: 0 }}>
                <label className="field-label">视觉风格基调</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                  {STYLE_PRESETS.map((st) => (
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
                  placeholder="可自由描述期望的画风与光影风格..."
                />
              </div>

              <div className="field" style={{ marginBottom: 0 }}>
                <label className="field-label">剧情梗概 / 小说片段文本</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 118 }}
                  data-testid="adapt-story-input"
                  value={storyText}
                  onChange={(e) => setStoryText(e.target.value)}
                  placeholder="粘贴小说片段、爆款短剧拉片笔记或创作大纲..."
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', padding: '10px 12px', borderRadius: 8, background: 'var(--bg-2)', border: '1px solid var(--border)' }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700 }}>本地参考视频（可选 · 自动 FFprobe 解析分辨率/FPS/音轨）</div>
                  <div style={{ fontSize: 11, color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {referenceVideoPath || '尚未绑定本地参考视频'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {referenceVideoPath && (
                    <button type="button" className="btn btn-xs" onClick={() => setReferenceVideoPath('')}>清除</button>
                  )}
                  <button
                    type="button"
                    className="btn btn-xs"
                    data-testid="btn-adapt-pick-video"
                    disabled={effectiveBusy}
                    onClick={() => void handlePickReferenceVideo()}
                  >
                    📂 选择本地参考视频
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-accent"
                  data-testid="btn-adapt-analyze"
                  disabled={effectiveBusy}
                  onClick={() => void handleAnalyze()}
                >
                  🔍 拆解因果链 →
                </button>
              </div>
            </div>
          )}

          {step === 2 && analysis && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }} data-testid="adapt-step-2">
              <div className="adapt-panel">
                <div className="wb-section-head" style={{ marginBottom: 2 }}>
                  <div>
                    <span className="wb-section-title">🔗 因果链与核心冲突拆解 · {analysis.title}</span>
                    <div className="wb-section-sub">{analysis.logline}</div>
                  </div>
                  <span className="wb-pill accent">{analysis.genre}</span>
                </div>

                {analysis.videoMeta && (
                  <div className="wb-pill green" style={{ alignSelf: 'flex-start' }}>
                    参考视频元信息：{analysis.videoMeta.width}×{analysis.videoMeta.height} · {analysis.videoMeta.durationSec.toFixed(2)}s · {analysis.videoMeta.fps}fps
                  </div>
                )}

                <div className="adapt-causal-grid">
                  {analysis.causalChain.map((c) => (
                    <div key={c.step} className="adapt-causal-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <b style={{ fontSize: 12 }}>Beat {c.step} · {c.beat}</b>
                        <span className="wb-pill">张力 {c.tensionLevel}/10</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-1)', lineHeight: 1.5 }}>
                        <b>起因：</b>{c.cause}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-0)', lineHeight: 1.5 }}>
                        <b>结果：</b>{c.effect}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid-2">
                <div className="adapt-panel">
                  <span className="wb-section-title" style={{ fontSize: 13 }}>👤 拆解角色档案 ({analysis.characters.length})</span>
                  {analysis.characters.map((ch, idx) => (
                    <div key={idx} className="adapt-causal-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <b>{ch.name}</b>
                        <span className="wb-pill">{ch.role} · {ch.archetype}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-1)' }}>{ch.visualPrompt}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-2)' }}>声线：{ch.voiceStyle}</div>
                    </div>
                  ))}
                </div>

                <div className="adapt-panel">
                  <span className="wb-section-title" style={{ fontSize: 13 }}>🏙 拆解场景卡片 ({analysis.scenes.length})</span>
                  {analysis.scenes.map((sc, idx) => (
                    <div key={idx} className="adapt-causal-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <b>{sc.name}</b>
                        <span className="wb-pill">{sc.tag} · {sc.timeOfDay}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-1)' }}>{sc.visualPrompt}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="adapt-panel">
                <span className="wb-section-title" style={{ fontSize: 13 }}>🧭 选择原创改编方向（3 选 1 或自定义覆盖）</span>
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
                      <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>钩子策略：{dir.hookStrategy}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-1)', lineHeight: 1.5 }}>{dir.summary}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-2)', marginTop: 'auto' }}>基调：{dir.tone}</div>
                    </button>
                  ))}
                </div>

                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">自定义改编方向（填写后将优先按你的指令重构剧本）</label>
                  <input
                    className="input"
                    data-testid="adapt-custom-direction-input"
                    value={customDirection}
                    onChange={(e) => setCustomDirection(e.target.value)}
                    placeholder="例如：改为双强视角反杀，开篇第 1 秒直接给出关键证据特写..."
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button type="button" className="btn" onClick={() => setStep(1)}>← 返回修改输入</button>
                  <button
                    type="button"
                    className="btn btn-accent"
                    data-testid="btn-adapt-draft"
                    disabled={effectiveBusy}
                    onClick={() => void handleDraftScript()}
                  >
                    📝 生成可编辑分镜剧本 →
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="adapt-panel" data-testid="adapt-step-3">
              <div className="wb-section-head" style={{ marginBottom: 4 }}>
                <div>
                  <span className="wb-section-title">🎬 Step 3 · 分镜脚本编辑区 ({editableShots.length} 镜 · 约 {totalDurationSec}s)</span>
                  <div className="wb-section-sub">可逐镜调整标题、景别、镜头模式 (i2va/fl2va/ref2va/t2va)、画面提示词、台词与连戏标注。</div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-xs" data-testid="btn-adapt-add-shot" onClick={handleAddEditableShot}>
                    ＋ 新增镜头
                  </button>
                  <button type="button" className="btn btn-xs" onClick={() => setStep(2)}>← 上一步</button>
                  <button type="button" className="btn btn-xs btn-accent" data-testid="btn-adapt-goto-step4" onClick={() => setStep(4)}>
                    确认剧本并进入落地 →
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
                        删除
                      </button>
                    </div>
                  </div>

                  <div className="grid-3">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">镜头标题</label>
                      <input
                        className="input"
                        value={s.title}
                        onChange={(e) => updateShot(idx, { title: e.target.value })}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">景别 / 场次标签</label>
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
                          <option value="">景别</option>
                          {SHOT_SCALE_PRESETS.map((sc) => (
                            <option key={sc} value={sc}>{sc}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">镜头模式 &amp; 时长 (s)</label>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <select
                          className="select"
                          value={s.mode}
                          onChange={(e) => updateShot(idx, { mode: e.target.value as ShotMode })}
                        >
                          <option value="i2va">i2va (图生视频)</option>
                          <option value="fl2va">fl2va (首尾帧)</option>
                          <option value="ref2va">ref2va (多图参考)</option>
                          <option value="t2va">t2va (文生视频)</option>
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
                      <label className="field-label">说话人</label>
                      <input
                        className="input"
                        value={s.speaker}
                        onChange={(e) => updateShot(idx, { speaker: e.target.value })}
                        placeholder="例如：林汐 / 旁白"
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">台词 / 字幕文本</label>
                      <input
                        className="input"
                        value={s.dialogue}
                        onChange={(e) => updateShot(idx, { dialogue: e.target.value })}
                        placeholder="输入对白台词（留空则无对白）"
                      />
                    </div>
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="field-label">画面提示词 (H3 Prompt)</label>
                    <textarea
                      className="textarea"
                      style={{ minHeight: 62 }}
                      value={s.prompt}
                      onChange={(e) => updateShot(idx, { prompt: e.target.value })}
                    />
                  </div>

                  <div className="grid-3">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">连戏类型 (cutToNext)</label>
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
                        <option value="">无连戏标注</option>
                        <option value="action">action (动作切出)</option>
                        <option value="reaction">reaction (反应切入)</option>
                      </select>
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">出画衔接线索 (leadOut)</label>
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
                        placeholder="例如：伸手推开档案袋..."
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">下一镜匹配锚点 (match)</label>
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
                        placeholder="例如：保持蓝色档案袋在桌右角"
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
                  <span className="wb-section-title">🚀 Step 4 · 一键落地完整短剧工程</span>
                  <div className="wb-section-sub">将自动生成分镜、角色/场景参考卡占位、时间轴字幕轨与无限画布 DAG 拓扑连线。</div>
                </div>
                <button type="button" className="btn btn-xs" onClick={() => setStep(3)}>← 返回修改分镜</button>
              </div>

              <div className="grid-2">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">新工程名称</label>
                  <input
                    className="input"
                    data-testid="adapt-project-name-input"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label">落地后自动打开的工作台</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className={`tab-chip ${targetBuildMode === 'canvas' ? 'active' : ''}`}
                      onClick={() => setTargetBuildMode('canvas')}
                    >
                      🕸 无限画布 (DAG)
                    </button>
                    <button
                      type="button"
                      className={`tab-chip ${targetBuildMode === 'video' ? 'active' : ''}`}
                      onClick={() => setTargetBuildMode('video')}
                    >
                      🎬 视频分镜制片台
                    </button>
                  </div>
                </div>
              </div>

              <div className="home-kpi-strip">
                <div className="home-kpi-card">
                  <div>
                    <div className="home-kpi-label">总镜头数</div>
                    <div className="home-kpi-val">{editableShots.length} 镜</div>
                  </div>
                </div>
                <div className="home-kpi-card">
                  <div>
                    <div className="home-kpi-label">预计成片总时长</div>
                    <div className="home-kpi-val">{totalDurationSec}s</div>
                  </div>
                </div>
                <div className="home-kpi-card">
                  <div>
                    <div className="home-kpi-label">画幅与风格</div>
                    <div className="home-kpi-val" style={{ fontSize: 13 }}>{draft?.aspectRatio || aspectRatio} · {draft?.resolution || '544p'}</div>
                  </div>
                </div>
                <div className="home-kpi-card">
                  <div>
                    <div className="home-kpi-label">角色与场景资产</div>
                    <div className="home-kpi-val" style={{ fontSize: 13 }}>
                      {(draft?.characters || analysis?.characters || []).length} 角色 · {(draft?.scenes || analysis?.scenes || []).length} 场景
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
                      background: 'var(--bg-2)',
                      border: '1px solid var(--border)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span className="wb-pill accent">{s.code}</span>
                      <b style={{ fontSize: 12 }}>{s.title}</b>
                      <span className="wb-pill">{s.mode}</span>
                      <span style={{ fontSize: 11, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {s.dialogue ? `“${s.dialogue}”` : s.prompt}
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-2)', whiteSpace: 'nowrap' }}>{s.durationSec}s</span>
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
                  创建并进入视频制片台
                </button>
                <button
                  type="button"
                  className="btn btn-accent"
                  data-testid="btn-adapt-build-project"
                  disabled={effectiveBusy}
                  onClick={() => void handleBuildProject()}
                >
                  ⚡ 创建完整短剧工程并进入画布/制片 →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
