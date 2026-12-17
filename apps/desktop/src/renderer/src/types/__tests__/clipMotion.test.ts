// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  evaluateClipMotion,
  evaluateInOutPose,
  evaluateLoopPose,
  IN_OUT_MOTION_PRESETS,
  LOOP_MOTION_PRESETS,
  restPose,
  sampleMotionCardFrames,
  SHAPE_PRESETS,
} from '../../../../shared/clipMotion.ts'

describe('Wave 3 Phase A: clipMotion & Shape catalog invariants', () => {
  it('exposes exactly 16 In/Out presets, 12 Loop presets, and 8 Shape presets', () => {
    assert.equal(IN_OUT_MOTION_PRESETS.length, 16)
    assert.equal(LOOP_MOTION_PRESETS.length, 12)
    assert.equal(SHAPE_PRESETS.length, 8)
  })

  it('evaluates exact rest pose at s=0 and finite bounded poses across [-1, +1] for all 16 In/Out presets', () => {
    for (const preset of IN_OUT_MOTION_PRESETS) {
      assert.deepEqual(evaluateInOutPose(preset.id, 0, 1), restPose())
      for (const s of [-1, -0.5, 0.5, 1]) {
        const pose = evaluateInOutPose(preset.id, s, 1)
        assert.equal(Number.isFinite(pose.dx), true)
        assert.equal(Number.isFinite(pose.dy), true)
        assert.equal(Number.isFinite(pose.scale), true)
        assert.equal(Number.isFinite(pose.sx), true)
        assert.equal(Number.isFinite(pose.sy), true)
        assert.equal(Number.isFinite(pose.rotation), true)
        assert.ok(pose.opacity >= 0 && pose.opacity <= 1)
        assert.ok(pose.blur >= 0 && pose.blur <= 1)
      }
    }
  })

  it('evaluates periodic bounded poses for all 12 Loop presets and produces 30fps live card frames', () => {
    for (const preset of LOOP_MOTION_PRESETS) {
      for (const ph of [0, 0.25, 0.5, 0.75]) {
        const pose = evaluateLoopPose(preset.id, ph, 1)
        assert.equal(Number.isFinite(pose.dx), true)
        assert.equal(Number.isFinite(pose.dy), true)
        assert.ok(pose.opacity >= 0 && pose.opacity <= 1)
      }
      const card = sampleMotionCardFrames('loop', preset.id, 30)
      assert.ok(card.frames.length >= 24)
    }

    for (const preset of IN_OUT_MOTION_PRESETS) {
      const inCard = sampleMotionCardFrames('in', preset.id, 30)
      const outCard = sampleMotionCardFrames('out', preset.id, 30)
      assert.ok(inCard.frames.length >= 20)
      assert.ok(outCard.frames.length >= 20)
    }
  })

  it('proportionally clamps overlapping In+Out durations at the clip midpoint', () => {
    const pose = evaluateClipMotion(
      {
        in: { kind: 'slide_left', duration: 2.0, intensity: 1.0 },
        out: { kind: 'fade', duration: 2.0, intensity: 1.0 },
      },
      1.0,
      2.0
    )
    assert.ok(Math.abs(pose.dx) < 1e-4)
    assert.ok(Math.abs(pose.opacity - 1.0) < 1e-4)
  })
})
