// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import { StudioIcon } from '../../components/Icons'
import { useStudioI18n, type StudioTranslationKey, type UILanguage } from '../../i18nStudio'

export interface FailureCardFixItem {
  actionId: string
  label: string
}

export interface FailureCardData {
  category: string
  title: string
  plainReason: string
  fixes: FailureCardFixItem[]
  rawDetail: string
}

export function normalizeFailureCardData(input: {
  category: string
  title: string
  plainReason?: string
  explanation?: string
  fixes?: Array<{ actionId?: string; action?: string; label: string }>
  rawDetail: string
}): FailureCardData {
  return {
    category: input.category,
    title: input.title,
    plainReason: input.plainReason ?? input.explanation ?? '',
    fixes: (input.fixes || []).map((f) => ({
      actionId: f.actionId ?? f.action ?? 'retry_render',
      label: f.label
    })),
    rawDetail: input.rawDetail
  }
}

export interface FailureExplainCardProps {
  lang?: UILanguage
  failure: FailureCardData
  onFix?: (actionId: string) => void
  onDismiss?: () => void
  compact?: boolean
}

function categoryLabelKey(category: string): StudioTranslationKey {
  switch (category.toLowerCase()) {
    case 'oom':
    case 'vram':
    case 'oom_vram':
    case 'out_of_memory':
      return 'v23FailureCatOom'
    case 'missing_model':
    case 'missing_model_weights':
    case 'model_missing':
    case 'weights':
      return 'v23FailureCatMissingModel'
    case 'missing_ref':
    case 'missing_input':
    case 'missing_file':
    case 'missing_asset':
      return 'v23FailureCatMissingRef'
    case 'prompt':
    case 'prompt_invalid':
    case 'prompt_lint_blocked':
    case 'lint':
      return 'v23FailureCatPrompt'
    case 'network':
    case 'service':
    case 'offline':
    case 'connection':
    case 'port_or_connection':
    case 'provider_auth_or_quota':
      return 'v23FailureCatNetwork'
    case 'timeout':
    case 'timed_out':
      return 'v23FailureCatTimeout'
    case 'engine':
    case 'engine_not_configured':
    case 'spend_limit_blocked':
    case 'disk_full':
    case 'runtime':
      return 'v23FailureCatEngine'
    default:
      return 'v23FailureCatUnknown'
  }
}

export const FailureExplainCard: React.FC<FailureExplainCardProps> = ({
  lang,
  failure,
  onFix,
  onDismiss,
  compact = false
}) => {
  const { t } = useStudioI18n(lang)
  const catText = t(categoryLabelKey(failure.category))

  return (
    <div
      data-testid="card-v23-failure-explain"
      role="alert"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? 6 : 8,
        padding: compact ? '8px 10px' : '10px 12px',
        borderRadius: 8,
        border: '1px solid var(--red)',
        background: 'var(--red-soft)',
        color: 'var(--text)',
        fontSize: compact ? 11.5 : 12,
        lineHeight: 1.45
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 8
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0 }}>
          <StudioIcon name="alert" size={compact ? 13 : 14} style={{ color: 'var(--red)' }} />
          <span
            style={{
              fontWeight: 700,
              color: 'var(--text)',
              wordBreak: 'break-word'
            }}
          >
            {failure.title || t('v23FailureCardLabel')}
          </span>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 600,
              padding: '1px 6px',
              borderRadius: 999,
              border: '1px solid var(--stroke)',
              background: 'var(--panel)',
              color: 'var(--text-dim)',
              whiteSpace: 'nowrap'
            }}
          >
            {catText}
          </span>
        </div>

        {onDismiss && (
          <button
            type="button"
            data-testid="btn-v23-failure-dismiss"
            onClick={onDismiss}
            aria-label={t('v23FailureDismiss')}
            style={{
              border: '1px solid var(--stroke)',
              background: 'var(--button)',
              color: 'var(--text-dim)',
              borderRadius: 6,
              padding: compact ? '1px 6px' : '2px 8px',
              fontSize: 11,
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            {t('v23FailureDismiss')}
          </button>
        )}
      </div>

      {failure.plainReason && (
        <div style={{ color: 'var(--text)', wordBreak: 'break-word' }}>{failure.plainReason}</div>
      )}

      {failure.fixes && failure.fixes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 11,
              fontWeight: 600,
              color: 'var(--text-dim)'
            }}
          >
            <StudioIcon name="bulb" size={12} style={{ color: 'var(--amber)' }} />
            <span>{t('v23FailureFixesHeading')}</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {failure.fixes.map((fix) => (
              <button
                key={fix.actionId}
                type="button"
                data-testid={`btn-v23-failure-fix-${fix.actionId}`}
                disabled={!onFix}
                onClick={() => onFix?.(fix.actionId)}
                style={{
                  border: '1px solid var(--accent)',
                  background: 'var(--panel)',
                  color: 'var(--text)',
                  borderRadius: 6,
                  padding: compact ? '3px 8px' : '4px 10px',
                  fontSize: compact ? 11 : 11.5,
                  fontWeight: 600,
                  cursor: onFix ? 'pointer' : 'default',
                  opacity: onFix ? 1 : 0.75
                }}
              >
                {fix.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {failure.rawDetail && (
        <details
          style={{
            borderTop: '1px solid var(--hairline)',
            paddingTop: compact ? 4 : 6
          }}
        >
          <summary
            style={{
              cursor: 'pointer',
              fontSize: 11,
              color: 'var(--text-dim)',
              userSelect: 'none'
            }}
          >
            {t('v23FailureRawToggle')}
          </summary>
          <pre
            style={{
              margin: '6px 0 0',
              padding: compact ? 6 : 8,
              borderRadius: 6,
              background: 'var(--well)',
              border: '1px solid var(--stroke)',
              color: 'var(--text-dim)',
              fontSize: 10.5,
              lineHeight: 1.4,
              maxHeight: 140,
              overflow: 'auto',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
            }}
          >
            {failure.rawDetail}
          </pre>
        </details>
      )}
    </div>
  )
}
