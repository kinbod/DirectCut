// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useMemo } from 'react'
import { StudioIcon } from '../../components/Icons'
import type { AppLanguage } from '../../i18n'
import { useStudioI18n } from '../../i18nStudio'
import type { MusicTrackItem } from '../../../../shared/songwritingEngine'

export interface SyncedKaraokeLine {
  startSec: number
  endSec: number
  text: string
  words?: Array<{ startSec: number; text: string }>
}

export interface MusicVinylPlayerRailProps {
  lang?: AppLanguage
  activeTrack: MusicTrackItem | null
  tracks: MusicTrackItem[]
  isPlaying: boolean
  currentTime: number
  duration: number
  waveformPeaks: number[]
  abLoop: { a: number | null; b: number | null }
  karaokeLines: SyncedKaraokeLine[]
  fallbackTitle: string
  fallbackBpm: number
  fallbackLyricCur: string
  fallbackLyricNext: string
  onTogglePlay: () => void
  onSeek: (sec: number) => void
  onSeekDelta: (delta: number) => void
  onCycleAbLoop: () => void
  onSelectTrack: (track: MusicTrackItem) => void
  onToggleStar: (track: MusicTrackItem) => void
  onImportLocalAudio: () => void
  onOpenDrawer: (tab: 'stems' | 'score' | 'mv') => void
  onPushToTimeline: () => void
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Number.isFinite(sec) ? sec : 0)
  const mm = Math.floor(s / 60)
  const ss = Math.floor(s % 60)
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
}

export const MusicVinylPlayerRail: React.FC<MusicVinylPlayerRailProps> = ({
  lang,
  activeTrack,
  tracks,
  isPlaying,
  currentTime,
  duration,
  waveformPeaks,
  abLoop,
  karaokeLines,
  fallbackTitle,
  fallbackBpm,
  fallbackLyricCur,
  fallbackLyricNext,
  onTogglePlay,
  onSeek,
  onSeekDelta,
  onCycleAbLoop,
  onSelectTrack,
  onToggleStar,
  onImportLocalAudio,
  onOpenDrawer,
  onPushToTimeline
}) => {
  const { t } = useStudioI18n(lang)
  const effectiveDuration = duration > 0 ? duration : activeTrack?.durationSec || 120
  const progress = effectiveDuration > 0 ? Math.max(0, Math.min(1, currentTime / effectiveDuration)) : 0
  const activeBarIdx = Math.min(
    waveformPeaks.length - 1,
    Math.max(0, Math.floor(progress * waveformPeaks.length))
  )

  const syncedDisplay = useMemo(() => {
    if (karaokeLines.length === 0) {
      return {
        sung: fallbackLyricCur.slice(0, Math.ceil(fallbackLyricCur.length * 0.65)),
        rest: fallbackLyricCur.slice(Math.ceil(fallbackLyricCur.length * 0.65)),
        next: fallbackLyricNext
      }
    }
    let idx = karaokeLines.findIndex((l) => currentTime >= l.startSec && currentTime <= l.endSec)
    if (idx < 0) {
      idx = karaokeLines.findIndex((l) => l.startSec > currentTime)
      if (idx > 0) idx -= 1
      else if (idx < 0) idx = karaokeLines.length - 1
    }
    const cur = karaokeLines[idx]
    const next = karaokeLines[idx + 1]?.text || ''
    if (!cur) return { sung: fallbackLyricCur, rest: '', next: fallbackLyricNext }
    if (cur.words && cur.words.length > 0) {
      let sung = ''
      let rest = ''
      for (const w of cur.words) {
        if (currentTime >= w.startSec) sung += w.text
        else rest += w.text
      }
      return { sung, rest, next }
    }
    const ratio =
      cur.endSec > cur.startSec
        ? Math.max(0, Math.min(1, (currentTime - cur.startSec) / (cur.endSec - cur.startSec)))
        : 0
    const splitAt = Math.round(cur.text.length * ratio)
    return {
      sung: cur.text.slice(0, splitAt),
      rest: cur.text.slice(splitAt),
      next
    }
  }, [currentTime, fallbackLyricCur, fallbackLyricNext, karaokeLines])

  const labelGrad = activeTrack
    ? `linear-gradient(135deg, ${activeTrack.coverHueB} 0%, ${activeTrack.coverHueA} 100%)`
    : 'linear-gradient(135deg, #d8a657 0%, #7c4b27 100%)'

  const handleWaveClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    onSeek(ratio * effectiveDuration)
  }

  return (
    <aside className="ms-right-rail" data-testid="music-vinyl-rail">
      {/* Sculptural Floating Vinyl Card */}
      <div className="ms-vinyl-card" data-testid="music-vinyl-player-card">
        <div className="ms-vinyl-aura" aria-hidden="true" />

        <div className={`ms-vinyl-disc ${isPlaying ? 'is-spinning' : ''}`}>
          <div className="ms-vinyl-label" style={{ background: labelGrad }}>
            <div className="ms-vinyl-spindle" />
          </div>
        </div>

        <div className="ms-vinyl-title" title={activeTrack?.title || fallbackTitle}>
          {activeTrack?.title || fallbackTitle}
        </div>
        <div className="ms-vinyl-sub mono">
          {fmtTime(currentTime)} / {fmtTime(effectiveDuration)} · {activeTrack?.bpm || fallbackBpm} BPM
        </div>

        {/* 2-line synced serif karaoke preview */}
        <div className="ms-vinyl-karaoke" data-testid="music-vinyl-karaoke-preview">
          <div className="ms-vinyl-karaoke-cur">
            <span className="ms-vinyl-karaoke-sung">{syncedDisplay.sung}</span>
            <span>{syncedDisplay.rest}</span>
          </div>
          {syncedDisplay.next && <div className="ms-vinyl-karaoke-next">{syncedDisplay.next}</div>}
        </div>

        {/* Fine-bar interactive waveform scrubber */}
        <div
          className="ms-wave-scrubber"
          data-testid="music-waveform-scrubber"
          role="slider"
          aria-label={t('musicWaveScrubberLabel')}
          aria-valuemin={0}
          aria-valuemax={Math.round(effectiveDuration)}
          aria-valuenow={Math.round(currentTime)}
          onClick={handleWaveClick}
        >
          {waveformPeaks.map((amp, idx) => (
            <span
              key={idx}
              className={`ms-wave-bar ${
                idx === activeBarIdx ? 'is-head' : idx < activeBarIdx ? 'is-played' : ''
              }`}
              style={{ height: `${Math.round(amp * 100)}%` }}
            />
          ))}
        </div>

        {/* Transport controls */}
        <div className="ms-vinyl-controls">
          <button
            type="button"
            className="ms-seek-btn mono"
            data-testid="music-btn-seek-back"
            onClick={() => onSeekDelta(-5)}
          >
            -5s
          </button>
          <button
            type="button"
            className="ms-play-circle"
            data-testid="music-btn-play-toggle"
            aria-label={isPlaying ? t('musicPauseLabel') : t('musicPlayLabel')}
            onClick={onTogglePlay}
          >
            <StudioIcon name={isPlaying ? 'pause' : 'play'} size={15} />
          </button>
          <button
            type="button"
            className="ms-seek-btn mono"
            data-testid="music-btn-seek-fwd"
            onClick={() => onSeekDelta(5)}
          >
            +5s
          </button>
          <button
            type="button"
            className={`ms-seek-btn mono ${abLoop.a !== null ? 'active' : ''}`}
            data-testid="music-btn-ab-loop"
            title={t('musicAbLoopTitle')}
            onClick={onCycleAbLoop}
          >
            {abLoop.a !== null && abLoop.b !== null ? 'A-B' : abLoop.a !== null ? 'A-' : 'A-B'}
          </button>
        </div>
      </div>

      {/* Multi-Take Library Stack */}
      <div className="ms-takes-section">
        <div className="ms-takes-head">
          <span>{t('musicTakesHeading')}</span>
          <button
            type="button"
            className="ms-mode-link"
            data-testid="music-btn-import-audio"
            onClick={onImportLocalAudio}
          >
            + {t('musicImportAudioBtn')}
          </button>
        </div>

        <div className="ms-takes-list" data-testid="music-takes-list">
          {tracks.length === 0 ? (
            <div style={{ padding: '16px 8px', textAlign: 'center', fontSize: 11.5, color: 'var(--ms-ink-muted)' }}>
              {t('musicTakesEmptyHint')}
            </div>
          ) : (
            tracks.map((tr) => {
              const isActive = activeTrack?.id === tr.id
              return (
                <div
                  key={tr.id}
                  data-testid={`music-take-${tr.id}`}
                  className={`ms-take-row ${isActive ? 'active' : ''}`}
                  onClick={() => onSelectTrack(tr)}
                >
                  <div className="ms-take-main">
                    <StudioIcon
                      name={isActive && isPlaying ? 'waves' : 'play'}
                      size={13}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="ms-take-title">{tr.title}</div>
                      <div className="ms-take-sub">
                        {tr.engineLabel}
                        {tr.styleSummary ? ` · ${tr.styleSummary.slice(0, 18)}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="ms-take-actions">
                    <button
                      type="button"
                      className={`ms-star-btn ${tr.starred ? 'is-starred' : ''}`}
                      aria-label={t('musicStarTrackLabel')}
                      onClick={(e) => {
                        e.stopPropagation()
                        onToggleStar(tr)
                      }}
                    >
                      <StudioIcon name="star" size={12} />
                    </button>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--ms-ink-muted)' }}>
                      {fmtTime(tr.durationSec)}
                    </span>
                  </div>
                </div>
              )
            })
          )}
        </div>

        <div className="ms-right-footer">
          <button
            type="button"
            className="ms-foot-btn"
            data-testid="music-foot-stems-btn"
            onClick={() => onOpenDrawer('stems')}
          >
            {t('musicDrawerTabStems')}
          </button>
          <button
            type="button"
            className="ms-foot-btn"
            data-testid="music-foot-karaoke-btn"
            onClick={() => onOpenDrawer('mv')}
          >
            {t('musicDrawerTabKaraoke')}
          </button>
          <button
            type="button"
            className="ms-foot-btn is-primary"
            data-testid="music-foot-timeline-btn"
            onClick={onPushToTimeline}
          >
            {t('musicPushTimelineBtn')}
          </button>
        </div>
      </div>
    </aside>
  )
}
