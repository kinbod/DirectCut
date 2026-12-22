// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import * as http from 'node:http'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !extname(specifier) &&
      context.parentURL?.startsWith('file:')
    ) {
      const parentDir = dirname(fileURLToPath(context.parentURL))
      const tsCandidate = resolve(parentDir, `${specifier}.ts`)
      if (existsSync(tsCandidate)) {
        return { url: pathToFileURL(tsCandidate).href, shortCircuit: true }
      }
    }
    return nextResolve(specifier, context)
  }
})

const {
  buildEnhancedLrcFromAlignedWords,
  isValidGgufFile,
  mapQwenAlignerLanguage,
  QwenAlignerClient
} = await import('../qwenAlignerClient')

function createTinyWav(path: string): void {
  const buf = Buffer.alloc(44 + 3200)
  buf.write('RIFF', 0, 'ascii')
  buf.writeUInt32LE(36 + 3200, 4)
  buf.write('WAVE', 8, 'ascii')
  buf.write('fmt ', 12, 'ascii')
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(16000, 24)
  buf.writeUInt32LE(32000, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36, 'ascii')
  buf.writeUInt32LE(3200, 40)
  writeFileSync(path, buf)
}

describe('QwenAlignerClient — zero-bundle Qwen3-ForcedAligner 0.6B integration', () => {
  it('enforces zero-probe isolation when DIRECTCUT_YUE2_CONFIG_PATH=none', async () => {
    const client = new QwenAlignerClient({
      env: { DIRECTCUT_YUE2_CONFIG_PATH: 'none' }
    })
    const st = client.getStatus()
    assert.equal(st.isolated, true)
    assert.equal(st.ready, false)
    assert.equal(st.serverReady, false)
    assert.equal(st.modelReady, false)

    const dl = await client.downloadModel({ confirmInstall: false })
    assert.equal(dl.status, 'PENDING_USER_CONFIRMATION')
  })

  it('maps language codes and rebuilds multi-line enhanced LRC without altering original lyrics', () => {
    assert.equal(mapQwenAlignerLanguage('zh', ''), 'Chinese')
    assert.equal(mapQwenAlignerLanguage('yue', ''), 'Cantonese')
    assert.equal(mapQwenAlignerLanguage('auto', '巷口旧电线绕着晴空'), 'Chinese')
    assert.equal(mapQwenAlignerLanguage('auto', 'さくらが舞う'), 'Japanese')
    assert.equal(mapQwenAlignerLanguage('auto', '사랑해'), 'Korean')
    assert.equal(mapQwenAlignerLanguage('auto', 'Neon lights glow'), 'English')

    const lyrics = [
      '[Verse 1]',
      '巷口旧电线',
      '',
      '[Chorus]',
      '盛夏晚风'
    ].join('\n')

    const aligned = [
      { word: '巷口', start: 14.20, end: 14.70 },
      { word: '旧', start: 14.70, end: 14.95 },
      { word: '电线', start: 14.95, end: 15.55 },
      { word: '盛夏', start: 54.00, end: 54.60 },
      { word: '晚风', start: 54.60, end: 55.20 }
    ]

    const lrc = buildEnhancedLrcFromAlignedWords(lyrics, aligned)
    const lines = lrc.trim().split('\n')
    assert.equal(lines.length, 2)
    assert.ok(lines[0].startsWith('[00:14.20]<00:14.20>巷<00:14.45>口<00:14.70>旧<00:14.95>电<00:15.25>线'), lines[0])
    assert.ok(lines[1].startsWith('[00:54.00]<00:54.00>盛<00:54.30>夏<00:54.60>晚<00:54.90>风'), lines[1])
  })

  it('runs end-to-end forced alignment against local /v1/audio/alignments HTTP mock', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dc-qwen-align-'))
    const wavPath = join(tmp, 'vocals.wav')
    createTinyWav(wavPath)

    let receivedMultipart = ''
    const srv = http.createServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ status: 'ok' }))
        return
      }
      if (req.url === '/v1/audio/alignments' && req.method === 'POST') {
        const chunks: Buffer[] = []
        req.on('data', (c: Buffer) => chunks.push(c))
        req.on('end', () => {
          receivedMultipart = Buffer.concat(chunks).toString('utf-8')
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(
            JSON.stringify({
              language: 'Chinese',
              words: [
                { word: '阵雨', start: 37.78, end: 38.40 },
                { word: '红砖', start: 39.80, end: 40.40 }
              ],
              timing: { elapsed_ms: 42 }
            })
          )
        })
        return
      }
      res.writeHead(404)
      res.end()
    })

    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()))
    const addr = srv.address()
    const port = typeof addr === 'object' && addr ? addr.port : 0

    try {
      const client = new QwenAlignerClient({
        env: {},
        modelsDir: tmp,
        baseUrlOverride: `http://127.0.0.1:${port}`
      })
      const out = await client.alignAudioWithLyrics({
        audioPath: wavPath,
        lyrics: '[Pre-Chorus]\n阵雨红砖',
        language: 'zh'
      })
      assert.equal(out.ok, true)
      assert.equal(out.language, 'Chinese')
      assert.equal(out.words.length, 2)
      assert.ok(out.lrcText.includes('[00:37.78]<00:37.78>阵<00:38.09>雨<00:39.80>红<00:40.10>砖'), out.lrcText)
      assert.ok(receivedMultipart.includes('name="language"'))
      assert.ok(receivedMultipart.includes('Chinese'))
      assert.ok(receivedMultipart.includes('name="model"'))
      assert.ok(receivedMultipart.includes('qwen3-align'))
    } finally {
      await new Promise<void>((r) => srv.close(() => r()))
      rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('enforces confirm_install gate and downloads + verifies SHA-256 & GGUF magic via TelaDownloadEngine', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dc-qwen-dl-'))
    const payload = Buffer.concat([Buffer.from('GGUF', 'ascii'), Buffer.alloc(65536, 0x5a)])
    const expectedSha = createHash('sha256').update(payload).digest('hex')

    const srv = http.createServer((req, res) => {
      if (req.method === 'HEAD') {
        res.writeHead(200, {
          'Content-Length': String(payload.length),
          'Accept-Ranges': 'bytes'
        })
        res.end()
        return
      }
      const range = req.headers.range
      if (range && range.startsWith('bytes=')) {
        const [aStr, bStr] = range.slice(6).split('-')
        const start = Number(aStr)
        const end = bStr ? Number(bStr) : payload.length - 1
        const slice = payload.subarray(start, end + 1)
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${payload.length}`,
          'Content-Length': String(slice.length),
          'Accept-Ranges': 'bytes'
        })
        res.end(slice)
        return
      }
      res.writeHead(200, { 'Content-Length': String(payload.length) })
      res.end(payload)
    })

    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()))
    const addr = srv.address()
    const port = typeof addr === 'object' && addr ? addr.port : 0

    try {
      const client = new QwenAlignerClient({
        env: {},
        modelsDir: tmp,
        allowLocalhostDownload: true,
        specOverride: {
          filename: 'qwen3-forced-aligner-test.gguf',
          bytes: payload.length,
          sha256: expectedSha,
          url: `http://127.0.0.1:${port}/qwen3-forced-aligner-test.gguf`
        }
      })

      // 1. 未确认时必须拦截
      const pending = await client.downloadModel({ confirmInstall: false })
      assert.equal(pending.ok, true)
      assert.equal(pending.status, 'PENDING_USER_CONFIRMATION')
      assert.equal(client.getStatus().modelReady, false)

      // 2. 显式确认后走 TelaDownloadEngine 断点续传 + SHA-256 + GGUF 魔数校验
      const installed = await client.downloadModel({ confirmInstall: true })
      assert.equal(installed.ok, true, installed.error)
      assert.equal(installed.status, 'INSTALLED')
      assert.equal(isValidGgufFile(installed.modelPath), true)
      assert.equal(client.getStatus().modelReady, true)

      // 3. 再次调用应秒返回 ALREADY_READY
      const again = await client.downloadModel({ confirmInstall: true })
      assert.equal(again.status, 'ALREADY_READY')
    } finally {
      await new Promise<void>((r) => srv.close(() => r()))
      rmSync(tmp, { recursive: true, force: true })
    }
  })
})
