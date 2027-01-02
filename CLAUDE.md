# 胡拉图说（hulatu.com）

Hugo + Cloudflare Pages 的个人博客。没有主题：模板在 `layouts/`，样式按页面族拆在 `assets/css/`，脚本在 `assets/js/`，内容在 `content/`。

## 常用命令

| 目的 | 命令 |
|---|---|
| 新建文章并打开 | `new posts/标题`（非交互：`bash scripts/new-post.sh posts/标题`） |
| 新建周刊 | `new weekly/周刊-N` |
| 一键发布 | `up`（非交互：`bash ./publish.sh "提交信息"`，然后 `hugo --minify --cleanDestinationDir`） |
| 只提交推送 | `bash ./publish.sh "提交信息"` |
| 后台管理 | `bash admin/start.sh`（默认 http://127.0.0.1:8788；首次启动终端打印随机初始密码，存 `admin/.auth.json`；改密码 `node admin/server.mjs --set-password`） |
| 后台接口测试 | `node admin/test.mjs`（真实仓库上建/改/删测试数据并恢复原状） |
| Bear 剪贴板发文章 | `bash scripts/bear-post.sh`（快捷指令单积木调用；读剪贴板 + 弹窗收标题/slug/分类/摘要，写文件、查重、可选直接 publish） |
| 干净构建 + 链接检查 | `bash ./deploy.sh` |
| 本地预览 | `hugo server` |
| 站内链接/锚点检查 | `bash scripts/check-links.sh [public]` |
| HTML 结构检查 | `bash scripts/check-html.sh public` |

`new` / `up` / `hugo` 是 `~/.config/zsh/.zshrc` 里的函数；非交互 shell 用脚本形式。

## 发布链路

`publish.sh` 依次执行：`bear-paragraphs`（Bear 单换行段落 → 空行分隔的标准段落，渲染成 Typora 式段落间距）→ `sync-pinyin` → `sync-lastmod` → `sync-image-dims` → `sync-image-colors` → `gen-og`，然后跑 `scripts/preflight.sh`（临时构建 + 内容 / 链接 / HTML / 拼音检查）——**失败就不提交、不推送**。提交只走白名单路径，白名单外的改动只提示。最后提交并推送；Cloudflare Pages 的 Git 集成负责构建，本机不手动上传。后台侧栏的「推送上线」就是调用这个脚本并回显日志。

派生数据由脚本生成、随仓库提交：`data/pinyin.json`、`data/image-dims.json`、`data/image-colors.json`、`static/images/og/`。同步时会自动清理不再使用的旧条目；不要手改这些文件。

## 写作约定

- 新建走 archetype，默认 `draft: true`；发布前改 `false`。
- `slug` 留空时由文件名兜底；英文文件名更稳。
- `summary` / `description` 要填；文章必须填 1 个 `categories`，周刊可选填最多 1 个（不默认「周刊」）。
- 分类固定 8 个：思考、记录、工具、运动、饮食、健康、学习、科研；`_index.md` 用 `weight` 固定顺序（10–80），新建分类需同步描述与 weight。后台「分类」页可以增删改分类（改名称会同步目录、文章与 `scripts/check-content.py` 的 `ALLOWED_CATEGORIES` 白名单）。
- 不使用 `series`、`tags` 字段：站点已移除标签体系（无 `/tags/` 词条页、无 byline 标签），`check-content.py` 遇到 `tags:` 会直接报错。归类只看 `categories`。
- 周刊的 `categories` 可留空（archetype 默认 `[]`）；填了就和文章一样进入分类词条页、byline、面包屑与结构化数据。
- 正文标题最多三级（`#`–`###`）；更深的 `####` 及以下会渲染成加粗段落，不再产生 H4–H6。
- `lastmod` 由 `scripts/sync-lastmod.py` 维护，不手改。
- 中文标题锚点由 `data/pinyin.json` 计算；缺字跑 `python3 scripts/sync-pinyin.py`。
- 周刊 frontmatter 固定 `brief` 的 `observe` / `idea` / `read` / `use` 四个 key。
- 周刊 slug 统一 `newsletter-N`（N 为期号）；旧地址在 `static/_redirects` 里 301 到新地址。
- 精选文章在 frontmatter 写 `featured: true`。
- 关于页用 `toc: false`，不需要目录。
- 图片托管在 `img.hulatu.com`；尺寸和主色由脚本写入 `data/image-*.json`。
- 本地未发布草稿放 `drafts/`；`content/**` 下 `draft: true` 也正常。

## 目录

- `content/posts/` 文章、`content/weekly/` 周刊；其余是单页。
- `layouts/` 模板：`_default/` 页面模板、`partials/` 局部、`shortcodes/` 短代码。
- 样式：`base.css` 全站基础；`home.css` 首页、`lists.css` 列表页族、`article.css` 长文页族由 `custom_head.html` 按页追加；`weekly.css`（周刊）、`pages.css`（关于 / 邻居 / 404）、`code.css`（代码高亮与复制）继续按页追加，最后合并内联进 `<style>`（省掉 render-blocking 请求，别再改回外链）；`palette.css` 随搜索脚本按需注入。Twikoo 以原生样式为底，只在 `article.css` 适配提交栏、隐藏页脚并让内容始终展开。
- `assets/js/` 为 `head`（统一复制 / 搜索加载 / 打印 / 统计 / 轻提示）、`motion`（锚点复制 / 内联代码断行 / 代码块滚动渐隐）、`toc`、`palette`（搜索）、`twikoo`（评论）、`archive-filter`、`code-copy`，第三方脚本在 `vendor/`。脚本按页面需要单独加载，不再合并成 `site.js`。
  motion 的代码块滚动提示：滚动容器是 `pre > code`（`pre code` 带 `overflow-x: auto`），测量和 scroll 监听必须挂 `code`，`is-overflow-right/left` 类写到 `pre`、遮罩规则命中 `pre.is-overflow-* > code`；`load` 与 `document.fonts.ready` 各重算一次（等宽字体加载会改变溢出状态），resize 150ms 防抖。内联代码 `<wbr>` 插在 `/`、`.`、`-`、`_` 后，含空格的跳过。
- `data/`：`photo-grid.yaml`、`pinyin.json`、`image-*.json`。
- `static/`：`_headers`、`_redirects`、图标、分享图。
- `functions/` Cloudflare Functions：GoatCounter 统计代理；`www` 跳转由 Cloudflare 区域规则处理。
- `scripts/` 发布与检查脚本；`.github/workflows/` 构建校验。
- `admin/` 本地后台管理（Node 零依赖）：`server.mjs` 接口服务，`lib/` 数据层 / 鉴权 / 预览 / 推送，`public/` 纯原生前端，`test.mjs` 端到端测试。只监听 `127.0.0.1`，凭据 `admin/.auth.json`、回收站 `admin/.trash/`、预览产物 `admin/.preview/` 都在 `admin/.gitignore` 里。

## 边界与坑

- 改样式先认归属：全站基础在 `base.css`，首页 / 列表 / 长文分别进 `home.css` / `lists.css` / `article.css`，周刊、独立页、代码样式继续进对应文件；不要把页面样式塞回 `base.css`。深色模式是 `prefers-color-scheme` 纯 CSS，没有手动开关、LocalStorage 或 `data-theme`。
- 周刊单页文末的「邮件订阅」按钮与「打印」「分享」「支持作者」同一行（`post-footer.html` 的 `.post-actions`；「打印」「分享」常驻，另两个按条件渲染），点击展开 `layouts/partials/weekly-subscribe.html` 面板；用户名在 `hugo.toml` 的 `params.buttondown.username`，留空即隐藏；只用原生表单 POST，不引入 Buttondown 脚本或样式。
- 分享按钮（`[data-copy-link]`，`post-footer.html`）由 `head.js` 复制 canonical 链接，按钮文字临时变「已复制」+ 轻提示；`hlCopy` 已有，不要再写第二套复制逻辑。
- 打印：文章 / 周刊文末「打印」按钮（`[data-print]`）与 RSS 的 `?print=1` 链接都走 `head.js` 的 `printArticle()`（先加载懒加载图再 `window.print()`）；`beforeprint` 自动展开正文折叠的 `<details>`。`@media print` 的纸面变量、隐藏页头页脚、外链附 URL、文末 `.print-url` + `.print-license` 在 `base.css`；**`.post-actions` 的打印隐藏必须写在 `article.css` 的 `@media print`**（合并后 `article.css` 在后，否则 `display: flex` 会盖掉 `base.css` 的隐藏）。
- 文章 byline 的「更新于」只在 `lastmod` 比 `date` 晚 7 天以上时出现（`single.html`），改错字不触发。
- 404 页的搜索入口用 `[data-open-search]`（`head.js` 委托），不要重复 `id="hlOpenCmdBtn"`。
- 首页由 `layouts/index.html` 自绘：不渲染页头页脚，只输出 `content/_index.md` 的正文 + 菜单 + 订阅按钮。
- 构建前先停 `hugo server`，并清掉 `static/.DS_Store`；用 `hugo --minify --cleanDestinationDir`。
- 不要手改 `public/`、`data/image-*.json`、`data/pinyin.json`、`static/images/og/`。
- Hugo 版本固定 `0.172.1`（CI）；`hugo.toml` 的 `min` 暂留 `0.171.0` 兼容过渡期，Cloudflare 的 `HUGO_VERSION` 同步后一起改。
- `_headers` 每个路径块只能写一个路径。
- 搜索索引走 `/index.json?v=<构建版本>`，发布后换 key；Cloudflare 的边缘 TTL 已设 300 秒。
- 不引入前端框架、网络字体、CDN 样式；评论 Twikoo（Workers + D1）、统计 GoatCounter 按现有方式保留。

## 验收

1. `hugo --minify --cleanDestinationDir` 零报错。
2. `bash scripts/check-links.sh` 无站内 404 / 锚点失效。
3. `bash scripts/check-html.sh public` 无结构、alt、对比度问题。
4. `git status` 里派生数据已一并提交。
