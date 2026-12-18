// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import type { AssetKind, StudioAsset } from '@shared/studioTypes'
import { AssetBrowser, type UpscaleTarget } from './AssetBrowser'

export interface AssetsHubViewProps {
  assets: StudioAsset[]
  selectedAssetId: string
  hasSelectedShot: boolean
  selectedShotLabel?: string
  busy: boolean
  onSelectAsset: (assetId: string) => void
  onImportAsset: (kind: AssetKind) => Promise<void>
  onGotoImageStudio: () => void
  onGotoDirector3D?: () => void
  onInspectKitty: (asset: StudioAsset) => Promise<void>
  onBakeRefMod: (asset: StudioAsset) => Promise<void>
  onBindShot: (asset: StudioAsset, role: 'first_frame' | 'last_frame' | 'ref' | 'motion') => Promise<void>
  onBindViggle?: (asset: StudioAsset, mode: 'viggle_swap' | 'viggle_edit') => Promise<void>
  onOpenUpscaleDrawer?: (target: UpscaleTarget) => void
  onOpenFolder: (filePath: string) => void
  onDeleteAsset: (assetId: string) => Promise<void>
}

export const AssetsHubView: React.FC<AssetsHubViewProps> = ({
  assets,
  selectedAssetId,
  hasSelectedShot,
  selectedShotLabel,
  busy,
  onSelectAsset,
  onImportAsset,
  onGotoImageStudio,
  onGotoDirector3D,
  onInspectKitty,
  onBakeRefMod,
  onBindShot,
  onBindViggle,
  onOpenUpscaleDrawer,
  onOpenFolder,
  onDeleteAsset
}) => {
  return (
    <AssetBrowser
      variant="full"
      assets={assets}
      selectedAssetId={selectedAssetId}
      hasSelectedShot={hasSelectedShot}
      selectedShotLabel={selectedShotLabel}
      busy={busy}
      regionTestId="view-assets-hub"
      searchTestId="assets-hub-search"
      onSelectAsset={onSelectAsset}
      onImportAsset={onImportAsset}
      onGotoImageStudio={onGotoImageStudio}
      onGotoDirector3D={onGotoDirector3D}
      onInspectKitty={onInspectKitty}
      onBakeRefMod={onBakeRefMod}
      onBindShot={onBindShot}
      onBindViggle={onBindViggle}
      onOpenUpscaleDrawer={onOpenUpscaleDrawer}
      onOpenFolder={onOpenFolder}
      onDeleteAsset={onDeleteAsset}
    />
  )
}
