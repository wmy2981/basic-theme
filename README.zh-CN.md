[English](README.md) · **简体中文**

# 经典思源（Basic Theme）

一款面向 [思源笔记](https://github.com/siyuan-note/siyuan) 的纯样式主题，将内置 **浅色（Daylight）** 与 **深色（Midnight）** 主题的配色及界面样式完整还原至 [siyuan-note/siyuan#22056](https://github.com/siyuan-note/siyuan/issues/22056) 视觉改版之前的经典外观。

![经典思源预览](https://gcore.jsdelivr.net/gh/wmy2981/basic-theme-siyuan@main/assets/preview.png)

## 特性

- **纯 CSS 零脚本**：不包含任何 JavaScript（不引入已废弃的 `theme.js`），轻量稳定，符合思源官方主题与集市规范。
- **完整双模式还原**：同时支持浅色（`light`）与深色（`dark`）模式，基于 `#22056` 改动前的基准提交（`bfdc2d25`）逐项还原全部 `--b3-*` 配色、阴影、边框与行内元素变量，并将 `#22056` 新增变量显式回退至改动前等价取值。
- **全组件样式回退**：覆盖按钮、下拉框、输入框、开关、滑块、键盘焦点、侧边栏、页签、停靠栏、文档树缩进、设置分级、搜索提示、气泡提示、消息通知、编辑器行内元素与代码块、导出预览、思维导图关系标签、数据库多视图（表格/列表/画廊/看板/日历/图表）及移动端样式。
- **全端支持**：支持桌面端、独立窗口、移动端及浏览器伺服端（`frontends: ["all"]`）。

## 已知限制

- `siyuan-note/siyuan-harmony` 中的鸿蒙原生层界面改动不在纯 CSS 主题可覆盖范围内。
- 面向思源 `>= 3.9.1-alpha.6`（`#22056` 生效的首个版本）。

## 安装方法

1. 从 [Releases](https://github.com/wmy2981/basic-theme-siyuan/releases) 下载 `package.zip`（或在仓库根目录运行 `pnpm run build` 本地打包）。
2. 将 `package.zip` 直接解压至思源工作空间 `{workspace}/conf/appearance/themes/basic-theme-siyuan/` 目录下（确保 `theme.json` 与 `theme.css` 直接位于该目录中）。
3. 刷新或重启思源，在 **设置 → 外观 → 浅色主题 / 深色主题** 中选择 **经典思源**。

## 开发与校验

```bash
# 构建 dist/ 与可安装的扁平 package.zip（零外部依赖）
pnpm run build

# 校验 theme.json、theme.css、图片格式/体积上限与 package.zip 结构
pnpm run verify:package

# 修改 assets/icon.svg 或 assets/preview.html 后重新渲染图标与预览图
pnpm install
pnpm exec playwright install chromium
pnpm run render:icon
pnpm run render:preview
```

## 许可证

[MIT](LICENSE)
