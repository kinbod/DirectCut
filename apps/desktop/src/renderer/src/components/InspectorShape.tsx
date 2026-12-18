// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import { SHAPE_PRESETS, type ShapeKind } from '../../../shared/clipMotion'
import type { AppLanguage } from '../i18n'
import { getExtraTranslations } from '../i18nExtra'
import { defaultShapeStyle, type Clip, type ShapeStyle } from '../types/project'
import { hexToRgba, rgbaToHex } from './InspectorTextSolid'

interface InspectorShapeProps {
  clip: Clip
  language: AppLanguage
  onUpdateClipLive: (patch: Partial<Clip>) => void
  onCommit: () => void
}

export const ShapeSvgIcon: React.FC<{ kind: ShapeKind; size?: number; color?: string }> = ({
  kind,
  size = 20,
  color = 'currentColor'
}) => {
  switch (kind) {
    case 'rectangle':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <rect x="3" y="5" width="18" height="14" />
        </svg>
      )
    case 'circle':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <circle cx="12" cy="12" r="8.5" />
        </svg>
      )
    case 'ellipse':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <ellipse cx="12" cy="12" rx="9.5" ry="6" />
        </svg>
      )
    case 'triangle':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <polygon points="12,4 21,20 3,20" />
        </svg>
      )
    case 'star':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <polygon points="12,3 14.9,8.9 21.4,9.8 16.7,14.4 17.8,20.9 12,17.8 6.2,20.9 7.3,14.4 2.6,9.8 9.1,8.9" />
        </svg>
      )
    case 'arrow':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <polygon points="3,9 13,9 13,4.5 21,12 13,19.5 13,15 3,15" />
        </svg>
      )
    case 'capsule':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <rect x="2.5" y="7" width="19" height="10" rx="5" />
        </svg>
      )
    case 'rounded_rect':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <rect x="3" y="5" width="18" height="14" rx="4" />
        </svg>
      )
  }
}

export const InspectorShapeSection: React.FC<InspectorShapeProps> = ({
  clip,
  language,
  onUpdateClipLive,
  onCommit
}) => {
  const zh = language.toLowerCase().startsWith('zh')
  const ex = getExtraTranslations(language)
  const sh: ShapeStyle = clip.shape ?? defaultShapeStyle('rounded_rect')

  const updateShape = (patch: Partial<ShapeStyle>, commit = false): void => {
    onUpdateClipLive({ shape: { ...sh, ...patch } })
    if (commit) onCommit()
  }

  return (
    <div className="inspector-section" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="section-label">{zh ? '参数化矢量形状 (2D SDF)' : 'Vector Shape (2D SDF)'}</div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 5 }}>
        {SHAPE_PRESETS.map((sp) => {
          const active = sh.kind === sp.id
          return (
            <button
              key={sp.id}
              type="button"
              data-testid={`inspector-shape-kind-${sp.id}`}
              onClick={() =>
                updateShape(
                  {
                    kind: sp.id,
                    width: sp.defaultWidth,
                    height: sp.defaultHeight,
                    cornerRadius: sp.defaultCornerRadius,
                    points: sp.defaultPoints
                  },
                  true
                )
              }
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 3,
                padding: '6px 4px',
                borderRadius: 6,
                background: active ? 'rgba(255,74,28,0.16)' : 'rgba(255,255,255,0.04)',
                border: active ? '1px solid var(--accent)' : '1px solid rgba(255,255,255,0.08)',
                color: active ? 'var(--accent)' : 'var(--text-dim)',
                cursor: 'pointer'
              }}
              title={zh ? sp.nameZh : sp.nameEn}
            >
              <ShapeSvgIcon kind={sp.id} size={18} color={active ? '#ff4a1c' : '#cbd5e1'} />
              <span style={{ fontSize: 10, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
                {zh ? sp.nameZh : sp.nameEn}
              </span>
            </button>
          )
        })}
      </div>

      <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
        <span style={{ color: 'var(--text-dim)' }}>{zh ? '位置 X' : 'Pos X'}</span>
        <input
          type="range"
          data-testid="input-shape-x"
          min={0.05}
          max={0.95}
          step={0.01}
          value={sh.x}
          onChange={(e) => updateShape({ x: Number(e.target.value) })}
          onMouseUp={onCommit}
        />
        <span className="mono">{Math.round(sh.x * 100)}%</span>
      </div>

      <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
        <span style={{ color: 'var(--text-dim)' }}>{zh ? '位置 Y' : 'Pos Y'}</span>
        <input
          type="range"
          data-testid="input-shape-y"
          min={0.05}
          max={0.95}
          step={0.01}
          value={sh.y}
          onChange={(e) => updateShape({ y: Number(e.target.value) })}
          onMouseUp={onCommit}
        />
        <span className="mono">{Math.round(sh.y * 100)}%</span>
      </div>

      <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
        <span style={{ color: 'var(--text-dim)' }}>{zh ? '宽度' : 'Width'}</span>
        <input
          type="range"
          data-testid="input-shape-width"
          min={0.04}
          max={1.0}
          step={0.01}
          value={sh.width}
          onChange={(e) => updateShape({ width: Number(e.target.value) })}
          onMouseUp={onCommit}
        />
        <span className="mono">{Math.round(sh.width * 100)}%</span>
      </div>

      <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
        <span style={{ color: 'var(--text-dim)' }}>{zh ? '高度' : 'Height'}</span>
        <input
          type="range"
          data-testid="input-shape-height"
          min={0.04}
          max={1.0}
          step={0.01}
          value={sh.height}
          onChange={(e) => updateShape({ height: Number(e.target.value) })}
          onMouseUp={onCommit}
        />
        <span className="mono">{Math.round(sh.height * 100)}%</span>
      </div>

      {sh.kind === 'rounded_rect' && (
        <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
          <span style={{ color: 'var(--text-dim)' }}>{zh ? '圆角' : 'Radius'}</span>
          <input
            type="range"
            data-testid="input-shape-corner-radius"
            min={0}
            max={0.5}
            step={0.01}
            value={sh.cornerRadius}
            onChange={(e) => updateShape({ cornerRadius: Number(e.target.value) })}
            onMouseUp={onCommit}
          />
          <span className="mono">{Math.round(sh.cornerRadius * 100)}%</span>
        </div>
      )}

      {sh.kind === 'star' && (
        <>
          <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
            <span style={{ color: 'var(--text-dim)' }}>{zh ? '星角数' : 'Points'}</span>
            <input
              type="range"
              data-testid="input-shape-points"
              min={3}
              max={16}
              step={1}
              value={sh.points}
              onChange={(e) => updateShape({ points: Number(e.target.value) })}
              onMouseUp={onCommit}
            />
            <span className="mono">{sh.points}</span>
          </div>
          <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
            <span style={{ color: 'var(--text-dim)' }}>{zh ? '内径比' : 'Inner'}</span>
            <input
              type="range"
              data-testid="input-shape-inner-ratio"
              min={0.15}
              max={0.9}
              step={0.02}
              value={sh.innerRatio}
              onChange={(e) => updateShape({ innerRatio: Number(e.target.value) })}
              onMouseUp={onCommit}
            />
            <span className="mono">{Math.round(sh.innerRatio * 100)}%</span>
          </div>
        </>
      )}

      <div className="param-row" style={{ gridTemplateColumns: '64px 1fr' }}>
        <span style={{ color: 'var(--text-dim)' }}>{zh ? '填充' : 'Fill'}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="color"
            data-testid="input-shape-fill-color"
            value={rgbaToHex(sh.fill)}
            onChange={(e) => updateShape({ fill: hexToRgba(e.target.value, sh.fill.a) }, true)}
          />
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--text-dim)' }}>
            <input
              type="checkbox"
              data-testid="toggle-shape-gradient"
              checked={sh.gradient}
              onChange={(e) => updateShape({ gradient: e.target.checked }, true)}
            />
            {zh ? '线性渐变' : 'Gradient'}
          </label>
          {sh.gradient && (
            <input
              type="color"
              data-testid="input-shape-fill-end-color"
              value={rgbaToHex(sh.fillEnd)}
              onChange={(e) => updateShape({ fillEnd: hexToRgba(e.target.value, sh.fillEnd.a) }, true)}
            />
          )}
        </div>
      </div>

      {sh.gradient && (
        <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
          <span style={{ color: 'var(--text-dim)' }}>{zh ? '渐变角' : 'Angle'}</span>
          <input
            type="range"
            data-testid="input-shape-gradient-angle"
            min={0}
            max={360}
            step={5}
            value={sh.gradientAngle}
            onChange={(e) => updateShape({ gradientAngle: Number(e.target.value) })}
            onMouseUp={onCommit}
          />
          <span className="mono">{Math.round(sh.gradientAngle)}°</span>
        </div>
      )}

      <div className="param-row" style={{ gridTemplateColumns: '64px 1fr' }}>
        <span style={{ color: 'var(--text-dim)' }}>{zh ? '描边' : 'Stroke'}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="checkbox"
            data-testid="toggle-shape-stroke"
            checked={sh.stroke}
            onChange={(e) => updateShape({ stroke: e.target.checked }, true)}
          />
          {sh.stroke && (
            <>
              <input
                type="color"
                data-testid="input-shape-stroke-color"
                value={rgbaToHex(sh.strokeColor)}
                onChange={(e) => updateShape({ strokeColor: hexToRgba(e.target.value, 1) }, true)}
              />
              <input
                type="range"
                data-testid="input-shape-stroke-width"
                min={1}
                max={32}
                step={1}
                value={sh.strokeWidth}
                onChange={(e) => updateShape({ strokeWidth: Number(e.target.value) })}
                onMouseUp={onCommit}
                style={{ flex: 1 }}
              />
              <span className="mono" style={{ width: 28, textAlign: 'right' }}>{Math.round(sh.strokeWidth)}</span>
            </>
          )}
        </div>
      </div>

      <div className="param-row" style={{ gridTemplateColumns: '64px 1fr' }}>
        <span style={{ color: 'var(--text-dim)' }}>{zh ? '投影' : 'Shadow'}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="checkbox"
            data-testid="toggle-shape-shadow"
            checked={sh.shadow}
            onChange={(e) => updateShape({ shadow: e.target.checked }, true)}
          />
          {sh.shadow && (
            <>
              <input
                type="color"
                data-testid="input-shape-shadow-color"
                value={rgbaToHex(sh.shadowColor)}
                onChange={(e) => updateShape({ shadowColor: hexToRgba(e.target.value, 1) }, true)}
              />
              <input
                type="range"
                data-testid="input-shape-shadow-opacity"
                min={0.1}
                max={1.0}
                step={0.05}
                value={sh.shadowOpacity}
                onChange={(e) => updateShape({ shadowOpacity: Number(e.target.value) })}
                onMouseUp={onCommit}
                style={{ flex: 1 }}
              />
              <span className="mono" style={{ width: 34, textAlign: 'right' }}>{Math.round(sh.shadowOpacity * 100)}%</span>
            </>
          )}
        </div>
      </div>

      {sh.shadow && (
        <>
          <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
            <span style={{ color: 'var(--text-dim)' }}>{ex.lblBlur}</span>
            <input
              type="range"
              data-testid="input-shape-shadow-blur"
              min={0}
              max={64}
              step={1}
              value={sh.shadowBlur}
              onChange={(e) => updateShape({ shadowBlur: Number(e.target.value) })}
              onMouseUp={onCommit}
            />
            <span className="mono">{Math.round(sh.shadowBlur)}px</span>
          </div>
          <div className="param-row" style={{ gridTemplateColumns: '64px 1fr 48px' }}>
            <span style={{ color: 'var(--text-dim)' }}>{ex.lblDistance}</span>
            <input
              type="range"
              data-testid="input-shape-shadow-distance"
              min={0}
              max={48}
              step={1}
              value={sh.shadowDistance}
              onChange={(e) => updateShape({ shadowDistance: Number(e.target.value) })}
              onMouseUp={onCommit}
            />
            <span className="mono">{Math.round(sh.shadowDistance)}px</span>
          </div>
        </>
      )}
    </div>
  )
}
