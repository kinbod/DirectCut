// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  buildMediaUrl,
  isVideoPath,
  type InteractiveStoryState,
  type StoryChoice,
  type StoryInteractionStyle,
  type StoryNode,
  type StoryVariableDef,
  type StudioAsset,
  type StudioShot
} from '../studioTypes'
import { tStudio, useStudioI18n, type StudioTranslationKey, type UILanguage } from '../../i18nStudio'
import { StudioIcon, type StudioIconName } from '../../components/Icons'
import { PromptTextarea } from '../../components/PromptInput'
import { StageToolbar } from '../../shell/StageToolbar'
import '../styles/studio-interactive.css'

export interface InteractiveStoryViewProps {
  initialStory?: InteractiveStoryState | null
  assets: StudioAsset[]
  shots: StudioShot[]
  busy: boolean
  onRefreshState: () => Promise<void>
  onOpenShotInVideo?: (shotId: string) => void
  onNotify: (msg: string, err?: boolean) => void
  topBanner?: React.ReactNode
  lang?: UILanguage
}

const INTERACTION_STYLES: Array<{
  id: StoryInteractionStyle
  labelKey: StudioTranslationKey
  icon: StudioIconName
}> = [
  { id: 'drama_buttons', labelKey: 'storyStyleDramaButtons', icon: 'message' },
  { id: 'character_walk', labelKey: 'storyStyleCharWalk', icon: 'motion' },
  { id: 'prop_drag', labelKey: 'storyStylePropDrag', icon: 'puzzle' },
  { id: 'scene_hotspots', labelKey: 'storyStyleSceneHotspots', icon: 'mapPin' }
]

const STORY_PRESETS: Array<{ id: string; labelKey: StudioTranslationKey }> = [
  { id: 'urban_suspense', labelKey: 'storyPresetUrbanSuspense' },
  { id: 'palace_intrigue', labelKey: 'storyPresetPalaceIntrigue' },
  { id: 'cyber_escape', labelKey: 'storyPresetCyberEscape' }
]

function createFallbackStory(lang?: UILanguage): InteractiveStoryState {
  return {
    presetId: 'urban_suspense',
    title: tStudio(lang, 'storyFallbackTitle'),
    genre: tStudio(lang, 'storyFallbackGenre'),
    startNodeId: 'n1',
    variables: [
      { key: 'trust', label: tStudio(lang, 'storyFallbackVarTrust'), type: 'number', initialValue: 1, min: 0, max: 10 },
      { key: 'has_key', label: tStudio(lang, 'storyFallbackVarHasKey'), type: 'boolean', initialValue: false }
    ],
    nodes: [
      {
        id: 'n1',
        code: 'N01',
        title: tStudio(lang, 'storyFallbackN1Title'),
        speaker: tStudio(lang, 'storyFallbackN1Speaker'),
        dialogue: tStudio(lang, 'storyFallbackN1Dialogue'),
        prompt: 'Rooftop dusk confrontation, two figures beside concrete parapet, natural overcast city light.',
        interactionStyle: 'drama_buttons',
        choices: [
          { id: 'c1', label: tStudio(lang, 'storyFallbackN1Choice1'), targetNodeId: 'n2', effectExpr: 'trust += 1' },
          { id: 'c2', label: tStudio(lang, 'storyFallbackN1Choice2'), targetNodeId: 'n3', effectExpr: 'trust -= 1, has_key = true' }
        ]
      },
      {
        id: 'n2',
        code: 'N02',
        title: tStudio(lang, 'storyFallbackN2Title'),
        speaker: tStudio(lang, 'storyFallbackN2Speaker'),
        dialogue: tStudio(lang, 'storyFallbackN2Dialogue'),
        prompt: 'Close-up hand passing silver encrypted USB drive under warm doorway light.',
        interactionStyle: 'scene_hotspots',
        choices: [
          {
            id: 'c3',
            label: tStudio(lang, 'storyFallbackN2Choice1'),
            targetNodeId: 'n4',
            conditionExpr: 'trust >= 1',
            effectExpr: 'has_key = true',
            hotspotX: 52,
            hotspotY: 58
          }
        ]
      },
      {
        id: 'n3',
        code: 'N03',
        title: tStudio(lang, 'storyFallbackN3Title'),
        speaker: tStudio(lang, 'storyFallbackN3Speaker'),
        dialogue: tStudio(lang, 'storyFallbackN3Dialogue'),
        prompt: 'Sudden stairwell flashlight beam sweeping across rooftop door.',
        interactionStyle: 'character_walk',
        choices: [
          { id: 'c4', label: tStudio(lang, 'storyFallbackN3Choice1'), targetNodeId: 'n4', conditionExpr: 'has_key == true' }
        ]
      },
      {
        id: 'n4',
        code: 'N04',
        title: tStudio(lang, 'storyFallbackN4Title'),
        speaker: tStudio(lang, 'storyFallbackN4Speaker'),
        dialogue: tStudio(lang, 'storyFallbackN4Dialogue'),
        prompt: 'Bright morning sunrise over city skyline, relieved protagonist holding encrypted drive.',
        interactionStyle: 'drama_buttons',
        isEnding: true,
        endingTag: tStudio(lang, 'storyFallbackN4EndingTag'),
        choices: []
      }
    ]
  }
}

interface ValidationReport {
  ok: boolean
  reachableCount: number
  totalNodes: number
  unreachableNodeIds: string[]
  brokenEdges: Array<{ fromNodeId: string; choiceLabel: string; targetNodeId: string }>
  deadEnds: string[]
  cycleDetected: boolean
  warnings: string[]
}

function evaluateCondition(expr: string | undefined, vars: Record<string, number | boolean | string>): boolean {
  const raw = (expr || '').trim()
  if (!raw) return true
  const parts = raw.split(/&&|,/).map((s) => s.trim()).filter(Boolean)
  for (const part of parts) {
    const m = part.match(/^([a-zA-Z0-9_]+)\s*(>=|<=|==|!=|>|<)\s*(.+)$/)
    if (!m) {
      if (part.startsWith('!')) {
        const k = part.slice(1).trim()
        if (Boolean(vars[k])) return false
      } else if (part in vars && !Boolean(vars[part])) {
        return false
      }
      continue
    }
    const [, key, op, rhsRaw] = m
    const lhs = vars[key]
    const rhsTrim = rhsRaw.trim().replace(/^['"]|['"]$/g, '')
    const rhsNum = Number(rhsTrim)
    const rhs: number | boolean | string =
      rhsTrim === 'true' ? true : rhsTrim === 'false' ? false : !Number.isNaN(rhsNum) && rhsTrim !== '' ? rhsNum : rhsTrim
    if (op === '==') {
      if (lhs !== rhs && String(lhs) !== String(rhs)) return false
    } else if (op === '!=') {
      if (lhs === rhs || String(lhs) === String(rhs)) return false
    } else if (op === '>=') {
      if (Number(lhs ?? 0) < Number(rhs)) return false
    } else if (op === '<=') {
      if (Number(lhs ?? 0) > Number(rhs)) return false
    } else if (op === '>') {
      if (Number(lhs ?? 0) <= Number(rhs)) return false
    } else if (op === '<') {
      if (Number(lhs ?? 0) >= Number(rhs)) return false
    }
  }
  return true
}

function applyEffects(
  expr: string | undefined,
  vars: Record<string, number | boolean | string>,
  defs: StoryVariableDef[]
): Record<string, number | boolean | string> {
  const raw = (expr || '').trim()
  if (!raw) return vars
  const next = { ...vars }
  const defMap = new Map(defs.map((d) => [d.key, d]))
  for (const stmt of raw.split(/[;,]/).map((s) => s.trim()).filter(Boolean)) {
    const m = stmt.match(/^([a-zA-Z0-9_]+)\s*(\+=|-=|=)\s*(.+)$/)
    if (!m) continue
    const [, key, op, valRaw] = m
    const valTrim = valRaw.trim().replace(/^['"]|['"]$/g, '')
    const def = defMap.get(key)
    let nextVal: number | boolean | string
    if (op === '+=' || op === '-=') {
      const delta = Number(valTrim) || 0
      const cur = Number(next[key] ?? 0)
      nextVal = op === '+=' ? cur + delta : cur - delta
    } else {
      if (valTrim === 'true') nextVal = true
      else if (valTrim === 'false') nextVal = false
      else if (!Number.isNaN(Number(valTrim)) && valTrim !== '') nextVal = Number(valTrim)
      else nextVal = valTrim
    }
    if (typeof nextVal === 'number' && def) {
      if (typeof def.min === 'number') nextVal = Math.max(def.min, nextVal)
      if (typeof def.max === 'number') nextVal = Math.min(def.max, nextVal)
    }
    next[key] = nextVal
  }
  return next
}

function runLocalBfsValidation(story: InteractiveStoryState, lang?: UILanguage): ValidationReport {
  const nodeMap = new Map(story.nodes.map((n) => [n.id, n]))
  const visited = new Set<string>()
  const queue: string[] = []
  const brokenEdges: ValidationReport['brokenEdges'] = []
  const deadEnds: string[] = []

  if (story.startNodeId && nodeMap.has(story.startNodeId)) {
    visited.add(story.startNodeId)
    queue.push(story.startNodeId)
  }

  while (queue.length > 0) {
    const curId = queue.shift()!
    const node = nodeMap.get(curId)
    if (!node) continue
    if (!node.isEnding && node.choices.length === 0) {
      deadEnds.push(node.id)
    }
    for (const ch of node.choices) {
      if (!ch.targetNodeId || !nodeMap.has(ch.targetNodeId)) {
        brokenEdges.push({
          fromNodeId: node.id,
          choiceLabel: ch.label || ch.id,
          targetNodeId: ch.targetNodeId || tStudio(lang, 'storyValEmptyTarget')
        })
      } else if (!visited.has(ch.targetNodeId)) {
        visited.add(ch.targetNodeId)
        queue.push(ch.targetNodeId)
      }
    }
  }

  // Simple DFS cycle check
  let cycleDetected = false
  const state = new Map<string, number>()
  const dfs = (id: string) => {
    state.set(id, 1)
    const n = nodeMap.get(id)
    if (n) {
      for (const c of n.choices) {
        if (!c.targetNodeId || !nodeMap.has(c.targetNodeId)) continue
        const st = state.get(c.targetNodeId) || 0
        if (st === 1) cycleDetected = true
        else if (st === 0) dfs(c.targetNodeId)
      }
    }
    state.set(id, 2)
  }
  if (story.startNodeId && nodeMap.has(story.startNodeId)) dfs(story.startNodeId)

  const unreachableNodeIds = story.nodes.filter((n) => !visited.has(n.id)).map((n) => n.id)
  const warnings: string[] = []
  if (!story.startNodeId || !nodeMap.has(story.startNodeId)) {
    warnings.push(tStudio(lang, 'storyValMissingStart'))
  }
  if (unreachableNodeIds.length > 0) {
    warnings.push(tStudio(lang, 'storyValUnreachable', { count: unreachableNodeIds.length, ids: unreachableNodeIds.join(', ') }))
  }
  if (brokenEdges.length > 0) {
    warnings.push(tStudio(lang, 'storyValBrokenEdges', { count: brokenEdges.length }))
  }
  if (deadEnds.length > 0) {
    warnings.push(tStudio(lang, 'storyValDeadEnds', { count: deadEnds.length, ids: deadEnds.join(', ') }))
  }
  if (cycleDetected) {
    warnings.push(tStudio(lang, 'storyValCycleDetected'))
  }

  return {
    ok: Boolean(story.startNodeId && nodeMap.has(story.startNodeId)) && unreachableNodeIds.length === 0 && brokenEdges.length === 0 && deadEnds.length === 0,
    reachableCount: visited.size,
    totalNodes: story.nodes.length,
    unreachableNodeIds,
    brokenEdges,
    deadEnds,
    cycleDetected,
    warnings
  }
}

export const InteractiveStoryView: React.FC<InteractiveStoryViewProps> = ({
  initialStory,
  assets,
  shots,
  busy,
  onRefreshState,
  onOpenShotInVideo,
  onNotify,
  topBanner,
  lang
}) => {
  const { lang: activeLang, t } = useStudioI18n(lang)
  const [story, setStory] = useState<InteractiveStoryState>(() => initialStory || createFallbackStory(activeLang))
  const [selectedNodeId, setSelectedNodeId] = useState<string>(() => (initialStory || createFallbackStory(activeLang)).startNodeId || 'n1')
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialStory?.presetId || 'urban_suspense')
  const [localBusy, setLocalBusy] = useState(false)

  // Simulator state
  const [simNodeId, setSimNodeId] = useState<string>(() => (initialStory || createFallbackStory(activeLang)).startNodeId || 'n1')
  const [simVars, setSimVars] = useState<Record<string, number | boolean | string>>({})
  const [simHistory, setSimHistory] = useState<string[]>([])
  const [simChoicePath, setSimChoicePath] = useState<string[]>([])
  const [validation, setValidation] = useState<ValidationReport | null>(null)
  const [exportedHtmlPath, setExportedHtmlPath] = useState('')

  const effectiveBusy = busy || localBusy

  const resetSimulator = useCallback((targetStory: InteractiveStoryState, startOverride?: string) => {
    const vars: Record<string, number | boolean | string> = {}
    for (const v of targetStory.variables || []) {
      vars[v.key] = v.initialValue
    }
    const startId = startOverride || targetStory.startNodeId || targetStory.nodes[0]?.id || ''
    setSimVars(vars)
    setSimNodeId(startId)
    setSimHistory(startId ? [startId] : [])
    setSimChoicePath([])
  }, [])

  useEffect(() => {
    if (initialStory && initialStory.nodes && initialStory.nodes.length > 0) {
      setStory(initialStory)
      setSelectedNodeId((prev) =>
        initialStory.nodes.some((n) => n.id === prev) ? prev : initialStory.startNodeId || initialStory.nodes[0].id
      )
      resetSimulator(initialStory)
      return
    }
    let active = true
    const fallback = createFallbackStory(activeLang)
    void window.directStudio
      .callTool<{ story?: InteractiveStoryState; interactiveStory?: InteractiveStoryState }>('manage_interactive_story', {
        action: 'get'
      })
      .then((res) => {
        if (!active) return
        const fetched = res?.data?.story || res?.data?.interactiveStory
        if (res?.ok && fetched && Array.isArray(fetched.nodes) && fetched.nodes.length > 0) {
          setStory(fetched)
          setSelectedNodeId(fetched.startNodeId || fetched.nodes[0].id)
          resetSimulator(fetched)
        } else {
          setStory(fallback)
          resetSimulator(fallback)
        }
      })
      .catch(() => {
        if (active) {
          setStory(fallback)
          resetSimulator(fallback)
        }
      })
    return () => {
      active = false
    }
  }, [activeLang, initialStory, resetSimulator])

  const selectedNode = useMemo(
    () => story.nodes.find((n) => n.id === selectedNodeId) || story.nodes[0] || null,
    [story.nodes, selectedNodeId]
  )

  const simNode = useMemo(
    () => story.nodes.find((n) => n.id === simNodeId) || story.nodes[0] || null,
    [story.nodes, simNodeId]
  )

  const updateStory = (updater: (prev: InteractiveStoryState) => InteractiveStoryState) => {
    setStory((prev) => updater(prev))
  }

  const updateNode = (nodeId: string, patch: Partial<StoryNode>) => {
    updateStory((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n))
    }))
  }

  const handleLoadPreset = async () => {
    setLocalBusy(true)
    try {
      const res = await window.directStudio.callTool<{ story?: InteractiveStoryState; interactiveStory?: InteractiveStoryState }>('manage_interactive_story', {
        action: 'load_preset',
        presetId: selectedPresetId
      })
      if (!res.ok) {
        onNotify(res.error || t('storyErrLoadPreset'), true)
        return
      }
      const next = res.data?.story || res.data?.interactiveStory
      if (next) {
        setStory(next)
        setSelectedNodeId(next.startNodeId || next.nodes[0]?.id || '')
        resetSimulator(next)
        setValidation(null)
      }
      await onRefreshState()
      onNotify(t('storyNotifyPresetLoaded', { title: next?.title || selectedPresetId }))
    } finally {
      setLocalBusy(false)
    }
  }

  const handleImportFromShots = async () => {
    setLocalBusy(true)
    try {
      const res = await window.directStudio.callTool<{ story?: InteractiveStoryState; interactiveStory?: InteractiveStoryState }>('manage_interactive_story', {
        action: 'import_from_shots'
      })
      if (!res.ok) {
        onNotify(res.error || t('storyErrImportShots'), true)
        return
      }
      const next = res.data?.story || res.data?.interactiveStory
      if (next) {
        setStory(next)
        setSelectedNodeId(next.startNodeId || next.nodes[0]?.id || '')
        resetSimulator(next)
        setValidation(null)
      }
      await onRefreshState()
      onNotify(t('storyNotifyImportedShots', { count: next?.nodes?.length || 0 }))
    } finally {
      setLocalBusy(false)
    }
  }

  const handleSaveStory = async () => {
    setLocalBusy(true)
    try {
      const res = await window.directStudio.callTool('manage_interactive_story', {
        action: 'save',
        story
      })
      if (!res.ok) {
        onNotify(res.error || t('storyErrSave'), true)
        return
      }
      await onRefreshState()
      onNotify(t('storyNotifySaved', { title: story.title, count: story.nodes.length }))
    } finally {
      setLocalBusy(false)
    }
  }

  const handleValidateGraph = async () => {
    const localReport = runLocalBfsValidation(story, activeLang)
    setLocalBusy(true)
    try {
      const res = await window.directStudio.callTool<
        Partial<ValidationReport> & {
          errors?: string[]
          issues?: Array<{ severity?: string; code?: string; message?: string }>
          brokenTargetLinks?: ValidationReport['brokenEdges']
          deadEndNonEndingIds?: string[]
        }
      >('manage_interactive_story', {
        action: 'validate',
        story
      })
      if (res.ok && res.data) {
        const issueMsgs = Array.isArray(res.data.issues)
          ? res.data.issues.map((it) => it.message || it.code || '').filter(Boolean)
          : []
        const mergedWarnings = [
          ...localReport.warnings,
          ...issueMsgs,
          ...(Array.isArray(res.data.warnings) ? res.data.warnings : []),
          ...(Array.isArray(res.data.errors) ? res.data.errors : [])
        ]
        const uniqueWarnings = Array.from(new Set(mergedWarnings))
        const finalReport: ValidationReport = {
          ok: res.data.ok ?? localReport.ok,
          reachableCount: res.data.reachableCount ?? localReport.reachableCount,
          totalNodes: res.data.totalNodes ?? localReport.totalNodes,
          unreachableNodeIds: res.data.unreachableNodeIds ?? localReport.unreachableNodeIds,
          brokenEdges: res.data.brokenTargetLinks ?? res.data.brokenEdges ?? localReport.brokenEdges,
          deadEnds: res.data.deadEndNonEndingIds ?? res.data.deadEnds ?? localReport.deadEnds,
          cycleDetected: res.data.cycleDetected ?? localReport.cycleDetected,
          warnings: uniqueWarnings
        }
        setValidation(finalReport)
        onNotify(
          finalReport.ok
            ? t('storyNotifyBfsOk', { reachable: finalReport.reachableCount, total: finalReport.totalNodes })
            : t('storyNotifyBfsIssues', { count: finalReport.warnings.length }),
          !finalReport.ok
        )
      } else {
        setValidation(localReport)
        onNotify(localReport.ok ? t('storyNotifyLocalBfsOk') : t('storyNotifyLocalBfsErr'), !localReport.ok)
      }
    } finally {
      setLocalBusy(false)
    }
  }

  const handleExportHtml = async (useSaveDialog = false) => {
    let outputPath: string | undefined
    if (useSaveDialog) {
      const picked = await window.directStudio.saveFile({
        title: t('storySaveHtmlDialogTitle'),
        defaultPath: `${(story.title || 'interactive_story').replace(/[^a-zA-Z0-9_\-\u4e00-\u9fa5]/g, '_')}.html`,
        filters: [{ name: 'HTML Interactive Package', extensions: ['html'] }]
      })
      if (!picked) return
      outputPath = picked
    }
    setLocalBusy(true)
    try {
      const res = await window.directStudio.callTool<{ outputPath?: string; filePath?: string; nodeCount?: number }>('manage_interactive_story', {
        action: 'export_html',
        story,
        ...(outputPath ? { outputPath } : {})
      })
      if (!res.ok) {
        onNotify(res.error || t('storyErrExportHtml'), true)
        return
      }
      const pathOut = res.data?.outputPath || res.data?.filePath || outputPath || ''
      if (pathOut) setExportedHtmlPath(pathOut)
      onNotify(t('storyNotifyExportedHtml', { path: pathOut || 'workspace/exports/interactive_story.html' }))
    } finally {
      setLocalBusy(false)
    }
  }

  const handleAddNode = () => {
    const idx = story.nodes.length + 1
    const id = `n_${Date.now().toString(36)}_${idx}`
    const nextNode: StoryNode = {
      id,
      code: `N${String(idx).padStart(2, '0')}`,
      title: t('storyNewNodeTitle', { idx }),
      speaker: t('storyNewNodeSpeaker'),
      dialogue: t('storyNewNodeDialogue'),
      interactionStyle: 'drama_buttons',
      choices: []
    }
    updateStory((prev) => ({ ...prev, nodes: [...prev.nodes, nextNode] }))
    setSelectedNodeId(id)
  }

  const handleDeleteNode = (nodeId: string) => {
    if (story.nodes.length <= 1) {
      onNotify(t('storyErrKeepOneNode'), true)
      return
    }
    const remaining = story.nodes.filter((n) => n.id !== nodeId)
    const nextStart = story.startNodeId === nodeId ? remaining[0].id : story.startNodeId
    updateStory((prev) => ({
      ...prev,
      startNodeId: nextStart,
      nodes: remaining.map((n) => ({
        ...n,
        choices: n.choices.filter((c) => c.targetNodeId !== nodeId)
      }))
    }))
    if (selectedNodeId === nodeId) setSelectedNodeId(remaining[0].id)
  }

  const handleAddVariable = () => {
    const idx = story.variables.length + 1
    updateStory((prev) => ({
      ...prev,
      variables: [
        ...prev.variables,
        { key: `var_${idx}`, label: t('storyNewVarLabel', { idx }), type: 'number', initialValue: 0, min: 0, max: 100 }
      ]
    }))
  }

  const handleAddChoice = () => {
    if (!selectedNode) return
    const fallbackTarget = story.nodes.find((n) => n.id !== selectedNode.id)?.id || selectedNode.id
    const nextChoice: StoryChoice = {
      id: `ch_${Date.now().toString(36)}`,
      label: t('storyNewChoiceLabel', { idx: selectedNode.choices.length + 1 }),
      targetNodeId: fallbackTarget,
      conditionExpr: '',
      effectExpr: '',
      hotspotX: 50,
      hotspotY: 50
    }
    updateNode(selectedNode.id, { choices: [...selectedNode.choices, nextChoice] })
  }

  const handleSimChoose = (choice: StoryChoice) => {
    if (!evaluateCondition(choice.conditionExpr, simVars)) return
    const nextVars = applyEffects(choice.effectExpr, simVars, story.variables)
    setSimVars(nextVars)
    setSimChoicePath((prev) => [...prev, choice.id])
    if (choice.targetNodeId) {
      setSimNodeId(choice.targetNodeId)
      setSimHistory((prev) => [...prev, choice.targetNodeId])
    }
  }

  const handleBackendSimulate = async () => {
    setLocalBusy(true)
    try {
      const useChoices = simHistory[0] === story.startNodeId ? simChoicePath : []
      const res = await window.directStudio.callTool<{
        trace?: string[]
        visitedNodes?: string[]
        currentNodeId?: string
      }>('manage_interactive_story', {
        action: 'simulate',
        story,
        choices: useChoices
      })
      if (!res.ok) {
        onNotify(res.error || t('storyErrBackendSim'), true)
        return
      }
      const steps = res.data?.trace?.length || res.data?.visitedNodes?.length || simHistory.length
      onNotify(t('storyNotifyBackendSimOk', { steps, current: res.data?.currentNodeId || simNodeId }))
    } finally {
      setLocalBusy(false)
    }
  }

  const resolveNodeMediaUrl = (node: StoryNode | null): { url: string; isVid: boolean } => {
    if (!node) return { url: '', isVid: false }
    if (node.mediaPath) {
      return { url: buildMediaUrl(node.mediaPath), isVid: isVideoPath(node.mediaPath) }
    }
    if (node.shotId) {
      const s = shots.find((x) => x.id === node.shotId)
      const tk = s?.takes.find((item) => item.id === s.activeTakeId) || s?.takes[s.takes.length - 1]
      if (tk?.outputPath) return { url: buildMediaUrl(tk.outputPath), isVid: isVideoPath(tk.outputPath) }
      if (s?.firstFrameAssetId) {
        const fa = assets.find((a) => a.id === s.firstFrameAssetId)
        if (fa?.filePath) return { url: buildMediaUrl(fa.filePath), isVid: isVideoPath(fa.filePath) }
      }
    }
    if (node.assetId) {
      const a = assets.find((x) => x.id === node.assetId)
      if (a?.filePath) return { url: buildMediaUrl(a.filePath), isVid: isVideoPath(a.filePath) }
    }
    return { url: '', isVid: false }
  }

  const simMedia = resolveNodeMediaUrl(simNode)
  const simStyleIcon: StudioIconName =
    INTERACTION_STYLES.find((s) => s.id === simNode?.interactionStyle)?.icon || 'clapper'

  return (
    <div className="ist-shell" data-testid="view-interactive-studio">
      {/* Unified StageToolbar (P1 #9) */}
      <StageToolbar
        testId="compose-stage-toolbar"
        className="uxcp-stage-toolbar"
        left={
          <>
            <input
              className="input uxcp-ist-title-input"
              data-testid="interactive-title-input"
              value={story.title}
              onChange={(e) => updateStory((prev) => ({ ...prev, title: e.target.value }))}
              placeholder={t('storyTitlePlaceholder')}
              title={t('storyTopbarTitle')}
            />
            <select
              className="select uxcp-ist-preset-select"
              data-testid="interactive-preset-select"
              value={selectedPresetId}
              onChange={(e) => setSelectedPresetId(e.target.value)}
            >
              {STORY_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{t(p.labelKey)}</option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-xs"
              data-testid="btn-interactive-load-preset"
              disabled={effectiveBusy}
              onClick={() => void handleLoadPreset()}
            >
              {t('storyBtnLoadPreset')}
            </button>
            <button
              type="button"
              className="btn btn-xs"
              data-testid="btn-interactive-import-shots"
              disabled={effectiveBusy || shots.length === 0}
              onClick={() => void handleImportFromShots()}
            >
              {t('storyBtnImportShots', { count: shots.length })}
            </button>
          </>
        }
        right={
          <>
            <button
              type="button"
              className="btn btn-xs uxcp-icon-btn"
              data-testid="btn-interactive-save"
              disabled={effectiveBusy}
              onClick={() => void handleSaveStory()}
            >
              <StudioIcon name="save" size={12} />
              {t('storyBtnSave')}
            </button>
            <button
              type="button"
              className="btn btn-xs uxcp-icon-btn"
              data-testid="btn-interactive-validate"
              disabled={effectiveBusy}
              onClick={() => void handleValidateGraph()}
            >
              <StudioIcon name="search" size={12} />
              {t('storyBtnValidate')}
            </button>
            <button
              type="button"
              className="btn btn-xs uxcp-icon-btn"
              data-testid="btn-interactive-export-html"
              disabled={effectiveBusy}
              onClick={() => void handleExportHtml(false)}
            >
              <StudioIcon name="package" size={12} />
              {t('storyBtnExportHtml')}
            </button>
            <button
              type="button"
              className="btn btn-xs"
              disabled={effectiveBusy}
              onClick={() => void handleExportHtml(true)}
              title={t('storyBtnSaveAsTitle')}
            >
              {t('storyBtnSaveAs')}
            </button>
          </>
        }
      />
      {topBanner}

      {/* Three-column Workspace */}
      <div className="ist-layout">
        {/* Left Pane: Node List + HUD Variables */}
        <aside className="ist-pane" data-testid="interactive-left-pane">
          <div className="panel-header">
            <span className="panel-title">{t('storyNodesHeader', { count: story.nodes.length })}</span>
            <button type="button" className="btn btn-xs" data-testid="btn-interactive-add-node" onClick={handleAddNode}>
              {t('storyBtnAddNode')}
            </button>
          </div>

          <div className="ist-pane-body">
            <div className="ist-node-list">
              {story.nodes.map((n) => {
                const isStart = story.startNodeId === n.id
                const styleMeta = INTERACTION_STYLES.find((s) => s.id === n.interactionStyle)
                return (
                  <div
                    key={n.id}
                    data-testid={`interactive-node-${n.id}`}
                    className={`ist-node-card ${selectedNode?.id === n.id ? 'active' : ''}`}
                    onClick={() => setSelectedNodeId(n.id)}
                  >
                    <div className="ist-node-card-head">
                      <span className="ist-node-title">{n.code} · {n.title}</span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {isStart && <span className="wb-pill green">{t('storyBadgeStart')}</span>}
                        {n.isEnding && <span className="wb-pill purple">{t('storyBadgeEnding')}</span>}
                      </div>
                    </div>
                    <div className="ist-node-sub">
                      <span>{styleMeta ? t(styleMeta.labelKey) : n.interactionStyle}</span>
                      <span>{n.isEnding ? n.endingTag || t('storyEndingDefault') : t('storyChoicesCount', { count: n.choices.length })}</span>
                    </div>
                  </div>
                )
              })}
            </div>

            <div style={{ borderTop: '1px solid var(--stroke)', paddingTop: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <b style={{ fontSize: 12 }}>{t('storyVarsHeader', { count: story.variables.length })}</b>
                <button type="button" className="btn btn-xs" data-testid="btn-interactive-add-var" onClick={handleAddVariable}>
                  {t('storyBtnAddVar')}
                </button>
              </div>
              <div className="ist-var-table">
                {story.variables.map((v, idx) => (
                  <div key={`${v.key}-${idx}`} className="ist-var-row">
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                      <input
                        className="input"
                        style={{ flex: 1 }}
                        value={v.key}
                        onChange={(e) =>
                          updateStory((prev) => ({
                            ...prev,
                            variables: prev.variables.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item))
                          }))
                        }
                        placeholder="key"
                      />
                      <input
                        className="input"
                        style={{ flex: 1 }}
                        value={v.label}
                        onChange={(e) =>
                          updateStory((prev) => ({
                            ...prev,
                            variables: prev.variables.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                          }))
                        }
                        placeholder={t('storyVarLabelPlaceholder')}
                      />
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() =>
                          updateStory((prev) => ({
                            ...prev,
                            variables: prev.variables.filter((_, i) => i !== idx)
                          }))
                        }
                      >
                        {t('storyBtnDelShort')}
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <select
                        className="select"
                        style={{ width: 92 }}
                        value={v.type}
                        onChange={(e) => {
                          const nextType = e.target.value as 'number' | 'boolean' | 'string'
                          updateStory((prev) => ({
                            ...prev,
                            variables: prev.variables.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    type: nextType,
                                    initialValue: nextType === 'boolean' ? false : nextType === 'number' ? 0 : ''
                                  }
                                : item
                            )
                          }))
                        }}
                      >
                        <option value="number">{t('storyVarTypeNumber')}</option>
                        <option value="boolean">{t('storyVarTypeBoolean')}</option>
                        <option value="string">{t('storyVarTypeString')}</option>
                      </select>
                      <input
                        className="input"
                        value={String(v.initialValue)}
                        onChange={(e) => {
                          const raw = e.target.value
                          const val =
                            v.type === 'number'
                              ? Number(raw) || 0
                              : v.type === 'boolean'
                                ? raw === 'true'
                                : raw
                          updateStory((prev) => ({
                            ...prev,
                            variables: prev.variables.map((item, i) => (i === idx ? { ...item, initialValue: val } : item))
                          }))
                        }}
                        placeholder={t('storyVarInitPlaceholder')}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* Middle Pane: Node & Choice Condition/Effect Editor */}
        <section className="ist-pane" data-testid="interactive-editor-pane">
          <div className="panel-header">
            <span className="panel-title">
              {selectedNode
                ? t('storyEditorTitleSelected', { code: selectedNode.code, title: selectedNode.title })
                : t('storyEditorTitleEmpty')}
            </span>
            {selectedNode && (
              <div style={{ display: 'flex', gap: 6 }}>
                {story.startNodeId !== selectedNode.id && (
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() => updateStory((prev) => ({ ...prev, startNodeId: selectedNode.id }))}
                  >
                    {t('storyBtnSetStart')}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => resetSimulator(story, selectedNode.id)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <StudioIcon name="play" size={11} />
                  {t('storyBtnPlayFromHere')}
                </button>
                <button
                  type="button"
                  className="btn btn-xs"
                  style={{ color: 'var(--red)' }}
                  onClick={() => handleDeleteNode(selectedNode.id)}
                >
                  {t('storyBtnDeleteNode')}
                </button>
              </div>
            )}
          </div>

          <div className="ist-pane-body">
            {!selectedNode ? (
              <div style={{ color: 'var(--text-faint)', textAlign: 'center', marginTop: 48 }}>
                {t('storyEditorEmptyHint')}
              </div>
            ) : (
              <>
                <div className="ist-section-box">
                  <div className="ist-section-title">
                    <span>{t('storySectionContent')}</span>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 500, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(selectedNode.isEnding)}
                        onChange={(e) => updateNode(selectedNode.id, { isEnding: e.target.checked })}
                      />
                      {t('storyCheckboxIsEnding')}
                    </label>
                  </div>

                  <div className="grid-3">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('storyFieldNodeCode')}</label>
                      <input
                        className="input"
                        value={selectedNode.code}
                        onChange={(e) => updateNode(selectedNode.id, { code: e.target.value })}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('storyFieldNodeTitle')}</label>
                      <input
                        className="input"
                        data-testid="interactive-node-title-input"
                        value={selectedNode.title}
                        onChange={(e) => updateNode(selectedNode.id, { title: e.target.value })}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('storyFieldSpeaker')}</label>
                      <input
                        className="input"
                        value={selectedNode.speaker || ''}
                        onChange={(e) => updateNode(selectedNode.id, { speaker: e.target.value })}
                        placeholder={t('storySpeakerPlaceholder')}
                      />
                    </div>
                  </div>

                  {selectedNode.isEnding && (
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('storyFieldEndingTag')}</label>
                      <input
                        className="input"
                        value={selectedNode.endingTag || ''}
                        onChange={(e) => updateNode(selectedNode.id, { endingTag: e.target.value })}
                        placeholder={t('storyEndingTagPlaceholder')}
                      />
                    </div>
                  )}

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="field-label">{t('storyFieldDialogue')}</label>
                    <textarea
                      className="textarea"
                      style={{ minHeight: 68 }}
                      data-testid="interactive-node-dialogue-input"
                      value={selectedNode.dialogue}
                      onChange={(e) => updateNode(selectedNode.id, { dialogue: e.target.value })}
                    />
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="field-label">{t('storyFieldPrompt')}</label>
                    <PromptTextarea
                      className="textarea"
                      data-testid="interactive-node-prompt-input"
                      style={{ minHeight: 54 }}
                      value={selectedNode.prompt || ''}
                      onChange={(value) => updateNode(selectedNode.id, { prompt: value })}
                    />
                  </div>
                </div>

                <div className="ist-section-box">
                  <div className="ist-section-title">
                    <span>{t('storySectionMediaStyle')}</span>
                    {selectedNode.shotId && onOpenShotInVideo && (
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => onOpenShotInVideo(selectedNode.shotId!)}
                      >
                        {t('storyBtnEditShotInVideo')}
                      </button>
                    )}
                  </div>

                  <div className="grid-2">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('storyFieldLinkedShot')}</label>
                      <select
                        className="select"
                        value={selectedNode.shotId || ''}
                        onChange={(e) => updateNode(selectedNode.id, { shotId: e.target.value || undefined })}
                      >
                        <option value="">{t('storyOptionNoShot')}</option>
                        {shots.map((s) => (
                          <option key={s.id} value={s.id}>{s.code} · {s.title}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">{t('storyFieldLinkedAsset')}</label>
                      <select
                        className="select"
                        value={selectedNode.assetId || ''}
                        onChange={(e) => updateNode(selectedNode.id, { assetId: e.target.value || undefined })}
                      >
                        <option value="">{t('storyOptionNoAsset')}</option>
                        {assets.filter((a) => a.kind !== 'audio' && a.kind !== 'refmod').map((a) => (
                          <option key={a.id} value={a.id}>{a.name} ({a.kind})</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="field-label">{t('storyFieldInteractionStyle')}</label>
                    <div className="ist-style-grid">
                      {INTERACTION_STYLES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          data-testid={`interactive-style-${st.id}`}
                          className={`ist-style-btn ${selectedNode.interactionStyle === st.id ? 'active' : ''}`}
                          onClick={() => updateNode(selectedNode.id, { interactionStyle: st.id })}
                          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                        >
                          <StudioIcon name={st.icon} size={13} />
                          {t(st.labelKey)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="ist-section-box">
                  <div className="ist-section-title">
                    <span>{t('storySectionChoices', { count: selectedNode.choices.length })}</span>
                    <button
                      type="button"
                      className="btn btn-xs"
                      data-testid="btn-interactive-add-choice"
                      onClick={handleAddChoice}
                    >
                      {t('storyBtnAddChoice')}
                    </button>
                  </div>

                  {selectedNode.choices.length === 0 ? (
                    <div style={{ color: 'var(--text-faint)', fontSize: 11.5 }}>
                      {t('storyEmptyChoicesHint')}
                    </div>
                  ) : (
                    selectedNode.choices.map((ch, cIdx) => (
                      <div key={ch.id} className="ist-choice-card" data-testid={`interactive-choice-editor-${cIdx}`}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <span className="wb-pill">{t('storyChoiceBadge', { idx: cIdx + 1 })}</span>
                          <button
                            type="button"
                            className="btn btn-xs"
                            style={{ color: 'var(--red)' }}
                            onClick={() =>
                              updateNode(selectedNode.id, {
                                choices: selectedNode.choices.filter((_, i) => i !== cIdx)
                              })
                            }
                          >
                            {t('storyBtnDeleteChoice')}
                          </button>
                        </div>

                        <div className="grid-2">
                          <div className="field" style={{ marginBottom: 0 }}>
                            <label className="field-label">{t('storyFieldChoiceLabel')}</label>
                            <input
                              className="input"
                              value={ch.label}
                              onChange={(e) =>
                                updateNode(selectedNode.id, {
                                  choices: selectedNode.choices.map((item, i) =>
                                    i === cIdx ? { ...item, label: e.target.value } : item
                                  )
                                })
                              }
                            />
                          </div>
                          <div className="field" style={{ marginBottom: 0 }}>
                            <label className="field-label">{t('storyFieldTargetNode')}</label>
                            <select
                              className="select"
                              value={ch.targetNodeId}
                              onChange={(e) =>
                                updateNode(selectedNode.id, {
                                  choices: selectedNode.choices.map((item, i) =>
                                    i === cIdx ? { ...item, targetNodeId: e.target.value } : item
                                  )
                                })
                              }
                            >
                              {story.nodes.map((target) => (
                                <option key={target.id} value={target.id}>
                                  {target.code} · {target.title}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid-2">
                          <div className="field" style={{ marginBottom: 0 }}>
                            <label className="field-label">{t('storyFieldConditionExpr')}</label>
                            <input
                              className="input"
                              value={ch.conditionExpr || ''}
                              onChange={(e) =>
                                updateNode(selectedNode.id, {
                                  choices: selectedNode.choices.map((item, i) =>
                                    i === cIdx ? { ...item, conditionExpr: e.target.value } : item
                                  )
                                })
                              }
                              placeholder={t('storyConditionPlaceholder')}
                            />
                          </div>
                          <div className="field" style={{ marginBottom: 0 }}>
                            <label className="field-label">{t('storyFieldEffectExpr')}</label>
                            <input
                              className="input"
                              value={ch.effectExpr || ''}
                              onChange={(e) =>
                                updateNode(selectedNode.id, {
                                  choices: selectedNode.choices.map((item, i) =>
                                    i === cIdx ? { ...item, effectExpr: e.target.value } : item
                                  )
                                })
                              }
                              placeholder={t('storyEffectPlaceholder')}
                            />
                          </div>
                        </div>

                        {selectedNode.interactionStyle === 'scene_hotspots' && (
                          <div className="grid-2">
                            <div className="field" style={{ marginBottom: 0 }}>
                              <label className="field-label">{t('storyFieldHotspotX')}</label>
                              <input
                                className="input"
                                type="number"
                                min={0}
                                max={100}
                                value={ch.hotspotX ?? 50}
                                onChange={(e) =>
                                  updateNode(selectedNode.id, {
                                    choices: selectedNode.choices.map((item, i) =>
                                      i === cIdx ? { ...item, hotspotX: Number(e.target.value) || 0 } : item
                                    )
                                  })
                                }
                              />
                            </div>
                            <div className="field" style={{ marginBottom: 0 }}>
                              <label className="field-label">{t('storyFieldHotspotY')}</label>
                              <input
                                className="input"
                                type="number"
                                min={0}
                                max={100}
                                value={ch.hotspotY ?? 50}
                                onChange={(e) =>
                                  updateNode(selectedNode.id, {
                                    choices: selectedNode.choices.map((item, i) =>
                                      i === cIdx ? { ...item, hotspotY: Number(e.target.value) || 0 } : item
                                    )
                                  })
                                }
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </section>

        {/* Right Pane: Interactive Playtest Simulator & BFS Validation */}
        <aside className="ist-pane" data-testid="interactive-simulator-pane">
          <div className="panel-header">
            <span className="panel-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <StudioIcon name="play" size={12} />
              {t('storySimPanelTitle')}
            </span>
            <div style={{ display: 'flex', gap: 5 }}>
              <button
                type="button"
                className="btn btn-xs"
                data-testid="btn-interactive-reset-sim"
                onClick={() => resetSimulator(story)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <StudioIcon name="refresh" size={11} />
                {t('storyBtnResetSim')}
              </button>
              <button
                type="button"
                className="btn btn-xs"
                disabled={effectiveBusy}
                onClick={() => void handleBackendSimulate()}
                title={t('storyBtnVerifyPathTitle')}
              >
                {t('storyBtnVerifyPath')}
              </button>
            </div>
          </div>

          <div className="ist-pane-body">
            <div className="ist-sim-stage" data-testid="interactive-sim-stage">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="wb-pill accent">
                  {simNode ? `${simNode.code} · ${simNode.title}` : t('storySimUnlocated')}
                </span>
                <span style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                  {t('storySimSteps', { count: simHistory.length })}
                </span>
              </div>

              {story.variables.length > 0 && (
                <div className="ist-sim-hud" data-testid="interactive-sim-hud">
                  {story.variables.map((v) => (
                    <span key={v.key} className="ist-sim-hud-item">
                      {v.label}: <b>{String(simVars[v.key] ?? v.initialValue)}</b>
                    </span>
                  ))}
                </div>
              )}

              <div className="ist-sim-media">
                {simMedia.url ? (
                  simMedia.isVid ? (
                    <video src={simMedia.url} controls loop muted playsInline />
                  ) : (
                    <img src={simMedia.url} alt={simNode?.title || 'Node Preview'} />
                  )
                ) : (
                  <div style={{ textAlign: 'center', padding: 14, color: 'var(--text-dim)', fontSize: 11.5, lineHeight: 1.5 }}>
                    <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 4, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <StudioIcon name={simStyleIcon} size={13} />
                      {simNode?.title || t('storySimStageFallback')}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>
                      {simNode?.prompt || t('storySimNoMediaHint')}
                    </div>
                  </div>
                )}

                {simNode?.interactionStyle === 'scene_hotspots' &&
                  simNode.choices.map((ch) => {
                    const allowed = evaluateCondition(ch.conditionExpr, simVars)
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={!allowed}
                        onClick={() => handleSimChoose(ch)}
                        style={{
                          position: 'absolute',
                          left: `${ch.hotspotX ?? 50}%`,
                          top: `${ch.hotspotY ?? 50}%`,
                          transform: 'translate(-50%, -50%)',
                          padding: '3px 8px',
                          borderRadius: 999,
                          border: '1px solid #fff',
                          background: allowed ? 'rgba(255, 74, 28, 0.9)' : 'rgba(80, 80, 90, 0.7)',
                          color: '#fff',
                          fontSize: 10.5,
                          fontWeight: 700,
                          cursor: allowed ? 'pointer' : 'not-allowed',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4
                        }}
                      >
                        <StudioIcon name="mapPin" size={11} />
                        {ch.label}
                      </button>
                    )
                  })}
              </div>

              {simNode && (
                <>
                  <div className="ist-sim-dialogue">
                    {simNode.speaker && (
                      <div style={{ fontWeight: 700, color: 'var(--accent)', marginBottom: 3, fontSize: 11.5 }}>
                        {simNode.speaker}
                      </div>
                    )}
                    <div>{simNode.dialogue}</div>
                  </div>

                  {simNode.isEnding ? (
                    <div className="ist-validation-box ok" data-testid="interactive-sim-ending">
                      <b style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <StudioIcon name="flag" size={12} />
                        {t('storySimEndingReached', { tag: simNode.endingTag || simNode.title })}
                      </b>
                      <span>{t('storySimEndingHint')}</span>
                    </div>
                  ) : (
                    <div className="ist-sim-choices">
                      {simNode.choices.map((ch, idx) => {
                        const allowed = evaluateCondition(ch.conditionExpr, simVars)
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            data-testid={`btn-sim-choice-${idx}`}
                            className="ist-sim-choice-btn"
                            disabled={!allowed}
                            onClick={() => handleSimChoose(ch)}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              {simNode.interactionStyle === 'prop_drag' ? (
                                <>
                                  <StudioIcon name="puzzle" size={12} />
                                  {t('storySimChoicePropDrag', { label: ch.label })}
                                </>
                              ) : simNode.interactionStyle === 'character_walk' ? (
                                <>
                                  <StudioIcon name="motion" size={12} />
                                  {t('storySimChoiceCharWalk', { label: ch.label })}
                                </>
                              ) : (
                                ch.label
                              )}
                            </span>
                            <span style={{ fontSize: 10, color: allowed ? 'var(--text-faint)' : 'var(--red)' }}>
                              {allowed ? (ch.effectExpr || '→') : t('storySimChoiceLocked', { expr: ch.conditionExpr || '' })}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            {validation && (
              <div
                className={`ist-validation-box ${validation.ok ? 'ok' : 'err'}`}
                data-testid="interactive-validation-result"
              >
                <div style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  {validation.ok ? (
                    t('storyValBoxOk', { reachable: validation.reachableCount, total: validation.totalNodes })
                  ) : (
                    <>
                      <StudioIcon name="alert" size={12} />
                      {t('storyValBoxErr', { reachable: validation.reachableCount, total: validation.totalNodes })}
                    </>
                  )}
                </div>
                {validation.warnings.length === 0 ? (
                  <div>{t('storyValAllClean')}</div>
                ) : (
                  validation.warnings.map((w, i) => <div key={i}>• {w}</div>)
                )}
              </div>
            )}

            {exportedHtmlPath && (
              <div className="ist-validation-box ok" data-testid="interactive-export-result">
                <div style={{ fontWeight: 700 }}>{t('storyExportBoxTitle')}</div>
                <div style={{ wordBreak: 'break-all', fontSize: 10.5 }}>{exportedHtmlPath}</div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() => void window.directStudio.openPath(exportedHtmlPath)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <StudioIcon name="folder" size={12} />
                    {t('storyBtnOpenFileLocation')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
