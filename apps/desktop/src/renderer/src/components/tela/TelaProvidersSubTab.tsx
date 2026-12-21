// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useState } from 'react'
import { StudioIcon } from '../Icons'

type ProviderKind = 'tela_remote' | 'openai_compatible' | 'ollama_local' | 'rest_video_async'

interface MaskedProvider {
  id: string
  name: string
  kind: ProviderKind
  baseUrl: string
  hasApiKey: boolean
  apiKeyMasked: string
  defaultImageModel: string
  defaultVideoModel: string
  defaultVlmModel: string
  defaultTtsModel: string
  capabilities: string[]
  enabled: boolean
  notes?: string
}

interface ProviderRouting {
  imageProviderId: string
  videoProviderId: string
  vlmProviderId: string
  ttsProviderId: string
  preferLocal: boolean
}

export interface TelaProvidersSubTabProps {
  isZh: boolean
  onToast?: (msg: string, ms?: number) => void
}

const DEFAULT_FORM = {
  id: '',
  name: '',
  kind: 'openai_compatible' as ProviderKind,
  baseUrl: 'http://127.0.0.1:11434',
  apiKey: '',
  defaultImageModel: '',
  defaultVideoModel: '',
  defaultVlmModel: '',
  defaultTtsModel: '',
  enabled: true
}

function defaultCapsForKind(kind: ProviderKind): string[] {
  if (kind === 'tela_remote') return ['image', 'video']
  if (kind === 'ollama_local') return ['vlm']
  if (kind === 'rest_video_async') return ['video']
  return ['image', 'vlm', 'tts']
}

export const TelaProvidersSubTab: React.FC<TelaProvidersSubTabProps> = ({ isZh, onToast }) => {
  const [providers, setProviders] = useState<MaskedProvider[]>([])
  const [routing, setRouting] = useState<ProviderRouting>({
    imageProviderId: '',
    videoProviderId: '',
    vlmProviderId: '',
    ttsProviderId: '',
    preferLocal: true
  })
  const [configPath, setConfigPath] = useState('')
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [probeMsg, setProbeMsg] = useState<Record<string, { ok: boolean; text: string }>>({})
  const [form, setForm] = useState(DEFAULT_FORM)

  const callProviders = useCallback(async <T,>(args: Record<string, unknown>): Promise<{ ok: boolean; data?: T; error?: string }> => {
    const api = (window as unknown as { directStudio?: { callTool?: <R>(name: string, a: Record<string, unknown>) => Promise<{ ok: boolean; data?: R; error?: string }> } }).directStudio
    if (!api?.callTool) {
      return { ok: false, error: isZh ? '未检测到 DirectCut 桌面桥接' : 'DirectCut bridge unavailable' }
    }
    return api.callTool<T>('manage_providers', args)
  }, [isZh])

  const loadStore = useCallback(async () => {
    setLoading(true)
    try {
      const res = await callProviders<{
        providers?: MaskedProvider[]
        routing?: ProviderRouting
        configPath?: string
      }>({ action: 'list' })
      if (res.ok && res.data) {
        setProviders(Array.isArray(res.data.providers) ? res.data.providers : [])
        if (res.data.routing) setRouting(res.data.routing)
        if (res.data.configPath) setConfigPath(res.data.configPath)
      }
    } finally {
      setLoading(false)
    }
  }, [callProviders])

  useEffect(() => {
    void loadStore()
  }, [loadStore])

  const handleSaveProvider = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.baseUrl.trim()) {
      onToast?.(isZh ? '请输入 http:// 或 https:// 协议的服务地址' : 'Enter a valid http:// or https:// base URL', 2800)
      return
    }
    setBusyId('save')
    try {
      const payload = {
        id: form.id.trim() || undefined,
        name: form.name.trim() || form.id.trim() || form.kind,
        kind: form.kind,
        baseUrl: form.baseUrl.trim(),
        apiKey: form.apiKey.trim() || undefined,
        defaultImageModel: form.defaultImageModel.trim(),
        defaultVideoModel: form.defaultVideoModel.trim(),
        defaultVlmModel: form.defaultVlmModel.trim(),
        defaultTtsModel: form.defaultTtsModel.trim(),
        capabilities: defaultCapsForKind(form.kind),
        enabled: form.enabled
      }
      const res = await callProviders({ action: 'upsert', provider: payload })
      if (!res.ok) {
        onToast?.(res.error || (isZh ? '保存算力网关失败' : 'Failed saving provider'), 3200)
        return
      }
      setForm(DEFAULT_FORM)
      await loadStore()
      onToast?.(isZh ? '已保存算力网关配置（密钥仅存本机）' : 'Provider saved (key stored locally only)', 2400)
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (id: string) => {
    setBusyId(id)
    try {
      const res = await callProviders({ action: 'delete', providerId: id })
      if (res.ok) {
        await loadStore()
        onToast?.(isZh ? '已移除网关配置' : 'Provider deleted', 2000)
      } else {
        onToast?.(res.error || 'Delete failed', 2800)
      }
    } finally {
      setBusyId(null)
    }
  }

  const handleTest = async (id: string) => {
    setBusyId(`test:${id}`)
    try {
      const res = await callProviders<{ ok?: boolean; latencyMs?: number; modelCount?: number; statusCode?: number; error?: string }>({
        action: 'test_connection',
        providerId: id,
        timeoutMs: 5000
      })
      const d = res.data
      if (res.ok && d?.ok) {
        setProbeMsg((prev) => ({
          ...prev,
          [id]: {
            ok: true,
            text: isZh
              ? `连通正常 · ${d.latencyMs ?? 0}ms · ${d.modelCount ?? 0} 个模型`
              : `Connected · ${d.latencyMs ?? 0}ms · ${d.modelCount ?? 0} models`
          }
        }))
      } else {
        setProbeMsg((prev) => ({
          ...prev,
          [id]: {
            ok: false,
            text: d?.error || res.error || (isZh ? '无法连接目标网关' : 'Connection failed')
          }
        }))
      }
    } finally {
      setBusyId(null)
    }
  }

  const handleSaveRouting = async (next: ProviderRouting) => {
    setRouting(next)
    const res = await callProviders({ action: 'set_routing', routing: next })
    if (res.ok) {
      onToast?.(isZh ? '已更新任务路由策略' : 'Task routing updated', 1800)
    } else {
      onToast?.(res.error || 'Failed updating routing', 2800)
    }
  }

  const kindLabel = (kind: ProviderKind) => {
    if (kind === 'tela_remote') return isZh ? '局域网远程 Tela' : 'LAN Remote Tela'
    if (kind === 'ollama_local') return isZh ? '本地 Ollama 多模态' : 'Local Ollama VLM'
    if (kind === 'rest_video_async') return isZh ? '通用异步视频 REST' : 'Async Video REST'
    return isZh ? 'OpenAI 兼容接口' : 'OpenAI-Compatible'
  }

  return (
    <div data-testid="tela-providers-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div
        style={{
          padding: '10px 12px',
          borderRadius: 9,
          background: 'var(--panel)',
          border: '1px solid var(--hairline)',
          display: 'flex',
          flexDirection: 'column',
          gap: 6
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ fontWeight: 600, fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <StudioIcon name="bolt" size={14} style={{ color: 'var(--accent)' }} />
            {isZh ? '双轨算力网关 (本地 / 局域网 / BYOK)' : 'Dual-Track AI Providers (Local / LAN / BYOK)'}
          </span>
          <button type="button" className="btn btn-xs" disabled={loading} onClick={() => void loadStore()}>
            <StudioIcon name="refresh" size={12} /> {isZh ? '刷新' : 'Refresh'}
          </button>
        </div>
        <div className="settings-hint">
          {isZh
            ? '支持局域网远程 GPU 服务器、Ollama 多模态拉片及任意 OpenAI 兼容端点。API Key 仅脱敏保存在本机配置文件，绝不写入 .dcut / .room 工程。'
            : 'Connect LAN GPU servers, local Ollama VLM, or any OpenAI-compatible endpoint. API keys are masked and stored locally only—never inside .dcut/.room projects.'}
        </div>
        {configPath && (
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
            {configPath}
          </div>
        )}
      </div>

      {/* Routing Preferences */}
      <div
        style={{
          padding: '10px 12px',
          borderRadius: 9,
          background: 'var(--panel)',
          border: '1px solid var(--hairline)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8
        }}
      >
        <div style={{ fontWeight: 600, fontSize: 12 }}>
          {isZh ? '默认任务路由' : 'Default Task Routing'}
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={routing.preferLocal}
            onChange={(e) => void handleSaveRouting({ ...routing, preferLocal: e.target.checked })}
          />
          <span>
            {isZh
              ? '优先使用本机已安装的 Tela 引擎（未安装或显式指定时自动切换网关）'
              : 'Prefer local Tela engine when available (fallback to configured provider otherwise)'}
          </span>
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
          {(['image', 'video', 'vlm', 'tts'] as const).map((cap) => {
            const key = `${cap}ProviderId` as keyof Omit<ProviderRouting, 'preferLocal'>
            const label =
              cap === 'image'
                ? isZh ? '生图网关' : 'Image'
                : cap === 'video'
                  ? isZh ? '生视频网关' : 'Video'
                  : cap === 'vlm'
                    ? isZh ? '拉片/Remix VLM' : 'VLM / Remix'
                    : isZh ? '配音 TTS' : 'TTS'
            return (
              <label key={cap} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
                <span style={{ color: 'var(--text-dim)' }}>{label}</span>
                <select
                  className="input"
                  value={routing[key]}
                  onChange={(e) => void handleSaveRouting({ ...routing, [key]: e.target.value })}
                >
                  <option value="">{isZh ? '自动选择' : 'Auto'}</option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name || p.id}
                    </option>
                  ))}
                </select>
              </label>
            )
          })}
        </div>
      </div>

      {/* Existing Providers List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {providers.length === 0 ? (
          <div style={{ padding: 14, borderRadius: 9, border: '1px dashed var(--hairline)', color: 'var(--text-faint)', fontSize: 12, textAlign: 'center' }}>
            {isZh ? '尚未配置任何外部或局域网算力网关。在下方添加一个即可使用。' : 'No providers configured yet. Add one below to enable LAN or BYOK routing.'}
          </div>
        ) : (
          providers.map((p) => {
            const probe = probeMsg[p.id]
            return (
              <div
                key={p.id}
                data-testid={`provider-card-${p.id}`}
                style={{
                  padding: '10px 12px',
                  borderRadius: 9,
                  background: 'var(--panel)',
                  border: '1px solid var(--hairline)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <strong style={{ fontSize: 12.5 }}>{p.name || p.id}</strong>
                    <span className="wb-pill">{kindLabel(p.kind)}</span>
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                      {p.hasApiKey ? p.apiKeyMasked : (isZh ? '无密钥' : 'No Key')}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-xs"
                      data-testid="btn-provider-test"
                      disabled={busyId === `test:${p.id}`}
                      onClick={() => void handleTest(p.id)}
                    >
                      {busyId === `test:${p.id}` ? (isZh ? '探测中...' : 'Testing...') : (isZh ? '测试连通' : 'Test')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-xs"
                      onClick={() =>
                        setForm({
                          id: p.id,
                          name: p.name,
                          kind: p.kind,
                          baseUrl: p.baseUrl,
                          apiKey: p.apiKeyMasked || '',
                          defaultImageModel: p.defaultImageModel,
                          defaultVideoModel: p.defaultVideoModel,
                          defaultVlmModel: p.defaultVlmModel,
                          defaultTtsModel: p.defaultTtsModel,
                          enabled: p.enabled
                        })
                      }
                    >
                      {isZh ? '编辑' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-xs"
                      style={{ color: 'var(--red)' }}
                      disabled={busyId === p.id}
                      onClick={() => void handleDelete(p.id)}
                    >
                      {isZh ? '删除' : 'Delete'}
                    </button>
                  </div>
                </div>
                <div className="mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>{p.baseUrl}</div>
                {probe && (
                  <div style={{ fontSize: 11, color: probe.ok ? 'var(--green)' : 'var(--red)' }}>
                    {probe.text}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* Add / Update Form */}
      <form
        onSubmit={(e) => void handleSaveProvider(e)}
        style={{
          padding: '10px 12px',
          borderRadius: 9,
          background: 'var(--panel)',
          border: '1px solid var(--hairline)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8
        }}
      >
        <div style={{ fontWeight: 600, fontSize: 12 }}>
          {form.id ? (isZh ? `编辑网关：${form.id}` : `Edit Provider: ${form.id}`) : (isZh ? '添加新算力网关' : 'Add Provider')}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
          <input
            className="input"
            data-testid="input-provider-id"
            placeholder={isZh ? 'ID (如 lan-gpu)' : 'ID (e.g. lan-gpu)'}
            value={form.id}
            onChange={(e) => setForm((f) => ({ ...f, id: e.target.value }))}
          />
          <input
            className="input"
            placeholder={isZh ? '显示名称' : 'Display name'}
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
          <select
            className="input"
            value={form.kind}
            onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as ProviderKind }))}
          >
            <option value="openai_compatible">{kindLabel('openai_compatible')}</option>
            <option value="tela_remote">{kindLabel('tela_remote')}</option>
            <option value="ollama_local">{kindLabel('ollama_local')}</option>
            <option value="rest_video_async">{kindLabel('rest_video_async')}</option>
          </select>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8 }}>
          <input
            className="input"
            data-testid="input-provider-url"
            placeholder="http://192.168.1.50:8000"
            value={form.baseUrl}
            onChange={(e) => setForm((f) => ({ ...f, baseUrl: e.target.value }))}
          />
          <input
            className="input"
            type="password"
            placeholder={isZh ? 'API Key (可选，留空保持)' : 'API Key (optional)'}
            value={form.apiKey}
            onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))}
          />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
          <input
            className="input"
            placeholder={isZh ? '生图模型名' : 'Image model'}
            value={form.defaultImageModel}
            onChange={(e) => setForm((f) => ({ ...f, defaultImageModel: e.target.value }))}
          />
          <input
            className="input"
            placeholder={isZh ? '视频模型名' : 'Video model'}
            value={form.defaultVideoModel}
            onChange={(e) => setForm((f) => ({ ...f, defaultVideoModel: e.target.value }))}
          />
          <input
            className="input"
            placeholder={isZh ? 'VLM 模型名' : 'VLM model'}
            value={form.defaultVlmModel}
            onChange={(e) => setForm((f) => ({ ...f, defaultVlmModel: e.target.value }))}
          />
          <input
            className="input"
            placeholder={isZh ? 'TTS 模型名' : 'TTS model'}
            value={form.defaultTtsModel}
            onChange={(e) => setForm((f) => ({ ...f, defaultTtsModel: e.target.value }))}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
          {form.id && (
            <button type="button" className="btn btn-xs" onClick={() => setForm(DEFAULT_FORM)}>
              {isZh ? '取消编辑' : 'Cancel'}
            </button>
          )}
          <button
            type="submit"
            className="btn btn-accent btn-xs"
            data-testid="btn-provider-save"
            disabled={busyId === 'save'}
          >
            {busyId === 'save' ? (isZh ? '保存中...' : 'Saving...') : (isZh ? '保存网关' : 'Save Provider')}
          </button>
        </div>
      </form>
    </div>
  )
}
