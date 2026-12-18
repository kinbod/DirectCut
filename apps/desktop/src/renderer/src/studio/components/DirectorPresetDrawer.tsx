// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useState } from 'react'
import {
  getDirectorPresetCards,
  getDirectorPresetTabs,
  type DirectorPresetCard,
  type DirectorPresetCategory
} from '../directorPresets'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import { StudioIcon } from '../../components/Icons'

export interface DirectorPresetDrawerProps {
  onApplySnippet: (snippet: string, card: DirectorPresetCard) => void
  defaultOpen?: boolean
  testIdPrefix?: string
  compact?: boolean
  lang?: UILanguage
}

export const DirectorPresetDrawer: React.FC<DirectorPresetDrawerProps> = ({
  onApplySnippet,
  defaultOpen = false,
  testIdPrefix = 'director-presets',
  compact = false,
  lang
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)
  const [open, setOpen] = useState(defaultOpen)
  const [tab, setTab] = useState<DirectorPresetCategory>('character')
  const presetTabs = getDirectorPresetTabs(activeLang)
  const cards = getDirectorPresetCards(activeLang).filter((c) => c.category === tab)

  return (
    <div
      className="field"
      data-testid={`${testIdPrefix}-panel`}
      style={{
        border: '1px solid var(--stroke)',
        borderRadius: 6,
        padding: '6px 8px',
        background: 'var(--sheet)'
      }}
    >
      <div
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
        onClick={() => setOpen((v) => !v)}
        data-testid={`${testIdPrefix}-toggle`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setOpen((v) => !v)
          }
        }}
      >
        <span
          style={{ fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}
          title={t('presetDrawerTitle')}
        >
          <StudioIcon name="sliders" size={13} />
          {t('uxcpPresetDrawerTitle')}
        </span>
        <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>
          {open ? t('presetDrawerCollapse') : t('presetDrawerExpand')}
        </span>
      </div>

      {open && (
        <div style={{ marginTop: compact ? 5 : 8 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: compact ? 4 : 6 }}>
            {presetTabs.map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`${testIdPrefix}-tab-${item.id}`}
                className={`tab-chip ${tab === item.id ? 'active' : ''}`}
                style={{ fontSize: 12, padding: '2px 8px' }}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
            {cards.map((c) => (
              <button
                key={c.id}
                type="button"
                data-testid={`${testIdPrefix}-card-${c.id}`}
                className="btn btn-xs"
                style={{
                  textAlign: 'left',
                  padding: '5px 7px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 3,
                  whiteSpace: 'normal',
                  lineHeight: 1.35
                }}
                onClick={() => onApplySnippet(c.promptSnippet, c)}
                title={c.promptSnippet}
              >
                <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontWeight: 700, fontSize: 12 }}>{c.name}</span>
                  {c.swatchColors && c.swatchColors.length > 0 && (
                    <span style={{ display: 'inline-flex', gap: 2 }}>
                      {c.swatchColors.map((hex) => (
                        <span
                          key={hex}
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: 2,
                            background: hex,
                            border: '1px solid rgba(255,255,255,0.25)'
                          }}
                        />
                      ))}
                    </span>
                  )}
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{c.description}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
