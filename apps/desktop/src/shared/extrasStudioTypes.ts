// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * Shared types for DirectCut Extras Casting Studio (mode-extras / #147 manage_extras_studio).
 * Zero Node/DOM dependencies so both main process, MCP bridge, renderer, and tests share one SSOT.
 */

export type ExtrasLayoutMode = 'grid_2x6' | 'acting_1x6_1x6' | 'single_replace'

export type ExtrasCategoryId = 'drama' | 'commercial' | 'lifelike'

export type ExtrasDispatchMode = 'v3_ref2va' | 'v4_firstframe_i2va'

export type ExtrasImageModel = 'h3_image' | 'ideogram_4_6'

export type ExtrasResolutionPreset = '16mp' | '4k' | '2k'

export type ExtrasCellId =
  | 'R1C1'
  | 'R1C2'
  | 'R1C3'
  | 'R1C4'
  | 'R1C5'
  | 'R1C6'
  | 'R2C1'
  | 'R2C2'
  | 'R2C3'
  | 'R2C4'
  | 'R2C5'
  | 'R2C6'

export interface ExtrasCellSlot {
  cellId: ExtrasCellId
  row: 1 | 2
  col: 1 | 2 | 3 | 4 | 5 | 6
  roleZh: string
  roleEn: string
  ageGender: string
  facialTrait: string
  wardrobe: string
  expression?: string
}

export interface ExtrasGenrePreset {
  id: string
  category: ExtrasCategoryId
  nameZh: string
  nameEn: string
  taglineZh: string
  taglineEn: string
  recommendedLayout: 'grid_2x6' | 'acting_1x6_1x6'
  recommendedDispatch: ExtrasDispatchMode
  recommendedModel: ExtrasImageModel
  sceneAnchor: string
  lightingSpec: string
  costumePalette: string
  pitfallsZh: string[]
  pitfallsEn: string[]
  roster: ExtrasCellSlot[]
}

export interface ExtrasCompileOptions {
  presetId: string
  layoutMode: ExtrasLayoutMode
  model?: ExtrasImageModel
  resolution?: ExtrasResolutionPreset
  lifelikeSkin?: boolean
  hasStyleReference?: boolean
  sunlitDefault?: boolean
  targetCellId?: ExtrasCellId
  replaceDescription?: string
  targetCellFraming?: 'full_body' | 'upper_body' | 'closeup'
  customRoster?: ExtrasCellSlot[]
  extraNotes?: string
}

export interface ExtrasCompileResult {
  presetId: string
  layoutMode: ExtrasLayoutMode
  model: ExtrasImageModel
  resolution: ExtrasResolutionPreset
  width: number
  height: number
  cellWidth: number
  cellHeight: number
  prompt: string
  sanitizedTerms: string[]
  warnings: string[]
  m4GuardActive: boolean
  recommendedDispatch: ExtrasDispatchMode
}

export interface ExtrasCellRect {
  cellId: ExtrasCellId
  row: 1 | 2
  col: 1 | 2 | 3 | 4 | 5 | 6
  x: number
  y: number
  width: number
  height: number
  insetPxX: number
  insetPxY: number
}

export interface ExtrasVideoGuardResult {
  allowed: boolean
  code?: 'M4_VERTICAL_ACTING_PAIR_BLOCKED' | 'MAX_REF_SLOTS_EXCEEDED' | 'NO_CELLS_SELECTED'
  messageZh: string
  messageEn: string
  maxSlots: number
}

export interface ExtrasCroppedCellResult {
  cellId: ExtrasCellId
  roleLabel: string
  filePath: string
  width: number
  height: number
  assetId?: string
  ref2vaFilePath?: string
  ref2vaWidth?: number
  ref2vaHeight?: number
  ref2vaAssetId?: string
}

export interface ExtrasPatchResult {
  ok: boolean
  cellId: ExtrasCellId
  outputPath: string
  width: number
  height: number
  featherPx: number
  untouchedCellsLossless: boolean
  assetId?: string
  error?: string
}

export interface ExtrasBuiltInSample {
  id: string
  presetId: string
  layoutMode: 'grid_2x6' | 'acting_1x6_1x6'
  nameZh: string
  nameEn: string
  descZh: string
  descEn: string
  width: number
  height: number
  filePath: string
  patchCandidatePath?: string
}
