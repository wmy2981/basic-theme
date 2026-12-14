# AGENTS.md

本文件记录 `basic-theme-siyuan`（经典思源 / Basic Theme）仓库的实际命令、目录结构、manifest 约束与已知限制。

## 项目定位

- 纯 CSS 思源笔记主题，禁止引入 `theme.js` 或任何脚本逻辑。
- 目标：将思源内置的 **Daylight**（浅色）与 **Midnight**（深色）配色变量与界面组件样式还原至 `siyuan-note/siyuan#22056` 改版之前（基准提交 `bfdc2d25a40b33e27c34f337c18bf6ec8080b44f`）。

## 目录结构

```text
.
├── .github/workflows/cd.yml     # main 分支版本比对、构建、校验与自动发版
├── assets/
│   ├── icon.svg                 # 160x160 满版直角图标源（无圆角、无透明外边距）
│   ├── icon.png                 # 渲染产物（<= 64 KiB）
│   ├── preview.html             # 1024x768 预览图源
│   └── preview.png              # 渲染产物（<= 512 KiB）
├── scripts/
│   ├── build.mjs                # 零依赖打包 dist/ 与扁平 package.zip
│   ├── verify-package.mjs       # 零依赖校验 theme.json、theme.css、图片格式/体积与 zip 结构
│   ├── release-notes.mjs        # 按 Conventional Commits 生成增量或首次发行说明
│   ├── render-icon.mjs          # assets/icon.svg -> assets/icon.png（需 sharp）
│   └── render-preview.mjs       # assets/preview.html -> assets/preview.png（需 playwright + sharp）
├── theme.json                   # 主题清单
├── theme.css                    # 纯样式主题源码（双模式）
├── README.md                    # 英文说明
├── README.zh-CN.md              # 简体中文说明
└── LICENSE                      # MIT 许可证
```

## 常用命令

```bash
# 构建 dist/ 与可安装的扁平 package.zip（零外部依赖）
pnpm run build

# 校验 theme.json、theme.css、图片格式/体积上限与 package.zip 布局（零外部依赖）
pnpm run verify:package

# 修改图源后重渲染图标与预览图（本地首次使用需 pnpm install 与 pnpm exec playwright install chromium）
pnpm run render:icon
pnpm run render:preview
```

## 清单与样式约束

- `theme.json` 与 `package.json` 的 `version` 必须保持一致，且为不带 `v` 前缀的 SemVer。
- `modes` 为 `["light", "dark"]`，`frontends` 为 `["all"]`；不得混入插件专用字段（如 `backends`、`kernels`、`settingsWindow`、`disabledInPublish`）。
- `theme.css` 通过 `html[data-theme-mode="light"]` 与 `html[data-theme-mode="dark"]` 作用域同时覆盖内置 `daylight` 与 `midnight` 的 `:root` 变量，并对 `#22056` 新增的 `--b3-*` 变量显式回退至改动前等价取值。
- `dist/` 与 `package.zip` 为构建产物，不纳入版本管理；`assets/icon.png` 与 `assets/preview.png` 由图源渲染后随仓库保存，并在构建时复制到包根目录。

## 已知限制

- `siyuan-note/siyuan-harmony` 中的鸿蒙原生层改动不在 Web/CSS 主题可覆盖范围内。
- 修改 `README.md` / `README.zh-CN.md` 的远程预览图分支时，开发阶段可使用 `@dev`，合并至 `main` 发布前保持 `@main`。
