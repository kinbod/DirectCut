// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useState } from 'react'
import type { VoiceStatusSnapshot } from '../../../../shared/voiceStudioTypes'
import { StudioIcon } from '../Icons'

export interface TelaVoiceCardProps {
  isZh: boolean
  onToast?: (msg: string, ms?: number) => void
}

export const TelaVoiceCard: React.FC<TelaVoiceCardProps> = ({ isZh, onToast }) => {
  const [indexttsDir, setIndexttsDir] = useState('')
  const [voxcpm2Dir, setVoxcpm2Dir] = useState('')
  const [autoUnload, setAutoUnload] = useState(true)
  const [statusMsg, setStatusMsg] = useState('')
  const [readyFlags, setReadyFlags] = useState({ vox: false, idx: false })
  const [busy, setBusy] = useState(false)

  const loadStatus = useCallback(async () => {
    const fn = window.directCut?.callMcpTool
    if (!fn) return
    try {
      const res = await fn('manage_voice_studio', { action: 'status' })
      if (!res?.ok || !res.data) return
      const d = res.data as unknown as VoiceStatusSnapshot
      if (d.config) {
        setIndexttsDir(d.config.indexttsDir || '')
        setVoxcpm2Dir(d.config.voxcpm2Dir || '')
        setAutoUnload(d.config.autoUnloadVram !== false)
      }
      setReadyFlags({ vox: Boolean(d.voxcpm2Ready), idx: Boolean(d.indexttsReady) })
      setStatusMsg(
        d.isolated
          ? isZh ? '隔离模式（未自动探测）' : 'Isolated (no auto-probe)'
          : `VoxCPM2: ${d.voxcpm2Ready ? 'OK' : '--'} · IndexTTS: ${d.indexttsReady ? d.indexttsVersion || 'OK' : '--'}`
      )
    } catch {
      // silent
    }
  }, [isZh])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  const pickInto = async (setter: (v: string) => void) => {
    const picker = window.directCut?.tela?.pickDirectory
    if (!picker) return
    const dir = await picker()
    if (dir) setter(dir)
  }

  const handleSave = async () => {
    const fn = window.directCut?.callMcpTool
    if (!fn || busy) return
    setBusy(true)
    try {
      const res = await fn('manage_voice_studio', {
        action: 'configure',
        indextts_dir: indexttsDir.trim(),
        voxcpm2_dir: voxcpm2Dir.trim(),
        auto_unload_vram: autoUnload
      })
      if (res?.ok) {
        onToast?.(isZh ? '配音引擎路径已保存' : 'Voice engine paths saved', 2200)
        await loadStatus()
      }
    } finally {
      setBusy(false)
    }
  }

  const handleUnload = async () => {
    const fn = window.directCut?.callMcpTool
    if (!fn || busy) return
    setBusy(true)
    try {
      await fn('manage_voice_studio', { action: 'unload' })
      onToast?.(isZh ? '已释放配音 Worker 显存' : 'Released voice worker VRAM', 2200)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="tela-subcard"
      data-testid="tela-voice-bridge-card"
      style={{
        marginTop: 12,
        padding: 12,
        borderRadius: 10,
        border: '1px solid var(--stroke)',
        background: 'var(--panel)',
        display: 'flex',
        flexDirection: 'column',
        gap: 8
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
          <StudioIcon name="mic" size={14} />
          <span>{isZh ? '本地配音与声纹引擎（VoxCPM2 + IndexTTS 2.5）' : 'Local Voice Studio (VoxCPM2 + IndexTTS 2.5)'}</span>
        </div>
        <span style={{ fontSize: 11, color: readyFlags.vox || readyFlags.idx ? 'var(--green, #22c55e)' : 'var(--text-faint)' }}>
          {statusMsg}
        </span>
      </div>

      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <span style={{ width: 92, fontSize: 11, color: 'var(--text-dim)' }}>VoxCPM2</span>
        <input
          className="input"
          style={{ flex: 1 }}
          data-testid="tela-voice-voxcpm-input"
          value={voxcpm2Dir}
          placeholder={isZh ? '本地 VoxCPM2 安装根目录（零捆绑）' : 'Local VoxCPM2 root directory'}
          onChange={(e) => setVoxcpm2Dir(e.target.value)}
        />
        <button type="button" className="tool-btn" onClick={() => void pickInto(setVoxcpm2Dir)}>
          {isZh ? '浏览' : 'Browse'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <span style={{ width: 92, fontSize: 11, color: 'var(--text-dim)' }}>IndexTTS 2.5</span>
        <input
          className="input"
          style={{ flex: 1 }}
          data-testid="tela-voice-indextts-input"
          value={indexttsDir}
          placeholder={isZh ? '本地 IndexTTS 安装根目录（零捆绑）' : 'Local IndexTTS root directory'}
          onChange={(e) => setIndexttsDir(e.target.value)}
        />
        <button type="button" className="tool-btn" onClick={() => void pickInto(setIndexttsDir)}>
          {isZh ? '浏览' : 'Browse'}
        </button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-dim)' }}>
          <input type="checkbox" checked={autoUnload} onChange={(e) => setAutoUnload(e.target.checked)} />
          <span>{isZh ? '空闲自动卸载常驻 Worker 释放显存' : 'Auto-unload idle workers to free VRAM'}</span>
        </label>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="tool-btn" disabled={busy} onClick={() => void handleUnload()}>
            {isZh ? '释放显存' : 'Unload VRAM'}
          </button>
          <button type="button" className="tool-btn primary" disabled={busy} onClick={() => void handleSave()}>
            {isZh ? '保存并探测' : 'Save & Probe'}
          </button>
        </div>
      </div>
    </div>
  )
}
