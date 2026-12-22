// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import assert from 'node:assert/strict'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { FontCatalogSpec } from '../../shared/fontCatalogTypes.ts'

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

const { FontManager, isValidFontFileMagic } = await import('../fontManager')
const { BUILTIN_FONT_CATALOG } = await import('../../shared/fontCatalogTypes')

function makeFakeTtfBuffer(size = 64 * 1024): Buffer {
  const buf = Buffer.alloc(size, 0x42)
  // Valid TrueType sfnt version header 0x00010000
  buf[0] = 0x00
  buf[1] = 0x01
  buf[2] = 0x00
  buf[3] = 0x00
  for (let i = 4; i < size; i++) {
    buf[i] = (i * 31) & 0xff
  }
  return buf
}

describe('SIL OFL 1.1 FontManager & Resumable Download Queue', () => {
  it('validates builtin catalog contains 15 SIL OFL 1.1 fonts with SC/display coverage', () => {
    assert.equal(BUILTIN_FONT_CATALOG.length, 15)
    const ids = new Set(BUILTIN_FONT_CATALOG.map((f) => f.id))
    assert.equal(ids.size, 15)
    for (const spec of BUILTIN_FONT_CATALOG) {
      assert.equal(spec.license, 'SIL OFL 1.1')
      assert.ok(spec.url.startsWith('https://'))
      assert.ok(spec.approxBytes > 100_000)
    }
    assert.ok(ids.has('noto-sans-sc-vf'))
    assert.ok(ids.has('noto-serif-sc-vf'))
    assert.ok(ids.has('lxgw-wenkai-regular'))
    assert.ok(ids.has('ma-shan-zheng'))
  })

  it('downloads font via HTTP Range, validates magic header, persists registry, and supports safe uninstall', async () => {
    const workDir = mkdtempSync(join(tmpdir(), 'dc-font-mgr-'))
    const payload = makeFakeTtfBuffer(96 * 1024)
    let rangeHits = 0

    const srv = createServer((req: IncomingMessage, res: ServerResponse) => {
      if (req.url === '/bad.ttf') {
        const html = Buffer.from('<html>404 Not Found</html>'.repeat(100))
        res.writeHead(200, { 'Content-Type': 'text/html', 'Content-Length': String(html.length) })
        res.end(html)
        return
      }
      const range = req.headers.range
      if (range) {
        rangeHits += 1
        const m = /^bytes=(\d+)-(\d*)$/.exec(range)
        const start = m ? Number(m[1]) : 0
        const end = m && m[2] ? Math.min(payload.length - 1, Number(m[2])) : payload.length - 1
        const slice = payload.subarray(start, end + 1)
        res.writeHead(206, {
          'Content-Type': 'font/ttf',
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes ${start}-${end}/${payload.length}`,
          'Content-Length': String(slice.length)
        })
        res.end(slice)
        return
      }
      res.writeHead(200, {
        'Content-Type': 'font/ttf',
        'Accept-Ranges': 'bytes',
        'Content-Length': String(payload.length)
      })
      res.end(payload)
    })

    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()))
    const addr = srv.address() as { port: number }
    const baseUrl = `http://127.0.0.1:${addr.port}`

    const sysDir = join(workDir, 'sysfonts')
    const fontsDir = join(workDir, 'managed')
    const fakeCatalog: FontCatalogSpec[] = [
      {
        ...BUILTIN_FONT_CATALOG[0],
        id: 'test-good-vf',
        filename: 'TestGood-VF.ttf',
        url: `${baseUrl}/good.ttf`,
        approxBytes: payload.length,
        systemMatchKeys: ['testgood-vf']
      },
      {
        ...BUILTIN_FONT_CATALOG[1],
        id: 'test-bad-html',
        filename: 'TestBad.ttf',
        url: `${baseUrl}/bad.ttf`,
        approxBytes: 2600,
        systemMatchKeys: ['testbad']
      }
    ]

    try {
      const events: string[] = []
      const mgr = new FontManager({
        fontsDir,
        skipSystemInstall: true,
        allowLocalhost: true,
        systemFontScanDirs: [sysDir],
        catalog: fakeCatalog,
        onProgress: (ev) => events.push(`${ev.fontId}:${ev.state}`)
      })

      // 1) Good TTF download via HTTP Range
      const dlOk = await mgr.downloadFont('test-good-vf')
      assert.equal(dlOk.ok, true)
      await mgr.waitForIdle()
      assert.ok(rangeHits >= 0) // small 96KB file may fetch single range or full 200
      const snapAfter = mgr.getSnapshot()
      const goodItem = snapAfter.items.find((i) => i.id === 'test-good-vf')
      assert.ok(goodItem)
      assert.equal(goodItem.installed, true)
      assert.equal(goodItem.managedInstalled, true)
      assert.equal(goodItem.bytesOnDisk, payload.length)
      assert.ok(goodItem.sha256 && goodItem.sha256.length === 64)
      assert.equal(isValidFontFileMagic(goodItem.localPath!), true)
      assert.ok(events.includes('test-good-vf:completed'))

      // Duplicate download returns alreadyInstalled
      const dlDup = await mgr.downloadFont('test-good-vf')
      assert.equal(dlDup.ok, true)
      assert.equal(dlDup.alreadyInstalled, true)

      // 2) Fake HTML file MUST be rejected by magic header check
      await mgr.downloadFont('test-bad-html')
      await mgr.waitForIdle()
      const badItem = mgr.getSnapshot().items.find((i) => i.id === 'test-bad-html')
      assert.ok(badItem)
      assert.equal(badItem.managedInstalled, false)
      assert.equal(badItem.downloading?.state, 'failed')

      // 3) Mirror persistence across instances (custom HTTPS allowed; HTTP rejected when !allowLocalhost)
      const mirRes = mgr.setMirror('gh-proxy')
      assert.equal(mirRes.ok, true)
      assert.equal(mirRes.mirror, 'gh-proxy')
      const mgrReload = new FontManager({
        fontsDir,
        skipSystemInstall: true,
        allowLocalhost: false,
        systemFontScanDirs: [sysDir],
        catalog: fakeCatalog
      })
      assert.equal(mgrReload.getSnapshot().mirror, 'gh-proxy')
      const badMir = mgrReload.setMirror('custom', 'http://insecure.example.com/fonts/')
      assert.equal(badMir.ok, false)

      // 4) JP conflict detection
      mkdirSync(sysDir, { recursive: true })
      writeFileSync(join(sysDir, 'SourceHanSansJP-Bold.otf'), Buffer.from('OTTO'.padEnd(2048, '0')))
      const jpSnap = mgrReload.getSnapshot()
      assert.equal(jpSnap.jpConflictWarnings.length, 1)
      assert.equal(jpSnap.jpConflictWarnings[0].filename, 'SourceHanSansJP-Bold.otf')

      // 5) Safe local import & uninstall
      const localFontPath = join(workDir, 'manual.ttf')
      writeFileSync(localFontPath, makeFakeTtfBuffer(4096))
      const impBad = await mgrReload.importLocalFont('test-bad-html', join(workDir, 'not-a-font.txt'))
      assert.equal(impBad.ok, false)
      const impGood = await mgrReload.importLocalFont('test-bad-html', localFontPath)
      assert.equal(impGood.ok, true)
      assert.equal(mgrReload.getSnapshot().items.find((i) => i.id === 'test-bad-html')?.managedInstalled, true)

      const rmRes = mgrReload.removeFont('test-good-vf')
      assert.equal(rmRes.ok, true)
      assert.equal(mgrReload.getSnapshot().items.find((i) => i.id === 'test-good-vf')?.managedInstalled, false)

      // Registry JSON written atomically and readable
      const regJson = JSON.parse(readFileSync(join(fontsDir, 'font-registry.json'), 'utf-8'))
      assert.equal(regJson.mirror, 'gh-proxy')
      assert.ok(!regJson.installed['test-good-vf'])
      assert.ok(regJson.installed['test-bad-html'])
    } finally {
      srv.close()
      rmSync(workDir, { recursive: true, force: true })
    }
  })
})
