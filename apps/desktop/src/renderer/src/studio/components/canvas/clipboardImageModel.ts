// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import type { StudioCanvasNode } from '../../studioTypes'
import { resolveMediaCardLayout } from './canvasPortsAndLayout.ts'

export type ClipboardImageExtension = 'png' | 'jpg' | 'webp'

export interface ClipboardImageAsset {
  assetId: string
  filePath: string
  label: string
  naturalWidth?: number
  naturalHeight?: number
}

export function clipboardImageExtension(mimeType: string, fileName = ''): ClipboardImageExtension | null {
  const mime = mimeType.trim().toLowerCase()
  if (mime === 'image/png') return 'png'
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'jpg'
  if (mime === 'image/webp') return 'webp'
  if (/\.png$/i.test(fileName)) return 'png'
  if (/\.jpe?g$/i.test(fileName)) return 'jpg'
  if (/\.webp$/i.test(fileName)) return 'webp'
  return null
}

export function normalizeClipboardImagePath(filePath: string): string {
  const source = filePath.trim()
  const unc = /^(?:\\\\|\/\/)/.test(source)
  let normalized = source.replace(/\\/g, '/').replace(/\/+/g, '/')
  if (unc) normalized = `/${normalized}`
  return /^[a-z]:\//i.test(normalized) || normalized.startsWith('//') ? normalized.toLocaleLowerCase() : normalized
}

export async function sha256ClipboardDataUrl(dataUrl: string): Promise<string> {
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i)
  if (!match) throw new Error('Invalid clipboard image data URL')
  const binary = atob(match[2].replace(/\s+/g, ''))
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function clipboardImageFileName(hash: string, extension: ClipboardImageExtension): string {
  const normalized = hash.trim().toLowerCase()
  if (!/^[a-f0-9]{64}$/.test(normalized)) throw new Error('Invalid clipboard image hash')
  return `clipboard_${normalized}.${extension}`
}

export function buildClipboardImageNodes(
  images: readonly ClipboardImageAsset[],
  origin: { x: number; y: number },
  operationId: string
): StudioCanvasNode[] {
  let x = Math.max(24, Math.round(origin.x))
  const y = Math.max(24, Math.round(origin.y))
  return images.map((image, index) => {
    const layout = resolveMediaCardLayout('scene', undefined, image.naturalWidth, image.naturalHeight)
    const node: StudioCanvasNode = {
      id: `node_scene_clipboard_${operationId}_${index}`,
      kind: 'scene',
      refId: image.assetId,
      label: image.label,
      x,
      y,
      width: layout.width,
      height: layout.cardMinHeight,
      data: {
        filePath: image.filePath,
        ...(image.naturalWidth ? { width: image.naturalWidth } : {}),
        ...(image.naturalHeight ? { height: image.naturalHeight } : {})
      }
    }
    x += layout.width + 32
    return node
  })
}
