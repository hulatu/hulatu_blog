# 维护手册

hulatu.com 的当前操作方式。设计规则见 [DESIGN.md](DESIGN.md)；本文件只写现状，不保留历史版本。

## 技术栈

- Hugo 0.172，静态构建，Cloudflare Pages 托管。CI 固定 0.172.1；Cloudflare 的 `HUGO_VERSION` 也要同步，`hugo.toml` 的 `min` 暂时保持 0.171.0 以兼容未更新的构建环境。
- 没有主题：`themes/` 不存在；模板在 `layouts/`，样式以 `base.css` 为全站基础，按首页 / 列表 / 长文页族追加后合并内联进 `<style>`。
- 图片在 `img.hulatu.com`（Cloudflare R2 + Image Resizing）。
- 评论 Twikoo（Cloudflare Workers + D1）、统计 GoatCounter（同源代理）、订阅 RSS 与 Buttondown 邮件订阅（仅周刊单页文末，原生表单 POST）。
- 系统字体、单文件 CSS、无前端框架、无 CDN 字体。
- 深色跟随系统 `prefers-color-scheme`，没有手动开关。

## 常用命令

| 目的 | 命令 |
|---|---|
| 新建文章 | `new posts/标题` 或 `bash scripts/new-post.sh posts/标题` |
| 新建周刊 | `new weekly/周刊-N` |
| 本地预览 | `hugo server` |
| 干净构建 | `hugo --minify --cleanDestinationDir` |
| 发布 | `bash ./publish.sh "提交信息"` |
| 构建 + 链接检查 | `bash ./deploy.sh` |
| 发布前校验（构建 + 内容 + 链接 + HTML + 拼音） | `bash scripts/preflight.sh` |
| 站内链接检查 | `bash scripts/check-links.sh [public]` |
| HTML 结构检查 | `bash scripts/check-html.sh public` |
| front matter 约定检查 | `python3 scripts/check-content.py` |

构建前先停 `hugo server`，并清掉 `static/.DS_Store`。`public/` 是构建产物，不手改。

## 发布链路

`publish.sh` 依次执行：

1. `bear-paragraphs.py`：把 Bear 风格正文（段与段之间只有单个换行）补成空行分隔的标准 Markdown 段落，让 Hugo 渲染出 Typora 式段落间距（不是 `<br>`）。幂等，只插空行不改原行；跳过代码块 / 列表 / 引用 / 表格 / 公式块。
2. `sync-pinyin.py`：补中文标题锚点字典，并清理当前标题已不再使用的字条。
3. `sync-lastmod.py`：刷新文章 `lastmod`。
4. `sync-image-dims.py`：写 `data/image-dims.json`，清理 `content/` 已不再引用的图片记录。
5. `sync-image-colors.py`：写 `data/image-colors.json`，同步清理失效主色记录。
6. `gen-og.js`：生成每篇文章的分享卡。
7. `preflight.sh`：临时目录构建 + `check-content.py` + `bear-paragraphs.py --check`（仅提示）+ `check-links.sh` + `check-html.sh` + `sync-pinyin.py --check`。**任何一项失败都不提交、不推送。**

提交只走白名单路径：`content/ data/ static/ layouts/ assets/ scripts/ archetypes/ tests/ functions/ .github/`，加上根目录的 `hugo.toml`、`.gitignore`、`README.md`、`CLAUDE.md`、`DESIGN.md`、`MAINTENANCE.md`、`deploy.sh`、`publish.sh`。白名单之外的改动只提示、不提交；已在暂存区里的越界文件会直接拦住（仓库是公开的，这条是防误传私人文件）。然后推送到 GitHub；Cloudflare Pages 的 Git 集成自动构建。本机没有 wrangler，不手动上传。

派生数据随仓库提交，不手改：

- `data/pinyin.json`
- `data/image-dims.json`
- `data/image-colors.json`
- `static/images/og/*.png`

## 目录

```text
content/                文章、周刊、单页
layouts/
  _default/             页面模板
  partials/             页头、页脚、SEO、目录、评论、搜索等
  shortcodes/           写作统计、照片墙、Mermaid 预渲染图、邮箱链接、悬浮二维码
assets/
  css/base.css          设计令牌、重置、基础排版、页头页脚、图标与通用工具
  css/home.css          首页专属
  css/lists.css         归档 / 精选 / 周刊列表 / 分类页族
  css/article.css       文章正文、byline、目录、脚注与评论布局
  css/weekly.css        周刊专属（周刊列表 / 周刊单页）
  css/pages.css         关于 / 邻居 / 404
  css/code.css          代码高亮与复制（含代码块的页面）
  css/palette.css       搜索面板（随 palette.js 按需注入）
  js/                   head（统一复制 / 搜索加载 / 统计 / 轻提示）、motion（锚点复制 / 内联代码断行）、toc、palette（搜索）、
                        twikoo（评论）、archive-filter、code-copy；vendor/ 放第三方脚本
  images/mermaid/       Mermaid 预渲染 SVG
data/                   photo-grid.yaml、pinyin.json、image-*.json
static/                 _headers、_redirects、图标、分享图
functions/              Cloudflare Functions
scripts/                发布与检查脚本
tests/                  检查脚本的已知好/坏样本（scripts/test-checkers.sh 用）
archetypes/             新文章 / 周刊模板
.github/workflows/      构建校验
```

## 页面与模板

| 路径 | 模板 | 说明 |
|---|---|---|
| `/` | `layouts/index.html` | 自述 + 菜单 + 订阅；不渲染页头页脚 |
| `/archive/` | `_default/archive.html` | 归档：分类筛选 + 时间倒序列表（主入口） |
| `/posts/` | — | 不渲染，301 到 `/archive/` |
| `/weekly/` | `_default/list.html` | 周刊列表 |
| `/featured/` | `_default/featured.html` | `featured: true` 的文章 |
| `/posts/...` | `_default/single.html` | 文章 / 周刊单页 |
| `/categories/` | `_default/categories.html` | 分类总览 |
| 旧 `/feed/` | `static/_redirects` | 301 到 `/index.xml` / `/weekly/index.xml` |
| `/404.html` | `layouts/404.html` | 404 |

## 订阅

| 入口 | 地址 | 规则 |
|---|---|---|
| 机器（聚合站 / 阅读器） | `/index.xml`、`/weekly/index.xml` | 永远纯 XML；聚合站提交这两个，改名会断订阅 |
| 人看 | `/index.xml`、`/weekly/index.xml` | 顶栏、首页、页脚所有「订阅 / RSS」直接指向订阅源；普通文章末尾不放 |
| 周刊邮件 | `https://buttondown.com/api/emails/embed-subscribe/<username>` | 只在周刊单页文末渲染（`partials/weekly-subscribe.html`）；用户名在 `hugo.toml` 的 `params.buttondown.username`，留空则整块不显示；纯表单 POST，不加载 Buttondown 脚本 / 样式 |
| 别名 | `/feed.xml`、`/rss.xml` | 301 到 `/index.xml` |

不做内容协商（2026-12-06 起）：Pages 边缘缓存按 URL 存、不认 Accept，同一地址会随机吐 XML 或 HTML。`static/_routes.json` 只保留 `/stats/*`；www 跳转由 Cloudflare 区域 Redirect Rule 处理，仓库内不再放中间件。

## 写作

- 新建走 archetype，默认 `draft: true`；发布前改 `false`。
- frontmatter 填 `title`、`date`、`slug`、`summary`、`description`、`categories`。
- 精选加 `featured: true`；关于页用 `toc: false`。
- 周刊 `brief` 固定 `observe` / `idea` / `read` / `use`。
- 周刊 slug 统一 `newsletter-N`（N 为期号）；旧地址在 `static/_redirects` 里 301 到新地址。
- `lastmod` 由脚本维护，不手改。
- 中文标题锚点由 `data/pinyin.json` 计算；不在 Markdown 里写 `{#anchor}`。
- 图片使用 `img.hulatu.com` 地址；尺寸和主色由脚本同步。
- 本地草稿放 `drafts/`；`content/**` 下 `draft: true` 也正常。

## 常见修改

| 改什么 | 去哪里 |
|---|---|
| 导航 | `hugo.toml` 的 `[[menu.main]]`；菜单 6 项，页头另加「主页」 |
| 首页文案 | `content/_index.md`；布局 `layouts/index.html` |
| 周刊文案 / 标语 | `content/weekly/_index.md`、`hugo.toml` 的 `params.weeklyName` / `weeklySlogan` |
| 精选文章 | 文章 frontmatter 写 `featured: true` |
| 颜色 / 字体 / 宽度 | `assets/css/base.css` 开头的 `:root` 设计令牌 |
| 正文排版 | `assets/css/base.css` 的基础正文与标题；长文区块在 `article.css` |
| 列表 | `layouts/partials/post-list.html` + `.post-list` 样式 |
| 文章页 | `layouts/_default/single.html` + `.post-list` / `.byline` / `.toc` 等样式 |
| 周刊导读卡片 | `layouts/partials/weekly-brief.html` + `.weekly-brief`（`<details>`；≤600px 由内联脚本去掉 `open` 折叠成一行） |
| 周刊文末邮件订阅 | `layouts/partials/post-footer.html` 的 `.post-actions` 按钮 + `partials/weekly-subscribe.html` 面板 + `.weekly-subscribe-*`；Buttondown 用户名在 `hugo.toml` 的 `params.buttondown.username` |
| 文末支持作者 | `layouts/partials/post-footer.html` 的 `.post-actions`；`hugo.toml` 的 `params.actions.donate` 指向唯一微信赞赏码，桌面悬停预览、点击或手机点按打开原图；不再有独立 `/donate/` 页面 |
| 文章头部元信息行 | `single.html` 的 `.byline`；分类显示在行末 `.byline-cat` |
| 页脚 | `layouts/partials/footer.html`；写信与复制邮箱按钮用 `partials/hello.html`，复制逻辑在 `assets/js/head.js` |
| 搜索索引 | `layouts/index.json` 字段 `t/u/c/d/dt/s`；匹配逻辑在 `assets/js/palette.js` |
| 搜索触发 | 首次按 `/`、`⌘K`、悬停或点按搜索按钮时注入 `palette.js` / `palette.css`；索引只在打开面板后请求 |
| 图片 | `layouts/_default/_markup/render-image.html` |
| Mermaid | `layouts/shortcodes/mermaid-figure.html` + `assets/images/mermaid/*-light.svg` / `*-dark.svg` |
| 分享卡 | `scripts/gen-og.js` |
| 缓存头 | `static/_headers` |
| 跳转 | `static/_redirects` |
| robots | `layouts/robots.txt` |
| 404 | `layouts/404.html` |

## 搜索

- 索引：`layouts/index.json`，字段 `t/u/c/d/dt/s`（标题 / 路径 / 分类 / 摘要 / 日期 / 栏目）。
- 匹配：标题、摘要、分类任一包含关键词即命中，按索引顺序最多显示 10 条；结果右侧显示日期。
- 索引 URL 带构建版本 `?v=`：`layouts/partials/custom_head.html` 取全部文章 / 周刊里最新的 `lastmod` 的 Unix 时间写进 `meta[name=index-version]`，`palette.js` 读取后拼成 `/index.json?v=…`；内容一改 URL 就变。
- Cloudflare 的 `/index.json` Edge TTL 已设为 300 秒；可用 `bash scripts/check-cache.sh` 检查。

## 缓存与响应头

- HTML：`Cache-Control: public, max-age=0, s-maxage=300, must-revalidate`。
- CSS / JS：一年 immutable。
- 图片：30 天。
- `_headers` 每个路径块只写一个路径。
- 安全头：nosniff、Referrer-Policy、Permissions-Policy、frame-ancestors、HSTS。

## 评论后端（Twikoo）

- 源码和构建产物在本机 `~/MyTools/twikoo-worker`，对应 Twikoo `2.0.20` 标签；博客仓库只放前端脚本。
- 构建需要 Node.js 26（本机用 `export PATH="/opt/homebrew/opt/node@26/bin:$PATH"`）：先把 `packages/shared/package.json` 与 `packages/server-cloudflare/package.json` 的 `version` 都改成 `2.0.20`，再运行 `pnpm -r --filter '@twikoojs/cloudflare...' build`。不改版本号，管理面板会显示前后端版本不一致。
- 部署目录是 `packages/server-cloudflare`，`wrangler.toml` 里绑定了 D1（binding `DB`）和自定义域名 `twk.hulatu.com`。
- 首次部署：`npx wrangler login` → `npx wrangler d1 create twikoo` → 把返回的 `database_id` 填进 `wrangler.toml` → `npx wrangler deploy`。
- 备份：`npx wrangler d1 export twikoo --remote --output ~/Backups/twikoo-$(date +%F).sql`。建议每月一次，或在升级前导出一份。
- 升级前后端要一起换：后端重新构建部署，前端替换 `assets/js/vendor/twikoo-<版本>.min.js` 并同步 `hugo.toml` 的 `version`。
- 免费版 Workers 每次请求 10ms CPU，控制台出现 `exceededCpu` 时再考虑升级到 Paid，或把后端换到 Netlify。
- 当前在 D1 的 `config` 里关闭了 `SHOW_IMAGE`（图片上传，未配图床），开启了 `SHOW_EMOTION`（2026-12-24 确认，默认 OwO 数据来自 `https://owo.imaegoo.com/owo.json`）；要调整在管理面板的「配置」里操作。
- 管理员入口：在昵称栏输入暗号「管理面板」并失焦，齿轮会出现在 Twikoo 评论标题右侧的操作栏；点开后再输入管理员密码。暗号存在 `HIDE_ADMIN_CRYPT`，可在管理面板里改。
- 回复通知主题存在 D1 `config` 的 `MAIL_SUBJECT`，当前为「胡拉图说｜你的评论有新回复」（2026-12-24 确认）。Twikoo 2.0.20 将这段文字原样作为评论者收到回复时的邮件主题，不替换 `${NICK}` 等模板变量；改 D1 或在管理面板的邮件配置里保存后直接生效，无需重新部署前端。博主新评论通知的 `MAIL_SUBJECT_ADMIN` 是另一项。

## 当前依赖

- Twikoo：Cloudflare Workers + D1 评论，前端脚本本地托管；评论区默认收起，点击「评论」展开；距视口 300px 内即预加载脚本与数据（未点开也加载）。评论以原生样式为底，`article.css` 只适配提交栏、折叠条与点状分割线、隐藏组件页脚并强制评论 / 回复完整展开；欢迎 / 写信提示固定在折叠条右侧（≤600px 隐藏）；`twikoo.js` 只负责折叠开合与懒加载。
- GoatCounter：访问统计，走 `/stats/` 同源代理，尊重 DNT / GPC；前台不展示单篇阅读数。
- 图片：Cloudflare R2 + Image Resizing。
- Functions：统计代理（`/stats/*`）。www 跳转由 Cloudflare 区域规则处理。订阅源不做内容协商。
- 没有前端框架、没有网络字体、没有 CDN CSS。

## 验收

1. `hugo --minify --cleanDestinationDir` 零报错。
2. `bash scripts/check-links.sh` 无站内 404 / 锚点失效。
3. `bash scripts/check-html.sh public` 无结构、alt、对比度问题。
4. `git status` 里派生数据已提交。
5. `bash scripts/test-checkers.sh` 通过（检查脚本自身的已知坏样本自测）。
