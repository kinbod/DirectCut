// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * AI + offline hybrid songwriting service for DirectCut Music Studio.
 * Reuses DirectCut's configured MagicConfig (Ollama / LM Studio / OpenAI / Anthropic / Gemini)
 * when available, falling back cleanly to deterministic offline songwriting without failing.
 */

import {
  analyzeLyrics,
  buildOfflineSongDraft,
  type SongWriteRequest,
  type SongWriteResult
} from '../shared/songwritingEngine'
import type { MagicConfig } from '../shared/desktopContracts'

export interface SongwriterLlmDeps {
  loadConfig?: () => MagicConfig | null
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

function buildSongwriterSystemPrompt(language: string): string {
  const isZh = !language.toLowerCase().startsWith('en')
  if (isZh) {
    return [
      '你是一位擅长流行、民谣、电影配乐与独立音乐的中文词曲作者。',
      '请只返回严格 JSON 对象，不要包含 Markdown 代码块或多余解释。',
      'JSON 字段：{"title":"歌名","stylePrompt":"中文曲风与编曲描述","styleTags":["标签1","标签2","标签3","标签4"],"bpm":96,"keySignature":"G Major","lyrics":"使用[主歌]/[预副歌]/[副歌]/[桥段]分段的自然押韵歌词","suggestedLine":"如为单句改写或续写则返回对应句子"}。',
      '歌词须有真实画面感、自然押韵、每句 7-13 字适合演唱且无陈词滥调。'
    ].join('\n')
  }
  return [
    'You are an indie pop, folk, and cinematic songwriter.',
    'Return ONLY a strict JSON object with no markdown fences or commentary.',
    'Schema: {"title":"...","stylePrompt":"...","styleTags":["..."],"bpm":96,"keySignature":"G Major","lyrics":"[Verse]\\n...\\n\\n[Chorus]\\n...","suggestedLine":"..."}.',
    'Keep lines vivid, singable, and naturally rhymed.'
  ].join('\n')
}

function buildSongwriterUserPrompt(req: SongWriteRequest): string {
  if (req.mode === 'rewrite_section' || req.mode === 'polish_rhyme') {
    return [
      `任务：${req.mode === 'polish_rhyme' ? '优化押韵与唱速节奏' : '提升画面感重写以下歌词'}`,
      `当前歌名：${req.title || '未命名'}`,
      `当前风格：${req.stylePrompt || '校园清新流行'}`,
      `待改写句子：${req.targetLine || ''}`,
      `完整上下文歌词：\n${req.lyrics || ''}`,
      '请在保留原歌名和整体基调的前提下，返回更新后的完整 lyrics 以及单句 suggestedLine。'
    ].join('\n')
  }
  if (req.mode === 'continue_section') {
    return [
      '任务：沿着当前歌词情绪与韵脚自然续写 2 到 4 句。',
      `当前歌名：${req.title || '未命名'}`,
      `当前风格：${req.stylePrompt || '校园清新流行'}`,
      `当前歌词：\n${req.lyrics || ''}`,
      '请返回拼接后的完整 lyrics，并在 suggestedLine 中放新续写的句子。'
    ].join('\n')
  }
  return [
    '任务：根据灵感创作一首结构完整、情绪有起伏的原创歌曲。',
    `灵感主题：${req.inspiration || req.title || '夏末校园与晚风'}`,
    `偏好曲风：${req.stylePrompt || '温暖木吉他与渐强副歌'}`,
    `语种：${req.language || 'zh-CN'}`,
    `目标 BPM：${req.bpm || 96}，调性：${req.keySignature || 'G Major'}`
  ].join('\n')
}

function tryExtractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  try {
    const parsed = JSON.parse(cleaned)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
  } catch {
    const first = cleaned.indexOf('{')
    const last = cleaned.lastIndexOf('}')
    if (first >= 0 && last > first) {
      try {
        const parsed = JSON.parse(cleaned.slice(first, last + 1))
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
      } catch {
        return null
      }
    }
    return null
  }
}

async function callConfiguredLlmText(
  cfg: MagicConfig,
  systemPrompt: string,
  userPrompt: string,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<{ text: string; providerLabel: string } | null> {
  const provider = String(cfg.provider || '')
  const model = (cfg.model || '').trim()
  if (!model || provider === 'claude-cli' || provider === 'codex-cli') return null

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    if (provider === 'anthropic') {
      const apiKey = (cfg.apiKey || '').trim()
      if (!apiKey) return null
      const base = (cfg.baseUrl || 'https://api.anthropic.com').replace(/\/+$/, '')
      const res = await fetchImpl(`${base}/v1/messages`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model,
          max_tokens: 1200,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }]
        }),
        signal: ctrl.signal
      })
      if (!res.ok) return null
      const data = (await res.json()) as { content?: Array<{ type?: string; text?: string }> }
      const text = (data.content || [])
        .filter((b) => b.type === 'text' && typeof b.text === 'string')
        .map((b) => b.text)
        .join('\n')
      return text.trim() ? { text, providerLabel: `Anthropic/${model}` } : null
    }

    if (provider === 'gemini') {
      const apiKey = (cfg.apiKey || '').trim()
      if (!apiKey) return null
      const base = (cfg.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '')
      const res = await fetchImpl(
        `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.85, maxOutputTokens: 1200 }
          }),
          signal: ctrl.signal
        }
      )
      if (!res.ok) return null
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      }
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || ''
      return text.trim() ? { text, providerLabel: `Gemini/${model}` } : null
    }

    // OpenAI / Ollama / LM Studio / custom OpenAI-compatible endpoint
    const isLocal = provider === 'ollama' || provider === 'lmstudio'
    const apiKey = (cfg.apiKey || '').trim()
    if (!isLocal && !apiKey) return null
    const defaultBase =
      provider === 'ollama'
        ? 'http://127.0.0.1:11434/v1'
        : provider === 'lmstudio'
          ? 'http://127.0.0.1:1234/v1'
          : 'https://api.openai.com/v1'
    const base = (cfg.baseUrl || defaultBase).replace(/\/+$/, '')
    const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
    const headers: Record<string, string> = { 'content-type': 'application/json' }
    if (apiKey) headers.authorization = `Bearer ${apiKey}`
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.85,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      }),
      signal: ctrl.signal
    })
    if (!res.ok) return null
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const text = data.choices?.[0]?.message?.content || ''
    return text.trim() ? { text, providerLabel: `${provider}/${model}` } : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function writeSongWithAiOrOffline(
  req: SongWriteRequest,
  deps: SongwriterLlmDeps = {}
): Promise<SongWriteResult> {
  if (req.mode === 'analyze_lyrics') {
    return buildOfflineSongDraft(req)
  }

  const fallback = buildOfflineSongDraft(req)
  let cfg: MagicConfig | null = null
  try {
    cfg = deps.loadConfig ? deps.loadConfig() : null
  } catch {
    cfg = null
  }
  if (!cfg) return fallback

  const fetchImpl = deps.fetchImpl ?? globalThis.fetch
  if (typeof fetchImpl !== 'function') return fallback

  const llmRes = await callConfiguredLlmText(
    cfg,
    buildSongwriterSystemPrompt(req.language || 'zh-CN'),
    buildSongwriterUserPrompt(req),
    fetchImpl,
    deps.timeoutMs ?? 25_000
  )
  if (!llmRes) return fallback

  const parsed = tryExtractJsonObject(llmRes.text)
  if (!parsed) return fallback

  const lyrics = typeof parsed.lyrics === 'string' && parsed.lyrics.trim() ? parsed.lyrics.trim() : fallback.lyrics
  const bpm =
    typeof parsed.bpm === 'number' && Number.isFinite(parsed.bpm) && parsed.bpm >= 50 && parsed.bpm <= 200
      ? Math.round(parsed.bpm)
      : fallback.bpm
  const title = typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : fallback.title
  const stylePrompt =
    typeof parsed.stylePrompt === 'string' && parsed.stylePrompt.trim()
      ? parsed.stylePrompt.trim()
      : fallback.stylePrompt
  const styleTags =
    Array.isArray(parsed.styleTags) && parsed.styleTags.length > 0
      ? parsed.styleTags.map((x) => String(x).trim()).filter(Boolean).slice(0, 6)
      : fallback.styleTags
  const keySignature =
    typeof parsed.keySignature === 'string' && parsed.keySignature.trim()
      ? parsed.keySignature.trim()
      : fallback.keySignature
  const suggestedLine =
    typeof parsed.suggestedLine === 'string' && parsed.suggestedLine.trim()
      ? parsed.suggestedLine.trim()
      : undefined

  return {
    ok: true,
    mode: req.mode,
    source: 'llm',
    providerLabel: llmRes.providerLabel,
    title,
    stylePrompt,
    styleTags,
    bpm,
    keySignature,
    chordPresetId: fallback.chordPresetId,
    lyrics,
    ...(suggestedLine ? { suggestedLine } : {}),
    audit: analyzeLyrics(lyrics, bpm)
  }
}
