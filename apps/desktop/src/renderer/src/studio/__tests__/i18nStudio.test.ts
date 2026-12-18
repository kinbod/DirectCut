// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  STUDIO_EN,
  STUDIO_ZH_CN,
  getStudioTranslations,
  isStudioFallbackEnglish,
  resolveStudioLocale,
  tStudio,
  type StudioTranslationKey,
  type UILanguage
} from '../../i18nStudio.ts'

function extractPlaceholders(str: string): string[] {
  const found = new Set<string>()
  for (const m of str.matchAll(/\{\{([a-zA-Z0-9_]+)\}\}|\{([a-zA-Z0-9_]+)\}/g)) {
    found.add(m[1] || m[2])
  }
  return [...found].sort()
}

describe('i18nStudio dictionary integrity & A1 fallback rules', () => {
  it('has 100% matching key sets between zh-CN and en with non-empty values', () => {
    const zhKeys = Object.keys(STUDIO_ZH_CN).sort()
    const enKeys = Object.keys(STUDIO_EN).sort()

    assert.ok(zhKeys.length >= 200, `Expected comprehensive studio dictionary, got ${zhKeys.length} keys`)
    assert.deepEqual(enKeys, zhKeys, 'zh-CN and en dictionaries must share the exact same key set')

    for (const key of zhKeys as StudioTranslationKey[]) {
      const zhVal = STUDIO_ZH_CN[key]
      const enVal = STUDIO_EN[key]
      assert.equal(typeof zhVal, 'string', `zh-CN[${key}] must be string`)
      assert.equal(typeof enVal, 'string', `en[${key}] must be string`)
      assert.ok(zhVal.trim().length > 0, `zh-CN[${key}] must not be empty`)
      assert.ok(enVal.trim().length > 0, `en[${key}] must not be empty`)
    }
  })

  it('preserves identical placeholder variable names across zh-CN and en', () => {
    const mismatches: string[] = []
    for (const key of Object.keys(STUDIO_ZH_CN) as StudioTranslationKey[]) {
      const zhVars = extractPlaceholders(STUDIO_ZH_CN[key])
      const enVars = extractPlaceholders(STUDIO_EN[key])
      if (zhVars.join(',') !== enVars.join(',')) {
        mismatches.push(`${key}: zh=[${zhVars.join(',')}] vs en=[${enVars.join(',')}]`)
      }
    }
    assert.deepEqual(mismatches, [], `Placeholder mismatches:\n${mismatches.join('\n')}`)
  })

  it('does not leak Han characters into the English dictionary', () => {
    const hanRe = /[\u4e00-\u9fff]/
    const leaks: string[] = []
    for (const [key, val] of Object.entries(STUDIO_EN)) {
      if (hanRe.test(val)) {
        leaks.push(`${key}: ${val}`)
      }
    }
    assert.deepEqual(leaks, [], `English dictionary contains Chinese characters:\n${leaks.join('\n')}`)
  })

  it('does not contain legacy functional emoji icons in either dictionary', () => {
    const emojiRe = /(\p{Extended_Pictographic}\uFE0F?|[▶◀⏹⏳⚡⚠✨⚙⚖✂➕☀♪⛶↗↙])/gu
    const leaks: string[] = []
    for (const [langName, dict] of [
      ['zh-CN', STUDIO_ZH_CN],
      ['en', STUDIO_EN]
    ] as const) {
      for (const [key, val] of Object.entries(dict)) {
        const hits = val.match(emojiRe)
        if (hits && hits.length > 0) {
          leaks.push(`${langName}.${key} [${hits.join(' ')}]: ${val}`)
        }
      }
    }
    assert.deepEqual(leaks, [], `Dictionary contains functional emoji icons:\n${leaks.join('\n')}`)
  })

  it('interpolates {param} and {{param}} placeholders cleanly', () => {
    const zhMsg = tStudio('zh-CN', 'promptWarnBannedNeg', { phrase: 'no music' })
    const enMsg = tStudio('en', 'promptWarnBannedNeg', { phrase: 'no music' })

    assert.ok(zhMsg.includes('"no music"'), `Expected interpolated zh-CN message, got: ${zhMsg}`)
    assert.ok(!zhMsg.includes('{phrase}'), 'Placeholder must be replaced in zh-CN')
    assert.ok(enMsg.includes('"no music"'), `Expected interpolated en message, got: ${enMsg}`)
    assert.ok(!enMsg.includes('{phrase}'), 'Placeholder must be replaced in en')
  })

  it('enforces Decision A1 fallback: zh-CN -> Chinese, en -> English, ja/fr/de/ko -> English with fallback flag', () => {
    assert.equal(isStudioFallbackEnglish('zh-CN'), false)
    assert.equal(isStudioFallbackEnglish('en'), false)
    assert.equal(resolveStudioLocale('zh-CN'), 'zh-CN')
    assert.equal(resolveStudioLocale('en'), 'en')

    assert.strictEqual(getStudioTranslations('zh-CN'), STUDIO_ZH_CN)
    assert.strictEqual(getStudioTranslations('en'), STUDIO_EN)

    const fallbackLangs: UILanguage[] = ['ja', 'fr', 'de', 'ko']
    for (const lang of fallbackLangs) {
      assert.equal(isStudioFallbackEnglish(lang), true, `isStudioFallbackEnglish(${lang}) must be true`)
      assert.equal(resolveStudioLocale(lang), 'en', `resolveStudioLocale(${lang}) must be 'en'`)
      assert.strictEqual(
        getStudioTranslations(lang),
        STUDIO_EN,
        `getStudioTranslations(${lang}) must fall back to STUDIO_EN`
      )
      assert.equal(
        tStudio(lang, 'commonClose'),
        STUDIO_EN.commonClose,
        `tStudio(${lang}, ...) must return English copy`
      )
    }
  })
})
