# 万圣节生存者 - Halloween Survivors 3D

这是一款融合Vampire Survivors玩法与3D体素风格的万圣节主题肉鸽生存游戏。

## 项目概述

**游戏类型**: 3D类Roguelike生存游戏  
**核心玩法**: Vampire Survivors风格（自动攻击、经验升级、武器系统）  
**视觉呈现**: Three.js 3D场景 + 万圣节恐怖氛围  
**控制方式**: 
- PC端: WASD键盘控制
- 移动端: 陀螺仪倾斜控制

## 技术栈

- **前端框架**: React 18 + TypeScript
- **3D引擎**: Three.js 0.179.1
- **状态管理**: Zustand 4.4.7
- **构建工具**: Vite 7.0.0
- **样式系统**: Tailwind CSS 3.4.17

## 游戏系统

### 核心系统

1. **3D场景系统** (`src/components/Game3DScene.tsx`)
   - 世界尺寸：矩形 160×160 单位；全域可行走（PlayerController 以 ±80 边界夹取）
   - 地面：棋盘格地砖（tileSize=4），阴影接收；雾效 `Fog(0x0a0520, 50, 220)`；相机远裁剪 300
   - 边界装饰：四边随机分布墓碑（约每边 50 个），边缘少量南瓜增强氛围
   - 动态光照：月光 DirectionalLight（1.6）+ 橙色点光源（动态强度 0.9±0.5）+ 环境光（0.65）
   - 体素风格角色与敌人 GLTF 模型；英雄动画混合（Idle/Run/Shoot）与 8 方向朝向

2. **玩家控制系统** (`src/components/PlayerController.tsx`)
   - PC端WASD/方向键控制；移动端陀螺仪（自动请求权限，含基线、平滑与漂移校正）
   - 边界：矩形包络 `[-80, 80] × [-80, 80]`（与世界尺寸一致）

3. **游戏引擎** (`src/components/GameEngine.tsx`)
   - 敌人生成系统（基于时间动态调整生成率）
   - 自动武器射击系统与碰撞检测（弹道-敌人、敌人-玩家）
   - 经验宝石掉落与吸引机制

4. **升级系统** (`src/store/gameStore.ts`)
   - 经验值收集和等级提升、武器与属性升级

5. **UI系统**
   - HUD、升级界面、主菜单、游戏结束等

### 武器与敌人
- 武器：WAND / GARLIC / SLASH；初始武器：WAND
- 等级上限：WAND、SLASH 最高 Lv4；其他默认最高 Lv8（如启用）
- 敌人：GHOST、VAMPIRE、PUMPKIN_BOSS 等

## 开发命令
- `npm install`
- `npm run build`
- `npm run preview`

## 重要约定
- 静态资源路径使用绝对路径：`/model/...`、`/assets/...`
- 每次改动后必须执行生产构建并修复构建错误
- 新增世界尺寸或边界规则需同步更新 PlayerController 与 Game3DScene 的相关常量

## 性能与渲染指南
- 序列帧动画（WAND/ GARLIC）：在动画循环中仅更新 `texture.offset` 与 `texture.repeat`，不要逐帧设置 `map.needsUpdate`；并限制单帧最多推进 2 个序列帧，防止慢帧“追帧”卡顿（实现位置：Game3DScene）。
- VFX 对象池：对 WAND 精灵与 GARLIC 地贴使用对象池复用 Sprite/Plane 与贴图实例（`getWandSprite/releaseWandSprite`、`getGarlicPlane/releaseGarlicPlane`），避免技能同时释放时的瞬时分配与 GC 抖动。
- 地面绘制：棋盘地面由 1600 网格改为两组 InstancedMesh，显著降低 Draw Calls（实现位置：Game3DScene 初始化）。
- 分辨率与阴影：渲染器像素比支持动态下调（平均帧耗 >20ms 时逐步降至 ≥1.0，<12ms 时缓慢回升至初始 DPR）；主平行光阴影贴图 1024×1024，以控制显存与带宽占用。
- 颜色空间与采样：精灵贴图与模型纹理均使用 `SRGBColorSpace`，精灵序列帧贴图采用 `LinearFilter + LinearMipMapLinearFilter`，避免高频采样噪点。

## 架构速览
- 渲染主循环与所有 3D 物体挂载管理在 `Game3DScene.tsx`，仅以引用读取 Zustand 中的实体状态并进行可视同步；数据流与规则计算在 `GameEngine.tsx` 与 `store/gameStore.ts`。
- 贴图与模型采用“懒加载 + 模板克隆（SkeletonUtils.clone）”策略，避免重复解析与 CPU/GPU 上传。


## 文案与多语言（i18n）
- 所有 UI 文案集中在 `src/i18n.ts`，通过 `react-i18next` 管理。
- 组件内使用 `t('...')` 访问文案，不要直接硬编码文本。
- 示例：主菜单标题由 `t('menu.title')` 渲染，如需修改请在 `resources.en.translation.menu.title`（或相应语言分支）中调整。
- 修改文案后，执行 `npm run build` 进行生产构建验证。
## Motion Permission Prompt UI
- 组件：`src/components/MotionPermissionPrompt.tsx` 在移动端（MENU 状态且 iOS 需权限）展示弹窗并请求 DeviceOrientation/Motion 权限，成功后触发 `motion-permission-granted` 事件。
- 图示资产：`/assets/example.png`（绝对路径，位于 public/assets/）。
- 多语言键位：`motion.title`、`motion.desc`、`motion.allow`、`motion.later`、`motion.guideAlt`、`motion.tiltLeft`、`motion.holdFlat`、`motion.tiltRight`，已提供 en/zh/ja。修改文案请在 `src/i18n.ts` 中对应语言分支调整。
- 设计实现：示例图置于按钮上方，下方三列标签（左倾、平放、右倾）。如需动画或更改配色，可在该组件中调整 Tailwind 类名。
## 音效调优（SFX）
- 技能释放音效增益：在 `src/utils/audio.ts` 中对 `wand`/`garlic`/`slash` 三种技能的局部增益进行了提升（`g.gain.value = 1.35`），不影响其他音效与 BGM。
- 全局音量链：`masterGain` → `sfxGain`（默认 0.9）与 `bgmGain`（默认 0.75）。如需进一步调大，可继续提高局部增益或调整 `sfxGain`，必要时加限幅/压缩避免削波。
- 触发位置：`src/components/GameEngine.tsx` 内的 `audio.play('wand'|'garlic'|'slash')`。