// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useMemo, useState } from 'react'
import { StudioIcon } from '../../components/Icons'
import { ModalShell } from '../../components/ui/ModalShell'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'

export type WebsiteSizzleAspect = '16:9' | '9:16' | '1:1'
export type WebsiteSizzleDuration = 15 | 30 | 45

export interface SizzleActPreview {
  index: number
  label: string
  headline: string
  subcopy?: string
  startSec: number
  durationSec: number
  visualHint?: string
}

export interface WebsiteSizzlePlanResult {
  ok?: boolean
  title: string
  tagline?: string
  brandColor: string
  accentColor?: string
  highlights: string[]
  sourceUrl?: string
  acts: SizzleActPreview[]
  error?: string
}

export interface WebsiteSizzlePlanRequest {
  url: string
  offlineClaims: string
  brandColor: string
  aspectRatio: WebsiteSizzleAspect
  durationSec: WebsiteSizzleDuration
}

export interface WebsiteSizzleModalProps {
  open: boolean
  lang?: UILanguage
  busy?: boolean
  initialUrl?: string
  plan?: WebsiteSizzlePlanResult | null
  onClose: () => void
  onPlan?: (req: WebsiteSizzlePlanRequest) => Promise<WebsiteSizzlePlanResult | void> | WebsiteSizzlePlanResult | void
  onAssemble?: (plan: WebsiteSizzlePlanResult, req: WebsiteSizzlePlanRequest) => Promise<void> | void
  onNotify?: (msg: string, err?: boolean) => void
}

const DURATION_OPTIONS: WebsiteSizzleDuration[] = [15, 30, 45]
const ACT_WEIGHTS = [0.16, 0.22, 0.22, 0.24, 0.16]

function normalizeHexColor(raw: string): string {
  const cleaned = raw.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toLowerCase()
  return '#ff4a1c'
}

function buildLocalPlanFromInput(
  req: WebsiteSizzlePlanRequest,
  actLabels: string[],
  offlineLabel: string
): WebsiteSizzlePlanResult | null {
  const raw = req.offlineClaims.trim()
  const url = req.url.trim()
  if (!raw && !url) return null

  let title = ''
  let tagline = ''
  let brandColor = normalizeHexColor(req.brandColor)
  const highlights: string[] = []

  if (raw && /<[a-z][\s\S]*>/i.test(raw)) {
    const cleanedHtml = raw
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    const titleMatch = cleanedHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
    if (titleMatch) title = titleMatch[1].replace(/<[^>]+>/g, '').trim()
    const descMatch = cleanedHtml.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i)
    if (descMatch) tagline = descMatch[1].trim()
    const themeMatch = cleanedHtml.match(/<meta[^>]*name=["']theme-color["'][^>]*content=["'](#[0-9a-fA-F]{6})["']/i)
    if (themeMatch) brandColor = themeMatch[1].toLowerCase()
    const liMatches = cleanedHtml.matchAll(/<(?:li|h2|h3)[^>]*>([\s\S]*?)<\/(?:li|h2|h3)>/gi)
    for (const m of liMatches) {
      const txt = m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
      if (txt && txt.length >= 2 && !highlights.includes(txt)) {
        highlights.push(txt)
        if (highlights.length >= 6) break
      }
    }
    if (!title) {
      const h1Match = cleanedHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)
      if (h1Match) title = h1Match[1].replace(/<[^>]+>/g, '').trim()
    }
  } else if (raw) {
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(Boolean)
    if (lines.length > 0) title = lines[0]
    for (const line of lines.slice(1)) {
      if (!highlights.includes(line)) highlights.push(line)
      if (highlights.length >= 6) break
    }
  } else if (url) {
    try {
      const parsed = new URL(url)
      title = parsed.hostname.replace(/^www\./, '')
    } catch {
      title = url
    }
  }

  if (!title) title = highlights[0] || offlineLabel
  const h1 = highlights[0] || tagline || title
  const h2 = highlights[1] || highlights[0] || title
  const h3 = highlights[2] || tagline || title

  let cursor = 0
  const acts: SizzleActPreview[] = ACT_WEIGHTS.map((weight, idx) => {
    const dur =
      idx === ACT_WEIGHTS.length - 1
        ? Math.max(1, Math.round((req.durationSec - cursor) * 10) / 10)
        : Math.max(1, Math.round(req.durationSec * weight * 10) / 10)
    const startSec = Math.round(cursor * 10) / 10
    cursor += dur
    const copyList = [title, h1, h2, h3, url || title]
    return {
      index: idx + 1,
      label: actLabels[idx] || `0${idx + 1}`,
      headline: copyList[idx] || title,
      subcopy: idx === 0 ? tagline : idx === 4 ? url || undefined : undefined,
      startSec,
      durationSec: dur
    }
  })

  return {
    ok: true,
    title,
    tagline,
    brandColor,
    highlights,
    sourceUrl: url || undefined,
    acts
  }
}

export const WebsiteSizzleModal: React.FC<WebsiteSizzleModalProps> = ({
  open,
  lang,
  busy = false,
  initialUrl = '',
  plan: controlledPlan = null,
  onClose,
  onPlan,
  onAssemble,
  onNotify
}) => {
  const { t } = useStudioI18n(lang)
  const [step, setStep] = useState<1 | 2>(1)
  const [url, setUrl] = useState<string>(initialUrl)
  const [offlineClaims, setOfflineClaims] = useState<string>('')
  const [brandColor, setBrandColor] = useState<string>('#ff4a1c')
  const [aspectRatio, setAspectRatio] = useState<WebsiteSizzleAspect>('16:9')
  const [durationSec, setDurationSec] = useState<WebsiteSizzleDuration>(15)
  const [localPlan, setLocalPlan] = useState<WebsiteSizzlePlanResult | null>(null)
  const [errorText, setErrorText] = useState<string>('')
  const [working, setWorking] = useState<boolean>(false)

  const activePlan = controlledPlan ?? localPlan
  const actLabels = useMemo(
    () => [t('v24SizActHook'), t('v24SizActValue1'), t('v24SizActValue2'), t('v24SizActShowcase'), t('v24SizActCta')],
    [t]
  )

  if (!open) return null

  const currentReq: WebsiteSizzlePlanRequest = {
    url: url.trim(),
    offlineClaims: offlineClaims.trim(),
    brandColor: normalizeHexColor(brandColor),
    aspectRatio,
    durationSec
  }

  const handlePlan = async () => {
    setErrorText('')
    if (!currentReq.url && !currentReq.offlineClaims) {
      setErrorText(t('v24SizEmptyInputErr'))
      return
    }
    setWorking(true)
    try {
      let nextPlan: WebsiteSizzlePlanResult | null = null
      if (onPlan) {
        const res = await onPlan(currentReq)
        if (res) nextPlan = res
      }
      if (!nextPlan) {
        nextPlan = buildLocalPlanFromInput(currentReq, actLabels, t('v24SizSourceOffline'))
      }
      if (!nextPlan || nextPlan.ok === false) {
        setErrorText(nextPlan?.error || t('v24SizEmptyInputErr'))
        return
      }
      setLocalPlan(nextPlan)
      setBrandColor(normalizeHexColor(nextPlan.brandColor))
      setStep(2)
      onNotify?.(t('v24SizPlanReadyToast'))
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : String(err))
    } finally {
      setWorking(false)
    }
  }

  const handleAssemble = async () => {
    if (!activePlan) return
    setWorking(true)
    setErrorText('')
    try {
      if (onAssemble) {
        await onAssemble(activePlan, currentReq)
      }
      onNotify?.(t('v24SizAssembledToast'))
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : String(err))
    } finally {
      setWorking(false)
    }
  }

  const isBusy = busy || working

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      busy={isBusy}
      ariaLabel={t('v24SizTitle')}
      data-testid="modal-v24-website-sizzle"
      sheetClassName="modal-card"
      sheetStyle={{
        width: 'min(680px, calc(100vw - 32px))',
        maxHeight: 'calc(100vh - 48px)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        background: 'var(--sheet)',
        border: '1px solid var(--stroke)',
        borderRadius: 12,
        boxShadow: 'var(--dc-modal-shadow)',
        color: 'var(--text)'
      }}
    >
      {/* Header */}
      <div
        className="panel-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '12px 16px',
          borderBottom: '1px solid var(--hairline)',
          background: 'var(--panel)'
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700 }}>
            <StudioIcon name="globe" size={14} style={{ color: 'var(--accent)' }} />
            <span>{t('v24SizTitle')}</span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>{t('v24SizSubtitle')}</div>
        </div>
        <button
          type="button"
          className="btn btn-xs"
          data-testid="btn-v24-sizzle-close"
          onClick={onClose}
          disabled={isBusy}
        >
          {t('v24SizCloseBtn')}
        </button>
      </div>

      {/* Stepper */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          padding: '8px 16px',
          borderBottom: '1px solid var(--hairline)',
          background: 'var(--bg)'
        }}
      >
        <button
          type="button"
          className={`pill-btn ${step === 1 ? 'active' : ''}`}
          style={{ fontSize: 11, padding: '3px 10px' }}
          onClick={() => setStep(1)}
        >
          {t('v24SizStep1')}
        </button>
        <button
          type="button"
          className={`pill-btn ${step === 2 ? 'active' : ''}`}
          style={{ fontSize: 11, padding: '3px 10px' }}
          disabled={!activePlan}
          onClick={() => activePlan && setStep(2)}
        >
          {t('v24SizStep2')}
        </button>
      </div>

      {/* Body */}
      <div style={{ padding: '14px 16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {errorText && (
          <div
            style={{
              padding: '8px 10px',
              borderRadius: 8,
              border: '1px solid color-mix(in srgb, var(--red) 45%, transparent)',
              background: 'var(--red-soft)',
              color: 'var(--red)',
              fontSize: 11.5
            }}
          >
            {errorText}
          </div>
        )}

        {step === 1 ? (
          <>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5 }}>
              <span style={{ fontWeight: 600, color: 'var(--text-dim)' }}>{t('v24SizUrlLabel')}</span>
              <input
                type="url"
                className="input"
                data-testid="input-v24-sizzle-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={t('v24SizUrlPlaceholder')}
                style={{ width: '100%' }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11.5 }}>
              <span style={{ fontWeight: 600, color: 'var(--text-dim)' }}>{t('v24SizClaimsLabel')}</span>
              <textarea
                className="input"
                data-testid="input-v24-sizzle-claims"
                value={offlineClaims}
                onChange={(e) => setOfflineClaims(e.target.value)}
                placeholder={t('v24SizClaimsPlaceholder')}
                rows={4}
                style={{ width: '100%', resize: 'vertical', lineHeight: 1.45 }}
              />
            </label>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: 10,
                padding: 10,
                borderRadius: 8,
                background: 'var(--panel)',
                border: '1px solid var(--hairline)'
              }}
            >
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11 }}>
                <span style={{ fontWeight: 600, color: 'var(--text-dim)' }}>{t('v24SizColorLabel')}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="color"
                    data-testid="input-v24-sizzle-color"
                    value={normalizeHexColor(brandColor)}
                    onChange={(e) => setBrandColor(e.target.value)}
                    style={{ width: 32, height: 28, padding: 0, border: '1px solid var(--stroke)', borderRadius: 6, background: 'transparent' }}
                  />
                  <span className="mono" style={{ fontSize: 11.5 }}>{normalizeHexColor(brandColor)}</span>
                </div>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11 }}>
                <span style={{ fontWeight: 600, color: 'var(--text-dim)' }}>{t('v24SizAspectLabel')}</span>
                <select
                  data-testid="select-v24-sizzle-aspect"
                  className="input"
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as WebsiteSizzleAspect)}
                  style={{ height: 28, fontSize: 11.5 }}
                >
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                  <option value="1:1">1:1</option>
                </select>
              </label>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11 }}>
                <span style={{ fontWeight: 600, color: 'var(--text-dim)' }}>{t('v24SizDurationLabel')}</span>
                <div style={{ display: 'flex', gap: 5 }}>
                  {DURATION_OPTIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      data-testid={`btn-v24-sizzle-dur-${sec}`}
                      className={`pill-btn ${durationSec === sec ? 'active' : ''}`}
                      style={{ flex: 1, justifyContent: 'center', fontSize: 11, padding: '4px 6px' }}
                      onClick={() => setDurationSec(sec)}
                    >
                      {`${sec}s`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : (
          activePlan && (
            <>
              {/* Brand Summary Card */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'var(--panel)',
                  border: '1px solid var(--stroke)',
                  borderLeft: `4px solid ${normalizeHexColor(activePlan.brandColor)}`
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {activePlan.title}
                  </div>
                  {activePlan.tagline && (
                    <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 2 }}>{activePlan.tagline}</div>
                  )}
                </div>
                <span
                  className="mono"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 10.5,
                    padding: '3px 8px',
                    borderRadius: 999,
                    border: '1px solid var(--stroke)',
                    background: 'var(--raised)',
                    flexShrink: 0
                  }}
                >
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: normalizeHexColor(activePlan.brandColor) }} />
                  {`${t('v24SizBrandColorBadge')} ${normalizeHexColor(activePlan.brandColor)}`}
                </span>
              </div>

              {/* Real Extracted Highlights */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-dim)' }}>
                  {t('v24SizHighlightsHeading', { n: activePlan.highlights.length })}
                </div>
                {activePlan.highlights.length > 0 ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {activePlan.highlights.map((item, idx) => (
                      <span
                        key={`${idx}-${item}`}
                        style={{
                          fontSize: 11,
                          padding: '3px 8px',
                          borderRadius: 6,
                          background: 'var(--raised)',
                          border: '1px solid var(--hairline)'
                        }}
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{t('v24SizNoHighlightsHint')}</div>
                )}
              </div>

              {/* 5-Act Timeline Strip */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
                  <span style={{ fontWeight: 700, color: 'var(--text-dim)' }}>{t('v24SizTimelineHeading')}</span>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--text-faint)' }}>
                    {`${aspectRatio} · ${t('v24SizTotalDuration', { sec: durationSec })}`}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 3, height: 10, borderRadius: 999, overflow: 'hidden' }}>
                  {activePlan.acts.map((act, idx) => (
                    <div
                      key={act.index}
                      style={{
                        flex: Math.max(0.5, act.durationSec),
                        background:
                          idx % 2 === 0
                            ? normalizeHexColor(activePlan.brandColor)
                            : `color-mix(in srgb, ${normalizeHexColor(activePlan.brandColor)} 62%, var(--raised))`
                      }}
                    />
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {activePlan.acts.map((act) => (
                    <div
                      key={act.index}
                      data-testid={`row-v24-sizzle-act-${act.index}`}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '140px 1fr auto',
                        gap: 10,
                        alignItems: 'center',
                        padding: '7px 10px',
                        borderRadius: 8,
                        background: 'var(--bg)',
                        border: '1px solid var(--hairline)'
                      }}
                    >
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-dim)' }}>{act.label}</span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 11.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {act.headline}
                        </div>
                        {act.subcopy && (
                          <div style={{ fontSize: 10.5, color: 'var(--text-faint)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {act.subcopy}
                          </div>
                        )}
                      </div>
                      <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                        {`${act.startSec.toFixed(1)}s · ${act.durationSec.toFixed(1)}s`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )
        )}
      </div>

      {/* Footer */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '10px 16px',
          borderTop: '1px solid var(--hairline)',
          background: 'var(--panel)'
        }}
      >
        <div>
          {step === 2 && (
            <button type="button" className="btn btn-xs" disabled={isBusy} onClick={() => setStep(1)}>
              {t('v24SizBackBtn')}
            </button>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {step === 1 ? (
            <button
              type="button"
              className="btn btn-accent btn-xs"
              data-testid="btn-v24-sizzle-plan"
              disabled={isBusy}
              onClick={() => void handlePlan()}
            >
              <StudioIcon name="spark" size={12} />
              <span>{isBusy ? t('v24SizPlanningBtn') : t('v24SizPlanBtn')}</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-accent btn-xs"
              data-testid="btn-v24-sizzle-assemble"
              disabled={isBusy || !activePlan}
              onClick={() => void handleAssemble()}
            >
              <StudioIcon name="film" size={12} />
              <span>{isBusy ? t('v24SizAssemblingBtn') : t('v24SizAssembleBtn')}</span>
            </button>
          )}
        </div>
      </div>
    </ModalShell>
  )
}
