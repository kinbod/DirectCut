// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useEffect, useState } from 'react'
import type { AppLanguage } from '../i18n'

interface VoiceoverDevice {
  name: string
  isDefault?: boolean
}

interface VoiceoverBarProps {
  language: AppLanguage
  playheadSec: number
  onApplyRoomJson: (roomJson: string, toastMsg?: string) => void
  onToast: (msg: string, ms?: number) => void
  onClose: () => void
}

export const VoiceoverBar: React.FC<VoiceoverBarProps> = ({
  language,
  playheadSec,
  onApplyRoomJson,
  onToast,
  onClose
}) => {
  const zh = language.toLowerCase().startsWith('zh')
  const [devices, setDevices] = useState<VoiceoverDevice[]>([])
  const [selectedDevice, setSelectedDevice] = useState('')
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle')
  const [elapsedSec, setElapsedSec] = useState(0)
  const [rmsDb, setRmsDb] = useState(-60)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    const load = async (): Promise<void> => {
      try {
        const res = await window.directCut?.callMcpTool?.('record_voiceover', { action: 'list_devices' })
        if (!alive || !res?.ok) return
        const rawList = Array.isArray(res.data?.devices) ? (res.data!.devices as Array<Record<string, unknown>>) : []
        const mapped: VoiceoverDevice[] = rawList
          .map((d) => ({
            name: String(d.name ?? d.device_name ?? d.id ?? '').trim(),
            isDefault: Boolean(d.is_default ?? d.isDefault)
          }))
          .filter((d) => d.name.length > 0)
        setDevices(mapped)
        const def = mapped.find((d) => d.isDefault) ?? mapped[0]
        if (def) setSelectedDevice(def.name)
      } catch {
        // ignore initial device query errors
      }
    }
    void load()
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (recState === 'idle') return
    let alive = true
    const timer = window.setInterval(() => {
      void window.directCut?.callMcpTool?.('record_voiceover', { action: 'meter' }).then((res) => {
        if (!alive || !res?.ok || !res.data) return
        const d = res.data
        if (typeof d.elapsed_sec === 'number') setElapsedSec(d.elapsed_sec)
        if (typeof d.rms_db === 'number') setRmsDb(d.rms_db)
      })
    }, 120)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [recState])

  const handleStart = async (): Promise<void> => {
    if (!window.directCut?.callMcpTool || busy) return
    setBusy(true)
    try {
      const res = await window.directCut.callMcpTool('record_voiceover', {
        action: 'start',
        ...(selectedDevice ? { device_name: selectedDevice } : {})
      })
      if (res?.ok) {
        setRecState('recording')
        setElapsedSec(0)
      } else {
        onToast(res?.error || (zh ? '无法开启麦克风录音' : 'Failed to start voiceover recording'), 2600)
      }
    } finally {
      setBusy(false)
    }
  }

  const handlePauseResume = async (): Promise<void> => {
    if (!window.directCut?.callMcpTool || busy || recState === 'idle') return
    setBusy(true)
    try {
      const nextAction = recState === 'paused' ? 'resume' : 'pause'
      const res = await window.directCut.callMcpTool('record_voiceover', { action: nextAction })
      if (res?.ok) {
        setRecState(nextAction === 'pause' ? 'paused' : 'recording')
      }
    } finally {
      setBusy(false)
    }
  }

  const handleStopAndInsert = async (): Promise<void> => {
    if (!window.directCut?.callMcpTool || busy || recState === 'idle') return
    setBusy(true)
    try {
      const res = await window.directCut.callMcpTool('record_voiceover', {
        action: 'stop',
        add_to_timeline: true,
        timeline_start: Math.max(0, playheadSec)
      })
      setRecState('idle')
      setElapsedSec(0)
      setRmsDb(-60)
      if (res?.ok && res.updatedRoomJson) {
        onApplyRoomJson(res.updatedRoomJson, zh ? '旁白录音已落入时间线' : 'Voiceover added to timeline')
      } else if (res?.ok) {
        onToast(zh ? '旁白录音已完成' : 'Voiceover saved', 2200)
      } else {
        onToast(res?.error || (zh ? '停止录音失败' : 'Failed to stop recording'), 2600)
      }
    } finally {
      setBusy(false)
    }
  }

  const meterPct = Math.max(0, Math.min(100, ((rmsDb + 60) / 60) * 100))

  return (
    <div className="voiceover-floating-bar" data-testid="voiceover-bar">
      <span style={{ fontSize: 12, fontWeight: 600, color: recState === 'recording' ? '#ff4d4f' : 'var(--text)' }}>
        {recState === 'recording' ? '● REC' : recState === 'paused' ? '⏸ PAUSED' : '🎙️'}
      </span>
      <select
        className="search-box"
        data-testid="voiceover-device-select"
        style={{ margin: 0, height: 24, fontSize: 11, width: 170, padding: '0 6px' }}
        value={selectedDevice}
        disabled={recState !== 'idle'}
        onChange={(e) => setSelectedDevice(e.target.value)}
      >
        {devices.length === 0 ? (
          <option value="">{zh ? '默认麦克风' : 'Default Microphone'}</option>
        ) : (
          devices.map((d) => (
            <option key={d.name} value={d.name}>
              {d.name}
            </option>
          ))
        )}
      </select>
      <div
        data-testid="voiceover-meter-bar"
        style={{
          width: 96,
          height: 8,
          borderRadius: 4,
          background: 'rgba(255,255,255,0.1)',
          overflow: 'hidden'
        }}
        title={`${rmsDb.toFixed(1)} dB`}
      >
        <div
          style={{
            height: '100%',
            width: `${meterPct}%`,
            background: rmsDb > -3 ? '#ff3b30' : rmsDb > -12 ? '#f5c542' : '#38d37b',
            transition: 'width 80ms linear'
          }}
        />
      </div>
      <span className="mono" style={{ fontSize: 11, minWidth: 42, color: 'var(--text-dim)' }}>
        {elapsedSec.toFixed(1)}s
      </span>
      {recState === 'idle' ? (
        <button
          type="button"
          data-testid="voiceover-rec-btn"
          className="pill-btn prominent"
          style={{ height: 24, fontSize: 11, padding: '0 10px' }}
          disabled={busy}
          onClick={() => void handleStart()}
        >
          {zh ? '开始录制' : 'Record'}
        </button>
      ) : (
        <>
          <button
            type="button"
            data-testid="voiceover-pause-btn"
            className="tool-btn"
            style={{ height: 24, fontSize: 11, padding: '0 8px' }}
            disabled={busy}
            onClick={() => void handlePauseResume()}
          >
            {recState === 'paused' ? (zh ? '继续' : 'Resume') : (zh ? '暂停' : 'Pause')}
          </button>
          <button
            type="button"
            data-testid="voiceover-stop-btn"
            className="pill-btn prominent"
            style={{ height: 24, fontSize: 11, padding: '0 10px' }}
            disabled={busy}
            onClick={() => void handleStopAndInsert()}
          >
            {zh ? '停止并落轨' : 'Stop & Insert'}
          </button>
        </>
      )}
      <button
        type="button"
        className="tool-btn"
        style={{ height: 24, fontSize: 11, padding: '0 6px' }}
        disabled={recState !== 'idle'}
        onClick={onClose}
        title={zh ? '关闭旁白条' : 'Close Voiceover Bar'}
      >
        ✕
      </button>
    </div>
  )
}
