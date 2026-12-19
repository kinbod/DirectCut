// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial
//
// Imported first by main/index.ts so libuv initializes with 12 worker threads instead of the 4-thread default,
// preventing concurrent media thumbnail/waveform/filmstrip jobs from starving real-time preview frame decoding.

const cur = Number.parseInt(process.env.UV_THREADPOOL_SIZE || '', 10)
if (!Number.isFinite(cur) || cur < 12) {
  process.env.UV_THREADPOOL_SIZE = '12'
}

export {}
