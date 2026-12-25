// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { replacePromptSelection } from '../promptInputModel.ts'

describe('Prompt input selection model', () => {
  it('inserts clipboard text at the caret without losing the suffix', () => {
    assert.deepEqual(replacePromptSelection('StartEnd', { start: 5, end: 5 }, ' + '), { value: 'Start + End', caret: 8 })
  })

  it('replaces the current selection and supports Chinese text', () => {
    assert.deepEqual(replacePromptSelection('保留旧词保留', { start: 2, end: 4 }, '新提示词'), { value: '保留新提示词保留', caret: 6 })
  })

  it('clamps reversed and out-of-range selections deterministically', () => {
    assert.deepEqual(replacePromptSelection('abc', { start: 2, end: 1 }, 'X'), { value: 'aXc', caret: 2 })
    assert.deepEqual(replacePromptSelection('abc', { start: 99, end: 99 }, 'X'), { value: 'abcX', caret: 4 })
  })
})
