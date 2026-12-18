// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { useEffect } from 'react'

export type PrefetchTask = () => Promise<unknown>

/**
 * Quietly warms `React.lazy` stage/modal chunks during browser idle slices
 * strictly after initial double-rAF first paint settles, eliminating first-open
 * jitter without hurting cold-start speed.
 */
export function useIdlePrefetch(
  tasks: readonly PrefetchTask[],
  initialDelayMs = 900,
  enabled = true
): void {
  useEffect(() => {
    if (!enabled || tasks.length === 0) return
    let cancelled = false
    let raf1: number | null = null
    let raf2: number | null = null
    let bootTimer: number | null = null
    let idleHandle: number | null = null
    let gapTimer: number | null = null
    let nextIdx = 0

    const scheduleNext = (): void => {
      if (cancelled || nextIdx >= tasks.length) return
      const runOne = (): void => {
        if (cancelled || nextIdx >= tasks.length) return
        const task = tasks[nextIdx++]
        void task()
          .catch(() => {
            // ignore prefetch chunk errors
          })
          .finally(() => {
            if (!cancelled && nextIdx < tasks.length) {
              gapTimer = window.setTimeout(scheduleNext, 90)
            }
          })
      }

      if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
        idleHandle = window.requestIdleCallback(() => runOne(), { timeout: 3500 })
      } else {
        idleHandle = window.setTimeout(runOne, 240)
      }
    }

    const startAfterPaint = (): void => {
      if (cancelled) return
      bootTimer = window.setTimeout(scheduleNext, initialDelayMs)
    }

    // Guarantee double-rAF first paint completes before scheduling any idle prefetch
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      raf1 = window.requestAnimationFrame(() => {
        if (cancelled) return
        raf2 = window.requestAnimationFrame(() => {
          startAfterPaint()
        })
      })
    } else {
      startAfterPaint()
    }

    return () => {
      cancelled = true
      if (raf1 !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(raf1)
      }
      if (raf2 !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(raf2)
      }
      if (bootTimer !== null) window.clearTimeout(bootTimer)
      if (gapTimer !== null) window.clearTimeout(gapTimer)
      if (idleHandle !== null) {
        if (typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
          window.cancelIdleCallback(idleHandle)
        } else {
          window.clearTimeout(idleHandle)
        }
      }
    }
  }, [tasks, initialDelayMs, enabled])
}
