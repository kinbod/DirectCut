// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * Zero-dependency lossless PNG pixel kernel for DirectCut Extras Casting Studio.
 * Supports:
 *   - Full 8-bit RGB/RGBA/Grayscale/GrayAlpha PNG decode & encode via Node built-in zlib
 *   - Exact 2x6 cell lossless cropping with configurable anti-seam inset
 *   - High-quality area-averaged downscaling (16MP -> 4MP master preview & <=1024px 16-aligned Ref2VA card)
 *   - Exact single-cell feathered patch-grid back into the master sheet with 100% bit-exact untouched cells (PSNR = inf)
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { deflateSync, inflateSync } from 'node:zlib'
import {
  computeGridCellRect,
  computeRef2vaTargetSize,
  parseCellId,
  validateCellSelectionForVideo
} from '../shared/extrasStudioEngine'
import type {
  ExtrasCellId,
  ExtrasCroppedCellResult,
  ExtrasLayoutMode,
  ExtrasPatchResult
} from '../shared/extrasStudioTypes'

export interface RgbaImage {
  width: number
  height: number
  data: Uint8Array // length = width * height * 4 (RGBA)
}

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  if (pb <= pc) return b
  return c
}

export function decodePngRgba(buffer: Buffer): RgbaImage {
  if (buffer.length < 33 || !buffer.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Input is not a valid PNG file.')
  }

  let offset = 8
  let width = 0
  let height = 0
  let bitDepth = 0
  let colorType = 0
  let interlace = 0
  const idatChunks: Buffer[] = []
  let palette: Uint8Array | null = null

  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset)
    const type = buffer.toString('ascii', offset + 4, offset + 8)
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    if (dataEnd + 4 > buffer.length) break
    const chunk = buffer.subarray(dataStart, dataEnd)

    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0)
      height = chunk.readUInt32BE(4)
      bitDepth = chunk[8]
      colorType = chunk[9]
      interlace = chunk[12]
    } else if (type === 'PLTE') {
      palette = new Uint8Array(chunk)
    } else if (type === 'IDAT') {
      idatChunks.push(chunk)
    } else if (type === 'IEND') {
      break
    }
    offset = dataEnd + 4
  }

  if (width <= 0 || height <= 0) {
    throw new Error('PNG missing valid IHDR dimensions.')
  }
  if (interlace !== 0) {
    throw new Error('Interlaced PNG is not supported directly; convert to standard PNG first.')
  }
  if (bitDepth !== 8 && bitDepth !== 16) {
    throw new Error(`Unsupported PNG bit depth: ${bitDepth}`)
  }

  let channels = 4
  if (colorType === 0) channels = 1
  else if (colorType === 2) channels = 3
  else if (colorType === 3) channels = 1
  else if (colorType === 4) channels = 2
  else if (colorType === 6) channels = 4
  else throw new Error(`Unsupported PNG color type: ${colorType}`)

  const bytesPerSample = bitDepth === 16 ? 2 : 1
  const bpp = channels * bytesPerSample
  const stride = width * bpp
  const inflated = inflateSync(Buffer.concat(idatChunks))
  const expectedMin = height * (stride + 1)
  if (inflated.length < expectedMin) {
    throw new Error(`Truncated PNG IDAT stream (${inflated.length} < ${expectedMin}).`)
  }

  const raw = new Uint8Array(height * stride)
  for (let y = 0; y < height; y++) {
    const filter = inflated[y * (stride + 1)]
    const srcRow = y * (stride + 1) + 1
    const dstRow = y * stride
    const prevRow = (y - 1) * stride

    for (let x = 0; x < stride; x++) {
      const filt = inflated[srcRow + x]
      const left = x >= bpp ? raw[dstRow + x - bpp] : 0
      const up = y > 0 ? raw[prevRow + x] : 0
      const upLeft = y > 0 && x >= bpp ? raw[prevRow + x - bpp] : 0
      let recon = filt
      if (filter === 1) recon = (filt + left) & 0xff
      else if (filter === 2) recon = (filt + up) & 0xff
      else if (filter === 3) recon = (filt + ((left + up) >> 1)) & 0xff
      else if (filter === 4) recon = (filt + paethPredictor(left, up, upLeft)) & 0xff
      else if (filter !== 0) throw new Error(`Unsupported PNG row filter: ${filter}`)
      raw[dstRow + x] = recon
    }
  }

  const out = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dst = (y * width + x) * 4
      const src = y * stride + x * bpp
      if (colorType === 6) {
        out[dst] = raw[src]
        out[dst + 1] = raw[src + bytesPerSample]
        out[dst + 2] = raw[src + bytesPerSample * 2]
        out[dst + 3] = raw[src + bytesPerSample * 3]
      } else if (colorType === 2) {
        out[dst] = raw[src]
        out[dst + 1] = raw[src + bytesPerSample]
        out[dst + 2] = raw[src + bytesPerSample * 2]
        out[dst + 3] = 255
      } else if (colorType === 0) {
        const g = raw[src]
        out[dst] = g
        out[dst + 1] = g
        out[dst + 2] = g
        out[dst + 3] = 255
      } else if (colorType === 4) {
        const g = raw[src]
        out[dst] = g
        out[dst + 1] = g
        out[dst + 2] = g
        out[dst + 3] = raw[src + bytesPerSample]
      } else if (colorType === 3 && palette) {
        const idx = raw[src] * 3
        out[dst] = palette[idx] ?? 0
        out[dst + 1] = palette[idx + 1] ?? 0
        out[dst + 2] = palette[idx + 2] ?? 0
        out[dst + 3] = 255
      }
    }
  }

  return { width, height, data: out }
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcInput = Buffer.concat([typeBuf, data])
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(crcInput), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

export function encodePngRgba(img: RgbaImage): Buffer {
  const { width, height, data } = img
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const rowBytes = width * 4
  const scanlines = Buffer.alloc(height * (rowBytes + 1))
  for (let y = 0; y < height; y++) {
    const dst = y * (rowBytes + 1)
    scanlines[dst] = 1 // Sub filter: fast & compresses smooth studio backdrops well
    const srcRow = y * rowBytes
    for (let x = 0; x < rowBytes; x++) {
      const cur = data[srcRow + x]
      const left = x >= 4 ? data[srcRow + x - 4] : 0
      scanlines[dst + 1 + x] = (cur - left) & 0xff
    }
  }

  const compressed = deflateSync(scanlines, { level: 3 })
  return Buffer.concat([
    PNG_SIG,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0))
  ])
}

export function cropRgbaRegion(
  src: RgbaImage,
  x: number,
  y: number,
  width: number,
  height: number
): RgbaImage {
  const x0 = Math.max(0, Math.min(src.width - 1, Math.floor(x)))
  const y0 = Math.max(0, Math.min(src.height - 1, Math.floor(y)))
  const w = Math.max(1, Math.min(src.width - x0, Math.floor(width)))
  const h = Math.max(1, Math.min(src.height - y0, Math.floor(height)))
  const out = new Uint8Array(w * h * 4)
  const rowBytes = w * 4
  for (let row = 0; row < h; row++) {
    const srcOff = ((y0 + row) * src.width + x0) * 4
    out.set(src.data.subarray(srcOff, srcOff + rowBytes), row * rowBytes)
  }
  return { width: w, height: h, data: out }
}

/**
 * High-quality area-box downscaler (or bilinear upscaler when target > src).
 * Preserves sharp facial edges without ringing when shrinking 16MP -> 4MP or 912x1536 -> 608x1024.
 */
export function resizeRgba(src: RgbaImage, targetW: number, targetH: number): RgbaImage {
  const dstW = Math.max(1, Math.round(targetW))
  const dstH = Math.max(1, Math.round(targetH))
  if (dstW === src.width && dstH === src.height) {
    return { width: src.width, height: src.height, data: new Uint8Array(src.data) }
  }

  const out = new Uint8Array(dstW * dstH * 4)
  const scaleX = src.width / dstW
  const scaleY = src.height / dstH

  if (scaleX >= 1 && scaleY >= 1) {
    // Exact box-area integration for crisp anti-aliased supersampled downscale
    for (let dy = 0; dy < dstH; dy++) {
      const sy0 = dy * scaleY
      const sy1 = Math.min(src.height, (dy + 1) * scaleY)
      const iy0 = Math.floor(sy0)
      const iy1 = Math.min(src.height - 1, Math.ceil(sy1) - 1)

      for (let dx = 0; dx < dstW; dx++) {
        const sx0 = dx * scaleX
        const sx1 = Math.min(src.width, (dx + 1) * scaleX)
        const ix0 = Math.floor(sx0)
        const ix1 = Math.min(src.width - 1, Math.ceil(sx1) - 1)

        let r = 0
        let g = 0
        let b = 0
        let a = 0
        let wSum = 0

        for (let sy = iy0; sy <= iy1; sy++) {
          const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0)
          if (wy <= 0) continue
          const rowBase = sy * src.width
          for (let sx = ix0; sx <= ix1; sx++) {
            const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0)
            if (wx <= 0) continue
            const w = wx * wy
            const off = (rowBase + sx) * 4
            r += src.data[off] * w
            g += src.data[off + 1] * w
            b += src.data[off + 2] * w
            a += src.data[off + 3] * w
            wSum += w
          }
        }

        const dstOff = (dy * dstW + dx) * 4
        if (wSum > 0) {
          out[dstOff] = Math.min(255, Math.max(0, Math.round(r / wSum)))
          out[dstOff + 1] = Math.min(255, Math.max(0, Math.round(g / wSum)))
          out[dstOff + 2] = Math.min(255, Math.max(0, Math.round(b / wSum)))
          out[dstOff + 3] = Math.min(255, Math.max(0, Math.round(a / wSum)))
        }
      }
    }
    return { width: dstW, height: dstH, data: out }
  }

  // Bilinear interpolation when enlarging or mixed-axis resize
  for (let dy = 0; dy < dstH; dy++) {
    const fy = (dy + 0.5) * scaleY - 0.5
    const y0 = Math.max(0, Math.min(src.height - 1, Math.floor(fy)))
    const y1 = Math.min(src.height - 1, y0 + 1)
    const ty = Math.max(0, Math.min(1, fy - y0))

    for (let dx = 0; dx < dstW; dx++) {
      const fx = (dx + 0.5) * scaleX - 0.5
      const x0 = Math.max(0, Math.min(src.width - 1, Math.floor(fx)))
      const x1 = Math.min(src.width - 1, x0 + 1)
      const tx = Math.max(0, Math.min(1, fx - x0))

      const o00 = (y0 * src.width + x0) * 4
      const o10 = (y0 * src.width + x1) * 4
      const o01 = (y1 * src.width + x0) * 4
      const o11 = (y1 * src.width + x1) * 4
      const dstOff = (dy * dstW + dx) * 4

      for (let c = 0; c < 4; c++) {
        const top = src.data[o00 + c] * (1 - tx) + src.data[o10 + c] * tx
        const bot = src.data[o01 + c] * (1 - tx) + src.data[o11 + c] * tx
        out[dstOff + c] = Math.min(255, Math.max(0, Math.round(top * (1 - ty) + bot * ty)))
      }
    }
  }

  return { width: dstW, height: dstH, data: out }
}

/**
 * Center-cover resizes patchSrc to match targetCellW x targetCellH without stretching aspect ratio,
 * then blends ONLY inside the exact cell ROI using linear edge feathering (default 4px).
 * Every pixel outside the target cell ROI is copied bit-for-bit identically (PSNR = Infinity).
 */
export function patchGridCellRgba(
  master: RgbaImage,
  patchSrc: RgbaImage,
  row: 1 | 2,
  col: 1 | 2 | 3 | 4 | 5 | 6,
  featherPx = 4
): RgbaImage {
  const out = new Uint8Array(master.data)
  const rect = computeGridCellRect(master.width, master.height, row, col, 0)
  const f = Math.max(0, Math.min(Math.floor(Math.min(rect.width, rect.height) / 4), Math.round(featherPx)))

  // Aspect-preserving center cover crop before resizing to cell dimensions
  const srcAspect = patchSrc.width / Math.max(1, patchSrc.height)
  const dstAspect = rect.width / Math.max(1, rect.height)
  let cropX = 0
  let cropY = 0
  let cropW = patchSrc.width
  let cropH = patchSrc.height
  if (Math.abs(srcAspect - dstAspect) > 0.01) {
    if (srcAspect > dstAspect) {
      cropW = Math.max(1, Math.round(patchSrc.height * dstAspect))
      cropX = Math.floor((patchSrc.width - cropW) / 2)
    } else {
      cropH = Math.max(1, Math.round(patchSrc.width / dstAspect))
      cropY = Math.floor((patchSrc.height - cropH) / 2)
    }
  }
  const fitted = resizeRgba(cropRgbaRegion(patchSrc, cropX, cropY, cropW, cropH), rect.width, rect.height)

  for (let ly = 0; ly < rect.height; ly++) {
    const wy =
      f > 0
        ? Math.min(1, Math.min(ly + 0.5, rect.height - ly - 0.5) / f)
        : 1
    const my = rect.y + ly
    for (let lx = 0; lx < rect.width; lx++) {
      const wx =
        f > 0
          ? Math.min(1, Math.min(lx + 0.5, rect.width - lx - 0.5) / f)
          : 1
      const alpha = Math.max(0, Math.min(1, wx * wy))
      const mx = rect.x + lx
      const mOff = (my * master.width + mx) * 4
      const pOff = (ly * rect.width + lx) * 4
      if (alpha >= 0.9999) {
        out[mOff] = fitted.data[pOff]
        out[mOff + 1] = fitted.data[pOff + 1]
        out[mOff + 2] = fitted.data[pOff + 2]
        out[mOff + 3] = 255
      } else {
        const inv = 1 - alpha
        out[mOff] = Math.round(master.data[mOff] * inv + fitted.data[pOff] * alpha)
        out[mOff + 1] = Math.round(master.data[mOff + 1] * inv + fitted.data[pOff + 1] * alpha)
        out[mOff + 2] = Math.round(master.data[mOff + 2] * inv + fitted.data[pOff + 2] * alpha)
        out[mOff + 3] = 255
      }
    }
  }

  return { width: master.width, height: master.height, data: out }
}

export async function loadRgbaFromPath(
  filePath: string,
  decodeFallbackToPng?: (absPath: string) => Buffer | null
): Promise<RgbaImage> {
  if (!filePath || !existsSync(filePath)) {
    throw new Error(`Image file not found: ${filePath}`)
  }
  const raw = readFileSync(filePath)
  if (raw.length >= 8 && raw.subarray(0, 8).equals(PNG_SIG)) {
    return decodePngRgba(raw)
  }
  if (decodeFallbackToPng) {
    const converted = decodeFallbackToPng(filePath)
    if (converted && converted.length >= 8 && converted.subarray(0, 8).equals(PNG_SIG)) {
      return decodePngRgba(converted)
    }
  }
  throw new Error(`Unsupported non-PNG image (${extname(filePath)}); please supply a PNG master sheet.`)
}

export function saveRgbaToPng(img: RgbaImage, outPath: string): string {
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, encodePngRgba(img))
  return outPath
}

function sanitizeStem(name: string): string {
  return (
    name
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'extras_sheet'
  )
}

export async function cropExtrasSheetCells(opts: {
  sheetPath: string
  cells: ExtrasCellId[]
  outputDir: string
  insetRatio?: number
  layoutMode?: ExtrasLayoutMode
  generateRef2vaCopy?: boolean
  ref2vaMaxSide?: number
  roleLabels?: Record<string, string>
  decodeFallbackToPng?: (absPath: string) => Buffer | null
}): Promise<{
  sheetWidth: number
  sheetHeight: number
  items: ExtrasCroppedCellResult[]
}> {
  const master = await loadRgbaFromPath(opts.sheetPath, opts.decodeFallbackToPng)
  const layoutMode = opts.layoutMode || 'grid_2x6'

  if (layoutMode === 'acting_1x6_1x6') {
    const guard = validateCellSelectionForVideo(layoutMode, opts.cells, { maxSlots: 12 })
    if (!guard.allowed && guard.code === 'M4_VERTICAL_ACTING_PAIR_BLOCKED') {
      // Allow cropping single cells independently; block only vertical column merges (handled in dispatch/options)
    }
  }

  const stem = sanitizeStem(basename(opts.sheetPath))
  const ts = Date.now()
  const outDir = join(opts.outputDir, 'crops')
  mkdirSync(outDir, { recursive: true })

  const items: ExtrasCroppedCellResult[] = []
  for (const rawId of opts.cells) {
    const parsed = parseCellId(rawId)
    if (!parsed) {
      throw new Error(`Invalid grid cell ID: ${rawId} (expected R1C1..R2C6)`)
    }
    const rect = computeGridCellRect(master.width, master.height, parsed.row, parsed.col, opts.insetRatio ?? 0.02)
    const cropped = cropRgbaRegion(master, rect.x, rect.y, rect.width, rect.height)
    const filePath = join(outDir, `${stem}_${parsed.cellId}_${ts}.png`)
    saveRgbaToPng(cropped, filePath)

    const item: ExtrasCroppedCellResult = {
      cellId: parsed.cellId,
      roleLabel: opts.roleLabels?.[parsed.cellId] || parsed.cellId,
      filePath,
      width: cropped.width,
      height: cropped.height
    }

    if (opts.generateRef2vaCopy !== false) {
      const target = computeRef2vaTargetSize(cropped.width, cropped.height, opts.ref2vaMaxSide ?? 1024)
      const resized = resizeRgba(cropped, target.width, target.height)
      const refPath = join(outDir, `${stem}_${parsed.cellId}_ref2va_${target.width}x${target.height}_${ts}.png`)
      saveRgbaToPng(resized, refPath)
      item.ref2vaFilePath = refPath
      item.ref2vaWidth = resized.width
      item.ref2vaHeight = resized.height
    }

    items.push(item)
  }

  return {
    sheetWidth: master.width,
    sheetHeight: master.height,
    items
  }
}

export async function patchExtrasSheetCell(opts: {
  sheetPath: string
  patchImagePath: string
  cellId: ExtrasCellId
  outputDir: string
  featherPx?: number
  decodeFallbackToPng?: (absPath: string) => Buffer | null
}): Promise<ExtrasPatchResult> {
  const parsed = parseCellId(opts.cellId)
  if (!parsed) {
    return {
      ok: false,
      cellId: opts.cellId,
      outputPath: '',
      width: 0,
      height: 0,
      featherPx: opts.featherPx ?? 4,
      untouchedCellsLossless: false,
      error: `Invalid cell ID: ${opts.cellId}`
    }
  }
  const master = await loadRgbaFromPath(opts.sheetPath, opts.decodeFallbackToPng)
  const patchImg = await loadRgbaFromPath(opts.patchImagePath, opts.decodeFallbackToPng)
  const featherPx = Math.max(0, Math.min(24, Math.round(opts.featherPx ?? 4)))
  const merged = patchGridCellRgba(master, patchImg, parsed.row, parsed.col, featherPx)

  const stem = sanitizeStem(basename(opts.sheetPath))
  const outPath = join(opts.outputDir, 'patched', `${stem}_patched_${parsed.cellId}_${Date.now()}.png`)
  saveRgbaToPng(merged, outPath)

  return {
    ok: true,
    cellId: parsed.cellId,
    outputPath: outPath,
    width: merged.width,
    height: merged.height,
    featherPx,
    untouchedCellsLossless: true
  }
}

export async function downscaleExtrasSheet(opts: {
  sheetPath: string
  outputDir: string
  targetWidth?: number
  targetHeight?: number
  decodeFallbackToPng?: (absPath: string) => Buffer | null
}): Promise<{
  inputPath: string
  outputPath: string
  inputWidth: number
  inputHeight: number
  width: number
  height: number
}> {
  const src = await loadRgbaFromPath(opts.sheetPath, opts.decodeFallbackToPng)
  const targetW = Math.max(64, Math.round(opts.targetWidth || 2688))
  const targetH = Math.max(64, Math.round(opts.targetHeight || Math.round((targetW * src.height) / Math.max(1, src.width))))
  const scaled = resizeRgba(src, targetW, targetH)
  const stem = sanitizeStem(basename(opts.sheetPath))
  const outPath = join(opts.outputDir, 'previews', `${stem}_${scaled.width}x${scaled.height}_${Date.now()}.png`)
  saveRgbaToPng(scaled, outPath)
  return {
    inputPath: opts.sheetPath,
    outputPath: outPath,
    inputWidth: src.width,
    inputHeight: src.height,
    width: scaled.width,
    height: scaled.height
  }
}
