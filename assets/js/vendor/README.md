# 第三方前端脚本

## Twikoo

- 文件：`twikoo-2.0.20.min.js`
- 来源：<https://www.npmjs.com/package/twikoo/v/2.0.20>
- 版本：2.0.20（与后端 `@twikoojs/cloudflare` 保持一致）
- 许可：MIT，Copyright (c) 2020-present iMaeGoo

升级步骤：

1. 下载同版本的 `twikoo.min.js` 覆盖本文件，文件名里的版本号一起改。
2. 同步 `hugo.toml` 的 `[params.twikoo] version`。
3. 重建并跑 `scripts/check-html.sh`，确认 SRI 正常。
