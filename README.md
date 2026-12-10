# 胡拉图说

个人博客：[hulatu.com](https://hulatu.com/)。记录生活、思考、跑步与写作，也分享 Mac、AI 和效率工具。

## 技术栈

- Hugo 0.171，静态构建，Cloudflare Pages 托管。
- 没有主题：模板在 `layouts/`，样式在 `assets/css/main.css`，脚本在 `assets/js/`。
- 图片托管在 `img.hulatu.com`（Cloudflare R2 + Image Resizing）。
- 评论 Twikoo（Cloudflare Workers + D1），统计 GoatCounter（同源代理），订阅 RSS。
- 系统字体、单文件 CSS、无前端框架、无 CDN 字体。

## 本地运行

```bash
hugo server
```

构建：

```bash
hugo --minify --cleanDestinationDir
```

构建前先停掉 `hugo server`，并清掉 `static/.DS_Store`。

## 常用脚本

| 目的 | 命令 |
|---|---|
| 新建文章 | `bash scripts/new-post.sh posts/标题` |
| 新建周刊 | `bash scripts/new-post.sh weekly/周刊-N` |
| 一键发布 | `bash ./publish.sh "提交信息"` |
| 干净构建 + 链接检查 | `bash ./deploy.sh` |
| 站内链接/锚点检查 | `bash scripts/check-links.sh` |
| HTML 结构检查 | `bash scripts/check-html.sh public` |
| front matter 约定检查 | `python3 scripts/check-content.py` |

`publish.sh` 会依次同步拼音锚点、lastmod、图片尺寸、图片主色和分享卡，然后提交并推送；Cloudflare Pages 自动构建。

## 目录

```text
content/            文章、周刊、单页
layouts/            模板、局部、短代码
assets/css/         main.css（唯一 CSS）
assets/js/          搜索、目录、图片放大、脚注、代码复制、阅读数
data/               tools.yaml、runs.json、photo-grid.yaml、pinyin.json、image-*.json
static/             _headers、_redirects、图标、分享图
functions/          Cloudflare Functions
scripts/            发布与检查脚本
archetypes/         新文章 / 周刊模板
```

## 页面

- `/` 首页：一段自述、菜单链接、右侧订阅按钮；不显示页头页脚。
- `/archive/` 归档：分类分组与筛选（主入口）。
- `/posts/` 归档旧入口：不渲染，301 到 `/archive/`。
- `/weekly/` 发条周刊：周刊列表与 RSS。
- `/featured/` 精选：frontmatter 写 `featured: true` 的文章，按日期倒序。
- `/categories/` 分类总览。
- `/tools/` 自用工具；`/run/` Garmin 跑步数据。
- `/about/` 关于；`/map/` 站点地图；`/roll/` 邻居。
- `/index.xml`、`/weekly/index.xml` 订阅源；旧 `/feed/` 已 301 到对应订阅源。

## 写作

- frontmatter 填 `title`、`date`、`slug`、`summary`、`description`、`categories`。
- 精选加 `featured: true`；关于页使用 `toc: false`。
- 周刊 `brief` 固定 `observe` / `idea` / `read` / `use`。
- `lastmod` 由 `scripts/sync-lastmod.py` 维护，不要手改。
- 中文标题锚点由 `data/pinyin.json` 计算，不在 Markdown 里写 `{#anchor}`。
- 图片用 `img.hulatu.com` 地址；尺寸和主色由脚本同步。

## 设计

- 正文 18px / 行高 1.75，阅读列 720px，系统衬线栈。
- 颜色：浅色暖白底 `#FCFBF9`、近黑 `#171512`、蓝色强调 `#1D4ED8`；深色 `#111110` / `#E8E4D9` / `#60A5FA`。
- 深色跟随系统 `prefers-color-scheme`，没有手动开关。
- 首页、归档、精选、周刊、文章页共用一套列表与排版规则。
- 文章页有侧栏目录（宽屏）、图片放大、Twikoo 评论和阅读数。
- 页面切换使用 View Transitions、站内预取/预渲染。

## 许可

文章内容采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)；代码可参考，转载内容请注明来源。
