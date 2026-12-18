// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useMemo, useState } from 'react'
import type { ByoaAgentInfo, ByoaStreamEvent } from '../studioTypes'
import { tStudio, useStudioI18n, type StudioTranslationKey, type UILanguage } from '../../i18nStudio'
import { StudioIcon } from '../../components/Icons'

export interface ByoaDirectorDrawerProps {
  lang?: UILanguage
  open: boolean
  projectSummary: string
  onClose: () => void
  onRefreshWorkspace: () => Promise<void>
  onNotify: (msg: string, err?: boolean) => void
}

const QUICK_PROMPT_KEYS: Array<{ labelKey: StudioTranslationKey; promptKey: StudioTranslationKey }> = [
  { labelKey: 'byoaQuick1Label', promptKey: 'byoaQuick1Prompt' },
  { labelKey: 'byoaQuick2Label', promptKey: 'byoaQuick2Prompt' },
  { labelKey: 'byoaQuick3Label', promptKey: 'byoaQuick3Prompt' }
]

export const ByoaDirectorDrawer: React.FC<ByoaDirectorDrawerProps> = ({
  lang,
  open,
  projectSummary,
  onClose,
  onRefreshWorkspace,
  onNotify
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)

  const quickPrompts = useMemo(
    () =>
      QUICK_PROMPT_KEYS.map((item) => ({
        key: item.labelKey,
        label: tStudio(activeLang, item.labelKey),
        prompt: tStudio(activeLang, item.promptKey)
      })),
    [activeLang]
  )

  const [agents, setAgents] = useState<ByoaAgentInfo[]>([])
  const [selectedAgentId, setSelectedAgentId] = useState('codex')
  const [selectedModel, setSelectedModel] = useState('gpt-6.3-astra')
  const [prompt, setPrompt] = useState(() => quickPrompts[0].prompt)
  const [promptTouched, setPromptTouched] = useState(false)
  const [running, setRunning] = useState(false)
  const [events, setEvents] = useState<ByoaStreamEvent[]>([])

  useEffect(() => {
    if (!promptTouched) {
      setPrompt(quickPrompts[0].prompt)
    }
  }, [activeLang, promptTouched, quickPrompts])

  const refreshAgents = async () => {
    const list = await window.directStudio.discoverByoaAgents()
    setAgents(list)
    const firstInstalled = list.find((a) => a.installed) || list[0]
    if (firstInstalled) {
      setSelectedAgentId((prev) => (list.some((x) => x.id === prev && x.installed) ? prev : firstInstalled.id))
    }
  }

  useEffect(() => {
    if (open) {
      void refreshAgents()
    }
  }, [open])

  const activeAgent = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) || agents[0] || null,
    [agents, selectedAgentId]
  )

  useEffect(() => {
    if (activeAgent && activeAgent.defaultModels.length > 0) {
      setSelectedModel(activeAgent.defaultModels[0])
    }
  }, [activeAgent?.id])

  useEffect(() => {
    const off = window.directStudio.onByoaEvent((evt) => {
      setEvents((prev) => [...prev.slice(-140), evt])
      if (evt.type === 'tool') {
        void onRefreshWorkspace()
      } else if (evt.type === 'done' || evt.type === 'error') {
        setRunning(false)
        void onRefreshWorkspace()
      }
    })
    return off
  }, [onRefreshWorkspace])

  if (!open) return null

  return (
    <aside className="byoa-drawer" data-testid="drawer-byoa">
      <div className="panel-header">
        <span className="panel-title">
          <StudioIcon name="bot" size={14} /> {t('byoaTitle')}
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn btn-xs" onClick={() => void refreshAgents()}>
            {t('byoaBtnRefresh')}
          </button>
          <button className="btn btn-xs" data-testid="btn-close-byoa" onClick={onClose}>
            {t('commonClose')}
          </button>
        </div>
      </div>

      <div className="byoa-drawer-body">
        <div className="byoa-section">
          <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
            {t('byoaDetectedSummary', {
              installed: agents.filter((a) => a.installed).length,
              total: agents.length
            })}
          </div>
          <div className="byoa-agent-list">
            {agents.map((a) => (
              <div
                key={a.id}
                data-testid={`byoa-agent-${a.id}`}
                className={`byoa-agent-item ${selectedAgentId === a.id ? 'active' : ''}`}
                onClick={() => setSelectedAgentId(a.id)}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className={`dot ${a.installed ? '' : 'warn'}`} />
                    <span>{a.label}</span>
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-faint)', marginTop: 2 }}>
                    {a.installed ? a.resolvedPath : t('byoaCliNotFound')}
                  </div>
                </div>
                <button
                  className="btn btn-xs"
                  onClick={async (e) => {
                    e.stopPropagation()
                    const res = await window.directStudio.setupAgentHost(a.id, 'http', true)
                    if (res.ok) {
                      onNotify(t('byoaNotifySetupOk', { label: res.label }))
                      await refreshAgents()
                    } else {
                      onNotify(res.error || t('byoaNotifySetupFail', { label: a.label }), true)
                    }
                  }}
                >
                  {a.mcpConfigured ? t('byoaMcpConfigured') : t('byoaMcpConnect')}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="byoa-section">
          <div className="grid-2">
            <div className="field">
              <label className="field-label">{t('byoaFieldAgent')}</label>
              <select
                className="select"
                data-testid="byoa-select-agent"
                value={selectedAgentId}
                onChange={(e) => setSelectedAgentId(e.target.value)}
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label} {a.installed ? '✓' : t('byoaNotDetected')}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="field-label">{t('byoaFieldModel')}</label>
              <select
                className="select"
                data-testid="byoa-select-model"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
              >
                {(activeAgent?.defaultModels || ['default']).map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
            {quickPrompts.map((qp) => (
              <button
                key={qp.key}
                className="btn btn-xs"
                onClick={() => {
                  setPrompt(qp.prompt)
                  setPromptTouched(true)
                }}
              >
                {qp.label}
              </button>
            ))}
          </div>

          <div className="field">
            <label className="field-label">{t('byoaFieldPrompt')}</label>
            <textarea
              className="textarea"
              style={{ minHeight: 92 }}
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value)
                setPromptTouched(true)
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn btn-accent"
              data-testid="btn-byoa-run"
              style={{ flex: 1 }}
              disabled={running || !prompt.trim()}
              onClick={async () => {
                setEvents([])
                setRunning(true)
                const res = await window.directStudio.runByoaTurn({
                  agentId: selectedAgentId,
                  model: selectedModel,
                  prompt,
                  projectSummary
                })
                if (!res.ok) {
                  setRunning(false)
                  onNotify(res.error || t('byoaNotifyRunFail'), true)
                }
              }}
            >
              {running ? (
                <>
                  <StudioIcon name="hourglass" size={13} /> {t('byoaBtnRunning')}
                </>
              ) : (
                <>
                  <StudioIcon name="play" size={13} /> {t('byoaBtnRun')}
                </>
              )}
            </button>
            {running && (
              <button
                className="btn"
                data-testid="btn-byoa-stop"
                onClick={async () => {
                  await window.directStudio.cancelByoaTurn()
                  setRunning(false)
                  onNotify(t('byoaNotifyCancelled'))
                }}
              >
                <StudioIcon name="stop" size={12} /> {t('byoaBtnStop')}
              </button>
            )}
          </div>
        </div>

        <div className="byoa-section" style={{ flex: 1, minHeight: 160, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
            {t('byoaStreamTitle', { count: events.length })}
          </div>
          <div className="byoa-log-box">
            {events.length === 0 ? (
              <span style={{ color: 'var(--text-faint)' }}>{t('byoaStreamEmpty')}</span>
            ) : (
              events.map((ev, i) => (
                <div key={i} className={`byoa-log-line ${ev.type}`}>
                  <span style={{ opacity: 0.65 }}>[{ev.type}]</span> {ev.text}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </aside>
  )
}
