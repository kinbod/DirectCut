// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import type {
  ExplainedFailure,
  FailureCategory,
  FailureFixAction,
  FailureFixSuggestion
} from './spendDeskTypes'

export type FailureExplainLang = 'zh' | 'en' | 'ja' | 'ko'

interface LocalizedCopy {
  title: string
  explanation: string
  suggestions: string[]
  fixLabels: Partial<Record<FailureFixAction, string>>
}

interface FailureRule {
  category: FailureCategory
  patterns: RegExp[]
  fixes: FailureFixAction[]
  copy: {
    zh: LocalizedCopy
    en: LocalizedCopy
    ja?: Pick<LocalizedCopy, 'title'>
    ko?: Pick<LocalizedCopy, 'title'>
  }
}

const DEFAULT_FIX_LABELS_ZH: Record<FailureFixAction, string> = {
  switch_low_vram: '切换低显存模式',
  restart_tela_worker: '重启渲染进程',
  open_engine_settings: '打开引擎设置',
  open_model_manager: '打开模型管理',
  open_storage_settings: '打开存储设置',
  open_spend_settings: '打开预算设置',
  approve_spend: '确认本次花费',
  open_providers_settings: '打开算力通道设置',
  retry_render: '重试渲染',
  auto_fix_prompt: '自动修复提示词'
}

const DEFAULT_FIX_LABELS_EN: Record<FailureFixAction, string> = {
  switch_low_vram: 'Switch to Low VRAM',
  restart_tela_worker: 'Restart Render Worker',
  open_engine_settings: 'Open Engine Settings',
  open_model_manager: 'Open Model Manager',
  open_storage_settings: 'Open Storage Settings',
  open_spend_settings: 'Open Spend Settings',
  approve_spend: 'Approve Spend',
  open_providers_settings: 'Open Provider Settings',
  retry_render: 'Retry Render',
  auto_fix_prompt: 'Auto-Fix Prompt'
}

const FAILURE_RULES: FailureRule[] = [
  {
    category: 'spend_limit_blocked',
    patterns: [
      /SPEND_CONFIRMATION_REQUIRED/i,
      /spend[_\s-]?limit/i,
      /daily[_\s-]?budget/i,
      /per[_\s-]?step[_\s-]?limit/i,
      /budget[_\s-]?(exceeded|blocked|gate)/i,
      /预算超限|预算熔断|花费确认/
    ],
    fixes: ['open_spend_settings', 'approve_spend'],
    copy: {
      zh: {
        title: '已触发预算确认保护',
        explanation: '本次调用会产生外部计费或超过当前预算阈值，已被消费台暂停等待你确认。',
        suggestions: [
          '核对预估费用与单步/每日上限后决定是否批准本次执行。',
          '如需改用免费路径，可切换回本地引擎重新运行。'
        ],
        fixLabels: {}
      },
      en: {
        title: 'Blocked by Spend Budget Guard',
        explanation: 'This step may incur remote charges or exceeds your current budget limit, so it is waiting for confirmation.',
        suggestions: [
          'Review the estimated cost and your per-step or daily limit before approving.',
          'Switch to a local provider if you want to run this step for free.'
        ],
        fixLabels: {}
      },
      ja: { title: '予算保護により一時停止しました' },
      ko: { title: '예산 보호로 인해 일시 중지되었습니다' }
    }
  },
  {
    category: 'oom_vram',
    patterns: [
      /CUDA out of memory/i,
      /out of memory/i,
      /\bOOM\b/i,
      /VRAM/i,
      /cublas.*alloc/i,
      /torch\.cuda\.OutOfMemoryError/i,
      /DirectML.*(out of memory|memory)/i,
      /DXGI_ERROR_DEVICE_REMOVED/i,
      /allocation.*failed.*gpu/i,
      /显存不足|爆显存/
    ],
    fixes: ['switch_low_vram', 'restart_tela_worker'],
    copy: {
      zh: {
        title: '显存不足（OOM）',
        explanation: '当前渲染任务需要的显存超过显卡可用容量，导致推理中断。',
        suggestions: [
          '开启低显存模式，或调低分辨率、时长与候选数量。',
          '先重启渲染进程释放残留显存占用，再重新尝试。'
        ],
        fixLabels: {}
      },
      en: {
        title: 'Out of GPU Memory (VRAM)',
        explanation: 'This render requested more VRAM than is currently available on your GPU.',
        suggestions: [
          'Enable Low VRAM mode or lower resolution, clip duration, or candidate count.',
          'Restart the render worker to clear cached GPU allocations before retrying.'
        ],
        fixLabels: {}
      },
      ja: { title: 'GPU メモリ（VRAM）が不足しています' },
      ko: { title: 'GPU 메모리(VRAM)가 부족합니다' }
    }
  },
  {
    category: 'missing_model_weights',
    patterns: [
      /missing[_\s-]?(model|weight|checkpoint|file)/i,
      /model.*not found/i,
      /checkpoint.*not found/i,
      /weight.*(missing|not found)/i,
      /\.(safetensors|onnx|ckpt|gguf|bin)\b.*(not found|missing|no such file|ENOENT)/i,
      /ENOENT.*\.(safetensors|onnx|ckpt|gguf|bin)\b/i,
      /模型权重缺失|缺少模型|未下载模型/
    ],
    fixes: ['open_model_manager'],
    copy: {
      zh: {
        title: '缺少模型权重文件',
        explanation: '当前任务所需的本地模型文件尚未下载、被移动或路径未正确注册。',
        suggestions: [
          '打开模型管理检查缺失项并补齐下载，或接管本机已有模型目录。',
          '确认磁盘路径未发生改名或盘符变化。'
        ],
        fixLabels: {}
      },
      en: {
        title: 'Missing Model Weights',
        explanation: 'A required local model weight file is missing, moved, or not registered.',
        suggestions: [
          'Open Model Manager to download the missing pack or adopt an existing local directory.',
          'Check that the model folder path has not been renamed or disconnected.'
        ],
        fixLabels: {}
      },
      ja: { title: 'モデル重みファイルが見つかりません' },
      ko: { title: '모델 가중치 파일을 찾을 수 없습니다' }
    }
  },
  {
    category: 'engine_not_configured',
    patterns: [
      /engine[_\s-]?not[_\s-]?(configured|installed|ready|found)/i,
      /tela.*(not found|not installed|missing|not configured)/i,
      /executable.*not found/i,
      /binary.*not found/i,
      /license.*not.*(confirmed|accepted)/i,
      /引擎未配置|未安装引擎|未找到.*tela/i
    ],
    fixes: ['open_engine_settings'],
    copy: {
      zh: {
        title: '渲染引擎尚未配置完成',
        explanation: '未检测到可用的本地推理引擎，或尚未完成首次许可确认与目录绑定。',
        suggestions: [
          '前往引擎设置下载并启用本地引擎，或指向你本机已有的引擎目录。',
          '若处于仅剪辑模式，可在设置中开启 AI 制片能力。'
        ],
        fixLabels: {}
      },
      en: {
        title: 'Render Engine Not Configured',
        explanation: 'No ready local inference engine was found, or initial license setup has not been completed.',
        suggestions: [
          'Open Engine Settings to install the local engine or link an existing directory.',
          'Make sure AI Studio features are enabled if you are in edit-only mode.'
        ],
        fixLabels: {}
      },
      ja: { title: 'レンダリングエンジンが未設定です' },
      ko: { title: '렌더링 엔진이 설정되지 않았습니다' }
    }
  },
  {
    category: 'disk_full',
    patterns: [
      /\bENOSPC\b/i,
      /no space left on device/i,
      /disk[_\s-]?full/i,
      /insufficient disk space/i,
      /not enough space on the disk/i,
      /磁盘空间不足|硬盘已满/
    ],
    fixes: ['open_storage_settings'],
    copy: {
      zh: {
        title: '磁盘空间不足',
        explanation: '目标缓存盘或输出目录已没有足够空间写入渲染结果或临时文件。',
        suggestions: [
          '清理无用缓存、旧导出文件或未采用的候选片段。',
          '在存储设置中将缓存与模型目录迁移到空间更充足的磁盘。'
        ],
        fixLabels: {}
      },
      en: {
        title: 'Insufficient Disk Space',
        explanation: 'The cache or output drive does not have enough free space to write render files.',
        suggestions: [
          'Clean up unused cache files, old exports, or rejected takes.',
          'Move your cache or model directory to a drive with more free space in Storage Settings.'
        ],
        fixLabels: {}
      },
      ja: { title: 'ディスク容量が不足しています' },
      ko: { title: '디스크 공간이 부족합니다' }
    }
  },
  {
    category: 'provider_auth_or_quota',
    patterns: [
      /\b(401|403|402|429)\b/,
      /unauthorized/i,
      /forbidden/i,
      /invalid[_\s-]?api[_\s-]?key/i,
      /authentication failed/i,
      /insufficient[_\s-]?quota/i,
      /rate[_\s-]?limit/i,
      /quota[_\s-]?exceeded/i,
      /billing.*(disabled|required|failed)/i,
      /鉴权失败|密钥无效|额度不足|配额超限/
    ],
    fixes: ['open_providers_settings'],
    copy: {
      zh: {
        title: '算力通道鉴权失败或额度不足',
        explanation: '远端服务拒绝了本次请求，通常是 API Key 无效、权限受限、触发限流或余额不足。',
        suggestions: [
          '打开算力通道设置，检查 API Key、接口地址和账户配额状态。',
          '若被限流，可稍后重试或临时切换至本地推理通道。'
        ],
        fixLabels: {}
      },
      en: {
        title: 'Provider Auth Failed or Quota Exceeded',
        explanation: 'The remote provider rejected the request due to an invalid API key, permission error, rate limit, or exhausted quota.',
        suggestions: [
          'Open Provider Settings to verify your API key, endpoint URL, and account balance.',
          'Wait for rate limits to reset or switch temporarily to a local provider.'
        ],
        fixLabels: {}
      },
      ja: { title: 'プロバイダー認証またはクォータエラー' },
      ko: { title: '프로바이더 인증 실패 또는 할당량 초과' }
    }
  },
  {
    category: 'port_or_connection',
    patterns: [
      /\bECONNREFUSED\b/i,
      /\bECONNRESET\b/i,
      /\bEADDRINUSE\b/i,
      /\bETIMEDOUT\b/i,
      /\bENOTFOUND\b/i,
      /connection refused/i,
      /socket hang up/i,
      /fetch failed/i,
      /network error/i,
      /port.*(in use|busy|bound)/i,
      /timed? out/i,
      /连接被拒绝|端口被占用|连接超时|网络异常/
    ],
    fixes: ['restart_tela_worker', 'retry_render'],
    copy: {
      zh: {
        title: '连接中断或端口被占用',
        explanation: '无法连接到渲染工作进程或目标端口，可能是后台进程意外退出、端口冲突或网络超时。',
        suggestions: [
          '重启渲染进程以恢复健康连接并避开异常占用端口。',
          '如调用远端接口，请确认本地网络连通后再重试渲染。'
        ],
        fixLabels: {}
      },
      en: {
        title: 'Connection Failed or Port Unavailable',
        explanation: 'Could not reach the render worker or remote endpoint because the process stopped, the port is busy, or the request timed out.',
        suggestions: [
          'Restart the render worker to restore a clean local connection.',
          'Verify network connectivity and retry the render.'
        ],
        fixLabels: {}
      },
      ja: { title: '接続エラーまたはポート競合が発生しました' },
      ko: { title: '연결 실패 또는 포트 충돌이 발생했습니다' }
    }
  },
  {
    category: 'prompt_lint_blocked',
    patterns: [
      /prompt[_\s-]?lint/i,
      /lint[_\s-]?(blocked|failed|error)/i,
      /invalid[_\s-]?prompt/i,
      /content[_\s-]?(policy|filter|moderation)/i,
      /safety[_\s-]?(filter|block)/i,
      /disallowed[_\s-]?content/i,
      /prompt.*(empty|too long|blocked)/i,
      /提示词校验|提示词拦截|内容安全拦截/
    ],
    fixes: ['auto_fix_prompt'],
    copy: {
      zh: {
        title: '提示词未通过校验',
        explanation: '当前提示词格式、长度或合规约束不符合要求，已在提交渲染前被拦截。',
        suggestions: [
          '使用自动修复清理违禁表述、空字段或超长指令后重新提交。',
          '保留核心画面主体、动作与镜头描述，减少冲突修饰词。'
        ],
        fixLabels: {}
      },
      en: {
        title: 'Prompt Blocked by Validation',
        explanation: 'The prompt failed length, format, or safety validation before rendering started.',
        suggestions: [
          'Use Auto-Fix Prompt to clean up blocked terms, missing fields, or oversized text.',
          'Keep core subject, motion, and camera cues concise and unambiguous.'
        ],
        fixLabels: {}
      },
      ja: { title: 'プロンプト検証によりブロックされました' },
      ko: { title: '프롬프트 검사에서 차단되었습니다' }
    }
  }
]

const UNKNOWN_COPY = {
  zh: {
    title: '渲染执行失败',
    explanation: '渲染过程中出现未归类的异常，任务已安全中止。',
    suggestions: [
      '展开原始报错详情排查具体原因。',
      '先重试一次渲染；若持续失败可重启渲染进程后再试。'
    ]
  },
  en: {
    title: 'Render Failed',
    explanation: 'An unclassified error occurred during rendering and the task stopped safely.',
    suggestions: [
      'Expand the raw error detail below for diagnostic context.',
      'Retry the render once, or restart the render worker if the problem persists.'
    ]
  },
  ja: { title: 'レンダリングに失敗しました' },
  ko: { title: '렌더링에 실패했습니다' }
}

function buildFixes(actions: FailureFixAction[], lang: FailureExplainLang, overrides: Partial<Record<FailureFixAction, string>>): FailureFixSuggestion[] {
  const dict = lang === 'zh' ? DEFAULT_FIX_LABELS_ZH : DEFAULT_FIX_LABELS_EN
  return actions.map((action) => ({
    action,
    label: overrides[action] || dict[action]
  }))
}

export function explainRenderFailure(
  rawError: string,
  lang: FailureExplainLang = 'zh'
): ExplainedFailure {
  const text = typeof rawError === 'string' ? rawError : String(rawError ?? '')
  const resolvedLang: FailureExplainLang =
    lang === 'en' || lang === 'ja' || lang === 'ko' ? lang : 'zh'

  for (const rule of FAILURE_RULES) {
    if (rule.patterns.some((re) => re.test(text))) {
      const baseCopy = resolvedLang === 'zh' ? rule.copy.zh : rule.copy.en
      const localizedTitle =
        resolvedLang === 'ja'
          ? rule.copy.ja?.title || baseCopy.title
          : resolvedLang === 'ko'
            ? rule.copy.ko?.title || baseCopy.title
            : baseCopy.title

      return {
        category: rule.category,
        title: localizedTitle,
        explanation: baseCopy.explanation,
        suggestions: [...baseCopy.suggestions],
        fixes: buildFixes(rule.fixes, resolvedLang, baseCopy.fixLabels),
        rawDetail: text
      }
    }
  }

  const fallbackBase = resolvedLang === 'zh' ? UNKNOWN_COPY.zh : UNKNOWN_COPY.en
  const fallbackTitle =
    resolvedLang === 'ja'
      ? UNKNOWN_COPY.ja.title
      : resolvedLang === 'ko'
        ? UNKNOWN_COPY.ko.title
        : fallbackBase.title

  return {
    category: 'unknown',
    title: fallbackTitle,
    explanation: fallbackBase.explanation,
    suggestions: [...fallbackBase.suggestions],
    fixes: buildFixes(['retry_render'], resolvedLang, {}),
    rawDetail: text
  }
}
