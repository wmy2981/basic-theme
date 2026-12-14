**English** · [简体中文](README.zh-CN.md)

# Basic Theme

A pure CSS theme for [SiYuan](https://github.com/siyuan-note/siyuan) that restores both the built-in **Daylight** (light) and **Midnight** (dark) visual styles to the classic appearance before [siyuan-note/siyuan#22056](https://github.com/siyuan-note/siyuan/issues/22056).

![Basic Theme Preview](https://gcore.jsdelivr.net/gh/wmy2981/basic-theme-siyuan@main/assets/preview.png)

## Features

- **Pure CSS, zero scripts**: Contains no JavaScript (`theme.js` is not used). Lightweight and compliant with SiYuan's official theme and Bazaar specifications.
- **Full Light & Dark support**: Restores both `daylight` and `midnight` color palettes, shadows, borders, surfaces, and inline element tokens from commit `bfdc2d25` (immediately prior to `#22056`), while explicitly resetting newly added `#22056` CSS variables to their pre-change equivalents.
- **Comprehensive component rollback**: Reverts `#22056` styling changes across buttons, selects, text fields, switches, sliders, sidebars, tabs, dock items, file tree indentation, settings, search tips, tooltips, snackbars, editor blocks, inline marks, export preview, mind map relation labels, database views (table, list, gallery, kanban, calendar, chart), and mobile layouts.
- **All frontends supported**: Works across `desktop`, `desktop-window`, `mobile`, `browser-desktop`, and `browser-mobile`.

## Limitations

- Native HarmonyOS UI changes in `siyuan-note/siyuan-harmony` are outside the scope of a pure CSS theme.
- Intended for SiYuan `>= 3.9.1-alpha.6` (the first version containing `#22056`).

## Installation

1. Download `package.zip` from [Releases](https://github.com/wmy2981/basic-theme-siyuan/releases) (or build it locally with `pnpm run build`).
2. Extract `package.zip` directly into `{workspace}/conf/appearance/themes/basic-theme-siyuan/` (ensure `theme.json` and `theme.css` sit directly inside that folder).
3. Reload or restart SiYuan, then open **Settings → Appearance → Light theme / Dark theme** and select **Basic Theme**.

## Development & Verification

```bash
# Build dist/ and installable flat package.zip (zero external dependencies)
pnpm run build

# Verify theme.json, theme.css, image format/size limits, and package.zip layout
pnpm run verify:package

# Re-render icon.png / preview.png after editing assets/icon.svg or assets/preview.html
pnpm install
pnpm exec playwright install chromium
pnpm run render:icon
pnpm run render:preview
```

## License

[MIT](LICENSE)
