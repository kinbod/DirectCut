// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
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
} from '@shared/studioTypes'
import '../styles/studio-interactive.css'

export interface InteractiveStoryViewProps {
  initialStory?: InteractiveStoryState | null
  assets: StudioAsset[]
  shots: StudioShot[]
  busy: boolean
  onRefreshState: () => Promise<void>
  onOpenShotInVideo?: (shotId: string) => void
  onNotify: (msg: string, err?: boolean) => void
}

const INTERACTION_STYLES: Array<{ id: StoryInteractionStyle; label: string; icon: string }> = [
  { id: 'drama_buttons', label: '剧情选项按钮', icon: '💬' },
  { id: 'character_walk', label: '角色走位选择', icon: '🚶' },
  { id: 'prop_drag', label: '道具拖拽触发', icon: '🧩' },
  { id: 'scene_hotspots', label: '场景热点点击', icon: '📍' }
]

const STORY_PRESETS: Array<{ id: string; label: string }> = [
  { id: 'urban_suspense', label: '都市悬疑抉择 (urban_suspense)' },
  { id: 'palace_intrigue', label: '古风宫廷权谋 (palace_intrigue)' },
  { id: 'cyber_escape', label: '赛博霓虹潜逃 (cyber_escape)' }
]

const FALLBACK_STORY: InteractiveStoryState = {
  presetId: 'urban_suspense',
  title: '天台密约：三分钟逆转',
  genre: '都市悬疑互动影游',
  startNodeId: 'n1',
  variables: [
    { key: 'trust', label: '信任度', type: 'number', initialValue: 1, min: 0, max: 10 },
    { key: 'has_key', label: '加密U盘', type: 'boolean', initialValue: false }
  ],
  nodes: [
    {
      id: 'n1',
      code: 'N01',
      title: '天台初遇对峙',
      speaker: '周墨',
      dialogue: '“雨快停了，你只有三分钟决定要不要打开这份档案。”',
      prompt: 'Rooftop dusk confrontation, two figures beside concrete parapet, natural overcast city light.',
      interactionStyle: 'drama_buttons',
      choices: [
        { id: 'c1', label: '追问三年前真相', targetNodeId: 'n2', effectExpr: 'trust += 1' },
        { id: 'c2', label: '直接夺取档案袋', targetNodeId: 'n3', effectExpr: 'trust -= 1, has_key = true' }
      ]
    },
    {
      id: 'n2',
      code: 'N02',
      title: '密匙交托线索',
      speaker: '林汐',
      dialogue: '周墨将一枚银色加密 U 盘放进她掌心：“密码是你入职那天。”',
      prompt: 'Close-up hand passing silver encrypted USB drive under warm doorway light.',
      interactionStyle: 'scene_hotspots',
      choices: [
        { id: 'c3', label: '点击U盘查看接口', targetNodeId: 'n4', conditionExpr: 'trust >= 1', effectExpr: 'has_key = true', hotspotX: 52, hotspotY: 58 }
      ]
    },
    {
      id: 'n3',
      code: 'N03',
      title: '警报响起·危机分支',
      speaker: '旁白',
      dialogue: '楼梯间门突然被撞开，安保手电光束扫向天台角落。',
      prompt: 'Sudden stairwell flashlight beam sweeping across rooftop door.',
      interactionStyle: 'character_walk',
      choices: [
        { id: 'c4', label: '翻越东侧维修梯撤离', targetNodeId: 'n4', conditionExpr: 'has_key == true' }
      ]
    },
    {
      id: 'n4',
      code: 'N04',
      title: '真相大白 · 完美结局',
      speaker: '林汐',
      dialogue: '所有证据在清晨阳光下上传云端，城市天际线恢复宁静。',
      prompt: 'Bright morning sunrise over city skyline, relieved protagonist holding encrypted drive.',
      interactionStyle: 'drama_buttons',
      isEnding: true,
      endingTag: 'HE · 真相揭晓',
      choices: []
    }
  ]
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

function runLocalBfsValidation(story: InteractiveStoryState): ValidationReport {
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
          targetNodeId: ch.targetNodeId || '(空)'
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
  if (!story.startNodeId || !nodeMap.has(story.startNodeId)) warnings.push('缺少有效的起点节点 (startNodeId)')
  if (unreachableNodeIds.length > 0) warnings.push(`存在 ${unreachableNodeIds.length} 个不可达孤立节点: ${unreachableNodeIds.join(', ')}`)
  if (brokenEdges.length > 0) warnings.push(`存在 ${brokenEdges.length} 条断链分支`)
  if (deadEnds.length > 0) warnings.push(`存在 ${deadEnds.length} 个非结局无出边节点: ${deadEnds.join(', ')}`)
  if (cycleDetected) warnings.push('检测到回环分支（请确认存在合法结局出口避免死循环）')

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
  onNotify
}) => {
  const [story, setStory] = useState<InteractiveStoryState>(() => initialStory || FALLBACK_STORY)
  const [selectedNodeId, setSelectedNodeId] = useState<string>(() => (initialStory || FALLBACK_STORY).startNodeId || 'n1')
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialStory?.presetId || 'urban_suspense')
  const [localBusy, setLocalBusy] = useState(false)

  // Simulator state
  const [simNodeId, setSimNodeId] = useState<string>(() => (initialStory || FALLBACK_STORY).startNodeId || 'n1')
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
          resetSimulator(FALLBACK_STORY)
        }
      })
      .catch(() => {
        if (active) resetSimulator(FALLBACK_STORY)
      })
    return () => {
      active = false
    }
  }, [initialStory, resetSimulator])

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
        onNotify(res.error || '加载影游预设失败', true)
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
      onNotify(`已加载互动影游预设：${next?.title || selectedPresetId}`)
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
        onNotify(res.error || '从分镜导入互动分支失败', true)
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
      onNotify(`已从项目分镜导入 ${next?.nodes?.length || 0} 个互动节点`)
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
        onNotify(res.error || '保存互动影游失败', true)
        return
      }
      await onRefreshState()
      onNotify(`已保存互动影游「${story.title}」（${story.nodes.length} 节点）`)
    } finally {
      setLocalBusy(false)
    }
  }

  const handleValidateGraph = async () => {
    const localReport = runLocalBfsValidation(story)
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
            ? `BFS 图校验通过：${finalReport.reachableCount}/${finalReport.totalNodes} 节点全可达`
            : `BFS 图校验发现 ${finalReport.warnings.length} 项问题`,
          !finalReport.ok
        )
      } else {
        setValidation(localReport)
        onNotify(localReport.ok ? '本地 BFS 校验通过' : '发现分支图结构异常', !localReport.ok)
      }
    } finally {
      setLocalBusy(false)
    }
  }

  const handleExportHtml = async (useSaveDialog = false) => {
    let outputPath: string | undefined
    if (useSaveDialog) {
      const picked = await window.directStudio.saveFile({
        title: '导出离线可玩互动影游 HTML',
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
        onNotify(res.error || '导出离线 HTML 失败', true)
        return
      }
      const pathOut = res.data?.outputPath || res.data?.filePath || outputPath || ''
      if (pathOut) setExportedHtmlPath(pathOut)
      onNotify(`已导出单文件离线互动影游：${pathOut || 'workspace/exports/interactive_story.html'}`)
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
      title: `新分支节点 ${idx}`,
      speaker: '主角',
      dialogue: '在这里输入节点剧情台词或互动提示...',
      interactionStyle: 'drama_buttons',
      choices: []
    }
    updateStory((prev) => ({ ...prev, nodes: [...prev.nodes, nextNode] }))
    setSelectedNodeId(id)
  }

  const handleDeleteNode = (nodeId: string) => {
    if (story.nodes.length <= 1) {
      onNotify('至少保留 1 个节点', true)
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
        { key: `var_${idx}`, label: `变量 ${idx}`, type: 'number', initialValue: 0, min: 0, max: 100 }
      ]
    }))
  }

  const handleAddChoice = () => {
    if (!selectedNode) return
    const fallbackTarget = story.nodes.find((n) => n.id !== selectedNode.id)?.id || selectedNode.id
    const nextChoice: StoryChoice = {
      id: `ch_${Date.now().toString(36)}`,
      label: `选项 ${selectedNode.choices.length + 1}`,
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
        onNotify(res.error || '后端路径模拟失败', true)
        return
      }
      const steps = res.data?.trace?.length || res.data?.visitedNodes?.length || simHistory.length
      onNotify(`后端状态机验证完成：途经 ${steps} 个节点 (当前: ${res.data?.currentNodeId || simNodeId})`)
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
      const tk = s?.takes.find((t) => t.id === s.activeTakeId) || s?.takes[s.takes.length - 1]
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

  return (
    <div className="ist-shell" data-testid="view-interactive-studio">
      {/* 顶部工具栏 */}
      <div className="ist-topbar">
        <div className="ist-topbar-group">
          <span className="panel-title" style={{ fontSize: 13.5 }}>🎮 互动影游分支工作台</span>
          <input
            className="input"
            style={{ width: 210 }}
            data-testid="interactive-title-input"
            value={story.title}
            onChange={(e) => updateStory((prev) => ({ ...prev, title: e.target.value }))}
            placeholder="互动影游标题..."
          />
          <select
            className="select"
            style={{ width: 220 }}
            data-testid="interactive-preset-select"
            value={selectedPresetId}
            onChange={(e) => setSelectedPresetId(e.target.value)}
          >
            {STORY_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-xs"
            data-testid="btn-interactive-load-preset"
            disabled={effectiveBusy}
            onClick={() => void handleLoadPreset()}
          >
            加载预设
          </button>
          <button
            type="button"
            className="btn btn-xs"
            data-testid="btn-interactive-import-shots"
            disabled={effectiveBusy || shots.length === 0}
            onClick={() => void handleImportFromShots()}
          >
            从分镜导入 ({shots.length})
          </button>
        </div>

        <div className="ist-topbar-group">
          <button
            type="button"
            className="btn btn-xs"
            data-testid="btn-interactive-save"
            disabled={effectiveBusy}
            onClick={() => void handleSaveStory()}
          >
            💾 保存影游
          </button>
          <button
            type="button"
            className="btn btn-xs btn-purple"
            data-testid="btn-interactive-validate"
            disabled={effectiveBusy}
            onClick={() => void handleValidateGraph()}
          >
            🔍 BFS 图校验
          </button>
          <button
            type="button"
            className="btn btn-xs btn-accent"
            data-testid="btn-interactive-export-html"
            disabled={effectiveBusy}
            onClick={() => void handleExportHtml(false)}
          >
            📦 导出离线 .html
          </button>
          <button
            type="button"
            className="btn btn-xs"
            disabled={effectiveBusy}
            onClick={() => void handleExportHtml(true)}
            title="选择指定目录另存离线可玩 HTML"
          >
            另存为...
          </button>
        </div>
      </div>

      {/* 三栏工作区 */}
      <div className="ist-layout">
        {/* 左栏：节点分支列表 + HUD 变量表 */}
        <aside className="ist-pane" data-testid="interactive-left-pane">
          <div className="panel-header">
            <span className="panel-title">分支节点 ({story.nodes.length})</span>
            <button type="button" className="btn btn-xs btn-accent" data-testid="btn-interactive-add-node" onClick={handleAddNode}>
              + 新增节点
            </button>
          </div>

          <div className="ist-pane-body">
            <div className="ist-node-list">
              {story.nodes.map((n) => {
                const isStart = story.startNodeId === n.id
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
                        {isStart && <span className="wb-pill green">起点</span>}
                        {n.isEnding && <span className="wb-pill purple">结局</span>}
                      </div>
                    </div>
                    <div className="ist-node-sub">
                      <span>{INTERACTION_STYLES.find((s) => s.id === n.interactionStyle)?.label || n.interactionStyle}</span>
                      <span>{n.isEnding ? n.endingTag || '完结' : `${n.choices.length} 分支`}</span>
                    </div>
                  </div>
                )
              })}
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <b style={{ fontSize: 12 }}>HUD 状态变量 ({story.variables.length})</b>
                <button type="button" className="btn btn-xs" data-testid="btn-interactive-add-var" onClick={handleAddVariable}>
                  + 变量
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
                        placeholder="显示名"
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
                        删
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <select
                        className="select"
                        style={{ width: 92 }}
                        value={v.type}
                        onChange={(e) => {
                          const t = e.target.value as 'number' | 'boolean' | 'string'
                          updateStory((prev) => ({
                            ...prev,
                            variables: prev.variables.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    type: t,
                                    initialValue: t === 'boolean' ? false : t === 'number' ? 0 : ''
                                  }
                                : item
                            )
                          }))
                        }}
                      >
                        <option value="number">数值</option>
                        <option value="boolean">布尔</option>
                        <option value="string">文本</option>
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
                        placeholder="初始值"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* 中栏：节点属性与选项条件/效果编辑器 */}
        <section className="ist-pane" data-testid="interactive-editor-pane">
          <div className="panel-header">
            <span className="panel-title">
              {selectedNode ? `编辑节点 · ${selectedNode.code} (${selectedNode.title})` : '请选择节点'}
            </span>
            {selectedNode && (
              <div style={{ display: 'flex', gap: 6 }}>
                {story.startNodeId !== selectedNode.id && (
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() => updateStory((prev) => ({ ...prev, startNodeId: selectedNode.id }))}
                  >
                    设为起点
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => resetSimulator(story, selectedNode.id)}
                >
                  ▶ 从此节点试玩
                </button>
                <button
                  type="button"
                  className="btn btn-xs"
                  style={{ color: 'var(--red)' }}
                  onClick={() => handleDeleteNode(selectedNode.id)}
                >
                  删除节点
                </button>
              </div>
            )}
          </div>

          <div className="ist-pane-body">
            {!selectedNode ? (
              <div style={{ color: 'var(--text-2)', textAlign: 'center', marginTop: 48 }}>请在左侧选择或新建节点</div>
            ) : (
              <>
                <div className="ist-section-box">
                  <div className="ist-section-title">
                    <span>剧情内容与角色设定</span>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 500, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(selectedNode.isEnding)}
                        onChange={(e) => updateNode(selectedNode.id, { isEnding: e.target.checked })}
                      />
                      设为结局节点
                    </label>
                  </div>

                  <div className="grid-3">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">节点编码</label>
                      <input
                        className="input"
                        value={selectedNode.code}
                        onChange={(e) => updateNode(selectedNode.id, { code: e.target.value })}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">节点标题</label>
                      <input
                        className="input"
                        data-testid="interactive-node-title-input"
                        value={selectedNode.title}
                        onChange={(e) => updateNode(selectedNode.id, { title: e.target.value })}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">说话角色</label>
                      <input
                        className="input"
                        value={selectedNode.speaker || ''}
                        onChange={(e) => updateNode(selectedNode.id, { speaker: e.target.value })}
                        placeholder="如：林汐 / 旁白"
                      />
                    </div>
                  </div>

                  {selectedNode.isEnding && (
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">结局徽章标签</label>
                      <input
                        className="input"
                        value={selectedNode.endingTag || ''}
                        onChange={(e) => updateNode(selectedNode.id, { endingTag: e.target.value })}
                        placeholder="例如：HE · 真相大白 / BE · 错失良机"
                      />
                    </div>
                  )}

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="field-label">台词 / 剧情描述</label>
                    <textarea
                      className="textarea"
                      style={{ minHeight: 68 }}
                      data-testid="interactive-node-dialogue-input"
                      value={selectedNode.dialogue}
                      onChange={(e) => updateNode(selectedNode.id, { dialogue: e.target.value })}
                    />
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="field-label">画面提示词 (Prompt)</label>
                    <textarea
                      className="textarea"
                      style={{ minHeight: 54 }}
                      value={selectedNode.prompt || ''}
                      onChange={(e) => updateNode(selectedNode.id, { prompt: e.target.value })}
                    />
                  </div>
                </div>

                <div className="ist-section-box">
                  <div className="ist-section-title">
                    <span>媒体绑定与互动样式</span>
                    {selectedNode.shotId && onOpenShotInVideo && (
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => onOpenShotInVideo(selectedNode.shotId!)}
                      >
                        去视频台编辑镜头 →
                      </button>
                    )}
                  </div>

                  <div className="grid-2">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">关联分镜镜头</label>
                      <select
                        className="select"
                        value={selectedNode.shotId || ''}
                        onChange={(e) => updateNode(selectedNode.id, { shotId: e.target.value || undefined })}
                      >
                        <option value="">不绑定镜头</option>
                        {shots.map((s) => (
                          <option key={s.id} value={s.id}>{s.code} · {s.title}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="field-label">关联项目资产</label>
                      <select
                        className="select"
                        value={selectedNode.assetId || ''}
                        onChange={(e) => updateNode(selectedNode.id, { assetId: e.target.value || undefined })}
                      >
                        <option value="">不绑定资产</option>
                        {assets.filter((a) => a.kind !== 'audio' && a.kind !== 'refmod').map((a) => (
                          <option key={a.id} value={a.id}>{a.name} ({a.kind})</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="field-label">互动交互样式</label>
                    <div className="ist-style-grid">
                      {INTERACTION_STYLES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          data-testid={`interactive-style-${st.id}`}
                          className={`ist-style-btn ${selectedNode.interactionStyle === st.id ? 'active' : ''}`}
                          onClick={() => updateNode(selectedNode.id, { interactionStyle: st.id })}
                        >
                          {st.icon} {st.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="ist-section-box">
                  <div className="ist-section-title">
                    <span>分支选项与条件效果编辑器 ({selectedNode.choices.length})</span>
                    <button
                      type="button"
                      className="btn btn-xs btn-accent"
                      data-testid="btn-interactive-add-choice"
                      onClick={handleAddChoice}
                    >
                      + 新增选项
                    </button>
                  </div>

                  {selectedNode.choices.length === 0 ? (
                    <div style={{ color: 'var(--text-2)', fontSize: 11.5 }}>
                      当前节点暂无分支选项。若这是剧情终点请勾选上方「设为结局节点」，否则请点击「+ 新增选项」。
                    </div>
                  ) : (
                    selectedNode.choices.map((ch, cIdx) => (
                      <div key={ch.id} className="ist-choice-card" data-testid={`interactive-choice-editor-${cIdx}`}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <span className="wb-pill">选项 #{cIdx + 1}</span>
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
                            删除选项
                          </button>
                        </div>

                        <div className="grid-2">
                          <div className="field" style={{ marginBottom: 0 }}>
                            <label className="field-label">选项文案</label>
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
                            <label className="field-label">跳转目标节点</label>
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
                            <label className="field-label">显示/解锁条件 (conditionExpr)</label>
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
                              placeholder="例如：trust >= 1 && has_key == true"
                            />
                          </div>
                          <div className="field" style={{ marginBottom: 0 }}>
                            <label className="field-label">触发状态变更 (effectExpr)</label>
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
                              placeholder="例如：trust += 1, has_key = true"
                            />
                          </div>
                        </div>

                        {selectedNode.interactionStyle === 'scene_hotspots' && (
                          <div className="grid-2">
                            <div className="field" style={{ marginBottom: 0 }}>
                              <label className="field-label">热点 X (%)</label>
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
                              <label className="field-label">热点 Y (%)</label>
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

        {/* 右栏：可执行交互模拟器 & BFS 图校验 */}
        <aside className="ist-pane" data-testid="interactive-simulator-pane">
          <div className="panel-header">
            <span className="panel-title">▶ 交互模拟器与图校验</span>
            <div style={{ display: 'flex', gap: 5 }}>
              <button
                type="button"
                className="btn btn-xs"
                data-testid="btn-interactive-reset-sim"
                onClick={() => resetSimulator(story)}
              >
                ↺ 重置试玩
              </button>
              <button
                type="button"
                className="btn btn-xs"
                disabled={effectiveBusy}
                onClick={() => void handleBackendSimulate()}
                title="使用后端 MCP 引擎回放当前路径"
              >
                校验路径
              </button>
            </div>
          </div>

          <div className="ist-pane-body">
            <div className="ist-sim-stage" data-testid="interactive-sim-stage">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="wb-pill accent">
                  {simNode ? `${simNode.code} · ${simNode.title}` : '未定位'}
                </span>
                <span style={{ fontSize: 10.5, color: 'var(--text-2)' }}>
                  路径步数: {simHistory.length}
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
                  <div style={{ textAlign: 'center', padding: 14, color: 'var(--text-1)', fontSize: 11.5, lineHeight: 1.5 }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-0)', marginBottom: 4 }}>
                      {INTERACTION_STYLES.find((s) => s.id === simNode?.interactionStyle)?.icon || '🎬'}{' '}
                      {simNode?.title || '互动舞台'}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-2)' }}>
                      {simNode?.prompt || '未绑定视频/图片，文字驱动试玩中'}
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
                          cursor: allowed ? 'pointer' : 'not-allowed'
                        }}
                      >
                        📍 {ch.label}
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
                      <b>🏁 抵达结局：{simNode.endingTag || simNode.title}</b>
                      <span>可点击右上角「↺ 重置试玩」探索其他条件分支。</span>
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
                            <span>
                              {simNode.interactionStyle === 'prop_drag'
                                ? `🧩 使用/拖拽：${ch.label}`
                                : simNode.interactionStyle === 'character_walk'
                                  ? `🚶 移动/前往：${ch.label}`
                                  : ch.label}
                            </span>
                            <span style={{ fontSize: 10, color: allowed ? 'var(--text-2)' : 'var(--red)' }}>
                              {allowed ? (ch.effectExpr || '→') : `锁定 (${ch.conditionExpr})`}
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
                <div style={{ fontWeight: 700 }}>
                  {validation.ok
                    ? `✓ BFS 图校验通过 (${validation.reachableCount}/${validation.totalNodes} 可达)`
                    : `⚠ BFS 图校验异常 (${validation.reachableCount}/${validation.totalNodes} 可达)`}
                </div>
                {validation.warnings.length === 0 ? (
                  <div>所有分支连通、无孤立节点、无断链与死端。</div>
                ) : (
                  validation.warnings.map((w, i) => <div key={i}>• {w}</div>)
                )}
              </div>
            )}

            {exportedHtmlPath && (
              <div className="ist-validation-box ok" data-testid="interactive-export-result">
                <div style={{ fontWeight: 700 }}>✓ 已导出单文件离线交互影游</div>
                <div style={{ wordBreak: 'break-all', fontSize: 10.5 }}>{exportedHtmlPath}</div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() => void window.directStudio.openPath(exportedHtmlPath)}
                  >
                    📂 打开文件所在位置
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
