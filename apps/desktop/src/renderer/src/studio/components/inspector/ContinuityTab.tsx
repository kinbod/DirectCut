// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import { appendPresetSnippet } from '../../directorPresets'
import { type StudioShot } from '../../studioTypes'
import { useStudioI18n, type UILanguage } from '../../../i18nStudio'
import { StudioIcon } from '../../../components/Icons'
import { DirectorPresetDrawer } from '../DirectorPresetDrawer'

export interface ContinuityTabProps {
  shot: StudioShot
  shots: StudioShot[]
  prompt: string
  lang?: UILanguage
  onChangePrompt: (next: string) => void
  onPatchShot: (shotId: string, patch: Record<string, unknown>) => Promise<void>
}

export const ContinuityTab: React.FC<ContinuityTabProps> = ({
  shot,
  shots,
  prompt,
  lang,
  onChangePrompt,
  onPatchShot
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)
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
          border: '1px solid var(--stroke)',
          borderRadius: 6,
          padding: '8px 10px',
          background: 'rgba(255,255,255,0.02)'
        }}
      >
        <div
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}
          data-testid="shot-continuity-toggle"
        >
          <span style={{ fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <StudioIcon name="link" size={12} />
            {t('inspContHeading')}
            {cutKind ? ` · ${cutKind}` : ''}
            {sceneTag ? ` · ${sceneTag}` : ''}
          </span>
          <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>
            {prevShot ? t('inspContPrevShot', { code: prevShot.code }) : t('inspContFirstShot')} →{' '}
            {nextShot ? t('inspContNextShot', { code: nextShot.code }) : t('inspContLastShot')}
          </span>
        </div>

        {prevShot?.cutToNext?.kind && (
          <div
            style={{
              fontSize: 10,
              color: 'var(--green)',
              marginBottom: 6,
              display: 'flex',
              alignItems: 'center',
              gap: 4
            }}
          >
            <StudioIcon name="return" size={12} />
            <span>{t('inspContInheritHint', { code: prevShot.code, kind: prevShot.cutToNext.kind })}</span>
          </div>
        )}

        <div className="grid-2">
          <div className="field">
            <label className="field-label">{t('inspContSceneTagLabel')}</label>
            <input
              className="input"
              data-testid="shot-scene-tag"
              value={sceneTag}
              placeholder={t('inspContSceneTagPh')}
              onChange={(e) => setSceneTag(e.target.value)}
              onBlur={() => commitContinuity()}
            />
          </div>
          <div className="field">
            <label className="field-label">
              {t('inspContCutNextLabel', { next: nextShot ? nextShot.code : t('inspContNoNext') })}
            </label>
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
              <option value="">{t('inspContCutOff')}</option>
              <option value="action">{t('inspContCutAction')}</option>
              <option value="reaction">{t('inspContCutReaction')}</option>
            </select>
          </div>
        </div>

        {cutKind && (
          <>
            <div className="field">
              <label className="field-label">{t('inspContLeadOutLabel')}</label>
              <input
                className="input"
                data-testid="shot-cut-leadout"
                value={leadOut}
                placeholder={t('inspContLeadOutPh')}
                onChange={(e) => setLeadOut(e.target.value)}
                onBlur={() => commitContinuity()}
              />
            </div>
            <div className="field">
              <label className="field-label">{t('inspContNextFrameLabel')}</label>
              <input
                className="input"
                data-testid="shot-cut-nextframe"
                value={nextFrame}
                placeholder={t('inspContNextFramePh')}
                onChange={(e) => setNextFrame(e.target.value)}
                onBlur={() => commitContinuity()}
              />
            </div>
            <div className="field" style={{ marginBottom: 2 }}>
              <label className="field-label">{t('inspContMatchLabel')}</label>
              <input
                className="input"
                data-testid="shot-cut-match"
                value={cutMatch}
                placeholder={t('inspContMatchPh')}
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
        lang={activeLang}
        onApplySnippet={(snip) => {
          const merged = appendPresetSnippet(prompt, snip)
          onChangePrompt(merged)
          void onPatchShot(shot.id, { prompt: merged })
        }}
      />
    </div>
  )
}
