# DirectCut v2.8.1 热修总结 — 本地音乐引擎切换竞态自愈与错误展示净化

- **发布版本**：`v2.8.1`（基于 `v2.8.0` 精准热修）
- **发布日期**：`2026-12-22`
- **关联排障知识库**：`20-知识/12-方法/YuE2-Studio与DirectCut本地音乐引擎排障手册.md`

---

## 一、背景与根因

在 `DirectCut v2.8.0` 独立音乐制作工作台（`Ctrl+7`）中使用 `ACE写谱 + YuE2渲染` 点击「生成」时，若外部 `YuE2 Studio` 此前处于 `engine_pause`（显存释放态）或刚跨引擎切换（例如 `local ↔ acemusic-cpp`），可能立即报错：

```text
YuE2 tool song_create failed: {"id":"rejected-...","engine_id":"acemusic-cpp","status":"failed","dispatch":"not_configured",...,"message":"The local music engine is busy."}
```

同时界面出现两项体验问题：后端把含完整歌词的原始被拒 JSON 直接抛给前端；前端错误分支同时触发画布内 `ms-feedback-toast` 与全局悬浮 Toast，造成双红框叠压。

经宿主机 `http://127.0.0.1:8791/mcp` 真机状态机抓包定位：
1. `YuE2 Studio v6` 处于 `engine_pause`（`studio_status.engine === null`）时，任何 `song_create`（包括原生 `acemusic-cpp`）都会被拒，必须先执行 `engine_resume`；
2. `engine_resume` 与跨引擎 `music_pair_select` 均为异步过程——返回后 `music_pair_status.stage` 处于 `checking_files` / `switching` / `loading` 等中间态；旧版代码零等待直接发 `song_create`，直接撞上本地引擎互斥锁。

---

## 二、核心修复内容

1. **主进程音乐桥接竞态根治**（`apps/desktop/src/main/musicStudioManager.ts`）：
   - 引入终态白名单 `TERMINAL_PAIR_STAGES = {'ready', 'idle', 'unloaded', 'error', 'failed'}` 与 `waitForMusicPairReady()`，涵盖 `checking_files` 等全部未知中间态；
   - `ensureStudioRunning()` 在 `engine_resume` 后轮询 `studio_status.engine` 恢复并等待 `music_pair_status` 落稳；`trySelectPair()` 与 `tryUnloadPair()` 均等待切模/卸载终态；
   - 新增 `callSongCreateWithRetry()`（指数退避 `[800, 1500, 2500, 4000]ms`），对瞬态 `local music engine is busy` / `engine is paused` 自动等就绪/恢复并重试；
   - 新增并导出 `formatYue2ToolError()`，仅提取 `(engine_id): message`（超长兜底截断 `<= 240` 字符），彻底剥离完整歌词 JSON。
2. **前端错误净化与去重**（`apps/desktop/src/renderer/src/stages/music/MusicStage.tsx`、`apps/desktop/src/renderer/src/i18nStudio.ts`）：
   - 新增 `formatFriendlyMusicError()` 与双语词条 `musicErrEngineBusy`；
   - 移除 `runMusicAction` 失败分支重复派发的全局 `onNotify(msg, true)`，仅保留画布内单条精致报错条。
3. **回归单元测试**（`apps/desktop/src/main/__tests__/musicStudio.test.ts`）：
   - 新增 `checking_files -> switching -> loading -> ready` + 2 次瞬态 `busy` 自动退避重试与 `formatYue2ToolError` 防歌词泄露单元测试。

---

## 三、全栈与真机验证

- **宿主机真机复现双场景**：
  - 场景 1（`engine_pause` → `ACE写谱 + YuE2渲染` 启动链）：`2908ms` 零报错进入 `running`；
  - 场景 2（故意在 `stage: checking_files` 抢跑发 `song_create`）：`1194ms` 内自动捕获 `busy` → 等切模结束 → 自愈进入 `running`。
- **双轨全栈门禁**：SSOT `146/146`、C++ `--selftest`、`check-studio-i18n`、`check-testid-conflicts`、`test:unit`（183/183）、`typecheck`、`build`、`mcp:check`、`test:mcp`（146/146）、`test:ui`（46/46）与 `release:dry-run` 全绿。
