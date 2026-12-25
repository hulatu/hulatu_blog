# 第三方前端脚本

## instant.page

- 文件：`instant-page-5.2.0.min.js`
- 来源：<https://github.com/instantpage/instant.page>（v5.2.0 上游压缩版，与 geedea.pro 内置版本一致）
- 许可：MIT，Copyright (c) 2019-2025 Alexandre Dieulot
- 用途：悬停 65ms 预取、`touchstart` 预加载；支持 Speculation Rules 时逐链接注入 `prefetch`，否则回退 `<link rel="prefetch">`。
- 设置：默认配置（不加 `data-instant-*` 开关）；站内非页面链接（RSS、赞赏码、二维码图）在模板里标 `data-no-instant`。

升级步骤：

1. 用同版本上游压缩版覆盖本文件，文件名里的版本号一起改。
2. 重建并跑 `scripts/preflight.sh`，确认 SRI 正常。

## Twikoo

- 文件：`twikoo-2.0.20.min.js`
- 来源：<https://www.npmjs.com/package/twikoo/v/2.0.20>
- 版本：2.0.20（与后端 `@twikoojs/cloudflare` 保持一致）
- 许可：MIT，Copyright (c) 2020-present iMaeGoo

升级步骤：

1. 下载同版本的 `twikoo.min.js` 覆盖本文件，文件名里的版本号一起改。
2. 同步 `hugo.toml` 的 `[params.twikoo] version`。
3. 重建并跑 `scripts/check-html.sh`，确认 SRI 正常。
