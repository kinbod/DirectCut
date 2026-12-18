// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { Suspense } from 'react'
import { InspectorPane } from '../components/InspectorPane'
import { PreviewStagePane } from '../components/PreviewStagePane'
import { ResourceDockPane, type ResourceDockPaneProps } from '../components/ResourceDockPane'
import { TimelineCanvas } from '../components/TimelineCanvas'
import { RowScaleBar, ZoomScrollBar } from '../components/TimelineScrollBars'
import { TimelineTabsBar, TimelineToolbar, TrackHeaders } from '../components/TimelineToolbarAndHeaders'
import { VoiceoverBar } from '../components/VoiceoverBar'
import '../components/editUx.css'
import { StageToolbar } from '../shell/StageToolbar'
import type { MulticamModal as MulticamModalType } from '../components/MulticamModal'
import type { TranscriptEditorPanel as TranscriptEditorPanelType } from '../components/TranscriptEditorPanel'
import type { VisualGalleryModal as VisualGalleryModalType } from '../components/VisualGalleryModal'
import type { ShellSubModeId } from '../shell/stages'
import type { TimelineCanvasHandle } from '../types/magicAnim'

const MulticamModal = React.lazy(() =>
  import('../components/MulticamModal').then((m) => ({ default: m.MulticamModal }))
)
const TranscriptEditorPanel = React.lazy(() =>
  import('../components/TranscriptEditorPanel').then((m) => ({ default: m.TranscriptEditorPanel }))
)
const VisualGalleryModal = React.lazy(() =>
  import('../components/VisualGalleryModal').then((m) => ({ default: m.VisualGalleryModal }))
)

export interface EditStageProps {
  visible: boolean
  activeSubMode: ShellSubModeId
  magicEditingLock: boolean
  libWidth: number
  timelineHeight: number
  clampLibWidth: (w: number, vw: number) => number
  clampTimelineHeight: (h: number, vh: number) => number
  onLibWidthChange: (w: number) => void
  onTimelineHeightChange: (h: number) => void
  timelineRef: React.RefObject<TimelineCanvasHandle | null>
  timelineBodyRef: React.RefObject<HTMLDivElement | null>
  timelineAutoScrolledRef: React.MutableRefObject<boolean>
  voiceoverOpen: boolean
  resourceDockProps: ResourceDockPaneProps
  previewStageProps: React.ComponentProps<typeof PreviewStagePane>
  inspectorProps: React.ComponentProps<typeof InspectorPane>
  timelineTabsProps: React.ComponentProps<typeof TimelineTabsBar>
  timelineToolbarProps: React.ComponentProps<typeof TimelineToolbar>
  voiceoverProps: React.ComponentProps<typeof VoiceoverBar>
  trackHeadersProps: React.ComponentProps<typeof TrackHeaders>
  timelineCanvasProps: Omit<React.ComponentProps<typeof TimelineCanvas>, 'ref'>
  rowScaleProps: React.ComponentProps<typeof RowScaleBar>
  zoomScrollProps: React.ComponentProps<typeof ZoomScrollBar>
  multicamProps: Omit<React.ComponentProps<typeof MulticamModalType>, 'open' | 'embedded'>
  transcriptProps: Omit<React.ComponentProps<typeof TranscriptEditorPanelType>, 'open'>
  galleryProps: Omit<React.ComponentProps<typeof VisualGalleryModalType>, 'open' | 'embedded'>
}

export const EditStage: React.FC<EditStageProps> = ({
  visible,
  activeSubMode,
  magicEditingLock,
  libWidth,
  timelineHeight,
  clampLibWidth,
  clampTimelineHeight,
  onLibWidthChange,
  onTimelineHeightChange,
  timelineRef,
  timelineBodyRef,
  timelineAutoScrolledRef,
  voiceoverOpen,
  resourceDockProps,
  previewStageProps,
  inspectorProps,
  timelineTabsProps,
  timelineToolbarProps,
  voiceoverProps,
  trackHeadersProps,
  timelineCanvasProps,
  rowScaleProps,
  zoomScrollProps,
  multicamProps,
  transcriptProps,
  galleryProps
}) => {
  const isTimelineView = activeSubMode === 'mode-edit-timeline'
  const isMulticamView = visible && activeSubMode === 'mode-edit-multicam'
  const isScriptView = visible && activeSubMode === 'mode-edit-script'
  const isGalleryView = visible && activeSubMode === 'mode-edit-gallery'

  const activeSeq =
    timelineTabsProps.timelines.find((s) => s.id === timelineTabsProps.activeTimelineId) ??
    timelineTabsProps.timelines[0]
  const seqName = activeSeq?.name || 'Timeline'
  const seqW = previewStageProps.projectWidth || activeSeq?.width || 1920
  const seqH = previewStageProps.projectHeight || activeSeq?.height || 1080
  const seqFps = previewStageProps.projectFps || activeSeq?.fps || 30
  const seqFpsLabel = Number.isInteger(seqFps) ? String(seqFps) : seqFps.toFixed(2)

  return (
    <div
      className={`dc-edit-host${!visible ? ' is-hidden' : ''}`}
      data-testid="stage-view-edit"
    >
      <StageToolbar
        testId="edit-stage-toolbar"
        left={
          <div className="dc-edit-seq-meta mono" data-testid="edit-seq-meta" title={seqName}>
            <span className="dc-edit-seq-name">{seqName}</span>
            <span className="dc-edit-seq-dot" aria-hidden="true">·</span>
            <span>{`${seqW}×${seqH}`}</span>
            <span className="dc-edit-seq-dot" aria-hidden="true">·</span>
            <span>{`${seqFpsLabel} fps`}</span>
            <span className="dc-edit-seq-dot" aria-hidden="true">·</span>
            <span>{previewStageProps.totalDurationFormatted}</span>
          </div>
        }
      />
      {/* Core 4-pane NLE workspace stays mounted while in Edit stage to preserve WebGL2 context */}
      <div className={`dc-edit-timeline-workbench${!isTimelineView ? ' is-hidden' : ''}`}>
        <div className={`workspace-top${magicEditingLock ? ' magic-editing-lock' : ''}`}>
          <ResourceDockPane {...resourceDockProps} />

          <div
            className="splitter-v"
            onMouseDown={(e) => {
              const startX = e.clientX
              const startW = libWidth
              const onMove = (ev: MouseEvent): void =>
                onLibWidthChange(clampLibWidth(startW + (ev.clientX - startX), window.innerWidth))
              const onUp = (): void => {
                window.removeEventListener('mousemove', onMove)
                window.removeEventListener('mouseup', onUp)
              }
              window.addEventListener('mousemove', onMove)
              window.addEventListener('mouseup', onUp)
            }}
          />

          <PreviewStagePane {...previewStageProps} />

          <InspectorPane {...inspectorProps} />
        </div>

        <div
          className={`splitter-h${magicEditingLock ? ' magic-editing-lock' : ''}`}
          onMouseDown={(e) => {
            const startY = e.clientY
            const startH = timelineHeight
            const onMove = (ev: MouseEvent): void => {
              onTimelineHeightChange(clampTimelineHeight(startH - (ev.clientY - startY), window.innerHeight))
            }
            const onUp = (): void => {
              window.removeEventListener('mousemove', onMove)
              window.removeEventListener('mouseup', onUp)
            }
            window.addEventListener('mousemove', onMove)
            window.addEventListener('mouseup', onUp)
          }}
        />

        <section
          className={`timeline-pane${magicEditingLock ? ' magic-editing-lock' : ''}`}
          data-swarm-zone="timeline"
          data-shortcut-surface="timeline"
          style={{ height: timelineHeight }}
        >
          <TimelineTabsBar {...timelineTabsProps} />

          <TimelineToolbar {...timelineToolbarProps} />

          {voiceoverOpen && <VoiceoverBar {...voiceoverProps} />}

          <div
            ref={timelineBodyRef}
            className="timeline-body"
            onWheel={() => {
              timelineAutoScrolledRef.current = true
            }}
          >
            <TrackHeaders {...trackHeadersProps} />

            <TimelineCanvas ref={timelineRef} {...timelineCanvasProps} />

            <RowScaleBar {...rowScaleProps} />
          </div>

          <ZoomScrollBar {...zoomScrollProps} />
        </section>
      </div>

      {/* Embedded Edit Sub-Views (Zero black-backdrop modal chrome) */}
      {isMulticamView && (
        <div className="dc-edit-subview-host" data-testid="edit-subview-multicam">
          <Suspense fallback={null}>
            <MulticamModal {...multicamProps} open embedded />
          </Suspense>
        </div>
      )}

      {isScriptView && (
        <div className="dc-edit-subview-host dc-edit-subview-transcript" data-testid="edit-subview-script">
          <Suspense fallback={null}>
            <TranscriptEditorPanel {...transcriptProps} open />
          </Suspense>
        </div>
      )}

      {isGalleryView && (
        <div className="dc-edit-subview-host" data-testid="edit-subview-gallery">
          <Suspense fallback={null}>
            <VisualGalleryModal {...galleryProps} open embedded />
          </Suspense>
        </div>
      )}
    </div>
  )
}
