// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import { appendPresetSnippet } from '@shared/directorPresets'
import { type StudioShot } from '@shared/studioTypes'
import { DirectorPresetDrawer } from '../DirectorPresetDrawer'

export interface ContinuityTabProps {
  shot: StudioShot
  shots: StudioShot[]
  prompt: string
  onChangePrompt: (next: string) => void
  onPatchShot: (shotId: string, patch: Record<string, unknown>) => Promise<void>
}

export const ContinuityTab: React.FC<ContinuityTabProps> = ({
  shot,
  shots,
  prompt,
  onChangePrompt,
  onPatchShot
}) => {
  const [sceneTag, setSceneTag] = useState(shot.sceneTag || '')
  const [cutKind, setCutKind] = useState<'' | 'action' | 'reaction'>(shot.cutToNext?.kind || '')
  const [leadOut, setLeadOut] = useState(shot.cutToNext?.leadOut || '')
  const [nextFrame, setNextFrame] = useState(shot.cutToNext?.nextFrame || '')
  const [cutMatch, setCutMatch] = useState(shot.cutToNext?.match || '')

  useEffect(() => {
    setSceneTag(shot.sceneTag || '')
    setCutKind(shot.cutToNext?.kind || '')
    setLeadOut(shot.cutToNext?.leadOut || '')
    setNextFrame(shot.cutToNext?.nextFrame || '')
    setCutMatch(shot.cutToNext?.match || '')
  }, [shot.id, shot.sceneTag, shot.cutToNext])

  const curIdx = shots.findIndex((s) => s.id === shot.id)
  const prevShot = curIdx > 0 ? shots[curIdx - 1] : null
  const nextShot = curIdx >= 0 && curIdx + 1 < shots.length ? shots[curIdx + 1] : null

  const commitContinuity = (
    nextKind = cutKind,
    nextTag = sceneTag,
    nextLead = leadOut,
    nextNf = nextFrame,
    nextM = cutMatch
  ) => {
    void onPatchShot(shot.id, {
      sceneTag: nextTag,
      cutToNext: nextKind ? { kind: nextKind, leadOut: nextLead, nextFrame: nextNf, match: nextM } : null
    })
  }

  return (
    <div className="inspector-tab-content" data-testid="inspector-panel-continuity">
      <div
        className="field"
        data-testid="shot-continuity-panel"
        style={{
          border: '1px solid var(--border)',
          borderRadius: 6,
          padding: '8px 10px',
          background: 'rgba(255,255,255,0.02)'
        }}
      >
        <div
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}
          data-testid="shot-continuity-toggle"
        >
          <span style={{ fontSize: 11, fontWeight: 700 }}>
            🔗 跨镜连戏 (cutToNext){cutKind ? ` · ${cutKind}` : ''}{sceneTag ? ` · ${sceneTag}` : ''}
          </span>
          <span style={{ fontSize: 10, color: 'var(--text-2)' }}>
            {prevShot ? `前镜 ${prevShot.code}` : '首镜'} → {nextShot ? `下镜 ${nextShot.code}` : '末镜'}
          </span>
        </div>

        {prevShot?.cutToNext?.kind && (
          <div style={{ fontSize: 10, color: 'var(--green)', marginBottom: 6 }}>
            ↙ 将自动承接前镜 ({prevShot.code}) 的「{prevShot.cutToNext.kind}」连戏起幅描述
          </div>
        )}

        <div className="grid-2">
          <div className="field">
            <label className="field-label">同场分组 (sceneTag)</label>
            <input
              className="input"
              data-testid="shot-scene-tag"
              value={sceneTag}
              placeholder="如 SC01"
              onChange={(e) => setSceneTag(e.target.value)}
              onBlur={() => commitContinuity()}
            />
          </div>
          <div className="field">
            <label className="field-label">衔接下一镜 ({nextShot ? nextShot.code : '无后续'})</label>
            <select
              className="select"
              data-testid="shot-cut-kind"
              value={cutKind}
              onChange={(e) => {
                const k = e.target.value as '' | 'action' | 'reaction'
                setCutKind(k)
                commitContinuity(k)
              }}
            >
              <option value="">关闭连戏</option>
              <option value="action">action · 同一动作延续</option>
              <option value="reaction">reaction · 反应镜反打</option>
            </select>
          </div>
        </div>

        {cutKind && (
          <>
            <div className="field">
              <label className="field-label">切镜前收尾动作 (leadOut, 英文)</label>
              <input
                className="input"
                data-testid="shot-cut-leadout"
                value={leadOut}
                placeholder="如 Hand brings phone to right ear while eyes glance left"
                onChange={(e) => setLeadOut(e.target.value)}
                onBlur={() => commitContinuity()}
              />
            </div>
            <div className="field">
              <label className="field-label">下镜开头构图姿态 (nextFrame, 英文)</label>
              <input
                className="input"
                data-testid="shot-cut-nextframe"
                value={nextFrame}
                placeholder="如 Close-up over shoulder on stairwell door opening"
                onChange={(e) => setNextFrame(e.target.value)}
                onBlur={() => commitContinuity()}
              />
            </div>
            <div className="field" style={{ marginBottom: 2 }}>
              <label className="field-label">切点共享视觉锚点 (match, 英文)</label>
              <input
                className="input"
                data-testid="shot-cut-match"
                value={cutMatch}
                placeholder="如 charcoal coat collar and sunlit parapet"
                onChange={(e) => setCutMatch(e.target.value)}
                onBlur={() => commitContinuity()}
              />
            </div>
          </>
        )}
      </div>

      <DirectorPresetDrawer
        defaultOpen
        testIdPrefix="director-presets"
        onApplySnippet={(snip) => {
          const merged = appendPresetSnippet(prompt, snip)
          onChangePrompt(merged)
          void onPatchShot(shot.id, { prompt: merged })
        }}
      />
    </div>
  )
}
