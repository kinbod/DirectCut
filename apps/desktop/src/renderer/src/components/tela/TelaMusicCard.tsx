// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useState } from 'react'
import type { MusicBridgePickDirResult, Yue2StatusSnapshot } from '../../../../shared/musicStudioTypes'
import { StudioIcon } from '../Icons'

export interface TelaMusicCardProps {
  isZh: boolean
  onToast?: (msg: string, ms?: number) => void
}

interface MusicBridgeApi {
  pickDir?: () => Promise<MusicBridgePickDirResult | string | null>
  getStatus?: () => Promise<Yue2StatusSnapshot>
}

export const TelaMusicCard: React.FC<TelaMusicCardProps> = ({ isZh, onToast }) => {
  const [installDir, setInstallDir] = useState('')
  const [mcpUrl, setMcpUrl] = useState('http://127.0.0.1:8791/mcp')
  const [autoPauseVram, setAutoPauseVram] = useState(true)
  const [statusText, setStatusText] = useState('')
  const [statusOk, setStatusOk] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)

  const getMusicBridge = (): MusicBridgeApi | undefined =>
    (window.directCut as unknown as { music?: MusicBridgeApi } | undefined)?.music

  const loadConfig = useCallback(async () => {
    const callTool = window.directCut?.callMcpTool
    if (!callTool) return
    try {
      const res = await callTool('manage_music_studio', { action: 'status' })
      if (!res?.ok || !res.data) return
      const d = res.data as Partial<Yue2StatusSnapshot> & Record<string, unknown>
      if (d.config?.installDir !== undefined) setInstallDir(d.config.installDir)
      else if (typeof d.install_dir === 'string') setInstallDir(d.install_dir)
      else if (typeof d.installDir === 'string') setInstallDir(d.installDir)
      if (d.config?.mcpUrl) setMcpUrl(d.config.mcpUrl)
      else if (typeof d.mcp_url === 'string' && d.mcp_url) setMcpUrl(d.mcp_url)
      else if (typeof d.mcpUrl === 'string' && d.mcpUrl) setMcpUrl(d.mcpUrl)
      if (typeof d.config?.autoPauseVram === 'boolean') setAutoPauseVram(d.config.autoPauseVram)
      else if (typeof d.auto_pause_vram === 'boolean') setAutoPauseVram(d.auto_pause_vram)
      else if (typeof d.autoPauseVram === 'boolean') setAutoPauseVram(d.autoPauseVram)
      const reachable = Boolean(d.reachable || d.online)
      setStatusOk(reachable)
      setStatusText(
        reachable
          ? isZh
            ? 'YuE2 服务在线'
            : 'YuE2 service online'
          : isZh
            ? '未连接到 YuE2 服务'
            : 'YuE2 service unreachable'
      )
    } catch {
      // keep defaults silently
    }
  }, [isZh])

  useEffect(() => {
    void loadConfig()
  }, [loadConfig])

  const handlePickDir = async () => {
    const musicPicker = getMusicBridge()?.pickDir
    if (musicPicker) {
      const picked = await musicPicker()
      if (typeof picked === 'string' && picked) {
        setInstallDir(picked)
      } else if (picked && typeof picked === 'object' && !picked.canceled && picked.dirPath) {
        setInstallDir(picked.dirPath)
      }
      return
    }
    const telaPicker = window.directCut?.tela?.pickDirectory
    if (!telaPicker) {
      onToast?.(isZh ? '当前环境不支持目录选择' : 'Directory picker unavailable', 2800)
      return
    }
    const dir = await telaPicker()
    if (dir) setInstallDir(dir)
  }

  const handleSave = async () => {
    const callTool = window.directCut?.callMcpTool
    if (!callTool || busy) return
    setBusy(true)
    try {
      const res = await callTool('manage_music_studio', {
        action: 'configure',
        install_dir: installDir.trim(),
        mcp_url: mcpUrl.trim() || 'http://127.0.0.1:8791/mcp',
        auto_pause_vram: autoPauseVram
      })
      if (!res?.ok) {
        const msg = res?.error || (isZh ? '保存 YuE2 外挂配置失败' : 'Failed to save YuE2 bridge config')
        setStatusOk(false)
        setStatusText(msg)
        onToast?.(msg, 3200)
        return
      }
      const msg = isZh ? 'YuE2 Studio 外挂配置已保存' : 'YuE2 Studio bridge config saved'
      setStatusOk(true)
      setStatusText(msg)
      onToast?.(msg, 2400)
    } finally {
      setBusy(false)
    }
  }

  const handleProbe = async () => {
    const callTool = window.directCut?.callMcpTool
    if (!callTool || busy) return
    setBusy(true)
    try {
      const res = await callTool('manage_music_studio', {
        action: 'status',
        install_dir: installDir.trim() || undefined,
        mcp_url: mcpUrl.trim() || undefined
      })
      const d = (res?.data ?? {}) as Record<string, unknown>
      const reachable = Boolean(res?.ok && (d.reachable || d.online))
      setStatusOk(reachable)
      const msg = reachable
        ? isZh
          ? `连通正常 (${mcpUrl.trim() || 'http://127.0.0.1:8791/mcp'})`
          : `Connected (${mcpUrl.trim() || 'http://127.0.0.1:8791/mcp'})`
        : res?.error || (isZh ? '未能连接到 YuE2 Studio 服务' : 'Unable to reach YuE2 Studio service')
      setStatusText(msg)
      onToast?.(msg, 2600)
    } finally {
      setBusy(false)
    }
  }

  const handlePauseVram = async () => {
    const callTool = window.directCut?.callMcpTool
    if (!callTool || busy) return
    setBusy(true)
    try {
      const res = await callTool('manage_music_studio', { action: 'engine_pause' })
      if (!res?.ok) {
        const msg = res?.error || (isZh ? '释放显存失败' : 'Failed to release VRAM')
        setStatusOk(false)
        setStatusText(msg)
        onToast?.(msg, 3000)
        return
      }
      const msg = isZh ? '已调用 engine_pause 释放约 12.7 GB 显存' : 'Called engine_pause to free ~12.7 GB VRAM'
      setStatusOk(true)
      setStatusText(msg)
      onToast?.(msg, 2600)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      data-testid="tela-yue2-bridge-card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 9,
        padding: 12,
        borderRadius: 10,
        border: '1px solid var(--stroke)',
        background: 'var(--panel)',
        color: 'var(--text)',
        marginTop: 4
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 12.5 }}>
          <StudioIcon name="music" size={14} />
          <span>{isZh ? 'YuE2 Studio 外挂配乐引擎' : 'YuE2 Studio External Music Engine'}</span>
        </div>
        {statusText && (
          <span
            className="mono"
            style={{
              fontSize: 10.5,
              color: statusOk === true ? 'var(--green)' : statusOk === false ? 'var(--red)' : 'var(--text-dim)'
            }}
          >
            {statusText}
          </span>
        )}
      </div>

      <div style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.45 }}>
        {isZh
          ? '不捆绑任何模型权重；配置本机 YuE2 Studio 目录与 MCP 端点后即可在「资产 → 配乐工坊」调用原创词曲、ABC 乐谱、BS-RoFormer 干声与卡拉 OK 对齐。'
          : 'No bundled weights. Configure a local YuE2 Studio directory and MCP endpoint to enable songwriting, ABC scores, BS-RoFormer stems, and karaoke alignment.'}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <label style={{ fontSize: 11, color: 'var(--text-dim)', fontWeight: 600 }}>
          {isZh ? '外挂安装目录' : 'Install Directory'}
        </label>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="text"
            className="inspector-input mono"
            data-testid="tela-yue2-dir-input"
            style={{ flex: 1, minWidth: 0, height: 28, fontSize: 11.5 }}
            placeholder={isZh ? '选择本机 YuE2 Studio 根目录…' : 'Select local YuE2 Studio root directory…'}
            value={installDir}
            onChange={(e) => setInstallDir(e.target.value)}
          />
          <button
            type="button"
            className="tool-btn"
            data-testid="tela-yue2-browse-btn"
            style={{ height: 28 }}
            disabled={busy}
            onClick={() => void handlePickDir()}
          >
            <StudioIcon name="folder" size={12} />
            <span>{isZh ? '浏览' : 'Browse'}</span>
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <label style={{ fontSize: 11, color: 'var(--text-dim)', fontWeight: 600 }}>
          {isZh ? 'MCP 服务端点' : 'MCP Endpoint'}
        </label>
        <input
          type="text"
          className="inspector-input mono"
          data-testid="tela-yue2-url-input"
          style={{ height: 28, fontSize: 11.5 }}
          value={mcpUrl}
          placeholder="http://127.0.0.1:8791/mcp"
          onChange={(e) => setMcpUrl(e.target.value)}
        />
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, cursor: 'pointer' }}>
        <input
          type="checkbox"
          data-testid="tela-yue2-autopause-checkbox"
          checked={autoPauseVram}
          onChange={(e) => setAutoPauseVram(e.target.checked)}
        />
        <span>
          {isZh
            ? '导出后自动 engine_pause 释放 ~12.7 GB 显存'
            : 'Auto-call engine_pause after export to free ~12.7 GB VRAM'}
        </span>
      </label>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="tool-btn"
          data-testid="tela-yue2-probe-btn"
          disabled={busy}
          onClick={() => void handleProbe()}
        >
          <StudioIcon name="refresh" size={12} />
          <span>{isZh ? '连通性探测' : 'Probe'}</span>
        </button>
        <button
          type="button"
          className="tool-btn"
          data-testid="tela-yue2-pause-btn"
          disabled={busy}
          onClick={() => void handlePauseVram()}
        >
          <StudioIcon name="pause" size={12} />
          <span>{isZh ? '一键释放显存' : 'Release VRAM'}</span>
        </button>
        <button
          type="button"
          className="pill-btn"
          data-testid="tela-yue2-save-btn"
          disabled={busy}
          onClick={() => void handleSave()}
        >
          <StudioIcon name="save" size={12} />
          <span>{isZh ? '保存配置' : 'Save'}</span>
        </button>
      </div>
    </div>
  )
}
