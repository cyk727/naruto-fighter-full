# 八角色车轮战合入记录

本版已合入交接清单第 1 至 6 项。正式阵容保留八名角色。

- 选角默认 3v3。先点首发、中坚或压轴，再点下方头像。同队换到已有角色会交换位置。点击技能速查查看当前角色的连招和技能。切到 1v1 时使用首发。
- 沿用月下枫庭的选角、动作图集、长按普攻、走位接技和联机追帧。奶蛙动作由 src/render/fighters/naiwa.ts 绘制，音效由统一引擎播放。狗狗君保留后两波冲锋的分级命中停顿。
- 胜方按最大生命的 15% 恢复，不超过上限。平局双方各淘汰当前角色。房主分享的链接包含赛制，用房间码加入时双方选择同一赛制。
- 联机需同时更新客户端与房间服务器。单文件离线版只支持单人陪练和同屏双人。

## 1. 全游戏零依赖 Web Audio 战斗音效引擎
- **核心文件**：`src/audio/soundEngine.ts`（依赖 `src/render/fighters/naiwaSound.ts` 中的奶蛙魔性大笑合成）
- **特性**：
  - 纯 Web Audio API 合成，零外部音频文件，支持 Node/Vitest 静默运行、静音状态持久化（`localStorage`）、手机端 `navigator.vibrate` 轻震打击反馈。
  - 内置按 `world.frame` 去重，每帧调用一次即可自动覆盖全部 14 类 `GameEvent` 与挥击起手音效。
- **Codex 接入方式（本版在 main.ts 统一处理）**：
  1. 在每帧渲染或步进后调用：`soundEngine.consumeFrame(world, configs);`
  2. 在顶部工具栏静音按钮调用：`soundEngine.toggleMuted()`，并在首次用户交互调用 `soundEngine.unlock()`。

---

## 2. 8 角色选角技能速查卡（纯数据模块）
- **核心文件**：`src/content/fighterSkillCards.ts`
- **导出 API**：
  - `getFighterSkillCard(id: string): FighterSkillCard`（返回 `roleTag`、`difficulty`、`normal`、`skill1`、`skill2`、`skill3`、`tip`）
  - `formatDifficultyStars(level: 1 | 2 | 3): string`
- **覆盖全部 8 位正式角色**：`shiqi_young`、`goudie_puppy`、`waigua_puppy`、`wanzi_puppy`、`haha_puppy`、`gouye_puppy`、`goujun_bear`、`naiwa_frog`。
- **本地参考 UI**：见 `index.html`（`#roster-skill-card`）、`src/client/arena.css`（`#roster-skill-card`）与 `src/client/main.ts`（`showCard()`）。

---

## 3. 第 8 位惊喜角色：奶蛙（太极宗师）
- **新增文件**：
  - `public/assets/fighters/naiwa_frog.jpg`（角色立绘）
  - `src/content/fighters/naiwaFrog.ts`（完整帧数据配置）
  - `src/render/fighters/naiwa.ts`（太极造型 + 弹力肚皮 + 长舌 + 捂肚魔性大笑/笑瘫/倒放弹起动画）
  - `src/render/fighters/naiwaSound.ts`（8 连击魔性电子狂笑与肚皮弹飞音效）
- **内核通用扩展**：
  - `HitboxDef.healOnHit?: number` + `GameEvent` 新增 `HEAL` 事件（见 `src/core/types.ts`、`src/core/combat.ts`、`src/render/vfxSystem.ts`）。

---

## 4. 8 角色实战平衡调优补丁（已落实到内核与配置）
1. **内核防刷豆修复**（`src/core/types.ts`、`fighterFsm.ts`、`combat.ts`、`simulation.ts`）：
   - 新增 `FighterEntity.moveGrantedGuardChakra`，确保**单次格挡招式抵挡多段攻击时最多回复 1 颗奥义豆**（同步纳入 `computeWorldHash()`）。
2. **各角色平衡数值调整**：
   - **拾柒**：`A_EMPOWERED` 伤害 `820 → 920` 且新增 `3..12f` 短暂霸体窗口；`SKILL1` CD `6s → 5.5s`（补偿丢刀禁平A高风险）。
   - **狗爹**：`SKILL2` 尾巴缠绕定身 `54f → 46f`；`ULTIMATE` 红眼狂暴 `10s → 9s`（`540f`）。
   - **歪瓜**：`CHEAT_INVULN_FRAMES` 外挂无敌 `3s (180f) → 2.2s (132f)`，`SKILL1` CD `9s → 10s`；`SKILL2` 减速 `4s → 3.5s`。
   - **丸子**：`SKILL1` 雪球单段 `320 → 300`；`ULTIMATE` 4 段总伤微调为 `3250`。
   - **哈哈**：`A5` 晕了霸体窗口 `0..34f → 0..30f`（收尾留 4 帧博弈窗口）；`ULTIMATE` 3 段总伤对齐 `3200`。
   - **狗爷**：`SKILL1` 滚球霸体 `5..44f → 5..38f`，CD `7s → 7.5s`；`ULTIMATE` 地面裂痕 `8s → 7s`，每跳 `160 → 145`。
   - **狗狗君**：`A4` 遁地无敌起始 `6f → 8f`，`A5` 总帧 `26f → 28f`；`SKILL2` 格挡 CD `6s → 7s` 且受单次回 1 豆约束；3 只驻场 AI 小狗 `800 HP / 10s → 720 HP / 9s`。
   - **奶蛙**：`maxHp: 16800`，`SKILL2` 回血 `600 → 520`，`ULTIMATE` 回血 `900 → 750`。

---

## 5. 综合耐打血量与连击保护重平衡（已落实）
- **基础血量提升至 15,500 ~ 16,800 档位**（让单名角色可稳稳承受 3~4 套连招或 1 奥义 + 2~3 套博弈，拉长立回与替身博弈空间）：
  - `DEFAULT_MAX_HP`（`src/core/constants.ts`）：`10000 → 16000`（狗爹、歪瓜、丸子、哈哈、狗爷、狗狗君均为 `16000`）
  - **拾柒**：`15500`（高风险高爆发）
  - **奶蛙**：`16800`（偏肉太极续航）
- **保护与伤害衰减同步适配**：
  - `PROTECTION_DAMAGE_THRESHOLD`：`3500 → 4600`（约 28% 血量触发红保）
  - 连击衰减步长：`7% → 8%`、保底伤害：`45% → 40%`（`src/core/combat.ts`）。

---

## 6. 火影决斗场 3v3 车轮生存战机制（KOF 连续出战）
- **核心规则（100% 确定性，写在 `src/core/`，向后兼容旧版 1v1 调用）**：
  - `WorldState` 新增 `teams: [TeamRosterState, TeamRosterState]`、`roundNumber`、`roundTransitionFrames`（默认 90 帧 = 1.5s）、`pendingRoundWinner`，均纳入 `cloneWorldState()` 与 `computeWorldHash()`。
  - `createInitialWorld(p1Team, p2Team)` 同时兼容传入单个 `NinjaConfig`（1v1）或 `NinjaConfig[]`（3v3 队列）。
  - `stepWorld(world, inputs, configs, resolveConfig?)` 新增可选第 4 参 `resolveConfig`：单小局 KO 或 60s 时间到后调用 `handleRoundElimination()`：
    - 若败方还有存活队员，发射 `ROUND_END` 事件并进入 90 帧换人过渡；
    - 过渡结束执行 `advanceNextTeamRound()`：**胜方存活角色继续留场**（保留血量 + **回复 15% 最大血量** + 保留奥义豆，重置技能/替身 CD 与站位），**败方换上下一位满血角色**，并清空上局残留飞行道具/裂痕/驻场小狗；
    - 直到某一方全部 3 人被淘汰，才设置 `world.winnerSlot` 并发射 `KO` 结束整场！
- **联机与会话层已全面兼容**：
  - `src/net/protocol.ts` 与 `src/server/roomServer.ts`：`CREATE_ROOM` / `JOIN_ROOM` 支持可选 `team?: string[]`，`MATCH_START` 广播 `teams?: [string[], string[]]`（单挑支持只传 `ninjaId` 的旧客户端）。
  - `src/net/lockstepDriver.ts`、`localSession.ts`、`onlineSession.ts`：`configs` 改为动态 getter，始终返回当前场上正在交战的双方 `NinjaConfig`。
- **HUD 与选角参考实现**：
  - `src/render/hudRenderer.ts`：`renderHud()` 绘制双方 3 头像队列（金框=出战、灰暗红叉=已阵亡），并在换人过渡期渲染「拿下第 X 局（留场+15%血）· 下位登场」横幅。
  - `src/content/registry.ts`：默认 3v3 阵容 `DEFAULT_P1_TEAM_IDS = ['shiqi_young', 'goudie_puppy', 'naiwa_frog']`、`DEFAULT_P2_TEAM_IDS = ['gouye_puppy', 'waigua_puppy', 'goujun_bear']`。
  - `index.html` / `src/client/main.ts`：支持「3v3 决斗场车轮战 / 1v1 快速单挑」切换及 1号位(首发)/2号位(中坚)/3号位(压轴) 编队。
