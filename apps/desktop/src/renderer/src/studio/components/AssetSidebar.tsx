// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'
import type { AssetKind, StudioAsset } from '../studioTypes'
import { useStudioI18n, type UILanguage } from '../../i18nStudio'
import { AssetBrowser, type UpscaleTarget } from './AssetBrowser'

export interface AssetSidebarProps {
  assets: StudioAsset[]
  selectedAssetId: string
  hasSelectedShot: boolean
  busy: boolean
  lang?: UILanguage
  onSelectAsset: (id: string) => void
  onImportAsset: (kind: AssetKind) => void
  onOpenGenModal: () => void
  onBakeRefMod: (asset: StudioAsset) => void
  onBindShot: (asset: StudioAsset, role: 'first_frame' | 'last_frame' | 'ref' | 'motion') => void
  onBindViggle?: (asset: StudioAsset, mode: 'viggle_swap' | 'viggle_edit') => Promise<void> | void
  onOpenUpscaleDrawer?: (target: UpscaleTarget) => void
  onInspectKitty?: (asset: StudioAsset) => Promise<void> | void
  onOpenFolder?: (filePath: string) => void
  onDeleteAsset: (assetId: string) => void
}

export const AssetSidebar: React.FC<AssetSidebarProps> = ({
  assets,
  selectedAssetId,
  hasSelectedShot,
  busy,
  lang,
  onSelectAsset,
  onImportAsset,
  onOpenGenModal,
  onBakeRefMod,
  onBindShot,
  onBindViggle,
  onOpenUpscaleDrawer,
  onInspectKitty,
  onOpenFolder,
  onDeleteAsset
}) => {
  const { lang: activeLang } = useStudioI18n(lang)

  return (
    <AssetBrowser
      variant="compact"
      lang={activeLang}
      assets={assets}
      selectedAssetId={selectedAssetId}
      hasSelectedShot={hasSelectedShot}
      busy={busy}
      regionTestId="region-assets"
      searchTestId="asset-search"
      tabTestIdPrefix="asset-tab"
      onSelectAsset={onSelectAsset}
      onImportAsset={onImportAsset}
      onOpenGenModal={onOpenGenModal}
      onBakeRefMod={onBakeRefMod}
      onBindShot={onBindShot}
      onBindViggle={onBindViggle}
      onOpenUpscaleDrawer={onOpenUpscaleDrawer}
      onInspectKitty={onInspectKitty}
      onOpenFolder={onOpenFolder}
      onDeleteAsset={onDeleteAsset}
    />
  )
}
