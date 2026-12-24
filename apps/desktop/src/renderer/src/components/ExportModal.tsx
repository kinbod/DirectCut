// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDialogA11y } from '../hooks/useDialogA11y'
import { getTranslations, type AppLanguage } from '../i18n'
import { getExtraTranslations } from '../i18nExtra'
import { getWaveBTranslations } from '../i18nWaveB'
import { projectDuration, type Project } from '../types/project'
import { readBrandStorage, writeBrandStorage } from '../../../shared/brand'
import { StudioIcon, type StudioIconName } from './Icons'
import type { ExportQueueJob } from '../../../preload/index.d'
import { deliveryQaConfigSignature, normalizeDeliveryQaReport, selectRecentDeliveryJobs, type DeliveryQaReport } from '../studio/deliveryModel'
import { DeliveryHistoryCard, DeliveryQaCard, DeliveryRepairPreview, DeliverySummaryCard } from './DeliveryPanels'

export type ExportPlatformPreset = 'landscape_h264' | 'vertical_916' | 'prores_hdr' | 'fcpxml'

interface ExportModalProps {
  project: Project
  projectName: string
  language: AppLanguage
  initialTimeSec?: number
  embedded?: boolean
  platformPreset?: ExportPlatformPreset
  onExportRoom?: () => void
  onExportDcut?: () => void
  onClose?: () => void
  onExportEnqueued?: (filename: string) => void
  exportJobs?: readonly ExportQueueJob[]
  editOnlyMode?: boolean
  onSeekTo?: (timeSec: number) => void
}

type ExportShape = 'original' | 'vertical' | 'square' | 'portrait'
type ExportFormatUI = 'mp4' | 'mov' | 'wav' | 'fcpxml' | 'fcp7_xml' | 'edl' | 'interchange_zip' | 'srt' | 'vtt'
type ExportCodecUI = 'h264' | 'hevc' | 'hevc10' | 'av1' | 'av1_10bit' | 'prores422hq' | 'prores4444'
type ExportColorSpaceUI = 'sdr' | 'hlg' | 'pq'
type ExportQualityUI = 'high' | 'web'

const HEIGHT_VALUES = [0, 2160, 1440, 1080, 720] as const

/** 「输出格式」只描述容器：去掉括号里与「视频编码」重复的编码 / 位深说明（如 H.264 / HEVC / 10-bit HDR） */
function containerLabel(label: string): string {
  return label.replace(/\s*[(（][^()（）]*[)）]\s*$/, '').trim() || label
}

function computeDimensions(project: Project, shape: ExportShape, heightPreset: number): { w: number; h: number } {
  const baseH = heightPreset > 0 ? heightPreset : project.height
  let w = project.width
  let h = baseH
  if (shape === 'original') {
    w = Math.round((h * project.width) / Math.max(1, project.height))
  } else if (shape === 'vertical') {
    w = baseH
    h = Math.round((w * 16) / 9)
  } else if (shape === 'square') {
    w = baseH
    h = baseH
  } else if (shape === 'portrait') {
    w = baseH
    h = Math.round((w * 5) / 4)
  }
  return { w: Math.max(2, Math.floor(w / 2) * 2), h: Math.max(2, Math.floor(h / 2) * 2) }
}

function estimateExportSizeLabel(
  format: ExportFormatUI,
  codec: ExportCodecUI,
  quality: ExportQualityUI,
  noAudio: boolean,
  w: number,
  h: number,
  fps: number,
  durationSec: number
): string {
  const dur = Math.max(0.1, durationSec)
  if (format === 'fcpxml' || format === 'fcp7_xml' || format === 'edl' || format === 'interchange_zip' || format === 'srt' || format === 'vtt') return '< 0.1 MB'
  if (format === 'wav') {
    const bytes = dur * 48000 * 2 * 3 // 48kHz stereo 24-bit
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }
  const pixelRatio = (w * h) / (1920 * 1080)
  const fpsScale = Math.max(0.5, (fps || 30) / 30)
  let videoMbps = 12
  if (codec === 'prores422hq') videoMbps = 180 * pixelRatio * fpsScale
  else if (codec === 'prores4444') videoMbps = 280 * pixelRatio * fpsScale
  else if (codec === 'hevc' || codec === 'hevc10') {
    videoMbps = (quality === 'web' ? 5.5 : 14) * Math.pow(pixelRatio, 0.85) * Math.pow(fpsScale, 0.7)
  } else if (codec === 'av1' || codec === 'av1_10bit') {
    videoMbps = (quality === 'web' ? 4.2 : 11) * Math.pow(pixelRatio, 0.85) * Math.pow(fpsScale, 0.7)
  } else {
    videoMbps = (quality === 'web' ? 7.5 : 18) * Math.pow(pixelRatio, 0.85) * Math.pow(fpsScale, 0.7)
  }
  const audioMbps = noAudio ? 0 : 0.256
  const mb = ((videoMbps + audioMbps) * dur) / 8
  if (mb >= 1024) return `~${(mb / 1024).toFixed(2)} GB`
  return `~${Math.max(0.1, mb).toFixed(1)} MB`
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  projectName,
  language,
  initialTimeSec = 0,
  embedded = false,
  platformPreset,
  onExportRoom,
  onExportDcut,
  onClose,
  onExportEnqueued,
  exportJobs = [],
  editOnlyMode = false,
  onSeekTo
}) => {
  const tr = getTranslations(language)
  const ex = getExtraTranslations(language)
  const wb = getWaveBTranslations(language)
  const zh = language === 'zh-CN'
  const safeClose = onClose ?? (() => {})

  const totalDur = useMemo(() => projectDuration(project), [project])

  const [format, setFormat] = useState<ExportFormatUI>('mp4')
  const [codec, setCodec] = useState<ExportCodecUI>('h264')
  const [quality, setQuality] = useState<ExportQualityUI>('high')
  const [noAudio, setNoAudio] = useState(false)
  const [colorSpace, setColorSpace] = useState<ExportColorSpaceUI>('sdr')
  const [shape, setShape] = useState<ExportShape>('original')
  const [heightIdx, setHeightIdx] = useState(0)
  const [fpsOverride, setFpsOverride] = useState<number | undefined>(undefined)
  const [reframeX, setReframeX] = useState(0.5)
  const [reframeY, setReframeY] = useState(0.5)
  const [upscaleFsr1, setUpscaleFsr1] = useState(true)
  const [loudnessIdx, setLoudnessIdx] = useState(1) // Default -14 LUFS
  const [ffmpegLimiter, setFfmpegLimiter] = useState(true)
  const [subtitleEngine, setSubtitleEngine] = useState<'native' | 'ffmpeg_ass'>(() =>
    project.subtitleRenderEngine === 'ffmpeg_ass' ? 'ffmpeg_ass' : 'native'
  )
  const [rangeOnly, setRangeOnly] = useState(false)
  const [activePreset, setActivePreset] = useState<ExportPlatformPreset | null>(platformPreset ?? 'landscape_h264')
  const [previewTime, setPreviewTime] = useState(() => Math.max(0, Math.min(totalDur, initialTimeSec)))
  const [previewPlaying, setPreviewPlaying] = useState(false)
  const [exportFilename, setExportFilename] = useState(() =>
    (projectName.replace(/\.(room|dcut|cutplay)$/i, '').trim() || 'DirectCut_Export').replace(/[<>:"/\\|?*]+/g, '_')
  )
  const [exportDir, setExportDir] = useState<string>(() => {
    return readBrandStorage('directcut.lastExportDir') || ''
  })
  const [targetExists, setTargetExists] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [lastExportedPath, setLastExportedPath] = useState<string>('')
  const [lastExportQueued, setLastExportQueued] = useState(false)
  const [qaBusy, setQaBusy] = useState(false)
  const [qaReport, setQaReport] = useState<DeliveryQaReport | null>(null)
  const dialogRef = useDialogA11y(!embedded, safeClose, { busy: exporting || qaBusy })

  const applyPlatformPreset = useCallback((preset: ExportPlatformPreset): void => {
    setActivePreset(preset)
    setFpsOverride(undefined)
    if (preset === 'landscape_h264') {
      setFormat('mp4')
      setCodec('h264')
      setShape('original')
      setHeightIdx(0)
      setColorSpace('sdr')
      setQuality('high')
      setNoAudio(false)
      setLoudnessIdx(1)
    } else if (preset === 'vertical_916') {
      setFormat('mp4')
      setCodec('h264')
      setShape('vertical')
      setHeightIdx(3) // 1080p -> 1080x1920
      setColorSpace('sdr')
      setQuality('high')
      setNoAudio(false)
      setLoudnessIdx(1)
      setReframeX(0.5)
      setReframeY(0.5)
    } else if (preset === 'prores_hdr') {
      setFormat('mov')
      setCodec('prores422hq')
      setShape('original')
      setHeightIdx(0)
      setColorSpace('hlg')
      setQuality('high')
      setNoAudio(false)
      setLoudnessIdx(1)
    } else if (preset === 'fcpxml') {
      setFormat('fcpxml')
    }
  }, [])

  useEffect(() => {
    if (platformPreset) {
      applyPlatformPreset(platformPreset)
    }
  }, [platformPreset, applyPlatformPreset])

  const previewCanvasRef = useRef<HTMLCanvasElement>(null)
  const previewBoxRef = useRef<HTMLDivElement>(null)

  const heightPresets = [
    { label: ex.exportSource, h: HEIGHT_VALUES[0] },
    { label: '4K (2160p)', h: HEIGHT_VALUES[1] },
    { label: '1440p', h: HEIGHT_VALUES[2] },
    { label: '1080p', h: HEIGHT_VALUES[3] },
    { label: '720p', h: HEIGHT_VALUES[4] }
  ]

  const loudnessPresets = [
    { label: ex.exportLoudOff, lufs: null as number | null },
    { label: ex.exportLoudYt, lufs: -14 },
    { label: ex.exportLoudPodcast, lufs: -16 },
    { label: ex.exportLoudBroadcast, lufs: -23 }
  ]

  const hasRange = project.inPoint !== undefined || project.outPoint !== undefined
  const dims = computeDimensions(project, shape, heightPresets[heightIdx].h)
  const isReframed = shape !== 'original'
  const isVideoContainer = format === 'mp4' || format === 'mov'
  const supportsHdrColorSpace = format === 'mov' || codec === 'hevc10' || codec === 'hevc' || codec === 'av1_10bit'
  const effectiveDuration =
    hasRange && rangeOnly
      ? Math.max(0.1, (project.outPoint ?? totalDur) - (project.inPoint ?? 0))
      : totalDur
  const timelineExportBlocked = project.clips.length === 0 || effectiveDuration <= 0
  const timelineExportBlockedMessage = zh
    ? '当前时间线为空或没有有效时长，请先放置素材或生成镜头'
    : 'The timeline is empty or has no playable duration. Add media or rendered takes first.'

  // Load persisted default export folder on open
  useEffect(() => {
    let alive = true
    void window.directCut?.getDefaultExportDir?.().then((dir) => {
      if (!alive || !dir) return
      setExportDir((cur) => {
        if (cur) return cur
        writeBrandStorage('directcut.lastExportDir', dir)
        return dir
      })
    })
    return () => {
      alive = false
    }
  }, [])

  const fullOutputPath = useMemo(() => {
    if (!exportDir.trim()) return ''
    const cleanName = (exportFilename.trim() || 'DirectCut_Export').replace(/[<>:"/\\|?*]+/g, '_')
    const ext = format
    const withExt = cleanName.toLowerCase().endsWith(`.${ext}`) ? cleanName : `${cleanName}.${ext}`
    const sep = exportDir.includes('\\') ? '\\' : '/'
    return exportDir.endsWith(sep) ? `${exportDir}${withExt}` : `${exportDir}${sep}${withExt}`
  }, [exportDir, exportFilename, format])

  // Real-time overwrite warning check when fullOutputPath changes
  useEffect(() => {
    if (!fullOutputPath || !window.directCut?.fileExists) {
      setTargetExists(false)
      return
    }
    let alive = true
    const timer = window.setTimeout(() => {
      void window.directCut?.fileExists?.(fullOutputPath).then((exists) => {
        if (alive) setTargetExists(Boolean(exists))
      })
    }, 140)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [fullOutputPath])

  // Independent inline preview player loop inside ExportModal
  useEffect(() => {
    if (!previewPlaying || !isVideoContainer) return
    let alive = true
    let lastTs = performance.now()
    const startBound = hasRange && rangeOnly ? (project.inPoint ?? 0) : 0
    const endBound = hasRange && rangeOnly ? (project.outPoint ?? totalDur) : Math.max(0.1, totalDur)
    const timer = window.setInterval(() => {
      if (!alive) return
      const now = performance.now()
      const dt = Math.min(0.12, (now - lastTs) / 1000)
      lastTs = now
      setPreviewTime((cur) => {
        const next = cur + dt
        return next >= endBound ? startBound : next
      })
    }, 42)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [previewPlaying, isVideoContainer, hasRange, rangeOnly, project.inPoint, project.outPoint, totalDur])

  const exportFps = fpsOverride ?? project.fps
  const estSize = useMemo(
    () => estimateExportSizeLabel(format, codec, quality, noAudio, dims.w, dims.h, exportFps, effectiveDuration),
    [format, codec, quality, noAudio, dims.w, dims.h, exportFps, effectiveDuration]
  )

  // Compute source preview canvas size fitting inside a 340x168 modal or 500x280 embedded preview stage
  const previewDims = useMemo(() => {
    const sw = Math.max(1, project.width || 1920)
    const sh = Math.max(1, project.height || 1080)
    const maxW = embedded ? 500 : 340
    const maxH = embedded ? 280 : 168
    const scale = Math.min(maxW / sw, maxH / sh)
    const w = Math.max(64, Math.floor((sw * scale) / 2) * 2)
    const h = Math.max(64, Math.floor((sh * scale) / 2) * 2)
    return { w, h }
  }, [project.width, project.height, embedded])

  const renderInFlightRef = useRef(false)
  const pendingPreviewTimeRef = useRef<number | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // Render live preview frame via native WGSL engine with latest-frame-wins serialization (prevents IPC/GPU queue pileup)
  useEffect(() => {
    if (!isVideoContainer) return
    const pump = async (t: number): Promise<void> => {
      if (renderInFlightRef.current) {
        pendingPreviewTimeRef.current = t
        return
      }
      renderInFlightRef.current = true
      try {
        const api = window.directCut
        const canvas = previewCanvasRef.current
        if (!api || !canvas) return
        const frame = await api.renderFrame(t, previewDims.w, previewDims.h)
        if (!mountedRef.current || !frame || !frame.rgba || frame.rgba.byteLength < frame.width * frame.height * 4) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        if (canvas.width !== frame.width || canvas.height !== frame.height) {
          canvas.width = frame.width
          canvas.height = frame.height
        }
        const img = new ImageData(
          new Uint8ClampedArray(frame.rgba.buffer as ArrayBuffer, frame.rgba.byteOffset, frame.rgba.byteLength),
          frame.width,
          frame.height
        )
        ctx.putImageData(img, 0, 0)
      } finally {
        renderInFlightRef.current = false
        if (mountedRef.current && pendingPreviewTimeRef.current !== null) {
          const nextT = pendingPreviewTimeRef.current
          pendingPreviewTimeRef.current = null
          void pump(nextT)
        }
      }
    }
    void pump(previewTime)
  }, [isVideoContainer, previewTime, previewDims.w, previewDims.h])

  // Compute interactive WYSIWYG reframe box geometry inside previewDims
  const reframeBox = useMemo(() => {
    const srcAspect = (project.width || 1920) / Math.max(1, project.height || 1080)
    const dstAspect = dims.w / Math.max(1, dims.h)
    let boxW = previewDims.w
    let boxH = previewDims.h
    if (dstAspect < srcAspect) {
      boxH = previewDims.h
      boxW = Math.max(16, Math.round(boxH * dstAspect))
    } else {
      boxW = previewDims.w
      boxH = Math.max(16, Math.round(boxW / dstAspect))
    }
    const maxOffsetX = Math.max(0, previewDims.w - boxW)
    const maxOffsetY = Math.max(0, previewDims.h - boxH)
    return {
      w: boxW,
      h: boxH,
      left: Math.round(reframeX * maxOffsetX),
      top: Math.round(reframeY * maxOffsetY),
      maxOffsetX,
      maxOffsetY
    }
  }, [project.width, project.height, dims.w, dims.h, previewDims.w, previewDims.h, reframeX, reframeY])

  const startDragReframe = (e: React.MouseEvent): void => {
    e.preventDefault()
    const startX = e.clientX
    const startY = e.clientY
    const origRx = reframeX
    const origRy = reframeY
    const onMove = (ev: MouseEvent): void => {
      if (reframeBox.maxOffsetX > 0) {
        const nextRx = Math.max(0, Math.min(1, origRx + (ev.clientX - startX) / reframeBox.maxOffsetX))
        setReframeX(Math.round(nextRx * 100) / 100)
      }
      if (reframeBox.maxOffsetY > 0) {
        const nextRy = Math.max(0, Math.min(1, origRy + (ev.clientY - startY) / reframeBox.maxOffsetY))
        setReframeY(Math.round(nextRy * 100) / 100)
      }
    }
    const onUp = (): void => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const handleFormatChange = (nextFmt: ExportFormatUI): void => {
    setFormat(nextFmt)
    if (nextFmt === 'mov' && codec !== 'prores422hq' && codec !== 'prores4444' && codec !== 'hevc10') {
      setCodec('prores422hq')
    } else if (nextFmt === 'mp4' && (codec === 'prores422hq' || codec === 'prores4444')) {
      setCodec('h264')
    }
  }

  const handlePickExportDir = async (): Promise<void> => {
    const picked = await window.directCut?.pickExportDir?.(exportDir || undefined)
    if (!picked) return
    setExportDir(picked)
    writeBrandStorage('directcut.lastExportDir', picked)
  }

  const handleExport = async (): Promise<void> => {
    if (timelineExportBlocked) {
      setStatusMsg(timelineExportBlockedMessage)
      return
    }
    setPreviewPlaying(false)
    setExporting(true)
    setQaReport(null)
    setLastExportQueued(false)
    const roomJson = JSON.stringify({ version: 1, project })
    const baseName =
      (exportFilename.trim() || projectName.replace(/\.(room|dcut|cutplay)$/i, '') || 'DirectCut_Export').replace(
        /[<>:"/\\|?*]+/g,
        '_'
      )

    try {
      if (format === 'fcpxml') {
        setStatusMsg('Generating FCPXML 1.10 timeline (Final Cut Pro / DaVinci Resolve)...')
        const res = await window.directCut.exportFcpxml(roomJson, baseName, baseName)
        if (res.ok) {
          setStatusMsg(`Exported FCPXML 1.10 to ${res.outputPath}`)
        } else {
          setStatusMsg(res.error === 'Canceled' ? 'Export canceled' : `Export failed: ${res.error}`)
        }
        return
      }

      if (format === 'fcp7_xml' || format === 'edl' || format === 'interchange_zip') {
        setStatusMsg(`Exporting ${format}...`)
        const res = await window.directCut.callMcpTool?.('export', {
          format,
          name: baseName,
          ...(format === 'interchange_zip' ? { copy_media: true } : {})
        })
        if (res && res.ok) {
          const outFile = String((res.data as Record<string, unknown> | undefined)?.file ?? '')
          if (outFile) setLastExportedPath(outFile)
          setStatusMsg(`Exported ${format} to ${outFile}`)
        } else {
          setStatusMsg(`Export failed: ${res?.error || 'MCP export unavailable'}`)
        }
        return
      }

      if (format === 'srt' || format === 'vtt') {
        setStatusMsg(`Generating ${format.toUpperCase()} subtitles (applying caption fixes)...`)
        const res = await window.directCut.exportCaptionsDialog(roomJson, format, baseName)
        if (res.ok) {
          setStatusMsg(`Exported ${res.cueCount ?? 0} ${format.toUpperCase()} cues to ${res.outputPath}`)
        } else {
          setStatusMsg(res.error === 'Canceled' ? 'Export canceled' : `Export failed: ${res.error}`)
        }
        return
      }

      const targetLufs = loudnessPresets[loudnessIdx].lufs
      const exportOpts = {
        format,
        codec,
        quality,
        noAudio: isVideoContainer ? noAudio : false,
        colorSpace: supportsHdrColorSpace ? colorSpace : 'sdr',
        width: isVideoContainer ? dims.w : 0,
        height: isVideoContainer ? dims.h : 0,
        rangeOnly: hasRange && rangeOnly,
        suggestedName: baseName,
        targetLufs,
        reframeX,
        reframeY,
        upscaleFsr1,
        masteringEngine: (ffmpegLimiter ? 'ffmpeg_avfilter' : 'native') as 'ffmpeg_avfilter' | 'native',
        subtitleEngine,
        ...(fpsOverride ? { fps: fpsOverride } : {}),
        ...(fullOutputPath ? { outputPath: fullOutputPath } : {})
      }

      if (window.directCut.enqueueExport) {
        const queued = await window.directCut.enqueueExport(roomJson, exportOpts)
        if (queued.canceled) {
          setStatusMsg(ex.exportCancelled)
          return
        }
        if (queued.ok) {
          const fname = queued.job?.filename || queued.outputPath?.split(/[\\/]/).pop() || `${baseName}.${format}`
          setLastExportQueued(true)
          if (queued.outputPath) setLastExportedPath(queued.outputPath)
          onExportEnqueued?.(fname)
          if (embedded) {
            setStatusMsg(zh ? `已加入导出队列：${fname}` : `Queued export: ${fname}`)
          } else {
            safeClose()
          }
          return
        }
        setStatusMsg(`${ex.exportFailed}: ${queued.error || ''}`)
        return
      }

      setStatusMsg(
        format === 'wav'
          ? 'Mastering 48kHz 24-bit WAV via ITU-R BS.1770-4 + 4× True-Peak Limiter...'
          : `Encoding ${dims.w}×${dims.h} (${codec.toUpperCase()}) via wgpu-native WGSL...`
      )
      const res = await window.directCut.exportProject(roomJson, exportOpts)
      if (res.ok) {
        if (fullOutputPath) setLastExportedPath(fullOutputPath)
        const lufsVal = typeof res.measuredLufs === 'number' ? res.measuredLufs : undefined
        const peakVal = typeof res.truePeakDbtp === 'number' ? res.truePeakDbtp : undefined
        const luPart =
          lufsVal !== undefined || peakVal !== undefined
            ? ` · ${lufsVal !== undefined ? `${lufsVal.toFixed(1)} LUFS` : ''}${lufsVal !== undefined && peakVal !== undefined ? ' / ' : ''}${peakVal !== undefined ? `${peakVal.toFixed(2)} dBTP` : ''}`
            : ''
        setStatusMsg(`Exported (${res.encoder} · ${res.framesWritten} frames · ${res.durationSec.toFixed(2)}s${luPart})`)
      } else {
        setStatusMsg(res.error === 'Canceled' ? 'Export canceled' : `Export failed: ${res.error}`)
      }
    } catch (err) {
      setStatusMsg(`Export error: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setExporting(false)
    }
  }

  const qaBasePath = lastExportedPath || fullOutputPath
  const latestQaJob = qaBasePath
    ? selectRecentDeliveryJobs(exportJobs.filter((job) => job.outputPath === qaBasePath), 1)[0]
    : undefined
  const qaTarget = latestQaJob
    ? latestQaJob.status === 'done'
      ? latestQaJob.outputPath
      : ''
    : lastExportQueued
      ? targetExists
        ? lastExportedPath
        : ''
      : lastExportedPath || (targetExists ? fullOutputPath : '')
  const qaConfigSignature = useMemo(
    () => deliveryQaConfigSignature({
      targetPath: qaTarget,
      width: isVideoContainer ? dims.w : 0,
      height: isVideoContainer ? dims.h : 0,
      fps: exportFps,
      targetLufs: loudnessPresets[loudnessIdx]?.lufs ?? null
    }),
    [qaTarget, isVideoContainer, dims.w, dims.h, exportFps, loudnessIdx]
  )

  const runExportQa = async (): Promise<void> => {
    if (!qaTarget || !window.directCut?.callMcpTool) return
    setQaBusy(true)
    setQaReport(null)
    try {
      const cutTimes = Array.from(
        new Set(
          project.clips
            .filter((c) => c.start > 0.05)
            .map((c) => Number(c.start.toFixed(2)))
        )
      ).slice(0, 6)
      const res = await window.directCut.callMcpTool('verify_export_qa', {
        path: qaTarget,
        expected_width: isVideoContainer ? dims.w : undefined,
        expected_height: isVideoContainer ? dims.h : undefined,
        expected_fps: project.fps || 30,
        target_lufs: loudnessPresets[loudnessIdx]?.lufs ?? undefined,
        cut_times: cutTimes.length > 0 ? cutTimes : undefined,
        include_cut_contact_sheet: isVideoContainer && cutTimes.length > 0
      })
      if (!res.ok) {
        setStatusMsg(res.error || res.text || (language === 'zh-CN' ? 'QA 体检失败' : 'Export QA failed'))
        return
      }
      const d = (res.data || {}) as Record<string, unknown>
      const img = res.images?.[0]
      setQaReport(normalizeDeliveryQaReport(d, {
        targetPath: qaTarget,
        configSignature: qaConfigSignature,
        contactSheetDataUrl: img ? `data:${img.mimeType};base64,${img.dataBase64}` : undefined
      }))
    } catch (err) {
      setStatusMsg(`QA error: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setQaBusy(false)
    }
  }

  const transitionCount = project.clips.filter((c) => Boolean(c.transitionIn)).length
  const captionCueCount = project.captions?.overrides?.length ?? 0

  const platformPresetCards: Array<{
    id: ExportPlatformPreset
    icon: StudioIconName
    title: string
    sub: string
    description: string
  }> = [
    {
      id: 'landscape_h264',
      icon: 'film',
      title: zh ? '横屏通用 H.264' : 'Landscape H.264',
      sub: 'MP4 · SDR · -14 LUFS',
      description: zh ? '课程、网页与常规横屏视频发布' : 'Courses, web publishing, and general landscape video'
    },
    {
      id: 'vertical_916',
      icon: 'video',
      title: zh ? '9:16 竖屏避脸' : '9:16 Vertical Reframe',
      sub: '1080×1920 · Face-Safe',
      description: zh ? '竖屏短视频、广告与移动端观看' : 'Vertical shorts, ads, and mobile viewing'
    },
    {
      id: 'prores_hdr',
      icon: 'spark',
      title: zh ? 'ProRes 422 HQ·10-bit HDR' : 'ProRes 422 HQ · 10-bit HDR',
      sub: 'MOV · HLG · Master',
      description: zh ? '后期母版、HDR 归档与专业精剪' : 'Post-production masters, HDR archives, and finishing'
    },
    {
      id: 'fcpxml',
      icon: 'layers',
      title: 'FCPXML 1.10',
      sub: zh ? 'Final Cut / Resolve 时间线交换' : 'Final Cut / Resolve timeline interchange',
      description: zh ? '导出工程结构，供其他剪辑流程继续处理' : 'Export the timeline for another editing workflow'
    }
  ]

  const exportActionLabel = exporting
    ? ex.exporting
    : format === 'fcpxml'
      ? 'FCPXML…'
      : format === 'fcp7_xml'
        ? 'FCP 7 XML…'
        : format === 'edl'
          ? 'EDL…'
          : format === 'interchange_zip'
            ? 'ZIP…'
            : format === 'srt'
        ? 'SRT…'
        : format === 'vtt'
          ? 'VTT…'
          : ex.exportAction

  const preflightItems = [
    {
      ok: !timelineExportBlocked,
      label: timelineExportBlocked
        ? timelineExportBlockedMessage
        : zh
          ? `时间线就绪：${project.clips.length} 个片段 · ${effectiveDuration.toFixed(1)}s`
          : `Timeline ready: ${project.clips.length} clips · ${effectiveDuration.toFixed(1)}s`
    },
    {
      ok: exportDir.trim() ? !targetExists : null,
      label: !exportDir.trim()
        ? zh
          ? '尚未选择输出目录；导出时选择后将自动检查同名文件'
          : 'No output folder selected; overwrite check runs after you choose one'
        : targetExists
          ? zh
            ? '目标目录存在同名文件，导出将覆写原文件'
            : 'Destination file exists and will be overwritten'
          : zh
            ? '目标输出路径无重名冲突'
            : 'Output path is clear (no overwrite conflict)'
    },
    {
      ok: noAudio || (loudnessPresets[loudnessIdx]?.lufs !== null && ffmpegLimiter),
      label: noAudio
        ? zh
          ? '已开启仅画面导出（无音轨）'
          : 'Video-only export enabled (audio muted)'
        : `${ex.exportLoudness}: ${loudnessPresets[loudnessIdx]?.label ?? '-14 LUFS'}${
            ffmpegLimiter ? (zh ? ' · 真峰值限幅已开' : ' · True-Peak Limiter ON') : ''
          }`
    }
  ]

  if (embedded) {
    return (
      <div
        className="embedded-stage-page export-embedded"
        data-testid="export-modal"
        role="region"
        aria-label={ex.exportTitle}
      >
        <div className="export-embedded-grid">
          {/* Left Column: Presets, Output, Codec, Subtitles/Loudness, Exchange */}
          <div className="export-embedded-left">
            <div className="export-card">
              <div className="export-card-head">
                <StudioIcon name="compass" size={13} />
                <span>{zh ? '先选择交付用途' : 'Choose Delivery Purpose'}</span>
              </div>
              <div className="export-preset-strip" data-testid="export-platform-presets">
                {platformPresetCards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    data-testid={`export-preset-${card.id}`}
                    data-purpose={card.id}
                    aria-pressed={activePreset === card.id}
                    className={`export-preset-chip${activePreset === card.id ? ' active' : ''}`}
                    onClick={() => applyPlatformPreset(card.id)}
                  >
                    <div className="export-preset-chip-top">
                      <StudioIcon name={card.icon} size={13} />
                      <span className="export-preset-chip-title">{card.title}</span>
                    </div>
                    <span className="export-preset-chip-sub mono">{card.sub}</span>
                    <span className="export-preset-chip-desc">{card.description}</span>
                  </button>
                ))}
              </div>
            </div>

            {format !== 'fcpxml' && format !== 'fcp7_xml' && format !== 'edl' && format !== 'interchange_zip' && format !== 'srt' && format !== 'vtt' && (
              <div className="export-card">
                <div className="export-card-head">
                  <StudioIcon name="folder" size={13} />
                  <span>{zh ? '输出文件与目录' : 'Output File & Destination'}</span>
                </div>
                <div className="param-row" style={{ gridTemplateColumns: '98px 1fr auto' }}>
                  <span style={{ color: 'var(--text-dim)' }}>{zh ? '文件名' : 'Filename'}</span>
                  <input
                    type="text"
                    className="inspector-input mono"
                    data-testid="export-filename-input"
                    value={exportFilename}
                    onChange={(e) => setExportFilename(e.target.value)}
                    placeholder="DirectCut_Export"
                  />
                  <span className="mono" style={{ fontSize: 11, color: 'var(--text-faint)' }}>.{format}</span>
                </div>
                <div className="param-row" style={{ gridTemplateColumns: '98px 1fr auto' }}>
                  <span style={{ color: 'var(--text-dim)' }}>{zh ? '保存位置' : 'Location'}</span>
                  <span
                    className="mono"
                    title={exportDir || (zh ? '导出时选择目录' : 'Choose folder on export')}
                    style={{
                      fontSize: 11,
                      color: exportDir ? 'var(--text)' : 'var(--text-faint)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      padding: '4px 6px',
                      borderRadius: 5,
                      background: 'var(--field)',
                      border: '1px solid var(--stroke)'
                    }}
                  >
                    {exportDir || (zh ? '导出时询问路径…' : 'Ask on export…')}
                  </span>
                  <button type="button" className="tool-btn" onClick={() => void handlePickExportDir()}>
                    {zh ? '更改…' : 'Browse…'}
                  </button>
                </div>
                {targetExists && (
                  <div className="export-overwrite-banner">
                    <StudioIcon name="alert" size={13} />
                    <span>
                      {zh
                        ? '目标目录中已存在同名文件，开始导出将直接覆写原文件。'
                        : 'A file with this name already exists at the destination and will be overwritten.'}
                    </span>
                  </div>
                )}
              </div>
            )}

            <details className="export-card delivery-advanced" data-testid="delivery-advanced-codecs">
              <summary className="export-card-head">
                <StudioIcon name="sliders" size={13} />
                <span>{zh ? '高级格式与编码' : 'Advanced Format & Codec'}</span>
                <span className="delivery-advanced-current mono">{format.toUpperCase()}{isVideoContainer ? ` · ${codec.toUpperCase()}` : ''}</span>
              </summary>
              <div className="delivery-advanced-body">
              <div className="param-row" style={{ gridTemplateColumns: '98px 1fr' }}>
                <span style={{ color: 'var(--text-dim)' }}>{ex.exportFormat}</span>
                <select
                  className="search-box"
                  style={{ margin: 0 }}
                  value={format}
                  onChange={(e) => {
                    setActivePreset(null)
                    handleFormatChange(e.target.value as ExportFormatUI)
                  }}
                >
                  <option value="mp4">{containerLabel(ex.exportFmtMp4)}</option>
                  <option value="mov">{containerLabel(ex.exportFmtMov)}</option>
                  <option value="wav">{containerLabel(ex.exportFmtWav)}</option>
                  <option value="fcpxml">{containerLabel(ex.exportFmtFcpxml)}</option>
                  <option value="fcp7_xml" data-testid="export-fmt-fcp7">FCP 7 XML (.xml)</option>
                  <option value="edl" data-testid="export-fmt-edl">CMX3600 EDL (.edl)</option>
                  <option value="interchange_zip" data-testid="export-fmt-interchange-zip">Interchange Bundle (.zip)</option>
                  <option value="srt">{ex.exportFmtSrt}</option>
                  <option value="vtt">{ex.exportFmtVtt}</option>
                </select>
              </div>

              {isVideoContainer && (
                <>
                  <div className="param-row" style={{ gridTemplateColumns: '98px 1fr' }}>
                    <span style={{ color: 'var(--text-dim)' }}>{ex.exportShape}</span>
                    <select
                      className="search-box"
                      style={{ margin: 0 }}
                      value={shape}
                      onChange={(e) => {
                        setActivePreset(null)
                        setShape(e.target.value as ExportShape)
                      }}
                    >
                      <option value="original">
                        {ex.exportShapeOriginal} ({project.width}×{project.height})
                      </option>
                      <option value="vertical">{ex.exportShapeVertical}</option>
                      <option value="square">{ex.exportShapeSquare}</option>
                      <option value="portrait">{ex.exportShapePortrait}</option>
                    </select>
                  </div>

                  <div className="param-row" style={{ gridTemplateColumns: '98px 1fr' }}>
                    <span style={{ color: 'var(--text-dim)' }}>{ex.exportResolution}</span>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <select
                        className="search-box"
                        style={{ margin: 0, flex: 1 }}
                        value={heightIdx}
                        onChange={(e) => {
                          setActivePreset(null)
                          setHeightIdx(Number(e.target.value))
                        }}
                      >
                        {heightPresets.map((p, i) => {
                          const d = computeDimensions(project, shape, p.h)
                          return (
                            <option key={p.label} value={i}>
                              {p.label} ({d.w}×{d.h})
                            </option>
                          )
                        })}
                      </select>
                      <button
                        type="button"
                        data-testid="export-preset-4k60"
                        className={`tool-btn${heightIdx === 1 && fpsOverride === 60 ? ' active' : ''}`}
                        style={{ whiteSpace: 'nowrap', height: 28, fontSize: 12 }}
                        onClick={() => {
                          const nextActive = !(heightIdx === 1 && fpsOverride === 60)
                          if (nextActive) {
                            setHeightIdx(1)
                            setFpsOverride(60)
                          } else {
                            setFpsOverride(undefined)
                          }
                        }}
                      >
                        4K 60fps
                      </button>
                    </div>
                  </div>

                  <div className="param-row" style={{ gridTemplateColumns: '98px 1fr' }}>
                    <span style={{ color: 'var(--text-dim)' }}>{ex.exportCodec}</span>
                    <select
                      data-testid="export-codec-select"
                      className="search-box"
                      style={{ margin: 0 }}
                      value={codec}
                      onChange={(e) => {
                        setActivePreset(null)
                        setCodec(e.target.value as ExportCodecUI)
                      }}
                    >
                      {format === 'mov' ? (
                        <>
                          <option value="prores422hq">{ex.exportCodecProRes422HQ}</option>
                          <option value="prores4444">{ex.exportCodecProRes4444}</option>
                          <option value="hevc10">{ex.exportCodecHevc10}</option>
                        </>
                      ) : (
                        <>
                          <option value="h264">{ex.exportCodecH264}</option>
                          <option value="hevc">{ex.exportCodecHevc}</option>
                          <option value="hevc10">{ex.exportCodecHevc10}</option>
                          <option value="av1">AV1 (8-bit)</option>
                          <option value="av1_10bit">AV1 (10-bit HDR)</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div className="param-row" style={{ gridTemplateColumns: '98px 1fr' }}>
                    <span style={{ color: 'var(--text-dim)' }}>{wb.exportQuality}</span>
                    <select
                      className="search-box"
                      style={{ margin: 0 }}
                      value={quality}
                      onChange={(e) => setQuality(e.target.value as ExportQualityUI)}
                    >
                      <option value="high">{wb.exportQualityHigh}</option>
                      <option value="web">{wb.exportQualityWeb}</option>
                    </select>
                  </div>

                  {supportsHdrColorSpace && (
                    <div className="param-row" style={{ gridTemplateColumns: '98px 1fr' }}>
                      <span style={{ color: 'var(--text-dim)' }}>{ex.exportColorSpace}</span>
                      <select
                        className="search-box"
                        style={{ margin: 0 }}
                        value={colorSpace}
                        onChange={(e) => setColorSpace(e.target.value as ExportColorSpaceUI)}
                      >
                        <option value="sdr">{ex.exportCsSdr}</option>
                        <option value="hlg">{ex.exportCsHlg}</option>
                        <option value="pq">{ex.exportCsPq}</option>
                      </select>
                    </div>
                  )}

                  {isReframed && (
                    <>
                      <div className="param-row" style={{ gridTemplateColumns: '98px 1fr 44px' }}>
                        <span style={{ color: 'var(--text-dim)' }}>{ex.exportReframeX}</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={reframeX}
                          onChange={(e) => setReframeX(Number(e.target.value))}
                        />
                        <span className="param-val mono">{Math.round(reframeX * 100)}%</span>
                      </div>
                      <div className="param-row" style={{ gridTemplateColumns: '98px 1fr 44px' }}>
                        <span style={{ color: 'var(--text-dim)' }}>{ex.exportReframeY}</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={reframeY}
                          onChange={(e) => setReframeY(Number(e.target.value))}
                        />
                        <span className="param-val mono">{Math.round(reframeY * 100)}%</span>
                      </div>
                    </>
                  )}
                </>
              )}

              </div>
            </details>

            <div className="export-card">
              <div className="export-card-head">
                <StudioIcon name="waves" size={13} />
                <span>{zh ? '字幕烧录与 -14 LUFS 响度母带' : 'Subtitles & -14 LUFS Loudness Mastering'}</span>
              </div>
              {isVideoContainer && (
                <div className="param-row" style={{ gridTemplateColumns: '98px 1fr' }}>
                  <span style={{ color: 'var(--text-dim)' }}>{zh ? '字幕引擎' : 'Subtitle Engine'}</span>
                  <select
                    className="search-box"
                    style={{ margin: 0 }}
                    value={subtitleEngine}
                    onChange={(e) => setSubtitleEngine(e.target.value as 'native' | 'ffmpeg_ass')}
                  >
                    <option value="native">{zh ? '原生 GPU Canvas 字幕' : 'Native GPU Canvas'}</option>
                    <option value="ffmpeg_ass">{zh ? 'FFmpeg libass 映画烧录' : 'FFmpeg libass Burn-in'}</option>
                  </select>
                </div>
              )}

              {format !== 'fcpxml' && format !== 'srt' && format !== 'vtt' && !noAudio && (
                <div className="param-row" style={{ gridTemplateColumns: '98px 1fr' }}>
                  <span style={{ color: 'var(--text-dim)' }}>{ex.exportLoudness}</span>
                  <select
                    className="search-box"
                    style={{ margin: 0 }}
                    value={loudnessIdx}
                    onChange={(e) => setLoudnessIdx(Number(e.target.value))}
                  >
                    {loudnessPresets.map((p, i) => (
                      <option key={p.label} value={i}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {isVideoContainer && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-dim)', cursor: 'pointer', fontSize: 11.5 }}>
                    <input type="checkbox" checked={upscaleFsr1} onChange={(e) => setUpscaleFsr1(e.target.checked)} />
                    <span>{ex.exportFsr1}</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-dim)', cursor: 'pointer', fontSize: 11.5 }}>
                    <input type="checkbox" checked={ffmpegLimiter} onChange={(e) => setFfmpegLimiter(e.target.checked)} />
                    <span>{zh ? 'FFmpeg 真峰值限幅 (alimiter)' : 'FFmpeg True-Peak Limiter'}</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-dim)', cursor: 'pointer', fontSize: 11.5 }}>
                    <input type="checkbox" checked={noAudio} onChange={(e) => setNoAudio(e.target.checked)} />
                    <span>{wb.exportNoAudio}</span>
                  </label>
                </div>
              )}
            </div>

            {(onExportRoom || onExportDcut) && (
              <div className="export-card">
                <div className="export-card-head">
                  <StudioIcon name="package" size={13} />
                  <span>{zh ? '工程文件外部交换（.room / .dcut 双格式）' : 'Project Exchange Export (.room / .dcut)'}</span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.45 }}>
                  {zh
                    ? '同时保留标准 .room（与 Editroom 100% 双向无损兼容）及 DirectCut 专属 .dcut 工程文件，方便归档与二次精剪。'
                    : 'Export lossless .room (Editroom-compatible) or native .dcut project bundles for archival and re-editing.'}
                </div>
                <div className="export-exchange-actions">
                  {onExportRoom && (
                    <button
                      type="button"
                      className="tool-btn"
                      data-testid="btn-export-room"
                      onClick={onExportRoom}
                    >
                      <StudioIcon name="save" size={12} />
                      <span>{zh ? '导出 .room 工程' : 'Export .room Project'}</span>
                    </button>
                  )}
                  {onExportDcut && (
                    <button
                      type="button"
                      className="tool-btn"
                      data-testid="btn-export-dcut"
                      onClick={onExportDcut}
                    >
                      <StudioIcon name="package" size={12} />
                      <span>{zh ? '导出 .dcut 工程' : 'Export .dcut Project'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
            <DeliveryHistoryCard language={language} jobs={exportJobs} />
          </div>

          {/* Right Column: Large Live Preview, Specs Summary, Preflight & Primary CTA */}
          <div className="export-embedded-right">
            <div className="export-card export-preview-card">
              <div className="export-card-head">
                <StudioIcon name="eye" size={13} />
                <span>{zh ? '实时输出预览与构图裁切' : 'Live Delivery Preview & Framing'}</span>
              </div>

              {isVideoContainer ? (
                <div className="export-preview-stage is-large">
                  <div
                    ref={previewBoxRef}
                    className="export-preview-frame-box"
                    style={{ width: previewDims.w, height: previewDims.h }}
                  >
                    <canvas
                      ref={previewCanvasRef}
                      width={previewDims.w}
                      height={previewDims.h}
                      style={{ width: previewDims.w, height: previewDims.h, display: 'block' }}
                    />
                    {isReframed && (
                      <>
                        <div className="export-reframe-scrim" style={{ left: 0, top: 0, width: reframeBox.left, height: previewDims.h }} />
                        <div
                          className="export-reframe-scrim"
                          style={{
                            left: reframeBox.left + reframeBox.w,
                            top: 0,
                            width: Math.max(0, previewDims.w - reframeBox.left - reframeBox.w),
                            height: previewDims.h
                          }}
                        />
                        <div
                          className="export-reframe-scrim"
                          style={{ left: reframeBox.left, top: 0, width: reframeBox.w, height: reframeBox.top }}
                        />
                        <div
                          className="export-reframe-scrim"
                          style={{
                            left: reframeBox.left,
                            top: reframeBox.top + reframeBox.h,
                            width: reframeBox.w,
                            height: Math.max(0, previewDims.h - reframeBox.top - reframeBox.h)
                          }}
                        />
                        <div
                          className="export-reframe-box"
                          style={{
                            left: reframeBox.left,
                            top: reframeBox.top,
                            width: reframeBox.w,
                            height: reframeBox.h
                          }}
                          onMouseDown={startDragReframe}
                          title={wb.exportDragReframeHint}
                        >
                          <span className="export-reframe-tag mono">
                            {dims.w}×{dims.h}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="export-preview-scrub">
                    <button
                      type="button"
                      className={`tool-btn mono ${previewPlaying ? 'active' : ''}`}
                      style={{ height: 24, padding: '0 8px', flexShrink: 0 }}
                      onClick={() => setPreviewPlaying((v) => !v)}
                      title={previewPlaying ? (zh ? '暂停预览' : 'Pause preview') : zh ? '播放预览' : 'Play preview'}
                    >
                      <StudioIcon name={previewPlaying ? 'pause' : 'play'} size={11} />
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.1, totalDur)}
                      step={0.04}
                      value={previewTime}
                      onChange={(e) => {
                        setPreviewPlaying(false)
                        setPreviewTime(Number(e.target.value))
                      }}
                      style={{ flex: 1 }}
                    />
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-dim)', minWidth: 74, textAlign: 'right' }}>
                      {previewTime.toFixed(1)}s / {totalDur.toFixed(1)}s
                    </span>
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                    {isReframed ? wb.exportDragReframeHint : wb.exportPreviewHint}
                  </div>
                </div>
              ) : (
                <div className="export-fcpxml-card mono" style={{ padding: 14 }}>
                  <div style={{ fontWeight: 600, marginBottom: 6, color: 'var(--text)' }}>
                    {format === 'fcpxml'
                      ? wb.exportFcpxmlSummary
                      : format === 'wav'
                        ? zh
                          ? '48kHz 24-bit 广播级母带音频'
                          : '48kHz 24-bit Broadcast WAV Master'
                        : `${format.toUpperCase()} ${zh ? '字幕轨道导出' : 'Subtitle Track Export'}`}
                  </div>
                  <div>
                    {project.width}×{project.height} · {project.fps} fps · {effectiveDuration.toFixed(2)}s
                  </div>
                  <div style={{ marginTop: 4 }}>
                    V: {project.videoTracks.length} · A: {project.audioTracks.length} · Clips: {project.clips.length} · Transitions:{' '}
                    {transitionCount} · Markers: {project.markers?.length ?? 0}
                    {captionCueCount > 0 ? ` · Cues: ${captionCueCount}` : ''}
                  </div>
                </div>
              )}

              {/* Specs Summary Grid */}
              <div className="export-spec-summary mono" data-testid="export-spec-summary">
                <div className="export-spec-cell">
                  <span className="export-spec-lbl">{zh ? '分辨率' : 'Resolution'}</span>
                  <span className="export-spec-val">
                    {isVideoContainer ? `${dims.w}×${dims.h}` : format.toUpperCase()}
                  </span>
                </div>
                <div className="export-spec-cell">
                  <span className="export-spec-lbl">{zh ? '帧率' : 'Frame Rate'}</span>
                  <span className="export-spec-val">{exportFps} fps</span>
                </div>
                <div className="export-spec-cell">
                  <span className="export-spec-lbl">{zh ? '有效时长' : 'Duration'}</span>
                  <span className="export-spec-val">{effectiveDuration.toFixed(2)}s</span>
                </div>
                <div className="export-spec-cell">
                  <span className="export-spec-lbl">{zh ? '轨道结构' : 'Tracks'}</span>
                  <span className="export-spec-val">
                    V{project.videoTracks.length} / A{noAudio ? 0 : project.audioTracks.length}
                  </span>
                </div>
                <div className="export-spec-cell">
                  <span className="export-spec-lbl">{zh ? '色彩 / 编码' : 'Codec / CS'}</span>
                  <span className="export-spec-val">
                    {isVideoContainer ? `${codec.toUpperCase()} · ${colorSpace.toUpperCase()}` : format.toUpperCase()}
                  </span>
                </div>
                <div className="export-spec-cell">
                  <span className="export-spec-lbl">{zh ? '预估体积' : 'Est. Size'}</span>
                  <span className="export-spec-val">{estSize}</span>
                </div>
              </div>
            </div>

            <DeliverySummaryCard
              language={language}
              projectName={projectName}
              clipCount={project.clips.length}
              durationSec={effectiveDuration}
              formatLabel={format.toUpperCase()}
              specLabel={isVideoContainer ? `${dims.w}×${dims.h} · ${exportFps}fps · ${codec.toUpperCase()}` : `${exportFps}fps`}
              outputPath={fullOutputPath}
              estimatedSize={estSize}
              targetExists={targetExists}
              blocked={timelineExportBlocked}
              hasRange={hasRange && format !== 'fcpxml' && format !== 'srt' && format !== 'vtt'}
              rangeOnly={rangeOnly}
              inPoint={project.inPoint}
              outPoint={project.outPoint}
              onRangeOnlyChange={setRangeOnly}
            />

            {/* Preflight Self-Check Summary + QA + Primary Export CTA */}
            <div className="export-card">
              <div className="export-card-head">
                <StudioIcon name="shield" size={13} />
                <span>{zh ? '交付前自检摘要' : 'Pre-Delivery Check Summary'}</span>
              </div>
              <div className="export-preflight-list">
                {preflightItems.map((item, idx) => (
                  <div
                    key={idx}
                    className={`export-preflight-item${item.ok === null ? ' is-pending' : item.ok ? ' is-ok' : ' is-warn'}`}
                    data-preflight-index={idx}
                    data-preflight-state={item.ok === null ? 'pending' : item.ok ? 'ok' : 'warn'}
                  >
                    <StudioIcon name={item.ok === null ? 'clock' : item.ok ? 'shield' : 'alert'} size={12} />
                    <span>{item.label}</span>
                  </div>
                ))}
              </div>

              {statusMsg && (
                <div
                  className="mono"
                  style={{
                    fontSize: 11,
                    padding: '8px 10px',
                    borderRadius: 6,
                    background: 'var(--field)',
                    border: '1px solid var(--stroke)',
                    color: 'var(--text-dim)',
                    wordBreak: 'break-all'
                  }}
                >
                  {statusMsg}
                </div>
              )}

              <DeliveryQaCard
                language={language}
                report={qaReport}
                targetPath={qaTarget}
                configSignature={qaConfigSignature}
                rangeOffsetSec={hasRange && rangeOnly ? (project.inPoint ?? 0) : 0}
                onSeekTo={onSeekTo}
              />

              {qaTarget && isVideoContainer && !editOnlyMode && (
                <DeliveryRepairPreview language={language} targetPath={qaTarget} />
              )}

              <div className="export-embedded-cta-bar">
                {qaTarget && isVideoContainer && (
                  <button
                    type="button"
                    className="tool-btn mono"
                    data-testid="export-run-qa"
                    disabled={exporting || qaBusy}
                    onClick={() => void runExportQa()}
                    title={zh ? '扫描黑帧/静帧/静音/削波与参数偏差' : 'Run FFmpeg + BS.1770-4 export QA scan'}
                  >
                    <StudioIcon name="shield" size={12} />
                    <span>
                      {qaBusy ? (zh ? 'QA 体检中…' : 'Running QA…') : zh ? '成片 QA 体检' : 'Verify Export QA'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="btn-export-start"
                  className="tool-btn export-secondary-cta"
                  onClick={handleExport}
                  disabled={exporting || qaBusy || timelineExportBlocked}
                  title={timelineExportBlocked ? timelineExportBlockedMessage : exportActionLabel}
                >
                  <StudioIcon name="rocket" size={13} />
                  <span>{exportActionLabel}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className="modal-backdrop"
      data-shortcut-surface="modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !exporting && !qaBusy) safeClose()
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={ex.exportTitle}
        data-testid="export-modal"
        className="modal-sheet export-modal"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{ex.exportTitle}</span>
            <span className="export-est-badge mono">
              {wb.exportEstSize}: {estSize}
            </span>
          </div>
          <button className="tool-btn" onClick={safeClose} disabled={exporting} title={tr.close}>
            ✕
          </button>
        </div>

        {/* Live Frame Preview + Draggable WYSIWYG Reframe Box */}
        {isVideoContainer && (
          <div className="export-preview-stage">
            <div
              ref={previewBoxRef}
              className="export-preview-frame-box"
              style={{ width: previewDims.w, height: previewDims.h }}
            >
              <canvas
                ref={previewCanvasRef}
                width={previewDims.w}
                height={previewDims.h}
                style={{ width: previewDims.w, height: previewDims.h, display: 'block' }}
              />
              {isReframed && (
                <>
                  {/* Darkened outside scrims */}
                  <div className="export-reframe-scrim" style={{ left: 0, top: 0, width: reframeBox.left, height: previewDims.h }} />
                  <div
                    className="export-reframe-scrim"
                    style={{
                      left: reframeBox.left + reframeBox.w,
                      top: 0,
                      width: Math.max(0, previewDims.w - reframeBox.left - reframeBox.w),
                      height: previewDims.h
                    }}
                  />
                  <div
                    className="export-reframe-scrim"
                    style={{ left: reframeBox.left, top: 0, width: reframeBox.w, height: reframeBox.top }}
                  />
                  <div
                    className="export-reframe-scrim"
                    style={{
                      left: reframeBox.left,
                      top: reframeBox.top + reframeBox.h,
                      width: reframeBox.w,
                      height: Math.max(0, previewDims.h - reframeBox.top - reframeBox.h)
                    }}
                  />
                  {/* Draggable Reframe Window */}
                  <div
                    className="export-reframe-box"
                    style={{
                      left: reframeBox.left,
                      top: reframeBox.top,
                      width: reframeBox.w,
                      height: reframeBox.h
                    }}
                    onMouseDown={startDragReframe}
                    title={wb.exportDragReframeHint}
                  >
                    <span className="export-reframe-tag mono">{dims.w}×{dims.h}</span>
                  </div>
                </>
              )}
            </div>
            <div className="export-preview-scrub">
              <button
                type="button"
                className={`tool-btn mono ${previewPlaying ? 'active' : ''}`}
                style={{ height: 22, padding: '0 8px', flexShrink: 0 }}
                onClick={() => setPreviewPlaying((v) => !v)}
                title={previewPlaying ? (language === 'zh-CN' ? '暂停预览' : 'Pause preview') : (language === 'zh-CN' ? '播放预览' : 'Play preview')}
              >
                {previewPlaying ? '⏸' : '▶'}
              </button>
              <span className="mono" style={{ fontSize: 10, color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                {isReframed ? wb.exportDragReframeHint : wb.exportPreviewHint}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(0.1, totalDur)}
                step={0.04}
                value={previewTime}
                onChange={(e) => {
                  setPreviewPlaying(false)
                  setPreviewTime(Number(e.target.value))
                }}
                style={{ flex: 1 }}
              />
              <span className="mono" style={{ fontSize: 10, color: 'var(--text-dim)', minWidth: 68, textAlign: 'right' }}>
                {previewTime.toFixed(1)}s / {totalDur.toFixed(1)}s
              </span>
            </div>
          </div>
        )}

        {/* Inline Filename + Remembered Export Directory + Overwrite Warning */}
        {format !== 'fcpxml' && format !== 'srt' && format !== 'vtt' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="param-row" style={{ gridTemplateColumns: '108px 1fr auto' }}>
              <span style={{ color: 'var(--text-dim)' }}>{language === 'zh-CN' ? '文件名' : 'Filename'}</span>
              <input
                type="text"
                className="inspector-input mono"
                value={exportFilename}
                onChange={(e) => setExportFilename(e.target.value)}
                placeholder="DirectCut_Export"
              />
              <span className="mono" style={{ fontSize: 11, color: 'var(--text-faint)' }}>.{format}</span>
            </div>
            <div className="param-row" style={{ gridTemplateColumns: '108px 1fr auto' }}>
              <span style={{ color: 'var(--text-dim)' }}>{language === 'zh-CN' ? '保存位置' : 'Location'}</span>
              <span
                className="mono"
                title={exportDir || (language === 'zh-CN' ? '导出时选择目录' : 'Choose folder on export')}
                style={{
                  fontSize: 11,
                  color: exportDir ? 'var(--text)' : 'var(--text-faint)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  padding: '4px 6px',
                  borderRadius: 5,
                  background: 'var(--field)',
                  border: '1px solid var(--stroke)'
                }}
              >
                {exportDir || (language === 'zh-CN' ? '导出时询问路径…' : 'Ask on export…')}
              </span>
              <button type="button" className="tool-btn" onClick={() => void handlePickExportDir()}>
                {language === 'zh-CN' ? '更改…' : 'Browse…'}
              </button>
            </div>
            {targetExists && (
              <div
                style={{
                  fontSize: 11,
                  padding: '5px 8px',
                  borderRadius: 5,
                  background: 'rgba(245, 166, 35, 0.14)',
                  border: '1px solid rgba(245, 166, 35, 0.55)',
                  color: '#f5c542'
                }}
              >
                {language === 'zh-CN'
                  ? '⚠ 目标目录中已存在同名文件，开始导出将直接覆写原文件。'
                  : '⚠ A file with this name already exists at the destination and will be overwritten.'}
              </div>
            )}
          </div>
        )}

        {/* FCPXML 1.10 Summary Card */}
        {format === 'fcpxml' && (
          <div className="export-fcpxml-card mono">
            <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--text)' }}>{wb.exportFcpxmlSummary}</div>
            <div>
              {project.width}×{project.height} · {project.fps} fps · {totalDur.toFixed(2)}s
            </div>
            <div>
              V: {project.videoTracks.length} · A: {project.audioTracks.length} · Clips: {project.clips.length} · Transitions: {transitionCount} · Markers: {project.markers?.length ?? 0}
            </div>
          </div>
        )}

        <div className="param-row" style={{ gridTemplateColumns: '108px 1fr' }}>
          <span style={{ color: 'var(--text-dim)' }}>{ex.exportFormat}</span>
          <select
            className="search-box"
            style={{ margin: 0 }}
            value={format}
            onChange={(e) => handleFormatChange(e.target.value as ExportFormatUI)}
          >
            <option value="mp4">{containerLabel(ex.exportFmtMp4)}</option>
            <option value="mov">{containerLabel(ex.exportFmtMov)}</option>
            <option value="wav">{containerLabel(ex.exportFmtWav)}</option>
            <option value="fcpxml">{containerLabel(ex.exportFmtFcpxml)}</option>
            <option value="fcp7_xml">FCP 7 XML (.xml)</option>
            <option value="edl">CMX3600 EDL (.edl)</option>
            <option value="interchange_zip">Interchange Bundle (.zip)</option>
            <option value="srt">{ex.exportFmtSrt}</option>
            <option value="vtt">{ex.exportFmtVtt}</option>
          </select>
        </div>

        {isVideoContainer && (
          <>
            <div className="param-row" style={{ gridTemplateColumns: '108px 1fr' }}>
              <span style={{ color: 'var(--text-dim)' }}>{ex.exportShape}</span>
              <select
                className="search-box"
                style={{ margin: 0 }}
                value={shape}
                onChange={(e) => setShape(e.target.value as ExportShape)}
              >
                <option value="original">{ex.exportShapeOriginal} ({project.width}×{project.height})</option>
                <option value="vertical">{ex.exportShapeVertical}</option>
                <option value="square">{ex.exportShapeSquare}</option>
                <option value="portrait">{ex.exportShapePortrait}</option>
              </select>
            </div>

            <div className="param-row" style={{ gridTemplateColumns: '108px 1fr' }}>
              <span style={{ color: 'var(--text-dim)' }}>{ex.exportResolution}</span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <select
                  className="search-box"
                  style={{ margin: 0, flex: 1 }}
                  value={heightIdx}
                  onChange={(e) => setHeightIdx(Number(e.target.value))}
                >
                  {heightPresets.map((p, i) => {
                    const d = computeDimensions(project, shape, p.h)
                    return (
                      <option key={p.label} value={i}>
                        {p.label} ({d.w}×{d.h})
                      </option>
                    )
                  })}
                </select>
                <button
                  type="button"
                  data-testid="export-preset-4k60"
                  className={`tool-btn${heightIdx === 1 && fpsOverride === 60 ? ' active' : ''}`}
                  style={{ whiteSpace: 'nowrap', height: 28, fontSize: 10.5 }}
                  onClick={() => {
                    const nextActive = !(heightIdx === 1 && fpsOverride === 60)
                    if (nextActive) {
                      setHeightIdx(1)
                      setFpsOverride(60)
                    } else {
                      setFpsOverride(undefined)
                    }
                  }}
                >
                  4K 60fps
                </button>
              </div>
            </div>

            <div className="param-row" style={{ gridTemplateColumns: '108px 1fr' }}>
              <span style={{ color: 'var(--text-dim)' }}>{ex.exportCodec}</span>
              <select
                data-testid="export-codec-select"
                className="search-box"
                style={{ margin: 0 }}
                value={codec}
                onChange={(e) => setCodec(e.target.value as ExportCodecUI)}
              >
                {format === 'mov' ? (
                  <>
                    <option value="prores422hq">{ex.exportCodecProRes422HQ}</option>
                    <option value="prores4444">{ex.exportCodecProRes4444}</option>
                    <option value="hevc10">{ex.exportCodecHevc10}</option>
                  </>
                ) : (
                  <>
                    <option value="h264">{ex.exportCodecH264}</option>
                    <option value="hevc">{ex.exportCodecHevc}</option>
                    <option value="hevc10">{ex.exportCodecHevc10}</option>
                    <option value="av1">AV1 (8-bit)</option>
                    <option value="av1_10bit">AV1 (10-bit HDR)</option>
                  </>
                )}
              </select>
            </div>

            <div className="param-row" style={{ gridTemplateColumns: '108px 1fr' }}>
              <span style={{ color: 'var(--text-dim)' }}>{wb.exportQuality}</span>
              <select
                className="search-box"
                style={{ margin: 0 }}
                value={quality}
                onChange={(e) => setQuality(e.target.value as ExportQualityUI)}
              >
                <option value="high">{wb.exportQualityHigh}</option>
                <option value="web">{wb.exportQualityWeb}</option>
              </select>
            </div>

            {supportsHdrColorSpace && (
              <div className="param-row" style={{ gridTemplateColumns: '108px 1fr' }}>
                <span style={{ color: 'var(--text-dim)' }}>{ex.exportColorSpace}</span>
                <select
                  className="search-box"
                  style={{ margin: 0 }}
                  value={colorSpace}
                  onChange={(e) => setColorSpace(e.target.value as ExportColorSpaceUI)}
                >
                  <option value="sdr">{ex.exportCsSdr}</option>
                  <option value="hlg">{ex.exportCsHlg}</option>
                  <option value="pq">{ex.exportCsPq}</option>
                </select>
              </div>
            )}

            {isReframed && (
              <>
                <div className="param-row" style={{ gridTemplateColumns: '108px 1fr 44px' }}>
                  <span style={{ color: 'var(--text-dim)' }}>{ex.exportReframeX}</span>
                  <input type="range" min={0} max={1} step={0.01} value={reframeX} onChange={(e) => setReframeX(Number(e.target.value))} />
                  <span className="param-val mono">{Math.round(reframeX * 100)}%</span>
                </div>
                <div className="param-row" style={{ gridTemplateColumns: '108px 1fr 44px' }}>
                  <span style={{ color: 'var(--text-dim)' }}>{ex.exportReframeY}</span>
                  <input type="range" min={0} max={1} step={0.01} value={reframeY} onChange={(e) => setReframeY(Number(e.target.value))} />
                  <span className="param-val mono">{Math.round(reframeY * 100)}%</span>
                </div>
              </>
            )}

            <div className="param-row" style={{ gridTemplateColumns: '108px 1fr' }}>
              <span style={{ color: 'var(--text-dim)' }}>{language === 'zh-CN' ? '字幕引擎' : 'Subtitle Engine'}</span>
              <select
                className="search-box"
                style={{ margin: 0 }}
                value={subtitleEngine}
                onChange={(e) => setSubtitleEngine(e.target.value as 'native' | 'ffmpeg_ass')}
              >
                <option value="native">{language === 'zh-CN' ? '原生 GPU Canvas 字幕' : 'Native GPU Canvas'}</option>
                <option value="ffmpeg_ass">{language === 'zh-CN' ? 'FFmpeg libass 映画烧录' : 'FFmpeg libass Burn-in'}</option>
              </select>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-dim)', cursor: 'pointer', fontSize: 12 }}>
                <input type="checkbox" checked={upscaleFsr1} onChange={(e) => setUpscaleFsr1(e.target.checked)} />
                <span>{ex.exportFsr1}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-dim)', cursor: 'pointer', fontSize: 12 }}>
                <input type="checkbox" checked={ffmpegLimiter} onChange={(e) => setFfmpegLimiter(e.target.checked)} />
                <span>{language === 'zh-CN' ? 'FFmpeg 真峰值限幅 (alimiter)' : 'FFmpeg True-Peak Limiter'}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-dim)', cursor: 'pointer', fontSize: 12 }}>
                <input type="checkbox" checked={noAudio} onChange={(e) => setNoAudio(e.target.checked)} />
                <span>{wb.exportNoAudio}</span>
              </label>
            </div>
          </>
        )}

        {format !== 'fcpxml' && format !== 'srt' && format !== 'vtt' && !noAudio && (
          <div className="param-row" style={{ gridTemplateColumns: '108px 1fr' }}>
            <span style={{ color: 'var(--text-dim)' }}>{ex.exportLoudness}</span>
            <select
              className="search-box"
              style={{ margin: 0 }}
              value={loudnessIdx}
              onChange={(e) => setLoudnessIdx(Number(e.target.value))}
            >
              {loudnessPresets.map((p, i) => (
                <option key={p.label} value={i}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {format !== 'fcpxml' && format !== 'srt' && format !== 'vtt' && hasRange && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-dim)', cursor: 'pointer', fontSize: 12 }}>
            <input type="checkbox" checked={rangeOnly} onChange={(e) => setRangeOnly(e.target.checked)} />
            <span>{ex.exportRangeOnly}</span>
          </label>
        )}

        {statusMsg && (
          <div
            className="mono"
            style={{
              fontSize: 11,
              padding: '8px 10px',
              borderRadius: 6,
              background: 'var(--field)',
              border: '1px solid var(--stroke)',
              color: 'var(--text-dim)',
              wordBreak: 'break-all'
            }}
          >
            {statusMsg}
          </div>
        )}

        <DeliverySummaryCard
          language={language}
          projectName={projectName}
          clipCount={project.clips.length}
          durationSec={effectiveDuration}
          formatLabel={format.toUpperCase()}
          specLabel={isVideoContainer ? `${dims.w}×${dims.h} · ${exportFps}fps · ${codec.toUpperCase()}` : `${exportFps}fps`}
          outputPath={fullOutputPath}
          estimatedSize={estSize}
          targetExists={targetExists}
          blocked={timelineExportBlocked}
          hasRange={false}
          rangeOnly={rangeOnly}
        />
        <DeliveryQaCard
          language={language}
          report={qaReport}
          targetPath={qaTarget}
          configSignature={qaConfigSignature}
          rangeOffsetSec={hasRange && rangeOnly ? (project.inPoint ?? 0) : 0}
          onSeekTo={onSeekTo}
        />
        {qaTarget && isVideoContainer && !editOnlyMode && (
          <DeliveryRepairPreview language={language} targetPath={qaTarget} />
        )}
        <DeliveryHistoryCard language={language} jobs={exportJobs} />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <div>
            {qaTarget && isVideoContainer && (
              <button
                type="button"
                className="tool-btn mono"
                data-testid="export-run-qa"
                disabled={exporting || qaBusy}
                onClick={() => void runExportQa()}
                title={language === 'zh-CN' ? '扫描黑帧/静帧/静音/削波与参数偏差' : 'Run FFmpeg + BS.1770-4 export QA scan'}
              >
                {qaBusy
                  ? language === 'zh-CN'
                    ? 'QA 体检中…'
                    : 'Running QA…'
                  : language === 'zh-CN'
                    ? '✓ 成片 QA 体检'
                    : '✓ Verify Export QA'}
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="pill-btn" onClick={safeClose} disabled={exporting || qaBusy}>
              {tr.close}
            </button>
            <button
              className="pill-btn prominent"
              onClick={handleExport}
              disabled={exporting || qaBusy || timelineExportBlocked}
              title={timelineExportBlocked ? timelineExportBlockedMessage : exportActionLabel}
            >
              {exportActionLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
