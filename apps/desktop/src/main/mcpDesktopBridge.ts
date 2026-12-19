// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import { randomUUID } from 'crypto'
import {
  app,
  clipboard,
  dialog,
  shell,
  type BrowserWindow,
  type OpenDialogOptions,
  type SaveDialogOptions
} from 'electron'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { MCP_SSOT_TOOL_COUNT, resolveMcpToolAlias } from '../shared/mcpGeneratedCatalog'
import {
  buildMcpAboutPayload,
  mapMagicEngineToProvider,
  mapProviderToMagicEngine,
  mergeExportQueueSnapshots,
  normalizeMagicEffort,
  normalizePreviewBackendLabel,
  type PreviewBackendLabel
} from '../shared/mcpBridgeHelpers'
import type { DesktopExportQueue } from './exportQueue'
import type { DesktopFolderWatcher } from './folderWatcher'
import { loadMagicConfig, saveMagicConfig, type MagicProviderKind } from './magicOrchestrator'
import type { DesktopMcpAugmentResult, DesktopMcpToolDelegate, DesktopMcpToolResult } from './mcpServer'
import type { DesktopModelManager, ModelMirrorMode } from './modelManager'
import { resolveModelsDir } from './modelManager'
import { getEngineStatus, getNativeAddon } from './nativeBridge'
import type { TelaEngineManager } from './telaEngineManager'
import type { ModelPresetId } from '../shared/telaEngineTypes'
import type { DesktopUpdater } from './updater'

export interface DesktopMcpRendererRequest {
  requestId: string
  kind: 'manage_tabs' | 'manage_shortcuts'
  payload: Record<string, unknown>
}

export interface DesktopMcpRendererResponse {
  requestId: string
  ok: boolean
  data?: Record<string, unknown>
  error?: string
}

export interface DesktopMcpBridgeDeps {
  getMainWindow: () => BrowserWindow | null
  getRecoveryDir: () => string
  getExportQueue: () => DesktopExportQueue | null
  getModelManager: () => DesktopModelManager | null
  getFolderWatcher: () => DesktopFolderWatcher | null
  getUpdater: () => DesktopUpdater | null
  getTelaEngineManager?: () => TelaEngineManager | null
  onUiStatePatched: (patch: Record<string, unknown>) => void
}

interface PendingRendererCall {
  resolve: (res: DesktopMcpRendererResponse | null) => void
  timer: NodeJS.Timeout
}

export function createDesktopMcpBridge(deps: DesktopMcpBridgeDeps): {
  delegate: DesktopMcpToolDelegate
  handleRendererResponse: (resp: DesktopMcpRendererResponse) => void
  setRendererPreviewBackend: (backend: PreviewBackendLabel) => void
  getRendererPreviewBackend: () => PreviewBackendLabel
  cancelAllPending: () => void
} {
  const pending = new Map<string, PendingRendererCall>()
  let rendererPreviewBackend: PreviewBackendLabel = '2d'

  const cancelAllPending = (): void => {
    for (const [id, entry] of pending.entries()) {
      clearTimeout(entry.timer)
      entry.resolve(null)
      pending.delete(id)
    }
  }

  const handleRendererResponse = (resp: DesktopMcpRendererResponse): void => {
    if (!resp || typeof resp.requestId !== 'string') return
    const slot = pending.get(resp.requestId)
    if (!slot) return
    clearTimeout(slot.timer)
    pending.delete(resp.requestId)
    slot.resolve(resp)
  }

  const requestRenderer = (
    kind: DesktopMcpRendererRequest['kind'],
    payload: Record<string, unknown>,
    timeoutMs = 4000
  ): Promise<DesktopMcpRendererResponse | null> => {
    const win = deps.getMainWindow()
    if (!win || win.isDestroyed() || win.webContents.isLoading()) {
      return Promise.resolve(null)
    }
    const requestId = randomUUID()
    return new Promise<DesktopMcpRendererResponse | null>((resolvePromise) => {
      const timer = setTimeout(() => {
        if (pending.has(requestId)) {
          pending.delete(requestId)
          resolvePromise(null)
        }
      }, timeoutMs)
      pending.set(requestId, { resolve: resolvePromise, timer })
      try {
        win.webContents.send('mcp:desktop-request', { requestId, kind, payload } satisfies DesktopMcpRendererRequest)
      } catch {
        clearTimeout(timer)
        pending.delete(requestId)
        resolvePromise(null)
      }
    })
  }

  const listRecoverySnapshots = (): Array<Record<string, unknown>> => {
    const dir = deps.getRecoveryDir()
    if (!existsSync(dir)) return []
    const items: Array<Record<string, unknown>> = []
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.room')) continue
      const tabId = f.slice(0, -5)
      const roomPath = join(dir, f)
      const metaPath = join(dir, `${tabId}.meta.json`)
      let title = 'Untitled.room'
      let savedAt = 0
      try {
        if (existsSync(metaPath)) {
          const meta = JSON.parse(readFileSync(metaPath, 'utf-8')) as { title?: string; savedAt?: number }
          if (meta.title) title = meta.title
          if (typeof meta.savedAt === 'number') savedAt = meta.savedAt
        }
        if (!savedAt) savedAt = statSync(roomPath).mtimeMs
        items.push({ tab_id: tabId, title, saved_at: savedAt, bytes: statSync(roomPath).size })
      } catch {
        // skip unreadable recovery entry
      }
    }
    items.sort((a, b) => Number(b.saved_at || 0) - Number(a.saved_at || 0))
    return items
  }

  const clearRecoverySnapshots = (): number => {
    const dir = deps.getRecoveryDir()
    if (!existsSync(dir)) return 0
    let cleared = 0
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.room') && !f.endsWith('.meta.json')) continue
      try {
        unlinkSync(join(dir, f))
        if (f.endsWith('.room')) cleared += 1
      } catch {
        // ignore
      }
    }
    return cleared
  }

  const augmentedTools = new Set([
    'get_telemetry',
    'export_status',
    'organize_media',
    'model_manager',
    'set_ui_state',
    'get_hardware_and_tela_status',
    'manage_engine'
  ])

  const mergeTelaStatusSnapshot = (
    toolName: string,
    base: Record<string, unknown>,
    telaMgr: TelaEngineManager
  ): Record<string, unknown> => {
    const envCfg = String(process.env.DIRECTCUT_TELA_CONFIG_PATH || '').trim().toLowerCase()
    const isolatedDisabled = envCfg === 'none' || envCfg === 'disabled' || envCfg === 'off'
    const snap = telaMgr.getStatusSnapshot()
    const configured = isolatedDisabled ? false : snap.configured
    const activeVersion = snap.activeVersion?.version || (typeof base.activeVersion === 'string' ? base.activeVersion : '')
    const telaExe = configured ? snap.telaExeResolved || '' : (typeof base.telaExe === 'string' ? base.telaExe : '')

    // Preserve all C++ StudioMcpEngine discovery fields (gpu, imageModels, upscalerModels, videoCapabilities, discoveredCheckpoints, discoveredLoras, workers, _deprecation)
    const merged: Record<string, unknown> = {
      ...base,
      ok: base.ok !== false,
      action: typeof base.action === 'string' && base.action ? base.action : 'status',
      mode: 'desktop',
      configured,
      source: configured ? snap.telaExeSource : (typeof base.source === 'string' ? base.source : 'none'),
      telaExe,
      tela_exe: telaExe,
      activeVersion,
      active_version: activeVersion,
      model_dirs: [snap.modelsDir, ...snap.extraModelDirs].filter(Boolean),
      hf_mirror:
        snap.network.hfSourceMode === 'official'
          ? 'official'
          : snap.network.hfSourceMode === 'custom'
            ? 'custom'
            : snap.network.hfMirrorId || 'hf-mirror',
      hf_mirror_custom_url: snap.network.hfCustomUrlTemplate || '',
      proxy_url: snap.network.proxyUrl || '',
      agent_confirm_threshold_gb: snap.agentConfirmThresholdGb,
      accepted_licenses: Object.keys(snap.acceptedLicenses || {}),
      capabilities: snap.capabilities,
      queue: snap.queue,
      catalog_version: snap.catalogVersion,
      recommended_tela_version: snap.recommendedTelaVersion,
      config_path: snap.configPath
    }
    if (!configured && !merged.code) {
      merged.code = 'ENGINE_NOT_CONFIGURED'
      merged.hint =
        'Tela AI engine is not configured. Open Settings -> AI Engine to install or adopt a local tela.exe.'
    }
    if (toolName === 'get_hardware_and_tela_status' && !merged._deprecation) {
      const aliasMeta = resolveMcpToolAlias(toolName)
      if (aliasMeta) {
        merged._deprecation = {
          deprecated: true,
          old_name: aliasMeta.oldName,
          renamed_to: aliasMeta.targetName,
          remove_in: aliasMeta.removeIn,
          hint: aliasMeta.hint
        }
      }
    }
    return merged
  }

  const delegate: DesktopMcpToolDelegate = {
    shouldAugmentToolResult: (toolName: string) => augmentedTools.has(toolName),
    async interceptToolCall(toolName, args): Promise<DesktopMcpToolResult | null> {
      // Never swallow get_hardware_and_tela_status: let C++ StudioMcpEngine return gpu/imageModels/upscalerModels/videoCapabilities/discoveredCheckpoints/discoveredLoras/workers,
      // then enrich cleanly in augmentToolResult.
      if (toolName === 'get_hardware_and_tela_status') {
        return null
      }

      // #135 manage_engine -> Desktop TelaEngineManager (status passes through to C++ and is merged in augmentToolResult)
      if (toolName === 'manage_engine') {
        const attachDep = (payload: Record<string, unknown>): Record<string, unknown> => payload
        const telaMgr = deps.getTelaEngineManager?.() ?? null
        if (!telaMgr) return null // Graceful fallback to C++ headless manage_engine

        const action = typeof args.action === 'string' ? args.action.trim().toLowerCase() : 'status'

        if (action === 'status') {
          return null
        }

        if (action === 'list_tela_versions') {
          const versions = await telaMgr.listTelaVersions({ refreshRemote: false })
          return {
            ok: true,
            data: attachDep({
              ok: true,
              action: 'list_tela_versions',
              mode: 'desktop',
              count: versions.length,
              versions
            })
          }
        }

        if (action === 'list_models') {
          const snap = telaMgr.getStatusSnapshot()
          return {
            ok: true,
            data: attachDep({
              ok: true,
              action: 'list_models',
              mode: 'desktop',
              model_dirs: [snap.modelsDir, ...snap.extraModelDirs].filter(Boolean),
              agent_confirm_threshold_gb: snap.agentConfirmThresholdGb,
              count: snap.packs.length,
              model_packs: snap.packs
            })
          }
        }

        if (action === 'install_tela') {
          const version = typeof args.version === 'string' ? args.version.trim() : undefined
          const auth = telaMgr.checkDownloadAuthorization({
            includeTela: true,
            telaVersion: version,
            initiatedByAgent: true
          })
          if (auth.needsUserConfirmation) {
            const confirmationId = `confirm_${randomUUID().slice(0, 12)}`
            const win = deps.getMainWindow()
            const uiDispatched = Boolean(win && !win.isDestroyed())
            if (uiDispatched) {
              win!.webContents.send('engine:confirmation-required', {
                confirmationId,
                action: 'install_tela',
                version,
                authorization: auth
              })
            }
            return {
              ok: true,
              data: attachDep({
                ok: true,
                action: 'install_tela',
                status: 'PENDING_USER_CONFIRMATION',
                confirmation_id: confirmationId,
                reason: auth.reasons.join('+'),
                reasons: auth.reasons,
                total_download_gb: auth.totalGb,
                threshold_gb: auth.thresholdGb,
                licenses_to_accept: auth.pendingLicenses,
                ui_prompt_dispatched: uiDispatched,
                message: auth.reason
              })
            }
          }
          const res = await telaMgr.installTelaVersion({ version, initiatedByAgent: true })
          return { ok: res.ok, data: attachDep({ action: 'install_tela', mode: 'desktop', ...res }) }
        }

        if (action === 'activate_tela') {
          const version = typeof args.version === 'string' ? args.version.trim() : ''
          if (!version) {
            return { ok: false, data: attachDep({ ok: false, action, error: 'version is required for activate_tela.' }) }
          }
          const res = telaMgr.activateTelaVersion(version)
          return { ok: res.ok, data: attachDep({ action: 'activate_tela', mode: 'desktop', ...res }) }
        }

        if (action === 'download_models') {
          const packIds = Array.isArray(args.pack_ids)
            ? args.pack_ids.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            : undefined
          const rawPreset = typeof args.preset === 'string' ? args.preset.trim().toLowerCase() : ''
          const preset =
            rawPreset === 'minimal' || rawPreset === 'standard' || rawPreset === 'full'
              ? (rawPreset as ModelPresetId)
              : undefined
          if ((!packIds || packIds.length === 0) && !preset) {
            return {
              ok: false,
              data: attachDep({
                ok: false,
                action: 'download_models',
                error: 'download_models requires pack_ids or preset (minimal | full | upscale).'
              })
            }
          }
          const res = telaMgr.downloadModelPacks({
            packIds,
            preset,
            initiatedByAgent: true
          })
          if (res.needsUserConfirmation && res.authorization) {
            const confirmationId = `confirm_${randomUUID().slice(0, 12)}`
            const win = deps.getMainWindow()
            const uiDispatched = Boolean(win && !win.isDestroyed())
            if (uiDispatched) {
              win!.webContents.send('engine:confirmation-required', {
                confirmationId,
                action: 'download_models',
                packIds,
                preset,
                authorization: res.authorization
              })
            }
            return {
              ok: true,
              data: attachDep({
                ok: true,
                action: 'download_models',
                status: 'PENDING_USER_CONFIRMATION',
                confirmation_id: confirmationId,
                reason: res.authorization.reasons.join('+'),
                reasons: res.authorization.reasons,
                total_download_gb: res.authorization.totalGb,
                threshold_gb: res.authorization.thresholdGb,
                licenses_to_accept: res.authorization.pendingLicenses,
                ui_prompt_dispatched: uiDispatched,
                message: res.authorization.reason
              })
            }
          }
          return { ok: res.ok, data: attachDep({ action: 'download_models', mode: 'desktop', ...res }) }
        }

        if (action === 'cancel_download') {
          const taskId = typeof args.task_id === 'string' ? args.task_id.trim() : ''
          const canceled = taskId
            ? telaMgr.downloadEngine.cancelTask(taskId)
              ? 1
              : 0
            : telaMgr.downloadEngine.cancelAll()
          return {
            ok: true,
            data: attachDep({
              ok: true,
              action: 'cancel_download',
              mode: 'desktop',
              task_id: taskId,
              canceled
            })
          }
        }

        if (action === 'adopt') {
          const exePath = typeof args.tela_exe_path === 'string' ? args.tela_exe_path.trim() : ''
          const modelDir = typeof args.model_dir === 'string' ? args.model_dir.trim() : ''
          if (!exePath && !modelDir) {
            return {
              ok: false,
              data: attachDep({ ok: false, action: 'adopt', error: 'adopt requires tela_exe_path and/or model_dir.' })
            }
          }
          const out: Record<string, unknown> = { ok: true, action: 'adopt', mode: 'desktop' }
          if (exePath) {
            const r = telaMgr.adoptTelaExe(exePath, { activate: true })
            if (!r.ok) return { ok: false, data: attachDep({ ok: false, action: 'adopt', error: r.error }) }
            out.tela_entry = r.entry
            out.tela_exe = r.entry?.exePath
          }
          if (modelDir) {
            const scan = telaMgr.adoptModelDir(modelDir, { verifySha256InBackground: false })
            out.model_scan = scan
            out.model_dir = modelDir
          }
          return { ok: true, data: attachDep(out) }
        }

        if (action === 'set_config') {
          const applied: Record<string, unknown> = {}
          const netPatch: Record<string, unknown> = {}
          if (typeof args.hf_mirror === 'string' && args.hf_mirror.trim()) {
            const m = args.hf_mirror.trim().toLowerCase()
            if (m !== 'official' && m !== 'hf-mirror' && m !== 'custom') {
              return {
                ok: false,
                data: attachDep({ ok: false, action: 'set_config', error: 'hf_mirror must be official, hf-mirror or custom.' })
              }
            }
            if (m === 'official') {
              netPatch.hfSourceMode = 'official'
            } else if (m === 'custom') {
              netPatch.hfSourceMode = 'custom'
            } else {
              netPatch.hfSourceMode = 'mirror'
              netPatch.hfMirrorId = 'hf-mirror'
            }
            applied.hf_mirror = m
          }
          if (typeof args.hf_mirror_custom_url === 'string') {
            netPatch.hfCustomUrlTemplate = args.hf_mirror_custom_url.trim()
            applied.hf_mirror_custom_url = netPatch.hfCustomUrlTemplate
          }
          if (typeof args.hf_token === 'string') {
            netPatch.hfToken = args.hf_token.trim()
            applied.hf_token_configured = Boolean(args.hf_token.trim())
          }
          if (typeof args.proxy_url === 'string') {
            const pu = args.proxy_url.trim()
            netPatch.proxyUrl = pu
            netPatch.proxyMode = pu ? 'custom' : 'system'
            applied.proxy_url = pu
          }
          if (Object.keys(netPatch).length > 0) {
            telaMgr.updateNetworkSettings(netPatch)
          }
          if (typeof args.agent_confirm_threshold_gb === 'number' && Number.isFinite(args.agent_confirm_threshold_gb)) {
            const clamped = telaMgr.setAgentConfirmThresholdGb(args.agent_confirm_threshold_gb)
            applied.agent_confirm_threshold_gb = clamped
          }
          if (Array.isArray(args.model_dirs)) {
            const dirs = args.model_dirs.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            if (dirs.length > 0) {
              telaMgr.setModelDirectories(dirs[0], dirs.slice(1))
              applied.model_dirs = dirs
            }
          } else if (typeof args.model_dir === 'string' && args.model_dir.trim()) {
            telaMgr.setModelDirectories(args.model_dir.trim())
            applied.model_dir = args.model_dir.trim()
          }
          if (Object.keys(applied).length === 0) {
            return {
              ok: false,
              data: attachDep({ ok: false, action: 'set_config', error: 'Provide at least one config field.' })
            }
          }
          return { ok: true, data: attachDep({ ok: true, action: 'set_config', mode: 'desktop', applied }) }
        }

        return { ok: false, data: attachDep({ ok: false, action, error: `Unsupported manage_engine action: ${action}` }) }
      }

      // #68 manage_tabs
      if (toolName === 'manage_tabs') {
        const action = typeof args.action === 'string' ? args.action : 'list'
        if (action === 'list_recovery') {
          const snapshots = listRecoverySnapshots()
          return {
            ok: true,
            data: {
              ok: true,
              action: 'list_recovery',
              mode: 'desktop',
              recovery_dir: deps.getRecoveryDir(),
              count: snapshots.length,
              snapshots,
              recovery_files: snapshots
            }
          }
        }
        if (action === 'clear_recovery') {
          const cleared = clearRecoverySnapshots()
          return {
            ok: true,
            data: {
              ok: true,
              action: 'clear_recovery',
              mode: 'desktop',
              recovery_dir: deps.getRecoveryDir(),
              cleared,
              recovery_files: []
            }
          }
        }
        const resp = await requestRenderer('manage_tabs', args)
        if (!resp) return null // Graceful fallback to C++ single-tab handler when renderer is unavailable
        return {
          ok: resp.ok,
          data: resp.data ?? { ok: resp.ok, error: resp.error || 'Tab operation failed' }
        }
      }

      // #71 manage_shortcuts
      if (toolName === 'manage_shortcuts') {
        const resp = await requestRenderer('manage_shortcuts', args)
        if (!resp) return null // Graceful fallback to C++ shortcut store when renderer is unavailable
        return {
          ok: resp.ok,
          data: resp.data ?? { ok: resp.ok, error: resp.error || 'Shortcut operation failed' }
        }
      }

      // #72 app_updater
      if (toolName === 'app_updater') {
        const action = typeof args.action === 'string' ? args.action : 'status'
        const updater = deps.getUpdater()
        if (action === 'about') {
          const eng = getEngineStatus() as unknown as Record<string, unknown>
          return {
            ok: true,
            data: buildMcpAboutPayload(String(eng.version || '2.0.0'), eng, MCP_SSOT_TOOL_COUNT)
          }
        }
        if (!updater) {
          return { ok: false, data: { ok: false, action, error: 'Desktop updater not initialized' } }
        }
        const formatUpdater = (actionName: string, st: ReturnType<DesktopUpdater['getStatus']>): Record<string, unknown> => ({
          ok: true,
          action: actionName,
          mode: 'desktop',
          ...st,
          version: st.currentVersion,
          current_version: st.currentVersion,
          auto_check: st.autoCheck,
          update_available: st.state === 'available' || st.state === 'downloading' || st.state === 'downloaded',
          packaged: !st.testOrDevMode
        })
        if (action === 'status') {
          return { ok: true, data: formatUpdater('status', updater.getStatus()) }
        }
        if (action === 'check') {
          const st = await updater.checkForUpdates()
          return { ok: true, data: { ...formatUpdater('check', st), checked: true } }
        }
        if (action === 'set_auto_check') {
          const enabled = args.enabled !== false
          const st = updater.setAutoCheck(enabled)
          return { ok: true, data: formatUpdater('set_auto_check', st) }
        }
        if (action === 'download') {
          const st = await updater.downloadUpdate()
          return { ok: true, data: formatUpdater('download', st) }
        }
        if (action === 'install') {
          const st = updater.getStatus()
          if (st.testOrDevMode || st.state !== 'downloaded') {
            return {
              ok: true,
              data: {
                ...formatUpdater('install', st),
                installed: false,
                safe_blocked: true,
                reason: st.testOrDevMode
                  ? 'Install skipped in test/dev mode to keep Electron session alive'
                  : 'No downloaded update installer ready',
                status: st
              }
            }
          }
          const res = updater.installUpdate()
          return { ok: res.ok, data: { action: 'install', mode: 'desktop', ...res } }
        }
        return { ok: false, data: { ok: false, action, error: `Unsupported app_updater action: ${action}` } }
      }

      // #67 magic_director (desktop config sync; plan/run/compile_slots pass through directly to C++ DAG engine)
      if (toolName === 'magic_director') {
        const action = typeof args.action === 'string' ? args.action : 'plan'
        if (action === 'get_config') {
          const cfg = loadMagicConfig()
          const engineMode = mapProviderToMagicEngine(cfg.provider)
          return {
            ok: true,
            data: {
              ok: true,
              action: 'get_config',
              engine_mode: engineMode,
              magic_engine: engineMode,
              provider: cfg.provider,
              effort: cfg.effort,
              magic_effort: cfg.effort,
              model: cfg.model,
              base_url: cfg.baseUrl,
              preview_in_draft: cfg.previewInDraft,
              swarm_enabled: cfg.swarmEnabled,
              config: {
                engine_mode: engineMode,
                effort: cfg.effort,
                model: cfg.model,
                base_url: cfg.baseUrl
              }
            }
          }
        }
        if (action === 'set_config') {
          const cur = loadMagicConfig()
          const patch: Partial<ReturnType<typeof loadMagicConfig>> = {}
          const applied: Record<string, unknown> = {}
          const uiPatch: Record<string, unknown> = {}
          if (args.engine_mode === 'local' || args.engine_mode === 'cli' || args.engine_mode === 'api') {
            patch.provider = mapMagicEngineToProvider(args.engine_mode, cur.provider) as MagicProviderKind
            uiPatch.magic_engine = args.engine_mode
            applied.engine_mode = args.engine_mode
          }
          if (args.effort === 'low' || args.effort === 'medium' || args.effort === 'high') {
            patch.effort = normalizeMagicEffort(args.effort)
            uiPatch.magic_effort = patch.effort
            applied.effort = patch.effort
          }
          if (typeof args.model === 'string') {
            patch.model = args.model.trim()
            applied.model = patch.model
          }
          if (typeof args.base_url === 'string') {
            patch.baseUrl = args.base_url.trim()
            applied.base_url = patch.baseUrl
          }
          if (typeof args.preview_in_draft === 'boolean') {
            patch.previewInDraft = args.preview_in_draft
            applied.preview_in_draft = patch.previewInDraft
          }
          if (typeof args.swarm_enabled === 'boolean') {
            patch.swarmEnabled = args.swarm_enabled
            applied.swarm_enabled = patch.swarmEnabled
          }
          if (Object.keys(applied).length === 0) {
            return {
              ok: false,
              data: { ok: false, action: 'set_config', error: 'Provide engine_mode, effort, model or base_url for set_config.' }
            }
          }

          const saved = saveMagicConfig(patch)
          const resolvedMode = mapProviderToMagicEngine(saved.provider)
          uiPatch.magic_engine = resolvedMode
          uiPatch.magic_effort = saved.effort
          deps.onUiStatePatched(uiPatch)
          try {
            getNativeAddon()?.syncUiState?.(JSON.stringify(uiPatch))
          } catch {
            // ignore optional native sync error
          }
          return {
            ok: true,
            data: {
              ok: true,
              action: 'set_config',
              applied,
              engine_mode: resolvedMode,
              magic_engine: resolvedMode,
              provider: saved.provider,
              effort: saved.effort,
              magic_effort: saved.effort,
              model: saved.model,
              base_url: saved.baseUrl,
              preview_in_draft: saved.previewInDraft,
              swarm_enabled: saved.swarmEnabled,
              config: {
                engine_mode: resolvedMode,
                effort: saved.effort,
                model: saved.model,
                base_url: saved.baseUrl
              }
            }
          }
        }
        return null
      }

      // #33 export_status: default_dir & show_in_folder native desktop parity
      if (toolName === 'export_status') {
        const action = typeof args.action === 'string' ? args.action.trim().toLowerCase() : ''
        if (action === 'default_dir') {
          const defDir = join(app.getPath('videos'), 'DirectCut')
          const normalized = defDir.replace(/\\/g, '/')
          return {
            ok: true,
            data: {
              ok: true,
              action: 'default_dir',
              mode: 'desktop',
              path: normalized,
              exists: existsSync(defDir)
            }
          }
        }
        if (action === 'show_in_folder') {
          const dryRun = args.dry_run === true
          if (dryRun) return null
          const queue = deps.getExportQueue()
          let targetPath = typeof args.path === 'string' ? args.path.trim() : ''
          const jobId = typeof args.job_id === 'string' ? args.job_id.trim() : ''
          if (!targetPath && queue) {
            const snap = queue.getSnapshot()
            const matched = jobId
              ? snap.find((j) => j.jobId.toLowerCase() === jobId.toLowerCase() && j.outputPath)
              : snap.find((j) => j.status === 'done' && j.outputPath) ?? snap.find((j) => Boolean(j.outputPath))
            if (matched?.outputPath) targetPath = matched.outputPath
          }
          if (!targetPath) return null // fallback to native exports_ history or clean error
          const resolved = resolve(targetPath)
          if (!existsSync(resolved)) {
            return {
              ok: false,
              data: { ok: false, action: 'show_in_folder', error: `Export file or folder not found: ${targetPath}` }
            }
          }
          const isDir = statSync(resolved).isDirectory()
          const openOs = args.open_os !== false
          let revealed = false
          if (openOs) {
            if (isDir) {
              const openErr = await shell.openPath(resolved)
              revealed = !openErr
            } else {
              revealed = queue ? queue.showInFolder(resolved) : (shell.showItemInFolder(resolved), true)
            }
          }
          return {
            ok: true,
            data: {
              ok: true,
              action: 'show_in_folder',
              mode: 'desktop',
              path: resolved.replace(/\\/g, '/'),
              parent_dir: (isDir ? resolved : dirname(resolved)).replace(/\\/g, '/'),
              is_dir: isDir,
              exists: true,
              revealed,
              dry_run: false
            }
          }
        }
      }

      // #66 model_manager: open_folder native desktop parity
      if (toolName === 'model_manager') {
        const action = typeof args.action === 'string' ? args.action.trim().toLowerCase() : ''
        if (action === 'open_folder') {
          const dryRun = args.dry_run === true
          if (dryRun) return null
          const dir = resolveModelsDir()
          mkdirSync(dir, { recursive: true })
          const openOs = args.open_os !== false
          const mgr = deps.getModelManager()
          let opened = false
          if (openOs) {
            opened = mgr ? mgr.openModelsFolder() : !(await shell.openPath(dir))
          }
          return {
            ok: true,
            data: {
              ok: true,
              action: 'open_folder',
              mode: 'desktop',
              models_dir: dir.replace(/\\/g, '/'),
              exists: existsSync(dir),
              opened,
              dry_run: false
            }
          }
        }
      }

      // #54 set_ui_state: OS GUI parity actions (clipboard_text, reveal_path, 12 native Electron dialogs)
      if (toolName === 'set_ui_state') {
        const hasClipboard = typeof args.clipboard_text === 'string'
        const hasReveal = typeof args.reveal_path === 'string'
        const hasDialog = typeof args.dialog === 'string'
        const dryRun = args.dry_run === true
        if ((hasClipboard || hasReveal || hasDialog) && !dryRun) {
          const osKeys = new Set([
            'clipboard_text',
            'reveal_path',
            'dialog',
            'dialog_default_path',
            'dialog_title',
            'open_os',
            'dry_run'
          ])
          const uiPatch: Record<string, unknown> = {}
          for (const [k, v] of Object.entries(args)) {
            if (!osKeys.has(k)) uiPatch[k] = v
          }
          if (Object.keys(uiPatch).length > 0) {
            deps.onUiStatePatched(uiPatch)
            try {
              getNativeAddon()?.syncUiState?.(JSON.stringify(uiPatch))
            } catch {
              // ignore optional native sync error
            }
          }

          const osActions: Record<string, unknown> = {}

          if (hasClipboard) {
            const ctext = String(args.clipboard_text)
            clipboard.writeText(ctext)
            osActions.clipboard = {
              ok: true,
              mode: 'desktop',
              dry_run: false,
              written: true,
              bytes: Buffer.byteLength(ctext, 'utf8')
            }
          }

          if (hasReveal) {
            const rp = String(args.reveal_path).trim()
            if (!rp) {
              return { ok: false, data: { ok: false, error: 'reveal_path must be a non-empty local path.' } }
            }
            const resolved = resolve(rp)
            if (!existsSync(resolved)) {
              return { ok: false, data: { ok: false, error: `Path not found for reveal_path: ${rp}` } }
            }
            const isDir = statSync(resolved).isDirectory()
            const openOs = args.open_os !== false
            let revealed = false
            if (openOs) {
              if (isDir) {
                const openErr = await shell.openPath(resolved)
                revealed = !openErr
              } else {
                shell.showItemInFolder(resolved)
                revealed = true
              }
            }
            osActions.reveal = {
              ok: true,
              mode: 'desktop',
              path: resolved.replace(/\\/g, '/'),
              parent_dir: (isDir ? resolved : dirname(resolved)).replace(/\\/g, '/'),
              is_dir: isDir,
              exists: true,
              revealed,
              dry_run: false
            }
          }

          if (hasDialog) {
            const dlg = String(args.dialog).trim().toLowerCase()
            const defaultPath =
              typeof args.dialog_default_path === 'string' && args.dialog_default_path.trim()
                ? args.dialog_default_path.trim()
                : undefined
            const customTitle =
              typeof args.dialog_title === 'string' && args.dialog_title.trim()
                ? args.dialog_title.trim()
                : undefined
            const win = deps.getMainWindow()
            const parentWin = win && !win.isDestroyed() ? win : undefined

            const libExts =
              process.platform === 'win32' ? ['dll'] : process.platform === 'darwin' ? ['dylib'] : ['so']
            const exeExts = process.platform === 'win32' ? ['exe', 'cmd', 'bat'] : ['*']

            const showOpen = async (opts: OpenDialogOptions): Promise<{ canceled: boolean; paths: string[] }> => {
              const res = parentWin ? await dialog.showOpenDialog(parentWin, opts) : await dialog.showOpenDialog(opts)
              return {
                canceled: res.canceled,
                paths: res.canceled ? [] : res.filePaths.map((p) => p.replace(/\\/g, '/'))
              }
            }
            const showSave = async (opts: SaveDialogOptions): Promise<{ canceled: boolean; paths: string[] }> => {
              const res = parentWin ? await dialog.showSaveDialog(parentWin, opts) : await dialog.showSaveDialog(opts)
              const fp = !res.canceled && res.filePath ? res.filePath.replace(/\\/g, '/') : ''
              return { canceled: res.canceled || !fp, paths: fp ? [fp] : [] }
            }

            let dlgRes: { canceled: boolean; paths: string[] } | null = null
            switch (dlg) {
              case 'open_project':
                dlgRes = await showOpen({
                  title: customTitle || 'Open DirectCut Project',
                  defaultPath,
                  filters: [{ name: 'DirectCut / Room Project', extensions: ['dcut', 'room', 'cutplay'] }],
                  properties: ['openFile']
                })
                break
              case 'save_project':
                dlgRes = await showSave({
                  title: customTitle || 'Save DirectCut Project',
                  defaultPath: defaultPath || 'Untitled.dcut',
                  filters: [
                    { name: 'DirectCut Project (.dcut)', extensions: ['dcut'] },
                    { name: 'Room Project (.room)', extensions: ['room'] }
                  ]
                })
                break
              case 'import_media':
                dlgRes = await showOpen({
                  title: customTitle || 'Import Media',
                  defaultPath,
                  filters: [
                    {
                      name: 'Media Files',
                      extensions: [
                        'mp4', 'mov', 'mkv', 'webm', 'avi', 'mxf', 'ts', 'mts', 'm2ts',
                        'wav', 'mp3', 'aac', 'm4a', 'flac', 'ogg', 'opus',
                        'png', 'jpg', 'jpeg', 'webp'
                      ]
                    }
                  ],
                  properties: ['openFile', 'multiSelections']
                })
                break
              case 'pick_cube':
                dlgRes = await showOpen({
                  title: customTitle || 'Import 3D LUT (.cube)',
                  defaultPath,
                  filters: [{ name: '3D LUT', extensions: ['cube'] }],
                  properties: ['openFile']
                })
                break
              case 'import_captions':
                dlgRes = await showOpen({
                  title: customTitle || 'Import Captions (.srt / .vtt)',
                  defaultPath,
                  filters: [{ name: 'Subtitles', extensions: ['srt', 'vtt'] }],
                  properties: ['openFile']
                })
                break
              case 'export_captions':
                dlgRes = await showSave({
                  title: customTitle || 'Export Captions',
                  defaultPath: defaultPath || 'captions.srt',
                  filters: [
                    { name: 'SubRip (.srt)', extensions: ['srt'] },
                    { name: 'WebVTT (.vtt)', extensions: ['vtt'] }
                  ]
                })
                break
              case 'pick_watch_dir':
                dlgRes = await showOpen({
                  title: customTitle || 'Mount Local Media Folder (Watch Folder)',
                  defaultPath,
                  properties: ['openDirectory']
                })
                break
              case 'pick_export_dir':
                dlgRes = await showOpen({
                  title: customTitle || 'Select Export Folder',
                  defaultPath: defaultPath || join(app.getPath('videos'), 'DirectCut'),
                  properties: ['openDirectory', 'createDirectory']
                })
                break
              case 'pick_whisper_bin':
                dlgRes = await showOpen({
                  title: customTitle || 'Select whisper.cpp CLI Executable',
                  defaultPath,
                  filters: [{ name: 'Executable', extensions: exeExts }],
                  properties: ['openFile']
                })
                break
              case 'pick_whisper_model':
                dlgRes = await showOpen({
                  title: customTitle || 'Select Local AI Model (.bin / .gguf / .onnx)',
                  defaultPath,
                  filters: [{ name: 'AI Model', extensions: ['bin', 'gguf', 'onnx'] }],
                  properties: ['openFile']
                })
                break
              case 'pick_onnx_runtime':
                dlgRes = await showOpen({
                  title: customTitle || 'Select ONNX Runtime Shared Library',
                  defaultPath,
                  filters: [{ name: 'ONNX Runtime Library', extensions: libExts }],
                  properties: ['openFile']
                })
                break
              case 'pick_sherpa_runtime':
                dlgRes = await showOpen({
                  title: customTitle || 'Select sherpa-onnx C-API Shared Library',
                  defaultPath,
                  filters: [{ name: 'sherpa-onnx Library', extensions: libExts }],
                  properties: ['openFile']
                })
                break
              default:
                return {
                  ok: false,
                  data: {
                    ok: false,
                    error:
                      'dialog is open_project, save_project, import_media, pick_cube, import_captions, export_captions, pick_watch_dir, pick_export_dir, pick_whisper_bin, pick_whisper_model, pick_onnx_runtime or pick_sherpa_runtime.'
                  }
                }
            }

            osActions.dialog = {
              ok: true,
              mode: 'desktop',
              dialog: dlg,
              dry_run: false,
              canceled: dlgRes.canceled,
              paths: dlgRes.paths,
              path: dlgRes.paths[0] ?? ''
            }
          }

          return {
            ok: true,
            data: {
              ok: true,
              mode: 'desktop',
              applied: uiPatch,
              os_actions: osActions
            }
          }
        }
      }

      return null
    },

    async augmentToolResult(
      toolName,
      args,
      nativeData,
      nativeIsError,
      ctx
    ): Promise<DesktopMcpAugmentResult | null> {
      const base = nativeData ? { ...nativeData } : {}
      const addon = getNativeAddon()
      const isDraft = Boolean(ctx?.draftToken)
      const blockSideEffects = nativeIsError || isDraft

      // #135 manage_engine(status) & legacy alias get_hardware_and_tela_status: merge Desktop TelaEngineManager snapshot into C++ StudioMcpEngine payload
      if (
        toolName === 'get_hardware_and_tela_status' ||
        (toolName === 'manage_engine' &&
          (typeof args.action !== 'string' || args.action.trim().toLowerCase() === 'status'))
      ) {
        const telaMgr = deps.getTelaEngineManager?.() ?? null
        if (!telaMgr) return null
        const merged = mergeTelaStatusSnapshot(toolName, base, telaMgr)
        return { data: merged, ...(nativeIsError && !base.error ? { clearError: true } : {}) }
      }

      // #69 get_telemetry: merge desktop WebGL2-PBO backend, live audio meters, enhance progress & transport stats
      if (toolName === 'get_telemetry') {
        if (nativeIsError) return null
        const action = typeof args.action === 'string' ? args.action : 'all'
        if (action === 'set_preview_options') {
          if (!isDraft && typeof args.hdr16f_preview === 'boolean') {
            try {
              addon?.setHdr16fPreview?.(args.hdr16f_preview)
            } catch {
              // ignore
            }
          }
        }
        if (action === 'all' || action === 'audio_meters') {
          try {
            const meters = addon?.getAudioMeters?.()
            if (meters) {
              const prevAudio =
                base.audio_meters && typeof base.audio_meters === 'object'
                  ? (base.audio_meters as Record<string, unknown>)
                  : {}
              base.audio_meters = { ...prevAudio, ...meters }
            }
          } catch {
            // ignore
          }
        }
        if (action === 'all' || action === 'enhance_progress') {
          try {
            const assetId = typeof args.asset_id === 'string' ? args.asset_id : undefined
            const prog = addon?.getEnhanceProgress?.(assetId)
            if (prog) {
              const prevEnh =
                base.enhance_progress && typeof base.enhance_progress === 'object'
                  ? (base.enhance_progress as Record<string, unknown>)
                  : {}
              base.enhance_progress = { ...prevEnh, ...prog }
            }
          } catch {
            // ignore
          }
        }
        if (action === 'all' || action === 'preview_transport' || action === 'set_preview_options') {
          const prevTransport =
            base.preview_transport && typeof base.preview_transport === 'object'
              ? (base.preview_transport as Record<string, unknown>)
              : {}
          let addonStats: Record<string, unknown> = {}
          try {
            const st = addon?.getPreviewTransportStats?.()
            if (st && typeof st === 'object') addonStats = st
          } catch {
            // ignore
          }
          base.preview_transport = {
            ...prevTransport,
            ...addonStats,
            renderer_backend: rendererPreviewBackend,
            webgl2_pbo: rendererPreviewBackend === 'webgl2-pbo'
          }
        }
        base.renderer_preview_backend = rendererPreviewBackend
        return { data: base }
      }

      // #30 export_status: fuse DesktopExportQueue with headless native export jobs
      if (toolName === 'export_status') {
        const queue = deps.getExportQueue()
        if (!queue) return null
        const action = typeof args.action === 'string' ? args.action : args.job_id ? 'status' : 'list'
        if (action === 'default_dir' || action === 'show_in_folder') return null
        const jobId = typeof args.job_id === 'string' ? args.job_id.trim() : ''

        if (action === 'clear_finished') {
          if (blockSideEffects) return null
          const remaining = queue.clearFinished()
          const nativeJobs = Array.isArray(base.jobs) ? (base.jobs as Array<Record<string, unknown>>) : []
          base.ok = true
          base.action = 'clear_finished'
          base.jobs = mergeExportQueueSnapshots(nativeJobs, remaining as unknown as Array<Record<string, unknown>>)
          base.desktop_queue_count = remaining.length
          return { data: base }
        }

        if ((action === 'cancel' || args.cancel === true) && jobId) {
          if (isDraft) return null
          const canceledDesktop = queue.cancel(jobId)
          if (canceledDesktop) {
            base.ok = true
            base.action = 'cancel'
            base.cancelled = true
            base.job_id = jobId
            return { data: base, clearError: true }
          }
          if (nativeIsError) return null
        }

        const desktopJobs = queue.getSnapshot() as unknown as Array<Record<string, unknown>>
        if (action === 'list' || (!jobId && action !== 'cancel' && args.cancel !== true)) {
          if (nativeIsError) return null
          const nativeJobs = Array.isArray(base.jobs) ? (base.jobs as Array<Record<string, unknown>>) : []
          base.ok = true
          base.action = 'list'
          base.jobs = mergeExportQueueSnapshots(nativeJobs, desktopJobs)
          base.count = (base.jobs as unknown[]).length
          return { data: base }
        }

        const matchedDesktop = desktopJobs.find((j) => j.jobId === jobId)
        if (matchedDesktop) {
          return {
            data: { ...base, ...matchedDesktop, ok: true, job_id: jobId },
            clearError: true
          }
        }
        return null
      }

      // #57 organize_media: drive OS FSWatcher for watch_disk / unwatch_disk / list_watched
      if (toolName === 'organize_media') {
        const watcher = deps.getFolderWatcher()
        const action = typeof args.action === 'string' ? args.action : ''
        if (!watcher) return null
        if (action === 'watch_disk') {
          if (blockSideEffects) return null
          const folderId = String(args.folder_id ?? base.folder_id ?? '').trim()
          const diskPath = String(args.disk_path ?? base.disk_path ?? '').trim()
          const name = String(args.folder_name ?? args.name ?? base.folder_name ?? base.name ?? folderId ?? diskPath).trim()
          if (folderId && diskPath) {
            watcher.addWatchedFolder({ id: folderId, name, diskPath })
          }
          const watched = watcher.getWatchedFolders()
          base.desktop_watched = watched
          base.active_watcher_count = watched.filter((w) => w.active).length
          return { data: base }
        }
        if (action === 'unwatch_disk') {
          if (blockSideEffects) return null
          const folderId = String(args.folder_id ?? base.folder_id ?? '').trim()
          if (folderId) {
            watcher.unwatchFolder(folderId)
          } else if (args.all === true) {
            watcher.unwatchAll()
          }
          const watched = watcher.getWatchedFolders()
          base.desktop_watched = watched
          base.active_watcher_count = watched.filter((w) => w.active).length
          return { data: base }
        }
        if (action === 'list_watched') {
          if (nativeIsError) return null
          const watched = watcher.getWatchedFolders()
          base.desktop_watched = watched
          base.active_watcher_count = watched.filter((w) => w.active).length
          return { data: base }
        }
        return null
      }

      // #66 model_manager: keep DesktopModelManager prefs & shared registry mirror/ORT DLL 100% in sync
      if (toolName === 'model_manager') {
        if (blockSideEffects) return null
        const mgr = deps.getModelManager()
        const action = typeof args.action === 'string' ? args.action : ''
        if (!mgr) return null
        if (action === 'set_mirror') {
          const rawMirror = String(args.mirror ?? base.mirror ?? 'official')
          const mirror: ModelMirrorMode = rawMirror === 'hf-mirror' ? 'hf-mirror' : 'official'
          const snap = mgr.setMirror(mirror)
          base.mirror = snap.mirror
          return { data: base }
        }
        if (action === 'set_onnx_runtime') {
          const dllPath = typeof args.dll_path === 'string' ? args.dll_path : ''
          const res = mgr.setOnnxRuntimePath(dllPath)
          base.onnxRuntime = res.snapshot.onnxRuntime
          return { data: base }
        }
        return null
      }

      // #54 set_ui_state: persist magic_engine / magic_effort changes to MagicConfig when mutated via MCP
      if (toolName === 'set_ui_state') {
        if (blockSideEffects) return null
        const cur = loadMagicConfig()
        const patch: Partial<ReturnType<typeof loadMagicConfig>> = {}
        let shouldSave = false
        if (args.magic_engine === 'local' || args.magic_engine === 'cli' || args.magic_engine === 'api') {
          patch.provider = mapMagicEngineToProvider(args.magic_engine, cur.provider) as MagicProviderKind
          shouldSave = true
        }
        if (args.magic_effort === 'low' || args.magic_effort === 'medium' || args.magic_effort === 'high') {
          patch.effort = args.magic_effort
          shouldSave = true
        }
        if (shouldSave) saveMagicConfig(patch)
        return null
      }

      return null
    }
  }

  return {
    delegate,
    handleRendererResponse,
    setRendererPreviewBackend: (b: PreviewBackendLabel) => {
      rendererPreviewBackend = normalizePreviewBackendLabel(b)
    },
    getRendererPreviewBackend: () => rendererPreviewBackend,
    cancelAllPending
  }
}
