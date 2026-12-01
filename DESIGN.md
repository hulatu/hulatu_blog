---
version: beta
name: hulatu-bearneo
description: >
  本站视觉体系 = 上游 hugo-bearneo 主题（`themes/hugo-bearneo/`）+ 站点层最小偏离。
  主题 CSS 的真值在 `assets/css/theme.css`（复制自主题 `layouts/partials/style.html`，
  有六处登记过的改动，见第 5 节），站点补丁在 `assets/css/custom.css`，升级包在
  `assets/css/upgrade.css`；三者由 `layouts/partials/custom_head.html` 的管道按序拼成
  带内容哈希的 `/css/main.min.<hash>.css`，全站共用、长缓存。
  本文件里的「第 N 段」一律指 `assets/css/custom.css` 第 N 段。
  站点层文件数见 MAINTENANCE.md 第 0 节，逐条列在第 5 节「站点层偏离」。
  **改样式前先读那一节**：绝大多数视觉问题应该在上游那一份里改，
  而不是在站点层再叠一层规则 —— 那是上一版自建主题最后变得无法维护的原因。
  变更历史在 CHANGELOG.md，本文件只写现状。

---

## 0. 当前状态（唯一真值）

> 下面这些是**现在线上生效的值**。后面章节里带日期的旧值都是历史记录，
> 与这里冲突时以本表为准。样式真值在 `assets/css/theme.css` 与
> `assets/css/custom.css`；本表只是摘要。

> ⚠️ **2026-11-22 内联代码外置**（每篇文章页 HTML 少约 14 KB）：升级包 `<style>` 从 `custom_head.html` 末尾搬到
> **`assets/css/upgrade.css`**（拼在 CSS 管道最后，顺序不能换）；三段内联脚本拼成一个长缓存的
> **`/js/site.min.<hash>.js`**（`<head>` 里 `defer`）—— `custom_body.html` 的脚本 → **`assets/js/palette.js`**、
> `partials/hello-script.html` → **`assets/js/hello.js`**（原 partial 已删）、`single.html` 末尾的目录显隐 → **`assets/js/toc.js`**。
> 导航右侧的搜索按钮与深浅色图标按钮改由 **`partials/nav.html` 静态输出**（不再由 JS 追加），首帧图标由 `custom.css` 第 59 段按 `data-theme` 切换。
> 下文历史记录里出现的「`custom_body.html` 的 applyTheme / toggleTheme / ICON_*」「升级包 `<style>`」一律按这里的新位置理解。
> 仍保留内联的只有：主题引导脚本（必须同步执行防闪白）、GoatCounter 加载器（含模板变量）、Speculation Rules、JSON-LD，以及上游主题 `toc.html` 的高亮脚本（主题文件不改）。

| 项 | 当前值 |
| --- | --- |
| 阅读页正文 | **17px / 行高 1.8 / 行盒 30.6px**（文章、周刊、`/about/`、`/privacy/`、`/roll/` 统一；2026-11-27 对齐 sspai） |
| 段间距 | `content > p { margin-bottom: 32px }`，略大于行盒 |
| 标题阶 | h1 **36px**、h2 **30px**、h3 **24px**、h4 **20px**、h5 **18px**、h6 **16px**；全部 600，h1 行高 1.25、h2–h6 1.4 |
| 页头站名 | **22px / 700**（导航 16px 的 1.375 倍；2026-11-28 与导航并到同一行后由 30px 收到 22px） |
| 辅助字号 | byline 15px、TOC 14px、文末推荐元信息 13px、页脚 0.8em（13.6px） |
| 标题锚点 `#` | 默认常显、链接蓝、字号 1em（与标题同大）、`aria-label` 带标题文本、打印隐藏；≤480px 收到 1em 宽、左边距 0.15em，避免窄屏单独折行 |
| 浅色色板 | 升级包：bg **`#FCFCFA`**（2026-11-22 按用户要求改回暖白）/ subtle `#F7F8FA` / hover `#F1F3F6` / text `#111315` / secondary `#374151` / tertiary `#6B7280` / link `#1D4ED8` / border `#E5E7EB` / code `#F6F8FA` |
| 深色色板 | 升级包：bg `#111214` / subtle `#181A1F` / hover `#20232A` / text `#F3F4F6` / secondary `#C8CDD6` / tertiary `#8B93A1` / link `#60A5FA` / border `#262A33` / code `#16181D`（原 `#161618` 已被覆盖） |
| 深浅色模式 | **手动开关 + 跟随系统初值**：`data-theme` 写在 `<html>`，右上角月亮 / 太阳图标切换，`localStorage['hl-theme']` 记住；主题色、giscus 同步。**切换时从点击处圆形绽开**（View Transitions API，500ms），图标同拍转一圈；不支持时退回 0.3s 颜色过渡 |
| 导航 | 关于 / 邻居 / 工具 / 周刊 / 归档 / 订阅（6 项；「首页」由页头站名承担，首页时站名变蓝） |
| 内容量 | 见 [MAINTENANCE.md 第 0 节](MAINTENANCE.md) 的自动区块（`scripts/sync-status.py` 生成）。本文档其余地方出现的篇数都是写那一段时的实测值 |
| 行高来源 | **只在 `assets/css/theme.css` 的 `content` 声明一次 1.8**；`custom.css` 不覆盖（打印 1.5 单独声明） |
| 正文内链 | `content.long-form a` 默认 1px 三级灰虚线（`text-underline-offset: 3px`），悬停变实线 + 当前色；标题锚点、脚注引用/返回排除 |
| 列表与表格 | 列表项之间 `8px`（只给无 class 的直接子级，`ul.blog-posts` 不受影响）；表格单元格 `0.5em 0.65em`、表头 600、数字 tabular、行高 1.5 |
| 圆角 / 阴影 | **图片 / 行内代码 4px；卡片 / 按钮 8px；代码块 / 引用框 / 大浮层 12px；胶囊 999px**。正文与卡片无阴影；浮层用 `--hl-shadow`（浅 `0 16px 40px -12px rgba(17,19,21,.12)` / 深 `0 16px 40px -12px rgba(0,0,0,.5)`） |
| 脚注 / 图注 | 脚注 16px 二级灰；点正文编号就地弹出、鼠标悬停 0.3 秒也弹出（原生 Popover，第 71 段 + `footnote.js`，⌘ 点 / 无 JS 仍跳文末）；图注 0.85em 二级灰，alt 非空时加 `aria-hidden="true"`（避免读屏把 alt 念两遍） |
| 阅读进度条 | 长文页（posts + weekly）顶部 3px 链接蓝；`animation-timeline: scroll(root block)`，零 JS；不支持时整条隐藏 |
| 断点 | **480 / 800 / 1200** 三档（2026-11-23 由 400 / 480 / 600 / 640 / 700 / 800 / 1200 收拢，只往上并、不往下并 —— 窄屏布局提前生效不会溢出）。新规则请从这三档里选 |
| 弹层动效 | 图片放大：打开淡入 0.18s、关闭淡出 0.14s；搜索面板：打开 0.16s + 面板下沉 6px、0.98 → 1 放大（0.18s），关闭 0.12s；打开用 `--hl-ease-out`、关闭用 `--hl-ease-in`（第 69 段）；`@starting-style`，零 JS（`custom.css` 第 60 / 68 段） |
| 引用框 | 长文页蓝竖线 + 浅蓝底 + 左上角 **2em** Georgia 引号（2026-11-23 由 5em 缩小，左内边距 3.2em → 2.4em）（第 39-b 段） |
| 提示框 | `> [!NOTE]` / TIP / IMPORTANT / WARNING / CAUTION，`render-blockquote.html` 输出 `blockquote.callout`；左边框 + 小标题换色，底色 7% 混色，默认标题 说明 / 提示 / 重要 / 注意 / 警告；类型后跟 `-` / `+` 可折叠，外层仍是 blockquote，里面套 `<details>`（第 61 / 70 段） |
| 选中文字 | 浅色链接蓝 20%、深色 32% 底色（第 62 段） |
| 正文颜色 | **所有页面**的阅读区（`content` + `main`）都是 `--hl-ink`，引用块统一二级灰，与文章页一致（首页、404、邻居页、精选导读原来更淡）。页眉、页脚、日期等元信息仍是 ink-2 / 三级灰 |
| 邮箱浮层 | 页脚「问候」、关于页「写信」、邻居页「写信给我」、评论区「写信」共用 `partials/hello.html`（悬浮显示邮箱、点按复制）；`mail-link` 与 partial 都支持 `subject`。正文里的卡片左对齐，评论区的右对齐（第 52 段 / 第 48 段末尾） |
| 图片段落 | 单独一行的图片不包 `<p>`（`hugo.toml` `wrapStandAloneImageWithinParagraph = false`），消除 `<p><figure>` 产生的约 700 个空段落；间距不变 |
| 中文换行 | Goldmark cjk 扩展 `eastAsianLineBreaks`（simple，`hugo.toml`）：段内单个换行两边都是汉字 / 假名 / 、。「」等时不显示成空格；有一边是英文照旧是空格。⚠️ 换行前是全角 ，？！ 时仍有空格（不在 simple 字表里）；要分段就空一行。链接与全角标点之间不留空格，命令参数放行内代码（`--` 否则会被换成短破折号）。样例在 `/style/`「中文排版」 |
| 中英文间距 | 手打空格为主；`main { text-autospace: normal }` 给紧贴的地方补约 2px（Chrome / Edge 140+、Safari 18.4+、Firefox 145+），代码 / 按键 / 公式 / Mermaid 不加（第 43 段） |
| Markdown 扩展 | 数学公式构建期渲染成 MathML（`\( … \)` 行内、`$$ … $$` 独立成行；不开行内 `$`）；Mermaid 本站自带 11.17.2、只在有图的页加载，浅深两份 SVG 按 `data-theme` 显示；`==高亮==` 浅黄底；任务列表复选框占圆点的位置；代码行高亮蓝底 + 左竖线、行号不可选；定义列表、`<kbd>`；可折叠提示框 `> [!TIP]-` / `+`（第 70 段） |
| 锚点跳转 | 正文 h2–h4 `scroll-margin-top: 1.25rem`（第 63 段）；跳到后标题底色亮一下 1.4s（第 65 段） |
| 加载过渡 | 懒加载图片：占位块是**这张图的主色**（`data/image-colors.json` → `--ph`，没有就浅灰）+ **解码完**再 0.32s 淡入（`img.decode()`，不是一下载完就淡；占位色等图片完全不透明后才撤）（首图不做，免拖 LCP）；搜索索引未到时 3 条占位、失败可重试、鼠标悬停「搜索」按钮即预取；结果里命中的字用 `<mark>` 标出；评论区展开淡入（第 64 段 + `motion.js` / `palette.js`） |
| 交互反馈 | 链接变色 0.15s；触屏按压 `scale: .96`（按下 0.08s 跟手、松开 0.18s 回弹）并去掉系统灰块；折叠块高度动画（Chrome 131+；展开 0.26s、收起 0.18s）；点 `#` 同时复制本节链接并在底部提示（第 63 / 65 段 + `motion.js`） |
| 缓动 | **全站两条**（`custom.css` 第 69 段）：`--hl-ease-out` `(.33,1,.68,1)` 管进场 / 位移 / 展开 / 生长，与深浅色绽开同一条（`palette.js` 直接读它）；`--hl-ease-in` `(.32,0,.67,0)` 管退场，配比进场短约 1/3 的时长。悬停变色仍用 `ease`。⚠️ 新动效别写裸 `cubic-bezier`；例外只有 `.hl-theme-spin` 与搜索占位的 `hl-skel` |
| 图表入场 | 跑步页柱状图、关于页热力图第一次进入视口时生长一次（IntersectionObserver，**不用滚动驱动** —— 停在半高会显示错的数字）（第 66 段） |
| 图片放大 | **原生 Popover**（原来是 checkbox + 两个 label）：`button[popovertarget]` 包原图，弹层整块是关闭按钮；Esc / 读屏语义 / 顶层显示由浏览器负责，仍零 JS。有 View Transitions 时 `motion.js` 第 5 段让放大图**从原图位置长出来、关闭缩回原位**；否则淡入 0.18s、淡出 0.14s。放大图仍是背景图（每张图 DOM 里只有一个 `<img>`）（第 68 段）。2026-11-28 评审后给弹层补 `role="dialog"` + `aria-label="图片放大：alt"`，读屏打开后能听到图片说明。RSS 里会把这套标记拆掉，只留 `<img>` |
| 搜索面板 | **原生 `<dialog>` + `showModal()`**：焦点困在面板内、背后页面 inert、Esc 关闭都是原生；`.open` 类仍保留给淡入淡出。输入框 **16px**（防 iOS 聚焦放大）；结果是 **`<a href>`**（⌘/中键新标签、悬停预渲染）；ARIA **combobox + listbox** + `role=status` 播报篇数；输入法组字时不响应方向键 / 回车 |
| 目录高亮 | 站点层覆盖主题 `toc.html`（只留标记），高亮改在 `toc.js` 用 IntersectionObserver + `scrollend` 校正，滚动中不再每帧测量；点目录走原生锚点（地址栏带 `#`，触发 :target 高亮） |
| 标题过渡（试行） | 列表 ↔ 文章跨页时标题移动到 h1 位置；新旧两张标题快照在前 0.14s 交叉淡化完、后段只剩新标题在动（防两层字重影），`view-transition-name: post-title` 只在那次跳转期间挂上（第 67 段 + `motion.js` 第 4 段 + `custom_head.html` 内联 pagereveal） |

2026-11-21 新增两个根级页：`/style/`（所有 Markdown 元素的样式样本，`long-form: true`）与 `/map/`（人类可读的站点地图，同时收技术栈、排版、评论与隐私、站史；原 `/colophon/` 当天并入，301 到 `/map/`）。`/about/` 底部新增「写作统计」：文章/周刊数、累计字数、写作天数，以及过去 365 天的发布热力图（`layouts/shortcodes/writing-stats.html` + `custom.css` 第 51 段，纯构建期生成，无 JS）。2026-11-21 当天改版：统计条改成「小标签在上、大数字带单位」，四列之间用发丝线分隔；热力图加月份刻度与范围/有发布天数，配色改成 `--hl-*` 强调色混合（`color-mix`），注脚用虚线分隔；窄屏 2×2 统计 + 月份与格子一起横向滚动。

2026-11-21 同日并入 Bear Neo 升级包（**按用户要求完全采用，不再做令牌映射**）：
右上角搜索按钮（「搜索 /」文字 + 键位）与深浅色图标按钮，全站 `⌘K` / `/` 命令面板，
归档页「共 N 篇，随机阅读一篇」，文章列表一句话导语（**周刊与分类 / 标签词条页不显示**）与
日期行的「发布于 / 更新于」灰字（不强调，与 byline 同级）。首页绿点 Now 与关于页「关于本机」卡片当天**先加后删**，
按用户要求不再出现在页面上（短代码文件已删除）。
配色、圆角、阴影全部换成升级包的 `--hl-*`（见上表），站点旧令牌在
`custom_head.html` 末尾的「站点令牌桥接」里映射到 `--hl-*`，所以旧组件也一起换色。
**深浅色改为手动开关**：`theme.css` / `custom.css` 里所有 `prefers-color-scheme` 规则
已改成 `[data-theme="dark|light"]`，切换后全站一致。

2026-11-22 阅读体验七项：正文链接补 1px 虚线；列表项留 0.3em；表格内边距 4px → 0.5em/0.65em；
脚注 15px 三级灰 → 16px 二级灰；图注 0.8em 三级灰 → 0.85em 二级灰并给 alt 重复的 `figcaption`
加 `aria-hidden`；长文页加回 3px 阅读进度条（CSS 滚动驱动，零 JS）；浅色底从 `#FFFFFF`
改回暖白 `#FCFCFA`（`theme-color`、`applyTheme`、`manifest.webmanifest` 同步）。
`scripts/check-html.sh` 的对比度解析同步支持 `:root[data-theme="dark"]`，不再只认媒体查询。

同日搜索索引改成「重点信息索引」：只收标题、h2·h3 章节、description/粗体/「」关键词、引用框，
不再索引正文全文；`/index.json` 从 502 KB / gzip 213 KB 降到 137 KB / gzip 61 KB，
命令面板按标题 > 章节 > 关键词 > 引用四级匹配。表格表头补 `scope="col"`；
`publish.sh` 增加 `.git/index.lock`、未完成 rebase 和 `git add` 失败的前置检查。

同日按用户要求把深浅色切换改成**从点击处圆形绽开**（参考 directoryyy.com 的主题切换）：
View Transitions API + `clip-path: circle()`，500ms、`cubic-bezier(.645,.045,.355,1)`（2026-11-23 起缓动改为 easeOutCubic `(.33,1,.68,1)`，见第 2 节）；
月亮/太阳图标在同一拍转 360°。Firefox / 关闭动效时退回原来的 0.3s 颜色过渡。
细节见第 2 节「切换动效」与第 8.13 节。

---

# ⚠️ 以下是上游原值（方便对照主题）；当前生效值见第 0 节。
#    visited 与 link 同色，不再使用下面的 #551a8b。
colors:
  # ── 浅色（默认）─────────────────────────────
  bg-primary: "#fdfdfd"        # 页面底色，几乎纯白
  bg-secondary: "#f2f4f7"      # 行内 code 底 / 表头底 / 控件底
  text-primary: "#1a1a1a"      # 正文与标题
  text-secondary: "#444"       # 引用块 / 图片说明
  text-tertiary: "#8c8c8c"     # 日期列 / 目录文字
  link: "#0066cc"              # 链接
  link-visited: "#551a8b"      # 列表页已访问链接
  border: "#d0d7de"            # 表格线 / 图片描边 / 分割

  # ── 深色（`data-theme="dark"`，右上角手动切换；初值跟随系统）──
  # 只覆盖上面 8 个，--width-max / 字体 / 字号三组不动。
  dark:
    bg-primary: "#121212"
    bg-secondary: "#1c1f24"
    text-primary: "#e5e5e5"
    text-secondary: "#b3b3b7"
    text-tertiary: "#a0a0a0"
    link: "#6da6ff"
    link-visited: "#b388ff"
    border: "#30363d"

typography:
  font-primary: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Source Han Sans SC", "Noto Sans CJK SC", sans-serif'  # ⚠️ 2026-11-05 改成系统字体栈，之前是 Verdana 打头
  font-secondary: "monospace"
  size-primary: "17px"   # 2026-11-27 按少数派收到 17px（原 18px），见 custom.css 第 39 段
  size-secondary: "0.8em"
  body-line-height: 1.5
  content-line-height: 1.8       # ⚠️ 唯一来源是 theme.css；17px × 1.8 = 30.6px，段距 32px
  note: >
    上游只有 `Verdana, sans-serif`。Verdana 不含汉字，中文一直靠浏览器兜底。
    站点层改成系统字体栈（`custom.css` 第 01 段），这是**唯一**动过字体的地方。

    ⚠️ **行高 1.8 是 2026-11-27 按少数派阅读页重定的**
    （`themes/hugo-bearneo/layouts/partials/style.html` 的镜像，生效的是
    `assets/css/theme.css`，见第 5 节）。
    历史：2026-10-14 由 1.6 改成 1.8；2026-11-20 改回 1.8；2026-11-21 先到 1.7、再到 1.6，
    用户当时觉得「偏松」，定在 1.5；2026-11-27 用户以 sspai.com 为参照要求回到 1.8。
    `body` 仍是上游的 1.5：页头 / 导航 / 页脚是外壳，不是阅读面，不跟着放。
    **2026-11-27 口径**：所有阅读页正文 **17px / 1.8 = 30.6px**；
    段距 **32px**；文章与 `/about/` `/privacy/` `/roll/` 不再分两套字号。
    打印仍走 `@media print` 的 1.5（纸面更窄，1.8 太散）。

layout:
  width-max: 680px            # 唯一的宽度令牌。没有 --content-width / --radius / 间距阶梯
  body-padding: 20px
  heading-margin: "16px 0"    # 上游 h1~h6 一律 16px 上下；正文里由站点层加大上间距
  breakpoints:
    - 800px                   # 上游唯一断点：TOC 隐藏 + #minipic 图片放开宽度（站点层另有 480 / 1200，见第 0 节）
  note: >
    上游**没有**间距阶梯（--space-1/2/3）、**没有**圆角档位（--radius-sm/chip/pill）、
    **没有**投影令牌。需要圆角时直接写 px（上游对表格 / 图片 / code / 高亮块一律 4px）。
    上一版那套 `--space-*` / `--radius-*` / `--shadow-*` 随自建主题一起删了，
    别再照旧文档的写法引用。
    2026-11-27 起站点层按 sspai 收成四档：图片 / 行内代码 4px，卡片 / 按钮 8px，
    代码块 / 引用框 / 大浮层 12px，胶囊 999px。
    **升级包层**另有 `--hl-shadow`，只服务浮层（搜索面板、提示条、脚注弹层、问候卡），
    正文与卡片不加阴影。

radius: "4 / 8 / 12 / 999px"  # 图片·行内代码 / 卡片·按钮 / 代码块·引用框·浮层 / 胶囊
hit-target: "无硬性下限"      # 上游没有 44px 触控区约定；站点层只给评论区的「评论」开关补了 min-height: 44px
---

# 设计规范 —— hulatu.com

> 一句话：**本站的视觉体系 = 上游 Hugo Bear Neo + 2026-11-21 的升级包覆写层**。
> 升级包用 `--hl-*` 令牌重写了配色与首页 / 关于页组件，并带来手动深浅色；
> 站点原有的排版、目录、评论、工具页等仍保留，颜色通过「站点令牌桥接」跟随升级包。
> 这份文档登记全部站点层文件与 6 处主题副本改动，免得下一轮改造把已有取舍重做一遍。

---

## 如何使用这份文档

| 你想做的事 | 去哪儿 |
| --- | --- |
| 改升级包配色 / 组件样式 | `assets/css/upgrade.css`（`--hl-*`）。改站点旧组件的颜色去同一文件末尾的「站点令牌桥接」 |
| 改正文排版（标题间距、中文字体） | `assets/css/custom.css` 第 02 段（样式），`custom_head.html` 只负责加载 |
| 改首页 | `layouts/index.html`（结构）+ `content/_index.md`（文案：简介、支持链接、平台入口） |
| 改关于页的介绍块 | `content/about.md` 的纯 Markdown 介绍，**没有照片头像、没有 mac 卡片**；有页面标题 |
| 改支持页 / 换收款码 | `content/donate.md`（结构 + 文案）+ `custom.css` 第 08 段（样式） |
| 改跑步页 `/run/` | `content/run.md`（导语）+ `layouts/_default/run.html`（结构）+ `custom.css` 第 25 段（样式）。数据读 `data/runs.json`，**别在页面里写数字** |
| 改文末「系列」/「相关文章」/「上一篇 / 下一篇」 | 模板 `layouts/_default/single.html`（①②③ 三段）+ `custom.css` 第 09 / 10 段。⚠️ 相关文章的**权重与阈值**在 `hugo.toml` 的 `[related]`，不在模板里 |
| 改 `/roll/` 两组之间的分组标签 | `content/roll.md` 里的 `<p class="roll-group">朋友</p>` / `<p class="roll-group">组织</p>`，样式在 `custom.css` 第 49 段；⚠️ 别改成 `##` 标题（会进目录、破坏平铺） |
| 改代码块配色 | `custom.css` 第 12 段（浅/深两套）。⚠️ 前提是 `hugo.toml` 的 `[markup.highlight] noClasses = false`，改回 true 会让代码块变成看不见 |
| 改「系列」入口 / 总览页 | 入口：`layouts/_default/archive.html` + `custom.css` 第 09 段；总览页：`layouts/_default/series.html` + `content/series.md` + 第 09b 段 |
| 改链接页（朋友 / 聚合站 / 点评） | `content/roll.md` —— **全站唯一的链接页**，一条平铺，前几项是朋友、后面是聚合站，无小标题；条数见 README「站点现状」自动区块 |
| 改导航 | `hugo.toml` 的 `[[menu.main]]`，**不用碰模板** |
| 改页脚 | `layouts/partials/footer.html` + `hugo.toml` 的 `[params] copyright` / `licenseName` / `licenseURL`；「打个招呼」浮层另见 `partials/hello.html` / `assets/js/hello.js` / `custom.css` 第 48 段；正文里的「写信」通过 `shortcodes/mail-link.html` 复用同一套浮层 |
| 改评论区 | `layouts/partials/giscus.html` + `assets/js/giscus.js` + `custom.css` 第 07 段 |
| 改订阅源（feed 字段 / 浏览器视图） | ① feed 本身：`layouts/_default/rss.xml`；② 浏览器打开 feed 时那一页：`layouts/partials/feed-view.html` + `content/feed/` + `custom.css` 第 28 段；③ 谁来分派：`functions/_middleware.js`（见第 4 节「订阅源」） |
| 改 robots / `noindex` | `layouts/_default/baseof.html` 的 robots 分支（见第 5 节） |
| 想加回一个已删功能 | 先在 git 历史里找删除当天的提交，读完理由再决定；当前设计不做「功能回收站」 |

⚠️ 主题目录 `themes/hugo-bearneo/` 基本是**上游副本**（2026-10-10 用 `diff -r` 验过），
只有 `style.html` 有登记的六处改动（生效的是它的镜像 `assets/css/theme.css`）。真要再改它，改完请在本文档第 5 节登记一行
—— 否则下一次跟上游同步会静默覆盖。

---

## 1. 设计谱系

```
Bear Blog（极简博客服务，Verdana + 720px + 虚线 hr）
      ↓ 社区移植
hugo-bearneo（上游主题，本站现在用的就是它；`style.html` 有六处登记改动）
      ↓ 站点层借鉴
yinji.org（同样基于 hugo-bearneo，是「别人怎么用这个主题」的现成答案）
      ↓
hulatu.com（本站：上游主题 + 29 个站点层覆盖文件）
```

**本站自己的设计主张只剩三条**，全部落在站点层，且都很小：

1. **中文字体要显式声明**（上游的 Verdana 栈不含汉字）。
2. **正文标题要有层级**（上游 h1~h6 一律 `margin: 16px 0`，标题和上下段的距离一样）。
   文章页标题后的 `#` 锚点**默认常显**并使用链接蓝，
   标题与正文的区分更直接（见 `custom.css` 第 02 段）。
3. **列表行的日期列不能写死宽度**（上游按它自己的 `"02 Jan."` 7 字符定 80px，
   本站用 ISO 的 `2006-01-02` 10 字符，写死就每行折两行）。

除此之外，**没有第四条**。上一版那套「纸账 + 印章」的语言（冷白纸画布、印章红、
衬线标题、发丝线承担层级、四档圆角、44px 触控区、view-transition 转场、三档时长）
**整体作废**，不要再往这些方向提方案。

---

## 2. 令牌

**唯一真值**：`themes/hugo-bearneo/layouts/partials/style.html` 顶部。
下面这份是摘抄，改上游之后请回来对一次。

### 颜色

浅色 8 个 + 深色 8 个，见文件头 `colors:`。几个要点：

- **只有一个强调色**：升级包墨水蓝 `#1D4ED8`（深色 `#60A5FA`）。站点旧的 `#0066cc` / `#6da6ff` 已被覆盖。
- **深色只覆盖颜色变量**，宽度 / 字体 / 字号不动。
- **深色有手动开关**：`data-theme="dark|light"` 写在 `<html>`，右上角月亮/太阳 SVG 切换，
  初值读系统设置，选择存 `localStorage['hl-theme']`。`theme.css` / `custom.css`
  里所有 `@media (prefers-color-scheme: …)` 已改成 `[data-theme="…"]`，切换后全站一致。
- **切换动效**：优先用 View Transitions API 抓新旧整页快照，
  从**点击坐标**用 `clip-path: circle()` 绽开到铺满屏幕（`custom.css` 第 57b 段只关掉
  默认淡入，动画在 `assets/js/palette.js` 里用 WAAPI 驱动：500ms、easeOutCubic `cubic-bezier(.33,1,.68,1)`，
  取自 `custom.css` 第 69 段的 `--hl-ease-out`（读不到时退回同值常量 `VT_EASE_FALLBACK`），圆和图标共用；2026-11-23 前是 ease-in-out `(.645,.045,.355,1)`，前 100ms 圆几乎不动）。
  ⚠️ 不支持 View Transitions 时的 `.hl-theme-spin` 仍是旧曲线：它是三段关键帧，换 ease-out 会在中间顿一下。
  图标在切换期间单独快照、转一圈（55% 段落带回弹，第 57c 段）；按钮中心点用
  `getBoundingClientRect()` 兜键盘触发。**降级**：`prefers-reduced-motion: reduce` 或
  不支持 `startViewTransition`（Firefox）时，退回原来的 `.hl-theme-transition` 0.3s 颜色过渡
  + `#hlThemeIcon` 的 CSS 旋转。⚠️ View Transitions 路径下**不能**再加
  `.hl-theme-transition`：新快照在过渡起步时抓取，颜色可能还是旧的。⚠️ 第 57b/57c 段的
  规则全部挂在 `.hl-vt-theme` 下（只在切换期间挂到 `<html>`），否则会把第 30 段跨页转场的
  0.2s 淡入一起关掉 / 让图标从整页淡入里被单独摘出来。
- **切换不抖的三条约定**（2026-11-23）：
  ① `.hl-vt-theme` 挂着的那 0.5s 里**全站 transition 一律关掉**（第 57b 段）—— 新快照是实时画面，
  `html, body` 常驻的 0.2s 颜色过渡会让圆里先露出旧颜色、再翻成新颜色。⚠️ 以后给任何元素加颜色过渡都不用再单独排除。
  ② 新快照和图标快照的**第一帧由 CSS 定好**（圆心 0 半径的圆，坐标走 `--hl-vt-x` / `--hl-vt-y`；图标 0.55 倍），
  WAAPI 用 `fill: both`。⚠️ 别去掉 `fill`：CSS 里有了 0 半径的初始圆，动画一结束不带 fill 就会退回去，闪一下旧主题。
  ③ 绽开进行中再点**直接忽略**（`vtRunning`），不打断当前这一圈。
- **Firefox 退回路径**（不支持 View Transitions）：`.hl-theme-transition` 只过渡背景色 / 文字色 / 边框色三项，0.3s、`--hl-ease-out`。2026-11-23 前还有 outline-color / fill / stroke：全页每个元素都要起过渡，属性越少越不卡；站里 SVG 图标都是 `currentColor`，跟着文字色走。
- **正文用最深 ink**：升级包把 `body` 设为 `--hl-ink-2`（浅 `#374151` / 深 `#C8CDD6`），
  长文正文偏淡；站点层只在 `<content>` 上覆盖为 `--hl-ink`（浅 `#111315` / 深 `#F3F4F6`），
  页眉、页脚、日期等元信息仍保持 ink-2，层级不被拉平。对比度：浅色 10.3:1 → 18.6:1，
  深色 11.7:1 → 17.0:1。改的是 `custom.css` 第 39 段。
- ⚠️ **与 yinji.org 逐值相同**（2026-10-11 实测）：两站的 `:root` 浅色 13 行 + 深色 9 行
  **一个字节都不差**，因为两边都是上游 Bear Neo 的原样。
  所以用户 2026-10-11 提的「配色参考 yinji」**无需任何改动** —— 本来就一致。
  真正有差异的只有字体栈（见下）和几处排版补丁（见第 5 节）。

#### 代码块配色（浅色 / 深色两套）

上面说的「深色只覆盖 8 个颜色变量」**不包括代码块** —— 代码块另有一组 `--code-*` 变量，
由站点层在**含代码块的页面**上输出（见 `custom.css` 第 12 段）。

| 令牌 | 浅色 | 深色 | 用于 |
| --- | --- | --- | --- |
| `--code-fg` | `#24292f` | `#e5e5e5` | 普通标识符、标点 |
| `--code-comment` | `#656d76` | `#8b949e` | 注释 `.c .c1 .cm …` |
| `--code-keyword` | `#cf222e` | `#ff7b72` | 关键字 `.k .kn .kd …` |
| `--code-string` | `#0a3069` | `#a5d6ff` | 字符串 `.s .s1 .s2 …` |
| `--code-number` | `#0550ae` | `#79c0ff` | 数字 `.mi .mf …`、运算符 `.o .ow` |
| `--code-function` | `#8250df` | `#d2a8ff` | 函数 `.nf .fm`、类名 `.nc`、装饰器 `.nd` |
| `--code-builtin` | `#953800` | `#ffa657` | 内置 `.nb .bp`、变量 `.nv .vi …` |
| `--code-tag` | `#116329` | `#7ee787` | 标签 `.nt`、插入 `.gi` |

底色**沿用** `--bg-color-secondary`（`#f2f4f7` / `#1c1f24`），与行内 `code` 同一个底；
两者的区别靠 1px `--border-color` 边框，不是靠换底 —— 这样代码块不会在页面里「打补丁」。
深浅两套的每一个 token 对各自底色都在 **4.5:1 以上**（WCAG AA，
最低是浅色注释 4.76:1、浅色函数 4.58:1）。

⚠️ 这**不是**上游或 yinji 的做法 —— 两边用的都是 Hugo 默认的 monokai 内联色，
而它在本站**完全不可读**（详见 `custom.css` 第 12 段）。这是本站的一处**有意改进**。

### 字体

| 角色 | 栈 | 用在哪儿 |
| --- | --- | --- |
| `--font-primary` | `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Source Han Sans SC", "Noto Sans CJK SC", sans-serif`（站点层补，系统字体栈） | 正文、标题 |
| `--font-secondary` | `ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", "Sarasa Mono SC", "Noto Sans Mono CJK SC", monospace`（站点层补） | `<time>`、`<code>`、代码块 |

- ⚠️ yinji 的写法是 `"Verdana","PingFang SC", sans-serif` —— 2026-11-05 之前本站前两项与它逐字相同；改成系统字体栈后已**不再相同**，是用户明确要求的偏离（Verdana 不含汉字，中英混排基线会飘）。
- ⚠️ 上游**没有** `--font-serif`（衬线标题）也没有 `--font-meta`（等宽元信息）这两个概念 ——
  那是上一版自建主题的。现在日期和代码共用 `--font-secondary`，标题和正文共用系统字体栈（`--font-primary`）。
- ⚠️ **`--font-secondary` 2026-10-12 也补了跨平台回退**（原来只是一句裸 `monospace`）：
  `ui-monospace` 起头（macOS 走 SF Mono、Windows 走 Cascadia / Consolas、Android 走 Roboto Mono），
  再挂 `"Sarasa Mono SC"` / `"Noto Sans Mono CJK SC"` 两个**中文等宽**，最后才是 `monospace`。
  第 22 段，全站生效。没有它时中文注释会掉到宋体、与拉丁字符对不齐。

### 尺寸

| 令牌 | 值 | 说明 |
| --- | --- | --- |
| `--width-max` | `680px` | **唯一的宽度令牌**。没有内容列 / 页头列之分；2026-11-27 由 720 收到 680（对齐 sspai） |
| `body` padding | `20px` | 左右上下都是 20px |
| `--font-size-primary` | `17px` | 正文（2026-11-27 由 18px 收到 17px，第 39 段） |
| `--font-size-secondary` | `0.8em` | 页脚 / 图片说明 |
| `time` | `15px` | 硬编码，不走令牌 |
| 副标题 `.dek` | `0.9em`（≈15.3px，比正文小），行高 1.8 | 标题下的灰色副标题，三级灰；开头「摘要：」用 `<strong>` 加重、颜色跟随正文灰（第 39 段） |
| 日期行 `.byline` | `15px`，三级灰；一行 flex + gap（日期、更新、阅读时长） | 标题下的 log line（第 39 段；2026-11-21 去掉中点串，2026-11-27 去掉字数） |
| 目录面板 | 常显 200px 侧栏：左侧 1px 竖线 + 9px 空心圆节点，标签始终可见；当前节圆点亮（链接蓝描边 + 4px 光晕 + 3px 内点），文字链接蓝；贴在正文列右侧 16px | 竖线 + 空心圆时间线（第 40 段；2026-11-28 按用户要求改版） |
| 圆角 | 图片 / 行内代码 `4px`；卡片 / 按钮 `8px`；代码块 / 引用框 / 大浮层 `12px`；胶囊 `999px` | 2026-11-27 按 sspai 收成四档 |
| 移动端字阶 | ≤480px：正文 16px、段距 28px、h1 32 / h2 26 / h3 22 | 第 38-m 段；比 sspai 的 15px 略大 |
| 断点 | `800px` | 主题原生那一档（minipic / image-zoom / TOC 整块隐藏） |
| 断点（站点层） | `1200px` | **桌面侧边目录 TOC 的显示闸门**（第 20 段，>1200px 显示）。≤1200px 改由正文顶部的折叠目录承担（第 46 段；2026-11-02 删过，2026-11-15 恢复）；主题原生的 800px 那档仍在管 minipic / image-zoom |

---

## 3. 布局与节奏

- **单列**。`body { max-width: 680px; margin: auto; padding: 20px }`。
  正文、页头、页脚共用同一条左右边界。
- **层级靠空白和虚线，不靠投影**：上游没有 `box-shadow` 令牌。
  2026-11-27 起正文与卡片一律不加阴影；只有浮层保留减淡的投影
  （搜索面板 / 脚注弹层 / 提示条用 `--hl-shadow`，图片放大遮罩仍是
  `0 8px 32px rgba(0,0,0,.3)`）。
- **`hr` 是虚线**：`hr { border: 0; border-top: 1px dashed }`。
  首页「题记 + 简介」和「最近更新」之间那条分隔就是它，**不用加类名**；
  首页这一条的上、下边距都是 1em（= 段落间距 17px，`custom.css` 第 33 段），
  让「最近更新」上下对称，也与链接行到虚线的距离一致。
- **长文页引用框**：`content.long-form blockquote` —— 3px
  `--link-color` 左线、浅蓝底（亮 `#eef4fd` / 深 `#1a2230`）、左上角
  2em 低饱和 `“`（opacity .3）、右侧圆角 12px。只挂 `posts` + `weekly`
  （`single.html` 的 `$longForm` / `.Params.longForm` 给 `<content>` 加 `long-form` 类），
  `/about/` `/roll/` 等独立页仍是原来的灰线引用；`/style/` 因为要展示文章
  排版，front matter 写了 `longForm: true`。打印去底色、去引号。
  ⚠️ 引号是绝对定位的伪元素，正文靠 `padding-left: 2.4em` 绕开；框上
  `overflow: hidden` 防止引号溢出。别把引号做成行内内容，否则读屏会多读一个引号。
- **`content` 的 line-height 是 1.8**（2026-11-27 对齐 sspai；唯一声明在
  `assets/css/theme.css`），`body` 是 1.5，外壳保持上游不动。
  所有阅读页正文统一 **17px**，行盒 = 17 × 1.8 = **30.6px**。
- **正文段间距 32px，略大于行盒 30.6px**（sspai 实测 32px）。
  旧方案是 1.5em / 27px（与行盒相等），2026-11-27 一并取消。
  **段落本身只加 `margin-bottom`**；「标题 → 首段」的间距由标题自己的
  `margin-bottom` 决定：标题后的段落用 `content h2 + p` 等相邻选择器把
  默认的 `1em` 上边距归零，所以 h2 / h3 / h4 后面实际是 32 / 32 / 24px。
  ⚠️ 不能给所有 `content > p` 写 `margin-top: 0` —— /roll/、/about/ 这类
  正文首段会贴住上方（2026-10-11 踩过）。
  ⚠️ 标题行高不继承正文 1.8：h1 单独 1.2，h2–h6 统一 1.4（`custom.css` 第 38 段）。
  列表、引用块、图片容器、数学块、Mermaid、定义列表也统一到 32px 上下距
  （见 `custom.css` 第 02 / 70 段）；代码块由 `.highlight` 外层接管 32px，
  `pre` 自身归零，行高单独 1.6。
- **正文项目符号**：非 `/roll/` 页面的普通 Markdown 无序列表统一成「链接蓝 5px 圆点 + 1.3em 悬挂缩进」，嵌套列表用 4px 三级灰圆点；`ul:not([class])` 只命中正文列表，`.blog-posts` / `.recent-posts` 这些组件列表和 `/roll/` 都不受影响（`custom.css` 第 02b 段）。

---

## 4. 组件

### 页头

```html
<header>
  <a href="/" class="title" aria-current="page"><p class="title">胡拉图说</p></a>
  <nav aria-label="主导航">…</nav>
</header>
```

- **站名与导航同一行**（≥481px）：`header` 是 `display:flex; flex-wrap:wrap; align-items:baseline`
  （`custom.css` 第 00f 段），站名在左、**导航紧随其后**（不靠右）。导航内部
  `align-items: center`，搜索 / 深浅色胶囊高 **20px**，等于 17px 导航字体的实际文字盒高度，
  与 6 项链接的文字上下沿对齐（链接行盒 25.5px 多出的 5.5px 是行距留白，不算进按钮）。
  ≤480px 退回 block：站名一行、导航一行 —— 390px 内容宽 350px，
  标题 + 6 项 + 两个图标按钮放不下。
- **站名是回首页的入口**：导航里不再有「首页」项，`hugo.toml` 的 `[[menu.main]]` 只剩 6 项。
  首页时站名挂 `aria-current="page"` 变**链接蓝**，其余页面是主文字色（第 00c 段）。
- 站名 **22px / 700**（16px 导航的 1.375 倍）：比导航项大、字重更重，但不再用文章 h1 的档位。
  它仍是 `<p class="title">`，不是 `<h1>` —— 文章页唯一的 h1 是文章标题。
- **没有头像、没有 logo 图、没有图标按钮**。列表页（`/archive/`、`/weekly/`）**没有页面级 h1**，
  这是上游的设计（Bear Blog 同款）。
- 页头**不吸顶**（`position` 默认 static）。

### 导航

**6 项，全部由 `hugo.toml` 的 `[[menu.main]]` 驱动**，模板里一个链接都不写死：

| 标签 | 落点 | 页面标题 |
| --- | --- | --- |
| `关于` | `/about/` | 关于 |
| `邻居` | `/roll/` | 收藏（**收藏 + 友链合并页**） |
| `工具` | `/tools/` | 工具 |
| `周刊` | `/weekly/` | 周刊 |
| `归档` | `/archive/` | 归档 |
| `订阅` | `/index.xml` | ——**不是页面**，是全站订阅源（2026-10-11 新增，weight 60 排最右） |

⚠️ `RSS` 那一项与页脚的 `RSS` 指向**同一个** `/index.xml`。
它不以 `http(s)` 开头，所以 `externalLinksNewTab` 那套不会给它加 `target="_blank"`
（与页脚那个 RSS 链接行为一致：原地打开）。
✅ **有「当前页高亮」**：`nav.html` 输出 `aria-current="page"`，
样式在第 00b 段 —— 当前项转**链接色并加一档字重（500）**，**不加下划线**
（普通项是主文字色无下划线、悬停带下划线）。`RSS` 指向 `/index.xml`、不是页面，
所以它永远不会被点亮。**首页不在导航里**，当前页指示由站名承担（第 00c 段）。
⚠️ 当前页**不加下划线**，靠颜色 + 字重两层区分；不要再提到 600 / 700，
否则会改变导航项宽度和折行位置。
⚠️ 当前页悬停时**仍然会出现下划线**（主题的 `a:hover`），刻意不压。
⚠️ 判断必须**精确相等** `$.RelPermalink`。写成前缀匹配的话，`Posts`（指向 `/archive/`）
会把每一篇 `/posts/…` 都点亮 —— 而本站 143 个内容页全在那条路径下。

导航除 `RSS` 外**全是本站页面**，没有跨站外链；`RSS` 不参与
`externalLinksNewTab`（原地打开，与页脚那个 RSS 链接一致）。
⚠️ 导航项一多，窄屏就会折行：`nav` 靠站点层 `custom.css` 第 00 段的
`display: flex; flex-wrap: wrap; column-gap: 8px`（并清掉末项的 `margin-right`）
保证折行只发生在**项与项之间**。2026-11-28：导航不靠右，紧跟在站名后面；
`align-items: center` 让 20px 的胶囊按钮与导航文字的实际文字盒对齐
（按钮高度 = 字体的 ascent + descent，约 20px；不是 25.5px 的行盒）。
≤480px 折行时 `row-gap: 16px` —— 末项链接的透明命中区向下 4px、下一行按钮向上 12px，
正好 4 + 12 = 16，否则 360px 下点「订阅」右侧会误开搜索。
去掉「首页」后，390px 下 6 项链接只占 234px（20–254px），
工具栏靠右到 370px，一行放得下。

⚠️ **`/roll/` 是全站唯一的链接页**。**共 13 条**，
用 `.roll-group` 轻量标签分成「朋友」「组织」两组（不是 `##` 标题，
见第 4 节），DOM 上仍是**两个 `<ul>`：3 + 10**：
- 前 **3 条是朋友**：花墨 / Cytrogen / 梁某银的博客。**不含千古壹号**（用户明确说不要；
  它的 `blog-list` 就是下面「中文博客琅琊榜」那条，已经在平台那批里了）。
- 后 **10 条是聚合站 / 目录站**（原「博客圈与组织」；2026-11-02 移除了「十年之约」一条，14 → 13）。
- ⚠️ 分组靠 `.roll-group` 小字标签，**别改成 `##`**（会进目录、破坏平铺）——
  细节见第 4 节「收藏 `/roll/`」。
- 结尾照 yinji 还有一行 `&hellip;更新中`；其后追加「交友原则」与「我的友链信息」。

⚠️ **条目格式照 yinji.org/roll**：`- [名称](地址)：一句话点评`。
⚠️ **13 条点评 2026-10-11 晚已由作者自己写全**（3 位朋友 + 10 个平台，每条都有一句）——
**别再当漏写去补**。架构上仍留了口子：要加就直接接在中文冒号后面，不用改别处。

⚠️ 旧地址 `/links/` 与 `/friends/` **都 301 到 `/roll/`**（见 `static/_redirects`）。**别再拆成两页**。

⚠️ 顺序由 `weight` 决定，与 `hugo.toml` 里的书写顺序无关。
`周刊` 的 weight 是 **40**（在 `工具` 35 与 `文章` 50 之间），所以它落在 `文章` **左边**。

增删导航只动 `hugo.toml`；外链自动开新窗口（`externalLinksNewTab = true`，在 `nav.html` 里判）。

### 首页

**逐条照 yinji.org**：

```
> 总得留下点什么吧。            ← 引用块（首页第一行；左侧 3px 链接蓝竖条，与最新一期周刊卡一致）
一名不谈地理…的工科研究生。       ← 段落
如果觉得我的网站不错，可以选择 [支持] 我。  ← 独立段落（2026-11-27 起没有身份条数字）
[GitHub] / [公众号] / [少数派] / [知乎] / [即刻] / [X] ← 一行平台链接（Markdown 段落）
<hr>                         ← 虚线，模板输出
<div class="recent-posts-head-row">
  <h2 class="recent-posts-head">最近更新：</h2>
  <p class="featured-entry">精选文章</p>  ← 右上角，2026-11-28 加回
</div>
<ul class="recent-posts">    ← 5 条，日期 + 标题；**只取 posts，不含周刊**
<section class="latest-weekly">  ← 最新一期周刊：眉标（钟表标记 + 刊名 + 最新一期 + 期号徽章）+ 钩子标题 + summary + 底部标语 / 日期
```

- **首页没有开头的「嗨！」h1**（2026-11-28 按用户要求删除）：正文第一行就是题记引用。
  模板顶部补了一个 **`.sr-only` 的 h1「胡拉图说」**（2026-11-28 评审后加），
  视觉不占位，但读屏与搜索引擎拿到完整的 h1 → h2 大纲；可见标题仍从「最近更新」的 h2 开始。
- 首页的 `content/_index.md` 带 `bodyClass: "home"`：`main` 顶部留 24px（`custom.css` 第 33-b 段），
  否则题记引用（`margin: 0`）会贴住页头。`bodyClass` 也是 `/roll/` 的排版钩子。
- 「最近更新」那一行上下间距一致：h2 边距清零，上面虚线 `margin-bottom: 1em`、
  下面列表 `margin-top: 1em`，各 17px（`custom.css` 第 04 / 33 段）；
  列表条目之间也是 1em，首页的小间距统一到段落节奏，整块下来更紧、更整齐。
- **文案全在 `content/_index.md`**，模板只负责分隔线、列表、周刊块和精选入口。
- **首页没有 Now 与代表作区块**（用户要求移除，相关模板与数据已删）。
- **导航右侧的搜索按钮（「搜索 /」）与深浅色图标按钮由 `partials/nav.html` 静态输出**，
  不在 `[[menu.main]]` 里，事件由 `assets/js/palette.js` 绑定。≥481px 站名与导航同一行（第 00f 段）；
  ≤480px 站名一行、导航一行，6 项 + 搜索（≤560px 隐藏 `/` 键位）与深浅色按钮在 390px 仍是一行，工具栏用 `margin-left:auto` 靠右。
  ⚠️ 2026-11-23 试过把按钮挪到站名那一行（页头两行），用户当时要求恢复；
  2026-11-28 用户明确要求「导航栏和标题栏放在一行」，现按第 00f 段实现，别再改回上下两行。
  触控命中区用透明 `::after` 撑到约 44px（`custom.css` 第 00e 段），外观不变。
  搜索按钮是 **1px 边框胶囊**（边框 `--hl-mute`，浅色 4.67:1 / 深色 6.06:1），
  高 **20px**、与导航文字的实际文字盒一致：文字「搜索」+ `/` 键位；
  触屏与 ≤560px 隐藏键位、只留「搜索」，保证新页头一行。深浅色是 13px 内联 SVG（月亮 / 太阳），
  尺寸规则在 `custom.css` 第 56 段。
- `.hl-section*` / `.hl-project-*` / `.hl-tag-pill` / `.hl-cmd-*` / `.hl-toolbar`
  样式全部在 `assets/css/upgrade.css` 里（升级包原样，不拆到 custom.css）。
  `.hl-project-*` 目前没有调用点（代表作区块未挂载），删掉也不影响构建。
- 2026-11-21：周刊从 `recent-posts` 移出，单独成块 —— 否则同一期会在首页出现两次。
  周刊块只取 latest 一期，摘要取 front matter 的 `summary`；完整列表在 `/weekly/`。
- **2026-11-30 卡片重做**：眉标是「钟表标记 + 发条周刊 + 最新一期」，期号徽章（`第 32 期`）紧跟在「最新一期」右边；`h2` 只放从标题解析出的钩子（`调整一下博客样式…`），让首页直接看到这一期写什么；摘要在上，标语与日期放在一条发丝线下方。底色与长文页引用框同款（浅色 `#eef4fd` / 深色 `#1a2230`），不用渐变；悬停标题转链接蓝并加下划线。钟表标记在 `partials/weekly-mark.html`，副标题解析与卡片结构在 `layouts/index.html`，样式在 `custom.css` 第 53 段。
- 条数由 `params.homeRecentCount` 控制（当前 5），设 `0` 就退回上游原样（只剩正文）。

#### 首页身份条（2026-11-27 移除）

首页不再显示「文章 N 篇，周刊 N 篇，运行 N 天」。`layouts/shortcodes/home-stats.html` 保留但不再调用；要恢复就在 `content/_index.md` 的简介后加回 `{{< home-stats >}}`，支持句仍可紧跟在后面。数字口径是 posts + weekly（归档列表 2026-11-30 起只算 posts，两者不再一致），天数按最早一篇到 `now` 的整天数算。

- `.recent-posts` 的样式在 `custom.css` 第 04 段：
  CSS Grid 两列（定宽日期 + 弹性标题），比上游 `ul.blog-posts` 的 `flex: 0 0 80px` 稳。
  ⚠️ 日期颜色用 `var(--text-color-tertiary)` 而不是 yinji 写死的 `#999` ——
  `#999` 在深色主题下对比度不足。
- ⚠️ **列表必须与 `Recent Posts:` 标题左对齐**（用户 2026-10-11 明确要求「靠近最左边，
  和 yinji.org 一样」）。靠 `.recent-posts { padding-left: 0 }` 顶掉上游
  `content ul { padding-left: 1.5em }`。实测两者左边界相同（同一条 680 内容列）。
  **这条规则一旦失效，列表会缩进约 40px** —— 排查方向见下方「样式块里的注释泄漏」。
- ✅ **2026-10-11 第二轮：五个几何值全部改成 yinji 的值**（用户「按照 yinji 的设计」）。
  原本本站刻意做得更紧凑，现在逐值一致：

  | 规则 | 本站（旧） | 现在 = yinji |
  | --- | --- | --- |
  | `grid-template-columns` | `104px 1fr` | `120px 1fr` |
  | `time` 字号 | `.85rem` | `.95rem` |
  | `li` `margin-bottom` | `.85rem` | `1.2rem` |
  | `li` `line-height` | `1.5` | `1.3` |
  | `ul` `margin-top` | `1.4rem` | `2rem` |

  同时删掉本站多加的 `align-items: baseline` 与 `gap: 4px`（yinji 没有），
  以及原来的 `@media (max-width: 480px)` 单列回退（120px 定宽列在最窄内容区
  352px 下仍留 232px 给标题，实测不溢出，yinji 也没有这条）。
  **实测 A/B（同一视口、同一 `Recent Posts:` 标题排版）**：两站的
  h3 都在 y 52.5–66.5、首条文字顶都在 y 109.0、标题左边缘都在 x 260.0、
  行距都 29.0px —— **逐像素一致**。
- ⚠️ **简介正文不包 `<content>`**（2026-10-11 改，与 yinji 一致、与上游不同）。
  上游 `index.html` 是 `<content>{{ .Content }}</content>`；包着的话首页简介会吃
  `content` 的 **1.8** 行高和 32px 段距，和首页卡片 / 列表的节奏不一致
  —— 首页简介走 `body` 的 1.5。
  去掉这一层之后首页的节奏保持不变。`<hr>` / `<h3>` / `<ul.recent-posts>`
  本来就在 `<content>` 外面，不受影响。
  ⚠️ `content` 是 1.8、`body` 是 1.5，但这一层仍然要留着：
  `<content>` 还带正文段距、`text-spacing-trim` 等块级规则，首页简介包进去
  会跟着正文的段落节奏走。实测首页整页 1.50、`li` 1.30。

#### 那四个平台链接

| 顺序 | 标签 | 落点 |
| --- | --- | --- |
| 1 | 公众号 | **`/wechat/`**（站内独立页） |
| 2 | 少数派 | `https://sspai.com/u/hulatu/updates` |
| 4 | 知乎 | `https://www.zhihu.com/people/hulatu` |
| 5 | 即刻 | `https://web.okjike.com/u/25B20BAD-…` |

- 顺序是用户指定的，别按字母或热度重排。
- ⚠️ **公众号没有网页主页**，只能给二维码。2026-10-11 用户先选了「点开看大图」；
  **2026-11-07 升级成站内独立页 `/wechat/`**（内容 `content/wechat.md`，
  样式 `assets/css/custom.css` 第 38 段）。
  这一行**仍然是四个纯文字链接**，没有新增任何样式；只是第一个的落点从图变成了页。
- 新页面参考了 `zhheo/Wechat-Official-Account-Web`（微信公众号关注界面）的
  **信息架构** —— 二维码 + 「扫描关注」提示 + 公众号名/简介条 ——
  但**没有照搬它的代码和视觉**：原项目是 428px 卡片 / 16px 圆角 / 微信绿 `#1ba059` /
  系统字体 / 带作者自己 ICP 备案号的独立 footer，与本站（系统字体 / 4px 圆角 /
  墨水蓝 `#1D4ED8` / 无投影 / 无第三方请求）是两套语言。这里全部走本站 token。
- ⚠️ **原项目的 `?replyText=` 参数没有引入**：用户 2026-11-07 明确不要
  「关注并回复 XX 领取」。所以这一页**零 JS**。
- ⚠️ **地址的唯一真相来源是 `content/about.md` 的「平台」段**，改的时候两边一起改。

#### 支持入口与 `/donate/` 页

首页那句「如果觉得我的网站对你有帮助，可以选择 **[支持]** 我」里的 `支持`
是一个**站内链接**，指向独立页 **`/donate/`**（`content/donate.md`）。

> 用户原话：「首页的『支持』链接里放之前赞赏我的二维码」。
> 两个二维码（微信 + 支付宝）**只有一个**，没有第二个候选方案 ——
> 在「首页就地展开 / 独立页 / 点开看大图」三选一里，用户选了**独立 `/donate/` 页**。

- 这一页是**从旧自建主题搬回来的**：旧站的打赏块是
  `layouts/partials/donate.html` + `hugo.toml` 的 `[params.donate]`，挂在**关于页**里；
  迁移到上游 hugo-bearneo 时整块（含 `[params.donate]`）被删，
  只剩 `static/images/donate/` 两张图没删 —— 这次就是把这笔资产重新接上。
- **两个码常显**，没有折叠。这一页本身就是内容，不需要「别抢戏」的折叠。
- 布局：`.donate-qrs` 是 `grid` + `repeat(auto-fit, minmax(150px, 220px))` +
  `justify-content: center`。宽屏两列、每列被 `220px` 卡住并整行居中
  （**不用 `1fr`** —— 那会把两个码推到内容区最左最右、中间空一大块）；
  窄屏自动落成一列。
- **收款码是站内静态资源**（`/images/donate/*.webp`，440×440 / 435×435，
  自带白静区、无损 WebP），不走图床、不套 Cloudflare 变换。
  ⚠️ **换码姿势**：把新图裁成「二维码本体 + 白静区」的正方形 webp 覆盖同名文件，
  然后去 Cloudflare 后台 Purge 一次 `/images/donate/*` —— 那条路径配了 30 天缓存，
  不 purge 的话老访客看到的还是旧码。
- 收款方显示名沿用旧配置的 `hututu(**朋)`，写成行内代码（`` `…` ``）而不是裸文本 ——
  裸写 `**` 在 Markdown 里是强调符，靠「后面没有配对的 `**`」才没被解析成粗体，不值得赌。
- front matter：`hideDate: true` + `toc: false`（与 `/about/` 同一套）+ `noindex: true`
  （与 `/privacy/` 一致 —— 两者都是「不是内容」的站点家具页）。

### 关于页 `/about/` 的介绍块（没有头像）


正文最上面那块「名字 + 一行简介 + 关注方向」现在是一段**最朴素的 Markdown**：

```
胡拉图（朋朋）
食品领域研究生 · 郑州
记录思考、跑步、写作；分享一些工具折腾经历。
关注方向： 跑步 / 写作 / 工具折腾 / 思考 / 观察
```

- 结构就在 `content/about.md`：`# 胡拉图（朋朋）` + 三段文字，**没有包任何 div**；
  `custom.css` 第 03 段**刻意留空**（保留段号是为了不动 04~08 的编号，与 06 段同一做法）。
- **全站没有头像**：页头与关于页都不显示，`static/images/avatar.webp` 也已删除。
- ⚠️ **别再给关于页加头像**。若哪天要加：主题的全局 `img { margin-left:auto; margin-right:auto }`
  在列方向 flex 里会盖过 `align-items`，窄屏要把 `margin` 显式归零；两栏时左栏必须 `min-width: 0`。
- ⚠️ 别加 `content > :first-child { margin-top: 0 }`：它会把首行顶到导航栏下面（见第 5 节第 ③ 条规矩）。
- **页面标题正常显示**：`/about/` `/roll/` 与文章页 / 周刊页一致，由站点层 `single.html` 输出 `<h1>`。
  `hideTitle` 开关仍保留，供 `/contact-qq/`、`/contact-wechat/` 等极简页使用。

### 关于页 `/about/` 的章节结构

`/about/` 是**全站唯一的人物页**（原 `profile.hulatu.com` 子站的内容并到了这里）。

- 平台入口**只在首页**那一行，关于页不再列一遍。
- 「联系我」：QQ 与 WeChat 分别指向 `/contact/qq/` 与 `/contact/wechat/`（见下面「联系页」一节），Gmail 是 mailto。
- 「博客导览」那一节**全是站内链接**。

⚠️ 这一页的章节顺序（改之前想清楚，TOC 是从这里生成的）：
`介绍（无标题）→ 这个站 → 联系我 → 写作统计`（3 个 h2；TOC 自动生成）。
新增小节
**照常写 `## 标题` 就行** —— 拼音锚点在构建期自动生成（见 8.1），
md 里**不要**再手写 `{#pin-yin}`。

### 联系页 `/contact/qq/` 与 `/contact/wechat/`：一页一码

关于页「联系我」里的 QQ 与微信，原来各是一条指向图床裸图的链接
（`img.hulatu.com/post/…webp`），点开是浏览器缩放的图片。用户要求
「设计成公众号的二维码一样」，最终做成**分开、每页只放一张**的两个独立页：

| 页面 | 内容文件 | 二维码 |
| --- | --- | --- |
| `/contact/qq/` | `content/contact-qq.md` | `paIl9a.webp`（954×954） |
| `/contact/wechat/` | `content/contact-wechat.md` | `qbD1Mk.webp`（762×762） |

- ⚠️ 两个文件都在 content 根目录，用 front matter 的 `url:` 落到 `/contact/` 下面。
  **不要**改成 `content/contact/` 目录 —— 那会生成一个 `/contact/` 章节页
  （list.html 会输出标题 + 子页列表），与「每页一张图」的目标不符。
  现在 `/contact/` 本身是 404，关于页直接链到两个子页。
- **视觉完全复用 `/wechat/`**：每页就是一个 `.oa-wrap`（256px 居中）：
  `.oa-qr` + `.oa-tip` + `.oa-profile`。全部样式来自 `custom.css` 第 38 段，
  **零新增布局样式**（同页双码时期的第 49 段已随改版删除）。
  改二维码的边框 / 圆角 / 信息条尺寸，`/wechat/` 与这两页会一起变 —— 这是故意的。
- **信息条**：头像沿用 `/images/wechat/avatar.webp`（站点标识 H，不是真实头像），
  名字「胡拉图」+「扫码加我好友」，与公众号页同一套语言。
- **素材仍是图床地址**。`.oa-qr` 固定 256×256 并加了 `object-fit: contain`，
  非正方形时留白、不拉变形。要本地化就下载到 `static/images/contact/qq.webp` /
  `wechat.webp`，再改对应 md 里的 `src`。
- 页面设置与 `/wechat/` 一致：`hideTitle` / `hideDate` / `toc: false` / `noindex: true`。
  导航里没有这两项，入口只在关于页的「联系我」。

### 收藏 `/roll/`

导航里的「邻居」指向的就是这一页。**全站唯一的链接清单**（友链页 `/links/` 已删，301 到这里）。

形态**照 yinji.org/roll，2026-11-21 又补了页尾**：

```
<title>收藏 | 胡拉图说</title>     ← 标题只在这里 + 导航高亮
[没有 h1]
这里是我常读、常逛的地方，还有几个我认识的朋友。…
朋友
• 花墨：一个很有设计感、很温暖的网站。
• Cytrogen：…
• 梁某银的博客：…
组织
• …（共 10 条聚合站 / 组织）
…更新中
交友原则
• 双向链接 …（链接蓝圆点 + 加粗引导词）
[写信给我]（友链申请）
我的友链信息
• 网站名称 / 地址 / 描述 / LOGO / 邮箱
```

- **有页面标题**（与文章页 / 周刊页一致）；
  此前照 yinji 用 `hideTitle: true` 藏掉，现在 front matter 不再设该键。
  `hideDate: true` 仍保留（独立页不挂日期）。
- **分组用轻量标签，不用 `##` 小标题**（2026-11-21 第五次改版）：
  `<p class="roll-group">朋友</p>` / `<p class="roll-group">组织</p>`，
  样式在 `custom.css` 第 49 段（0.8rem 小字，无右侧延长线）。这样既重新显出分组，
  又不会进右侧目录、也不会把平铺页切成章节。**别改成 `##`**。
- 2026-11-21 第六次改版在页尾加了「交友原则」与「我的友链信息」，
  参考花墨的 `/link/`；原则是普通列表，信息是小列表。
  仍然**不新增 `##` 标题**，页面的平铺结构不变。
- **2026-11-21 排版美化（第七次）**：`content/roll.md` 的 front matter 加
  `bodyClass: "roll-page"`，样式在 `custom.css` 第 55 段。
  朋友 / 组织两列去掉圆点，改成**无横线**的链接行（名称加粗、点评次级灰、
  悬停时名称变链接蓝并出现下划线，**不再让其余行变淡** —— 用户明确不喜欢这个效果）；
  交友原则改成 **5px 链接蓝圆点 + 1.3em 悬挂缩进**，引导词用 `<strong>` 加粗
  （不再用 `01–05` 编号，也不用浏览器默认 disc）；
  同一套圆点已推广到全站正文列表（`custom.css` 第 02b 段），`/roll/` 因 `bodyClass` 单独保留；
  「我的友链信息」变成 12px 圆角的浅色信息块（无边框、无内部横线）。
  ⚠️ 第 55 段用 `content > ul:nth-of-type(1..4)` 定位四段列表
  （1 朋友 / 2 组织 / 3 原则 / 4 信息）。**往 `roll.md` 加删列表必须同步改选择器**，
  否则样式会套错段。
- ⚠️ **别再拆回两页**（`/links/` 已 301 到 `/roll/`），也**别把链接并成两栏**。
- 条目格式 `- [名称](地址)：一句话点评`，冒号后是作者自己写的点评。
  ⚠️ 列表项里不要在 `</a>` 和中文冒号之间手写空格（见第 5 节 `render-link.html`）。
- 结尾照 yinji 补了一行 `&hellip;更新中`，原则与友链信息排在它后面。
- ✅ **分组靠 `.roll-group` 轻量标签**（2026-11-21 第五次改版）：
  `<p class="roll-group">朋友</p>` / `<p class="roll-group">组织</p>`，
  样式在 `custom.css` 第 49 段（0.8rem 小字，无右侧延长线）。
- **2026-11-21 晚：整页去线**（用户：「不要有那么多分割线」）：
  `.roll-group` 去掉右侧延长线，朋友 / 组织列表去掉逐行 `border-bottom`，
  信息块去掉外边框与 `li + li` 内部横线，只保留浅色底。分隔只靠字号、字重与间距。
- ⚠️ **裸 HTML 块会把页面拆成两个 `<ul>`**（3 条朋友 + 10 条组织）——
  Goldmark 遇到块级 HTML 就会封闭当前列表。这是**预期行为**：
  视觉上仍是连续的，语义上也正好是两组（屏幕阅读器会说「列表，3 项」+「列表，10 项」）。
- `hideTitle` **不再用于 `/roll/` `/about/`**（两页都显示标题）；开关仍保留给联系页。

### 跑步 `/run/`

**这一页原来是个独立子站 `run.hulatu.com`**（源码 `sites/run/`）。2026-10-12 用户要求
「把 `run.hulatu.com` 变成 `hulatu.com/run`，把网页变成我博客里的一个页面」，于是：

- **正文**由 `layouts/_default/run.html` 从 `hugo.Data.runs`（= 仓库根 `data/runs.json`）
  渲染 —— `content/run.md` 里只有导语一句话，**一个数字都不写在页面里**。
- **数据来源没变**：`data/runs.json` 每天由 CI 的 `scripts/sync-garmin.py` 刷新；
  子站当年也只是靠 `[[module.mounts]]` 挂载同一个目录，**从来没有第二份副本**。
- **结构**：`<h1>跑步</h1>` → 导语 → `## 总览`（8 格）→ `## 近期状态`（4 格）→
  `## 个人纪录`（4 格）→ `## 年度汇总` → `## 月度里程`（柱状图）→ `## 全部记录`
  （按年 `<details>`，最早那一年默认展开）→ 一行「数据更新于 …」。
- **样式**在 `assets/css/custom.css` 第 25 段。

⚠️ 这一页**没有**面包屑 / TOC / 评论区 —— 它走自己的模板，根本不经过 `single.html`，
所以 `$longForm` 那一整套（系列带、上下篇、giscus、标题锚点）都不适用。
⚠️ **柱状图用 `--link-color`**，不引入第三种颜色（404 页的主按钮也是它）。
⚠️ **月度柱状图的横向滚动条**：原来 `.month` 最小 48px、`gap` 6px，
15 个月最少要 **804px**，而正文只有 680px → **桌面端也一直在横向滚动**，每个访客都看得见
一条 15px 高的原生滚动条压在 200px 的图里。现在三处一起改：`.month` 最小 **38px**、
`gap` **4px**（15 个月 **626px** < 680px，桌面端**不再溢出、滚动条消失**）；真的溢出时
（手机、或月份涨到 17 个以上）滚动条走 `scrollbar-width: thin` + `::-webkit-scrollbar{height:6px}`
**6px**、轨道透明、滑块 `--border-color` 圆角；`padding-bottom: 6px` 给滑块留一条独立槽，
不压住 `25-05` 那行月份标签。⚠️ 别图省事改成 `overflow-x: hidden` —— 手机上一屏只放得下
8 个月，藏了滚动条就没人知道右边还有 7 个月。⚠️ `.month-key` / `.month-value` 的 `0.72rem`
别再调大：41px 的格子刚好装下 5 个字符，调大会让相邻标签叠在一起。
⚠️ 旧域名 `run.hulatu.com` 现在既不解析也没有内容；要让它跳回 `/run/`，需要在 Cloudflare 重建 CNAME + 一条 301（或配 Bulk Redirect）。

### 归档 `/archive/` 与周刊 `/weekly/`

两页都走「上游 `list.html` 的形态」：**篇数 + 按年分组的列表**。
两页都**没有搜索框**；全站搜索走 `⌘K` / `/` 命令面板。

- `/weekly/` 用站点层 `layouts/_default/list.html`（上游那份的 5 处界面文案英译中 + 删标签墙）。
  **不显示一句话导语**：`list.html` 只给 `Kind == "section"` 且非 weekly 的页传 `desc=true`；
  分类 / 标签词条页一律不显示摘要（2026-11-28 按用户要求改）。
- `/archive/` 用 `layouts/_default/archive.html`（**站点层新增**，因为 `/archive/` 是普通内容页
  不是 section，上游没有对应模板）。内容 = `posts`（2026-11-30 起**不再混入周刊**；周刊统一去 `/weekly/`），按年分组；页顶有一句 `.archive-note` 指路。
- **2026-11-21：计数行改成「共 N 篇，随机阅读一篇。」**，随机入口从页脚移到这里。
  结构照 `/weekly/` 的「共 N 期，请订阅 RSS」：`#post-count` 只包计数，
  随机链接在同一个 `<p>` 里、但**在 span 外面**（`#post-count` 只包计数；
  2026-11-21 前那个过滤脚本会重写 span 的 `textContent`，放进去会被抹掉，
  以后若再加过滤逻辑也照此办理）。点击由 `custom_body.html` 的
  `#archive-random` 监听，读 `/index.json` 随机跳一篇；无 JS 时回落到 `/archive/`。
- **2026-11-21 晚排版微调**：年份标题后面补「N 篇」（`ul.blog-posts .year-count`，
  三级灰、0.62em）；计数行下面新增「分类 / 系列」双入口，见下。
- ⚠️ **两页都有页面级 `<h1>`**（归档「归档」、周刊「周刊」）；列表页没有 h1 的是首页和词条页。
- ⚠️ **都没有分页**（上游不用 `.Paginate`）。`/weekly/page/1..3/` 与首页 `/page/*` 的旧地址
  在 `static/_redirects` 里 301 兜底。
- ⚠️ **都没有标签墙**（上游 `list.html` 底部会铺全部标签，本站 187 个，五屏蓝色链接）。
  用户在 2026-10-10 明确不要标签云，`/tags/` 索引页也一并 `disableKinds` 关掉
  （`/tags/xxx/` 词条页仍然生成，文章下方的标签链接照常可用）。

#### 全局命令面板

`layouts/partials/custom_body.html`（升级包原版）在任何页面底部输出对话框：
按 `⌘K`（非苹果设备 `Ctrl K`）或 `/` 呼出，搜标题、章节、关键词与引用框，`↑↓` 选择、`Enter` 跳转、`⌘/Ctrl+Enter` 新标签打开、`ESC` 关闭。

- **索引仍是 `layouts/index.json` 的 `/index.json`**，字段 `t/u/g/h/k/d`
  （标题 / 路径 / 标签 / h2·h3 章节 / 关键词 / 引用框）。
  升级包原版读 `{title,url,summary,date,section}`，所以 `custom_body.html` 的
  `loadIndex()` 里做了一次字段映射（`t→title`、`u→url`、`d→summary`、`g[0]→section`、
  `h→headings`、`k→keywords`）。匹配顺序：标题 > 章节 > 关键词 > 引用。
  ⚠️ 别把 `/index.json` 换成升级包自带的 `_default/index.json`：本页面板还靠
  `t/u/g/h/k/d`，换了会把命令面板的搜索弄坏。
- 面板**第一次打开时才 fetch 一次**，之后缓存在内存里；索引约 **137 KB / gzip 61 KB**
  （只收标题、章节、关键词、引用，不再索引正文全文）。
- 空查询展示最近 10 篇 + 「随机读一篇文章」+「切换深浅色」两条快捷指令。
- ⚠️ 如果再加页内输入框，记得给 `/` 快捷键补回 `typing` 守卫。
- ⚠️ 别再加第二份 `keydown`（比如「`/` 跳到某个输入框」）—— 两处同时监听会一次开两个面板，或面板打开后页面又跳走。
- 样式在 `assets/css/upgrade.css`（`.hl-cmd-*`），面板 520px / 12px 圆角 / 模糊遮罩；输入框 **16px**
  （<16px 时 iOS Safari 聚焦会放大整页；`custom.css` 第 26 段的 `input` 规则会被类选择器盖掉，所以改在 upgrade.css）。
- **结果项**：文章 / 归档 / 地图是 `<a href>`（⌘ / Ctrl / Shift 点击、中键、右键复制链接、悬停预渲染都是原生行为）；
  随机 / 深浅色 / 重试三条快捷指令没有地址，仍是 `<button>`。⚠️ 别改回 `<button>` + `location.href`。
- **读屏**：APG 的 combobox + listbox 模式 —— 输入框 `role=combobox` + `aria-activedescendant`，
  列表 `role=listbox`，`role=option` 直接挂在 `<a>` / `<button>` 上（`<li role=none>`，option 里不能再嵌可聚焦元素）；
  焦点始终留在输入框。`#hlCmdStatus`（`.sr-only` + `role=status`）停手 400ms 后播报「找到 N 篇」。
- **选中态只有一个**：`.hl-cmd-item:hover` 已删，悬停由 `pointermove` 同步成 `.selected`；方向键与悬停都走 `setSelected()`，不重画列表。
- **输入法**：`keydown` 在面板打开时先判 `e.isComposing || e.keyCode === 229`，组字期间的方向键 / 回车归输入法。
- **没搜到**：列表顶部一行灰字提示 + 「归档 / 网站地图 / 随机读一篇」三个去处，不再是死胡同。
- 占位文字用省略号字符「…」，不是三个点；placeholder 颜色显式用 `--hl-mute`
  （2026-11-28 评审：浏览器默认灰在浅/深底只有 4.49:1 / 4.07:1，低于 4.5:1）。
- 底部提示行按平台写 `⌘K` / `Ctrl K`（`#hlCmdHint`）；触屏设备（`hover: none` + `pointer: coarse`）整行隐藏，
  输入框右侧的 ESC 键帽换成 32px 的「×」关闭按钮（2026-11-28）。
  结果列表 `overscroll-behavior: contain`，滚到底不带动背后页面。
- **打开面板时锁页面滚动**（2026-11-28 评审）：`<dialog>` 的 `showModal()` 只让背后 inert，
  滚轮 / 触摸仍会滚正文；`palette.js` 给 `<html>` 加 `hl-cmd-open`，CSS 锁 `overflow: hidden`，关闭时恢复。
- 结果右侧的命中上下文只截 18 字；完整命中文本写进结果项的 `title`（读屏与悬停都能拿到），
  避免「章节 · 视频…」这类截断后无法区分。

#### 「分类 / 系列」入口与总览页

`/archive/`（导航 Posts）顶部在「共 N 篇。」下面、文章列表上面只有一行入口：

```
分类　8 类 · 145 篇　　系列　3 组 · 23 篇
```

点进 **`/categories/`** 或 **`/series/`** 才是完整总览；归档页**不再铺开任何篇目**。
⚠️ 这两个计数是**全站口径（posts + weekly）**，与落点页一致，所以会和归档列表的「共 N 篇」（只算 posts）不同；页面顶部的 `.archive-note` 已说明周刊去了 `/weekly/`。

- **别把篇目搬回归档页，也别把「分类 / 系列」塞进主导航** —— 入口只属于 Posts 顶部。
- 入口样式 `.series-entry`：一行内联链接，标签加粗、`N 组 · N 篇` 走三级灰；
  **无边框、无底色、无卡片、无箭头**（箭头 2026-11-03 按用户要求去掉）。
  `.archive-browse` 负责多入口的 flex 间距与换行。
- 总览页模板 `layouts/_default/series.html`，内容页 `content/series.md` 只放
  title / description / 一句 intro，front matter 是 `layout: "series"`、`hideDate: true`、
  `toc: false`。
- 总览页每行是 `序号 | 标题 | 日期` 三列 grid：标题在中间列自由换行（**不截断**），
  日期贴右、与首行基线对齐；行间只靠间距，没有发丝线。
- 站里现有 **3 组 23 篇**：跑步 14 / 综述写作 5 / 居家流水账 4，靠 content 的
  `series:` 字段表达（**字符串，一篇只能属于一个系列**）。`series: ""` 是空值，不算一组。
- 数据口径（入口计数、总览页、文章页文末的系列带）**三处一致**：
  `where $posts "Params.series" $name` + `.ByDate`（升序 = 连载顺序）。
- 系列名旁边的标题前缀（「综述写作之-」「居家流水账-」）会剥掉，
  完整标题留在 `title` 属性里（悬停可见）。三处剥法一致。
- 样式：入口在 `assets/css/custom.css` 第 09 段，总览页在 09b 段。**没有印章红**，只用正文色 + 三级灰。

#### 分类总览页 `/categories/`

分类词条页一直可索引；`/archive/` 顶部和 `/map/` 都链到 `/categories/`。

- `hugo.toml` 的 `disableKinds = ["taxonomy"]` 仍然关着：关的是 `/categories/` 与 `/tags/` 两个**索引页**，词条页 `/categories/<词>/` 照常生成。**不要打开 taxonomy kind** —— 会把 232 个标签索引页一起放出来。
- `/categories/` 用普通内容页 `content/category.md`（`layout: "categories"` + `url: "/categories/"`）占位，模板 `layouts/_default/categories.html` 读 `.Site.Taxonomies.categories`。
- 每行：名称 + 篇数（右对齐）+ 描述；按篇数从多到少。
- 样式在 `custom.css` 第 58 段：单列、无卡片、无分割线，hover 只把名称变链接蓝。
- 词条页的标题 / 描述来自 `content/categories/<词>/_index.md`；改描述会同时改这一页和词条页。

### 文章页

- **`<h1>` 标题** + 日期行（`.byline`，15px，三级灰；一行 flex + 间距：日期、更新、阅读时长、阅读数；**不再显示字数**） + 副标题 `.dek`（0.9em，三级灰，行高 1.8；开头「摘要：」加粗但同色） + 正文（周刊末尾的 `.weekly-outro` 里含订阅、留言、来信引导） + **分类 / 标签行** + **文末推荐** + 评论区 + **电脑端右侧目录**（>1200px；≤1200px 用正文顶部折叠目录）。顺序是 2026-11-06 晚调的：之前副标题夹在标题与日期行之间，用户要求日期行紧贴标题下方。日期 / 更新 / 阅读时长 / 阅读数各带一个 14px 线性图标，文字标签只留给读屏；阅读数由 `assets/js/views.js` 异步取 `/stats/views`，加载前 `hidden`，失败就保持隐藏，不占位也不显示错误的 0。
- ⚠️ **分类入口在文末标签行**（2026-11-27 面包屑移除后）：`.post-taxonomy` 先显示 `▸分类词条`，再接 `#标签`；两者都是链接蓝、同一字号，只靠符号区分；周刊的分类固定是「周刊」，跳过。
  2026-11-28 评审后补可访问名：分类链接里加 `.sr-only` 的「分类：」，标签前加 `.sr-only` 的「标签：」——
  视觉不变，读屏不再听到一串无类别语义的链接。
  ⚠️ 别再单独加一行分类，也别把可见面包屑加回来。
- **标题行可以整行藏掉**：front matter 写 `hideTitle: true`（站点层 `single.html` 识别）。
  目前用于 `/contact-qq/`、`/contact-wechat/` 这类极简联系页；`/roll/` `/about/`
  显示标题，不再设该键。与 `hideDate` 是两个独立开关。
- **日期行可以单独藏掉**：front matter 写 `hideDate: true`（站点层 `single.html` 识别）。
  用在 `/about/`、`/now/`、`/roll/`、`/donate/` 这几个独立页 —— 它们挂一个「最后修改于某天」
  没有意义。⚠️ **`date` 字段本身别删**，RSS / og meta 还要用。
- 上游原本把标题和日期**写死给 `blog` 段**，导致 `/weekly/` 的 25 篇、`/about/`、`/privacy/`
  全都渲染成「没有标题没有日期的裸正文」。站点层去掉了这层条件。
- **代码块没有红绿灯**（复制按钮 2026-10-11 已加回，见下节）—— 上游只有 `pre code` 的底色和圆角。

#### 代码块的语法配色

> 用户原话：「我的博客代码区域的色彩显示，阅读体验不太好」

**先说实话：改之前它不是「不好看」，是「看不见」。** 详见 `custom.css` 第 12 段。

```
改前（monokai 内联色 vs 主题强制的浅色底 #f2f4f7）
  普通标识符 #f8f8f2   对比度 1.03:1   ← 完全看不见
  函数名     #a6e22e   对比度 1.41:1   ← 完全看不见
  字符串     #e6db74   对比度 1.29:1   ← 完全看不见
  数字       #ae81ff   对比度 2.58:1   ← 几乎看不见
  关键字     #f92672   对比度 3.44:1   ← 勉强
  注释       #75715e   对比度 4.45:1   ← 勉强
```

改后**每一个 token 都在 WCAG AA（≥4.5:1）以上**，浅色 / 深色各一套（配色表见第 2 节「代码块配色」）。

- 底色**沿用** `--bg-color-secondary`，与行内 `code` 同一个底；两者靠 1px 边框区分，
  不靠换底 —— 这样代码块不会在页面里「打补丁」。
- **修法的关键在 `hugo.toml`，不在 CSS**：必须 `[markup.highlight] noClasses = false`
  让 Chroma 别再写内联样式，CSS 才够得着它。**改回 `true` 会立刻退化回「看不见」。**
- 配色在 `assets/css/custom.css` 第 12 段。

实测（`/posts/2026/10/07/engineering-students-use-macbook/`）：像素采样确认底色 `#f2f4f7`，
字色分别是 `#0a3069`（字符串，最多）/ `#656d76`（注释）/ `#24292f`（标识符）/ `#cf222e`（关键字），
**内联 monokai 色 0 处残留**。

- **图片带 `width` / `height`**：正文 `<img>` 都带真实宽高（取自
  `data/image-dims.json`），加载前就占好版面 → 无 CLS。⚠️ 配套**三件套缺一不可**：
  ① 数据文件 `data/image-dims.json` ② `render-image.html` 输出属性 ③ 第 21 段的 `img { height: auto }`。
  少了 ③ 时 `height` 会当硬高度生效，图会被**竖向拉伸**（实测旧产物 21 张图全部塌成 720×2px）。
- **图片有 CSS-only 放大**（`imageZoom = true`）：点图弹近黑遮罩 + 右上角 ✕。
  纯 `:checked` 实现，没有 JS，也没有上一版那个带 `focus-trap` 的灯箱。

#### 面包屑 / 文章层级（2026-11-27 起不显示）

可见面包屑已移除：文章页标题上方不再有「首页 / 归档 / 分类」。分类入口并进文末标签行（`.post-taxonomy`，第 13 段）；周刊跳过「周刊」分类（不提供额外信息）。`layouts/partials/breadcrumbs.html` 现在只输出 `BreadcrumbList` JSON-LD（文章 4 段、周刊 3 段），供搜索与结构化数据使用。

⚠️ 别再给文章页加回可见面包屑，也不要单独再加一行分类 —— 分类和标签共用文末一行。

**实现要点**（细节全写在 `layouts/partials/breadcrumbs.html` 的注释里）：
- JSON-LD 现在单独留在 partial 里（可见 `<nav>` 已删）；JSON-LD 允许出现在 `<body>` 里，
  不必为了「规范」把它拆去 head 再算一遍层级。
- ⚠️ `<script type="application/ld+json">{{ $ld | jsonify | safeJS }}</script>`
  **三个坑**：① 不加 `safeJS` 整段 JSON 会被包成**带引号的 JS 字符串**（Schema.org 不认）；
  ② 中间**不能插任何别的过滤器**（它们把 `jsonify` 的 `template.HTML` 降级成普通 string，
  后面再加 `safeJS` 也救不回来）；③ `replace` **不能走管道**
  （Go 模板把管道值当**最后一个参数**，而 Hugo 的 `replace` 要它当**第一个**）。
  好在 `jsonify` 自己就会把 `<` `>` `&` 转义成 `\u003c` `\u003e` `\u0026`，
  所以**不需要**任何额外的 `</script>` 加固 —— 加了反而错。

#### 文末推荐（只挂长文页，三选一）

顺序：分类 / 标签行 → **文末推荐（三选一）** → 评论区。周刊的订阅 / 留言 / 来信引导在正文末尾的 `.weekly-outro` 里，不再单独输出。

2026-11-21 用户明确要求「文末的文章推荐，只显示一个项」：下面三块**互斥**，
按优先级只渲染第一块成立的：

| 优先级 | 块 | 触发条件 |
|---|---|---|
| ① | 系列坐标带 | 属于系列且 `len $seriesGroup > 1`（23 篇） |
| ② | 相关文章（最多 4 条） | 没有系列带，且 `$related` 非空（120 篇） |
| ③ | 全站上一篇 / 下一篇 | 没有系列带，且 `$related` 为空（当前 0 篇，兜底） |

所以一篇文章的底部**永远只有一块推荐**，不会出现「系列带 + 相关文章 + 上下篇」
叠在一起的情况。相关文章也不再显示推荐理由（`#标签` / 「同分类」已删），
每条右侧恢复显示日期。

**① 系列坐标带**（只有连载文章有，23 篇）

```
────────────────────────────────────────────  ← 发丝线
系列 · 综述写作                       第 2 / 5 篇   ← 「系列」是链接，回 /series/#该系列
上一篇  1  确定主题
下一篇  3  投喂文献（上）
```

- 数据口径与 `/series/` 总览页**完全一致**（同一个 `series` 字段 + `.ByDate` 升序），
  所以两处的「第 N / M 篇」必然一致。**改一处要回来对另一处。**
- ⚠️ 只有 `len $seriesGroup > 1` 才渲染 —— 单篇的「系列」是自相矛盾的。
- **「系列」两个字是指向 `/series/` 总览页的链接**，
  直接跳到该系列的锚点（例如 `/series/#综述写作`）—— 读者在系列中段也能一键回到
  这一组的全部篇目；别把它改成普通文字。
- ⚠️ 系列内上下篇用 `index $seriesGroup (sub $seriesPos 2)` 求，
  **别用 `.NextInSection` / `.PrevInSection`** —— 那两个按 section 的全站日期序，
  会把系列之外的文章算成邻居。

**② 相关文章**（没有系列带时才渲染，最多 4 条）

- 来源：`site.RegularPages.Related`，权重 `tags 200` / `categories 50`、阈值 20，
  全部在 `hugo.toml` 的 `[related]` 里，不在模板。
- 先扫 12 条、过滤后再截 4 条；非系列文章排除时间线上下篇
  （系列文章整块不渲染，所以不存在重复）。每条右侧只显示日期，**不显示推荐理由**。

**③ 全站上一篇 / 下一篇**（没有系列带、也没有相关文章时才渲染，兜底）

```
────────────────────────────────────────────  ← 发丝线
上一篇                                    下一篇
综述写作之-确定主题        写给2025年12月考研的朋友
```

- 口径：`posts` + `weekly` 合起来按 `.ByDate.Reverse` 排一列，当前页下标 `i`，
  `i-1` → 更新的那篇（标「下一篇」）、`i+1` → 更早的那篇（标「上一篇」）。
  **即「上一篇 = 更早、下一篇 = 更晚」**，与系列带的上下篇方向一致
  （系列带也是 上一篇 = 升序里更靠前 = 更早）。两处方向必须一致，
  否则同一页里两个「上一篇」会指向相反的方向。
- ⚠️ **别用 `.PrevInSection` / `.NextInSection`**：那是 section 内的顺序，
  weekly 和 posts 会被割成两条线，周刊的邻居就丢了。
- ⚠️ 两列 `grid` 而不是 flex：`1fr 1fr` 让左右两栏宽度相等，长标题不会把另一条挤扁。
- 最新一篇没有「下一篇」、最早一篇没有「上一篇」—— 模板会补一个
  `.post-nav-empty` 空槽（`visibility: hidden`）占位，否则只剩一条时会掉到左边那列。
  （这一块目前全站不渲染，空槽逻辑保留给兜底场景。）
- **系列文章、有相关文章的文章都不渲染这一块**：系列带已经给了组内上一篇/下一篇，
  再出一组同名的「时间线前后」会让读者分不清两个「上一篇」。
- 样式在 `custom.css` 第 09 / 10 段，**没有印章红**。
- ⚠️ 它只是「既没有系列、也没有相关文章」时的兜底，当前全站 0 篇用到，别因为「看不到」就删掉。

### 目录 TOC

两份目录 DOM 同时存在，靠媒体查询互斥显示：

| 视口 | 目录 | 实现 |
| --- | --- | --- |
| **>1200px** | 右侧常显目录：竖线 + 空心圆节点 + 标签；当前节圆点亮、文字变蓝（无底色、无阴影、无圆角） | `single.html` 末尾 `div.toc` + `partials/toc.html` + `custom.css` 第 40 段 + 显隐脚本 |
| **≤1200px** | 正文顶部 `<details class="toc-mobile">` 折叠目录 | `single.html` 中段 + `custom.css` 第 46 段 |

- `$tocEnabled` = `default .Site.Params.toc .Params.toc`；`hugo.toml` 的 `params.toc = true`，`/roll/` `/archive/` `/donate/` 用 front matter `toc: false` 单独关。
- 桌面目录 `position: fixed`，**贴正文列右缘 16px**（`left: calc(50vw + 680px/2 + 16px)`），宽 `min(200px, 可用右边界距)`；标签始终显示，不再需要悬停展开。长目录在 80dvh 内滚动，上下各 12px 渐隐。
- 竖线在面板左缘 8px；每个条目的空心圆 9px、圆心 8.5px，落在同一条线上。层级只缩进标签（26 / 40 / 54px），圆仍在同一条竖线上。
- 当前节：圆用链接蓝描边 + 4px 半透明光晕 + 3px 内点；标签转链接蓝并加粗到 600；带 `aria-current="location"`。悬停只变圆环与文字，不改变布局。
- 手机顶部折叠目录的 `<summary>` 同步显示「目录 · 当前节」（`#tocMobileCurrent`，过长截断，空值时隐藏）；展开后的列表项也会被点亮（`.toc-mobile-list a.active`，链接蓝 + 600）。
- 滚动页面导致当前节变化时，`toc.js` 把当前节滚进面板可视区（只改 `toc.scrollTop`，不滚整页）。
- **滚到页面底部**：最后几节可能始终越不过 100px 阅读线（短页面尤其明显，例如关于页的后两节），此时改为点亮视口里最后一个可见标题，保证目录最后几项也有亮起的时候。
- **点目录后锁住被点的项**：平滑滚动期间 IntersectionObserver 会把高亮算回上一节，所以点击后先锁定该条目，直到用户下一次主动滚动（滚轮 / 触摸 / 键盘 / 拖滚动条）才交还给阅读线。
- 手机折叠目录只给 **h2 ≥ 3** 的页；用原生 `<details>`，零 JS。类名不能用 `.toc-nav`（会抢走主题 `toc.html` 的 `querySelector`，且主题给 `.toc-nav a` 设了透明色）。
- 目录锚点与正文 id 由 `render-heading` / Goldmark 生成，和目录是否显示无关；`partials/toc-anchors.html` 把主题目录里的 href 换成同一套拼音锚点。
- 打印时两份目录都隐藏。

### 评论区 giscus

- **只给长文页挂**：`and .IsPage (in (slice "posts" "weekly") .Type)`，且尊重单篇 `comments: false`。
  列表页 / 关于页 / 隐私页 / `/roll/` 都不挂。
- **默认收起**，靠 `.is-open` 类切 `.giscus-body` 的 `max-height` + `visibility`
  —— **不是 `display: none`**，否则收起时 iframe 量到 0 高，点开就跳。
- **样式极简**（2026-10-11 用户要求「去掉框框」）：没有任何边框 / 底色 / 圆角，
  只剩加粗的**「评论」**二字 + 右边一个 `::after` 画的标记。
  ⚠️ 标记 2026-11-21 晚最终改成**细线「＋ 变 －」**（用户在三个方案里选出）。
  `::before` 画 12 × 1.5px 横线（始终不动），`::after` 画同样一根竖线：
  收起时 `rotate(90deg)` 即「＋」，展开时转回 `0deg` 与横线重合即「－」，
  旋转过程本身就是展开 / 收起的提示。两条线都是 `position: absolute`，
  靠 `.giscus-toggle` 的 `padding-right: 18px` 留位；跟随 `currentColor`，
  深浅色自动适配，`prefers-reduced-motion` 下只关过渡、不关旋转。
  ⚠️ 不要改回字符「＋ / －」或「0 宽高 + 三边框」的三角写法：前者无法平滑过渡、
  字体会把线宽带偏，后者会变回实心块。
  ⚠️ `minify` 会压掉可省略的属性值，按压缩后写法 grep 颜色值可能假阴性。
  ⚠️ 2026-11-21：右侧兜底提示移到 `<details>` **外面**，绝对定位在标题行右端
  （`.giscus-head > details.giscus-box + .giscus-hint`）。展开 / 收起只改变
  details 自己的高度，提示始终停在第一行，「评论」的位置也不会被牵动。
  `loading` 与 `fallback` 在 `.giscus-hint` 里叠成同一格，出现 / 消失不改变行高。
  ⚠️ 触控命中区靠 `.giscus-toggle` 自己的 `min-height: 44px` 达标，**不加纵向 padding**
  —— 加了会把这一行撑高、推掉下面的排版；`padding-right: 18px` 只为图标留横向空间。
  `::before` / `::after` 现在都用来画「＋ / －」，不再留着做命中区扩展。
  ⚠️ 类名 / ID 是和 `assets/js/giscus.js` 的契约（5 个 id + `.is-open` 类），改名要两边一起改；
  本次改版只动 CSS 与那层没用的 `.giscus-inner` 包装，**JS 一行未改**。
- `mapping = "pathname"`，所以**只要 URL 不变，老评论直接接上**（本次迁移 URL 未变，已验）。
- 全站只有两个 JS 文件：`giscus.js`（评论区）+ `code-copy.js`（代码块复制按钮，只含代码的页），都经 Hugo 管道指纹化成 `/js/<名字>.min.<hash>.js`。页脚「打个招呼」的复制脚本是**内联**的（压缩后不到 1 KB、每页都有，内联比多发一次请求划算），不计入这两个文件。

### 页脚

**2026-11-21 定稿：两行（RSS 无图标，其余保留）**

```
通过 RSS 订阅，或直接 ✉️ 问候， 🔒 隐私. 🚇 开往. 🌀 虫洞. 🗺️ 地图.
基于 Hugo Bear Neo 制作，版权所有 © 2025-2026 · 胡拉图，本站内容采用 CC BY-NC-SA 4.0 协议。
```

- 第一行是订阅、站点元信息与友链圈；第二行是制作署名、版权与授权。
- **RSS 前面的 📡 已去掉**；问候、隐私、开往、虫洞、地图仍保留图标。
- 顺序固定为：隐私 → 开往 → 虫洞 → 地图。
- 页脚**不放**「随机读一篇」和「搜索」：随机入口在 `/archive/` 的计数行，搜索只走 `⌘K` / `/` 命令面板
  与导航右侧的搜索按钮。⚠️ 别在 `footer.html` 或 `custom_body.html` 里再加页脚按钮（用户明确要求）。
- 「问候」是 `mailto:` 链接（`partials/hello.html`），悬停仍会浮出邮箱卡片。
- 排版：行高 1.95、上下 padding 2.6rem / 2.2rem、非链接文字次级灰；
  字号仍是 `--font-size-secondary`（0.8em），一分未动。
- 四个开关全部保留：`hideMadeWithLine` / `hideCopyright` /
  `hideRSSAndEmail` / `hideSitemap`。
- 「打个招呼」仍是悬停浮层 + 点击复制（见下面「问候浮层」一节）。

⚠️ 实现约定（改页脚前先看）：

- `hugo.toml` 的 `copyright` / `copyrightNote` 是文本节点输出，Go 模板会转义 `&`；必须写**字面量 `©`**，写 `&copy;` 会原样显示成六个字符。`copyrightNote` 里也不能写 Markdown 链接，所以 CC 那句话拆成 `copyrightNote` / `licenseName` / `licenseURL` 三个参数。
- 分隔符一律用 `.`，不用 `·`。第 1 行句末本来就有句号，模板里直接接 `$trav`（只带一个前导空格），不要补成 `..`。
- 四个开关：`hideRSSAndEmail`（连「开往」一起关）、`hideMadeWithLine`、`hideCopyright`、`hideSitemap`（`Privacy` 挂在这个开关里）。
- 「开往」是纯文字链接，指向 `https://www.travellings.cn/go.html`，`target="_blank"` + `rel="noopener noreferrer"`；模板里用 `safeHTML` 存成变量，三个订阅分支各引用一次。它只放页脚，别再挪进导航。
- 每块自带结尾 `<br />`（只有最后的授权行没有）；搬动时别把 `<br />` 搬丢，少一个会让两行并成一行且构建 0 警告。

#### 问候浮层（`partials/hello.html`）

触发词仍是 `mailto:` 链接；悬停 / 键盘聚焦 → 上方浮出邮箱胶囊，点它复制，
胶囊原地显示「已复制」，1.6 秒后复原：

```
              ┌───────────────────────┐
              │ hello@hulatu.com  ⧉   │   ← 点这里复制
              └───────────────────────┘
                   打个招呼
```

`.hello-card` 里只有一颗按钮：邮箱文字在左、复制图标在右；
悬停浮出浅灰底，复制后图标换勾、文字与描边变链接蓝；复制失败时
按钮改为「复制失败，请手动选中」，并通过全站 `.hl-toast` 的
`role="status"` 播报。

- **为什么往上弹**：页脚贴着页面底部，往下会顶出视口，还会临时撑出一条竖向滚动条。
- **为什么不用 `role="tooltip"`**：卡片里有可点的复制按钮，tooltip 语义要求
  内容不可交互。这里是普通补充内容，键盘靠 `:focus-within` 进入。
- **触发词仍然是 `<a href="mailto:">`**：JS 没到 / 被禁用时行为与改前完全一致，
  复制是渐进增强。桌面端也**不拦截**它的点击；只有 `matchMedia('(hover: hover)')`
  为假（纯触屏）才改成「点一下开合胶囊」—— 触屏上以复制为主，卡片里不再另放 mailto。
- **胶囊与触发词之间必须留一块透明桥**（`.hello-card::before`）：没有它，鼠标从词
  移向胶囊的 8px 空隙里会丢掉 `:hover`，胶囊在指针到达前就收了。
- **邮箱 / 已复制两个 span 叠在同一个网格格里**：换字时胶囊宽度不跳；
  失败态复用 `.hello-done` 显示操作建议，不显示勾选图标。
- 三处契约，改名要同改：`partials/hello.html`（标记）、
  `assets/js/hello.js`（类 `.hello-copy` / `.is-copied` / `.is-failed` / `.is-open`）、
  `assets/css/custom.css` 第 48 段（样式）。
  正文也能用：`layouts/shortcodes/mail-link.html` 调同一个 partial，
  当前挂在 `/about/` 的「写信」。脚本已从「只取第一个 `.hello`」改成遍历所有实例，
  否则正文那处在 DOM 里靠前，会把页脚浮层的交互抢掉；正文卡片用第 52 段左对齐，
  避免窄屏从触发词中间向两边展开时溢出。

### 全站装置：skip-link / 打印 / 跨页转场

三样都不属于「某个页面的组件」，而是**每一页都挂的装置**，样式都在 `custom_head.html`
第 29 / 30 段（全站生效），结构改动在 `baseof.html`。

**① skip-link**

```
（平时在视口外，完全不可见）
┌──────────┐
│ 跳到正文  │   ← 只在键盘聚焦时滑入左上角；黑底白字（深色下反转）
└──────────┘
```

- 它是 `<body>` 后的第一个元素，目标是 `<main id="main">`。
- 平时用 `left: -9999px` 藏起来，**不是 `display: none`** —— 后者会让元素不可聚焦，
  Tab 永远到不了它。这是 skip-link 最常见的写错方式，而且看起来「很正常」。
- `<main>` 带 `tabindex="-1"`：没有它时点 skip-link 只滚动不移动焦点，
  下一次 Tab 又回到页头，等于白做。`-1` 让它能被程序化聚焦但不进 Tab 序列。
- `main:focus { outline: none }` 必须有 —— 焦点环会沿整个 main 画一圈，在整页尺度上
  看着像渲染错误。
- **全站统一键盘焦点环**：`a` / `button` / `summary` / `.heatmap-scroll`
  在 `:focus-visible` 时统一 2px 链接蓝描边、offset 3px（`custom.css` 第 00d 段）。
  组件自己的 focus-visible 规则写在后面，会覆盖这里的宽度与 offset；
  `[tabindex]` 不能写进兜底选择器，否则 skip-link 聚焦 `<main>` 时会画出整块描边。

**② 打印（`@media print`）**

| 打印时隐藏 | 为什么 |
| --- | --- |
| `header` / `footer` | 站名 + 6 项导航 + 2 行页脚在纸上没有意义 |
| `div.toc` | 它是 `position: fixed`，**会叠在正文右上** |
| `.back-top` / `.giscus-wrap` | 固定定位按钮会印在末页角落；评论区默认展开 |
| `.post-nav` / `.post-series` | 纸上点不了，是导航不是内容 |
| `.heading-anchor` | 标题后的 `#` 是屏幕上的复制直链入口；默认常显，纸上不需要印一串蓝色 `#` |

其余调整：`@page` 给 16mm / 14mm 边距；`body` 去掉 20px padding（纸边距由 `@page` 给，
再留就是缩进两遍）但**保留 680px 限宽**（A4 可用宽约 688px，本来就装不满）；
`content` 行高纸上仍是 1.5（屏幕 1.8，纸面行宽更窄，1.8 太散）；`pre` 折行 + 透明底 + 自绘边框；
链接收敛到墨色；标题 `break-after: avoid`，代码块 / 表格 / 图 / 引用 `break-inside: avoid`。

文末那条 URL 来自 `baseof.html` 的 `.print-url`（**只在长文页输出**，屏幕上 `display:none`）——
CSS 拿不到 location，只能由模板给。

⚠️ **`pre` 压不住 `pre.chroma`**：主题那条是 (0,1,1)，裸 `pre` 是 (0,0,1)。
必须写 `pre, pre.chroma { … }`，否则打印时代码块底色和主题边框都还在，而**构建 0 警告**。

**③ 跨页转场（View Transitions API）**

```css
@media (prefers-reduced-motion: no-preference) {
  @view-transition { navigation: auto; }
  ::view-transition-old(root), ::view-transition-new(root) { animation-duration: .2s; }
}
```

- 站内跳转有 0.2s 交叉淡入。Chrome 126+ / Safari 18.2+ 支持；Firefox 不支持，
  但那是**纯渐进增强** —— 不支持时照常瞬时切换，没有降级代码要写。
- 时长 0.2s 是与站内现有过渡（0.15 / 0.2 / 0.22s）同档：整页淡入比组件慢一档才不显「闪」。
- ⚠️ **它是文档级 at-rule，没有来源 / 目标限定语法**。「只在列表→文章这一条路径上开」
  在纯 CSS 里做不到，要按路径控制只能上 JS。所以这是**全站生效**；
  不喜欢就删掉第 30 段，一行都不用回滚别处。
- ⚠️ 固定定位的返回顶部按钮会随 root 快照一起淡入淡出 —— 这是**期望行为**，
  不要给它单独 `view-transition-name`，那会出现「按钮不动、内容在淡」的割裂感。
- **深浅色切换复用同一套 API**：`toggleTheme()` 也用 `startViewTransition`，
  但只在那 500ms 内给 `<html>` 挂 `.hl-vt-theme`；第 57b / 57c 段关默认淡入、图标快照的规则
  全部限定在这个类下，所以**不会**改动本节 0.2s 跨页淡入，也不会让图标在跨页时被单独摘出。

---

## 5. 站点层偏离（`layouts/` + `assets/`，文件数见 MAINTENANCE.md 第 0 节）+ 改主题副本 6 处

> ⚠️ **还有一类偏离：直接改主题样式。**
> 生效文件是 `assets/css/theme.css`，`themes/hugo-bearneo/layouts/partials/style.html`
> 是它的镜像（主题内联 `<style>` 已被站点层空覆盖压掉）。镜像有**六处**改动：
> ① `content { line-height }` 改成 1.8；
> ② `:root --width-max` 由 720px 收到 680px；
> ③ `div.highlight pre { border-radius }` 4px → 12px；
> ④ 删掉未启用的 upvote 规则（`button.upvote-btn` / `button.upvoted` / `span.upvote-count`）
> 与两个 `--upvoted-color` 变量（每页省约 260B）；
> ⑤ visited 链接色与 link 同色（去掉 `#551a8b` / `#b388ff`）；
> ⑥ 深色 `@media (prefers-color-scheme: dark) { :root {…} }` 改成
> `[data-theme="dark"] {…}`（手动深浅色开关）。
> 其余 26 个主题文件仍与上游逐字节一致。**同步上游时这六处要重新应用。**
>
> **为什么改主题而不是在站点层再叠一层**：文首那段定下的规矩 + MAINTENANCE.md 第 4 节
> 「改颜色 / 字体 / 宽度 / 圆角」那一行（主题基础令牌改 `theme.css`，改完在本节登记）。
> 行高、列宽、代码块圆角属于**设计取舍**（不是修上游的 bug），按规矩落在主题那一份。
> ⚠️ 代价：`diff -r` 对上游不再全清 —— 验的时候先 diff 再判。
> 改动处的注释写在 CSS 里，minify 会剥掉，不增加体积。

#### 覆盖上游主题 / Hugo 内置的模板

| 文件 | 做什么 | 为什么 / 注意 |
| --- | --- | --- |
| `layouts/_default/baseof.html` | ① `.Site.LanguageCode` → `.Site.Language.Locale`；② 补回 robots 分支（调 `noindex.html`）；③ skip-link（`<body>` 后第一个元素）+ `<main id="main" tabindex="-1">` + 长文页的 `.print-url`；④ `<body>` 支持 `bodyClass` front matter（`/roll/` 与首页的排版钩子） | ① 前者 Hugo 0.158 起弃用，将来移除会让整站构建失败；② 上游完全没有 robots 输出；③ 无障碍：没有它要按 8 次 Tab 才到正文（WCAG 2.4.1）。⚠️ skip-link 的目标是 `#main`，**不能**复用 `#top`（那是返回顶部的落点）；④ 只输出 class，不改原有 id。⚠️ 页内别再加 `/` 快捷键的 `keydown`：命令面板已全局监听，两处同时监听会一次开两个面板 |
| `layouts/_default/single.html` | 去掉 `if eq .Type "blog"` 外层门槛；`hideDate` / `hideTitle` 开关；日期行「发布于 YYYY-MM-DD / 更新于 YYYY-MM-DD」普通灰字；文末三选一（系列坐标带 → 相关文章 → 上一篇/下一篇）；评论区；正文经 `inline-links.html` 加内链 | 上游把标题日期写死给 `blog` 段，其余是站点层新增（见第 4 节「文章页」）。「更新于」只在 `lastmod` 与 `date` **日历日不同**时显示 —— 当天发当天改，两个日期一样，并排是噪音；不做徽章（用户要求不强调）。`enableGitInfo = true` 让 `lastmod` 跟 Git 提交走 |
| `layouts/_default/list.html` | 5 处界面文案英译中；列表本体改用 `partials/post-list.html`；传 `desc=(and (eq .Kind "section") (ne .Section "weekly"))`（只有 `/posts/` 显示一句话导语，`/weekly/` 与分类 / 标签词条页都不显示）；周刊页计数行 + RSS 订阅链接 + 刊头标语 | 上游文案写死英文、没走 i18n；列表与 `/archive/` 共用一份。周刊不要导语是用户要求；分类词条页 2026-11-28 起也不要摘要。⚠️ 订阅入口是普通文字链接，别加样式；标语结构见 8.2 |
| `layouts/_default/rss.xml` | ① `xmlns:content`，顶部**不挂** `<?xml-stylesheet?>`；② 首页 feed **只收文章页**（`Type` ∈ `posts`/`weekly`）；③ 补 `atom:updated` / `category` / 摘要式 `description` / 全文 `content:encoded`，条数上限 `params.RSS.pageLimit`（20）；④ `<image>`（144×144 PNG，走 `params.feedIcon`） | ① 浏览器打开 feed 看到的那一页由 `functions/_middleware.js` 内容协商到 `/feed/`，不用 XSLT（见下面「订阅源」）；② `/about/` `/roll/` `/privacy/` `/donate/` `/archive/` 这些 content 根下的普通页不该进订阅；③ 上游只发全文 `description`，没有「更新于」和分类；④ `<image>` 是订阅端**唯一有明文依据**的图标来源（见 8.6）。⚠️ `<image>` 必须在 `<item>` 之前 |
| `layouts/index.html` | 首页：简介 + 最新一期周刊块 + 最近更新列表 + 精选入口；简介正文**不包 `<content>`** | 上游首页只有 `{{ .Content }}`；`<content>` 那层为什么不包见第 4 节「首页」。⚠️ 最近更新**只取 posts**，周刊只在周刊块出现。精选入口 2026-11-27 移除、2026-11-28 加回。周刊卡片的眉标 / 期号徽章 / 钩子标题 / 底部标语结构见第 4 节「首页」 |
| `layouts/404.html` | 一级标题 + 「回首页 / 随便看一篇 / 看全部文章」三个出路 | 上游只有 `<h1>404</h1>` + 一行颜文字，没有任何出路。⚠️ 别加回「搜索」按钮：页面上没有搜索输入框了，全站搜索走 `⌘K` / `/` |
| `layouts/_default/_markup/render-link.html` | `</a>` 后**不留换行**；外链按 `externalLinksNewTab` 开新窗口；指向 `.md` 文件的站内链接换成正式网址（2026-11-24），找不到时报 WARN | 上游末尾多一个换行，链接后紧跟中文标点时被折叠成空格（「花墨 ：点评」）。见下面「`render-link.html` 那个换行」 |
| `layouts/_default/_markup/render-image.html` | 正文图片：`width` / `height`（读 `data/image-dims.json`）+ 加载前占位色 `--ph`（读 `data/image-colors.json`）+ `srcset` / `sizes`（400/720/1080，走 Cloudflare Image Resizing `/cdn-cgi/image/…`）+ 首图 `fetchpriority="high"`；放大用原生 Popover，放大图是 `--zoom-src` 背景；图注取标题（没写取 alt，都空不输出） | 上游只输出 `src` / `alt`，图片晚到时页面跳动（CLS）。srcset 实测省 47–71%（见 8.5）。⚠️ 必须配第 21 段 `img { height: auto }`，否则图被竖向拉伸；⚠️ 首图不能同时写 `loading="lazy"`；⚠️ 每张图 DOM 里只有一个 `<img>`，放大层别再重复渲染一个 |
| `layouts/partials/nav.html` | 完全由 `[[menu.main]]` 驱动；当前页 `aria-current="page"`；右侧静态输出搜索按钮（「搜索 /」胶囊）与深浅色图标按钮（事件在 `palette.js`） | 上游把 `Home` / `Blog` 写死，和 `[menu]` 打架。⚠️ 当前页判断必须**精确相等** `$.RelPermalink`：按前缀会让每篇文章都点亮「文章」（它指向 `/archive/`，文章在 `/posts/…`）。⚠️ 当前项用颜色 + `font-weight: 500` 区分，不加下划线 |
| `layouts/partials/header.html` | 站名从 `<h1>` 降级成 `<p class="title">`，外观由 `custom.css` 第 00c 段补回；站名就是回首页的入口，首页时输出 `aria-current="page"` 变蓝；站名与导航同一行由第 00f 段负责 | 上游站名是 h1，文章标题也是 h1 → 每篇文章页两个 h1；现在全站 0 页有两个 h1（2026-11-23 实测）。⚠️ `<p>` 与 `<h1>` 默认样式差四处（color / font-size / font-weight / margin），少补哪条都看不出来但页面会变；验收是改前改后各截一张首页跑 `magick compare -metric AE` = 0 |
| `layouts/partials/favicon.html` | 一条 `shortcut icon` 扩成五条（SVG / 512 / 192 / apple-touch / ico）+ `rel="manifest"`，href 一律 `relURL` | 上游只输出 `params.favicon` 一条（本站是 SVG），RSS 阅读器和图标聚合服务基本不吃 SVG，`/favicon.ico` 又不存在 → 订阅端退回字母头像，而站内一切正常、构建 0 警告（见 8.6）。manifest 让安卓「添加到主屏幕」有正确的图标和名字。⚠️ 别改回 `absURL`：镜像域名下会把请求拽回 hulatu.com |
| `layouts/partials/footer.html` | 两行：第一行订阅 / 问候 / 隐私 / 开往 / 虫洞 / 地图，第二行制作署名、版权与授权；「问候」走 `partials/hello.html` | 上游版权和 Sitemap 挤一行、配置不出来。⚠️ 页脚不放随机入口和搜索入口（用户要求，见第 4 节「页脚」）；开往 / 虫洞只放页脚（官方要求的位置） |
| `layouts/partials/seo_tags.html` | 整份覆盖：① 删 `<meta name="keywords">` 与 `<meta name="title">`；② 删整块微数据（`itemscope` / `itemprop`）；③ 补 `og:image:width` / `height`；④ 按页型输出 JSON-LD，BlogPosting 带 `inLanguage` / `articleSection` / `keywords` | 上游是旧写法（见 8.8）。现在每页都有 `ld+json`，`keywords` / `itemprop` / `pubdate` 全站为 0。⚠️ JSON-LD 只放短值；分类 / 标签为空时用 `merge` 条件追加，**不能塞空串**（富媒体测试会报「字段为空」） |
| `layouts/partials/custom_head.html` | CSS 管道（theme → custom → upgrade 拼成 `/css/main.min.<hash>.css`）+ JS 管道（palette / hello / toc / motion 拼成 `/js/site.min.<hash>.js`，`defer`）+ 主题引导脚本 + 图床预连 + 单个 `theme-color` + Speculation Rules + GoatCounter 加载器 | ⚠️ 新的站点补丁写 `custom.css`，别在管道之前插样式。⚠️ 别加 `<link rel=preload as=style>`：凭据模式与带 `integrity` 的 stylesheet 不一致，CSS 会下两次。⚠️ Speculation Rules 的 `eagerness` 保持 `moderate`，改成 `eager` 列表页会同时预渲染十几页 |
| `layouts/partials/custom_body.html` | 只放命令面板的 `<dialog>` HTML | 脚本在 `assets/js/palette.js`，按钮在 `nav.html`；这里别再写内联脚本 |
| `layouts/partials/style.html` | **空覆盖**，压掉主题的内联 `<style>` | 主题 CSS 已复制到 `assets/css/theme.css`、走外部文件长缓存。别往这里贴样式 |
| `layouts/partials/toc.html` | 标记与上游逐字一致，只去掉上游内联的滚动高亮 `<script>`；点目录走原生锚点跳转（地址栏带 `#章节`） | 上游每帧滚动都对每个标题调 `getBoundingClientRect()`，长文在低端手机掉帧，且每篇内联约 1.6 KB 不能缓存；高亮改在 `toc.js` 用 IntersectionObserver。⚠️ `toc-anchors.html` 会对这段输出做字符串替换，别改标记写法 |
| `layouts/sitemap.xml` | 覆盖 Hugo 内置：按 `noindex.html` 过滤 | 内置 sitemap 会把标签词条页、`/posts/` `/donate/` `/privacy/` `/feed/` 这些 noindex 页一起交给爬虫，Search Console 会持续报「已提交但被 noindex 排除」。条数见 MAINTENANCE.md 第 0 节 |
| `layouts/_partials/opengraph.html` + `layouts/_partials/twitter_cards.html` | 覆盖 Hugo **内置**的这两个模板：分享图统一取 `og-image.html` | 内置那份只用 `site.Params.images` 一张图 → 全站分享卡片一模一样。⚠️ 覆盖的是 Hugo 内置的 `_partials/` 命名空间（0.146+），不是主题的 `partials/` |

#### 站点层新增的页面模板

| 文件 | 做什么 | 为什么 / 注意 |
| --- | --- | --- |
| `layouts/_default/archive.html` | `/archive/`：计数行（「共 N 篇，随机阅读一篇。」）+「分类 / 系列」入口 + 按年分组列表 + 底部标签（≥3 篇常显，其余折叠） | `/archive/` 是内容页不是 section，上游没有对应模板。⚠️ `content/archive.md` 必须写 `layout: "archive"`，别改成 `content/archive/_index.md`（见 MAINTENANCE.md 第 6 节） |
| `layouts/_default/categories.html` | `/categories/` 分类总览：按篇数从多到少，标题 / 描述取 `content/categories/<词>/_index.md` | 分类词条页一直可索引，但没有入口。⚠️ 这一页是普通内容页 `content/category.md` + `url` 占位，别把 taxonomy kind 打开（会连 `/tags/` 索引页一起生成）；类名与 `custom.css` 第 58 段是契约 |
| `layouts/_default/featured.html` | `/featured/` 主编导读，数据全在 `data/featured.yaml`（intro / groups / items） | ⚠️ 条目用 `file`（相对 `content/` 的路径）而不是 slug / URL：改 slug、改日期都不会静默少一篇。⚠️ 找不到条目不报错，改完数一遍 `.featured-item` 是否等于条目数 |
| `layouts/_default/series.html` | `/series/` 系列总览：每组按时间顺序列出 | 口径与文章页「系列坐标带」完全一致（`series:` 字段 + `.ByDate`），改一处要回来对另一处。⚠️ 页池限定 posts + weekly；标题前缀的剥法与系列带一致；类名与第 09b 段是契约 |
| `layouts/_default/tools.html` | `/tools/` 工具索引：图标 + 名字 + GitHub 链接（可选「打开」在线版）+ 一句话介绍 + 可选类型行，数据在 `data/tools.yaml` | ⚠️ `content/tools.md` 必须写 `layout: "tools"`，漏了不报错、工具列表整个消失；⚠️ 用 `hugo.Data`（`site.Data` 0.156 起弃用，会出 WARN）；⚠️ 手写的 `<a>` 不受 `externalLinksNewTab` 影响，要自己写 `target="_blank" rel="noopener noreferrer"`；样式第 41 段 |
| `layouts/_default/run.html` | `/run/` 跑步数据页：4 个统计格子 + 月度柱状图 + 按年记录表，数据读 `hugo.Data.runs`（`data/runs.json`，CI 每天同步） | 上游没有读 `data/` 的模板。不经过 `single.html`，所以没有面包屑 / TOC / 评论区；样式第 25 段 |
| `layouts/feed/list.html` + `layouts/feed/single.html` | 把 `/feed/` 与 `/feed/weekly/` 挂到 `baseof`，内容在 `partials/feed-view.html` | 「浏览器直接打开 feed 看到的那一页」。⚠️ 两个文件名都要有：`/feed/` 是 section 走 `list.html`，`/feed/weekly/` 是普通页走 `single.html`，缺一个就会被渲染成一篇「文章」（多出日期行、分类/标签行、上下篇） |
| `layouts/index.json` | 首页的 JSON 输出 `/index.json`：每篇 `{t,u,g,h,k,d}`（标题 / 路径 / 标签 / h2·h3 章节 / 关键词 / 引用框），不含正文 | 命令面板的搜索索引。⚠️ 文件名**必须**是 `index.json`：home 按 `layouts/index.<ext>` 找模板，找不到会退到 `_default/list.<ext>`。⚠️ 体积见 MAINTENANCE.md 第 0 节；面板只在第一次呼出时 fetch，别改成进页面就拉。见 8.7 |

#### 站点层新增的渲染钩子

| 文件 | 做什么 | 为什么 / 注意 |
| --- | --- | --- |
| `layouts/_default/_markup/render-heading.html` | 标题输出拼音 id（调 `heading-slug.html`）+ 末尾可点的 `#` 锚点 | 上游没有这个钩子（Goldmark 只给 id、不给可点入口） |
| `layouts/_default/_markup/render-blockquote.html` | 普通引用原样输出；`> [!NOTE]` / `[!TIP]` / `[!IMPORTANT]` / `[!WARNING]` / `[!CAUTION]` 输出 `blockquote.callout`，样式第 61 段 | ⚠️ 提示框仍输出 `<blockquote>`：`index.json` 按它收「引用」字段，换成 `aside` 还会触发 check-html 的「同名 landmark」。⚠️ 标题用 `<b>` 不用 `<strong>`：`index.json` 会把 strong 收进关键词 |
| （同上，2026-11-24） | 自定义标题吞正文的补救：标题 ≠ 源文件标题且以它开头时，从 `.Page.RawContent` 重新渲染标题和正文 | cjk 中文换行去掉了标题与正文之间的换行，Hugo 按第一个换行切标题 |
| `layouts/_default/_markup/render-passthrough.html` | 数学公式：`transform.ToMath` 构建期渲染成 MathML，独立成行的包 `div.math-block`；写错时 `errorf` 让构建失败 | 上游没有（2026-11-23） |
| `layouts/_default/_markup/render-codeblock-mermaid.html` | ```` ```mermaid ```` 输出 `pre.mermaid`（源码转义）并记 `hasMermaid` 标记 | 上游没有：没有这个钩子时 Mermaid 代码块只会被当成普通代码高亮 |
| `layouts/partials/mermaid.html` | 覆盖上游：加载本站 `assets/js/vendor/mermaid.min.js`（11.17.2）+ `assets/js/mermaid-init.js`，指纹 + SRI + defer | 上游从 jsDelivr 拉、主题写死浅色、靠 front matter 开关 |

#### 站点层新增的 partial

| 文件 | 做什么 | 为什么 / 注意 |
| --- | --- | --- |
| `layouts/partials/post-list.html` | 按年分组 + `orphan-safe` 标题的列表本体；可选 `desc` 参数，在标题链接内追加 `.hl-post-desc`；年份是 `<li class="year-heading"><h2>` | `/posts/`、`/weekly/`、`/archive/`、词条页共用；只有 `/posts/` 传 `desc=true`，周刊 / 分类 / 标签 / 归档都不显示摘要。⚠️ 导语必须放在 `<a>` 内部（`li` 是 flex，外置会多一个 flex 子项）；⚠️ `<ul>` 的直接子元素只能是 `<li>`，裸放 `<h2>` 会被 axe 判 serious |
| `layouts/partials/feed-view.html` | 订阅源的浏览器视图：标题 + 简介 + 订阅地址 + 条目（日期 / 标题 / 摘要） | ⚠️ 页面集合口径必须与 `rss.xml` 逐字一致（`site` = Type ∈ posts/weekly；`weekly` = 周刊 section 的 `.RegularPages`）：不一致就是「网页比订阅少一篇」，而且构建 0 警告 |
| `layouts/partials/breadcrumbs.html` | 只输出 `BreadcrumbList` JSON-LD（可见面包屑 2026-11-27 移除） | 只给有层级的文章页挂；分类入口在文末标签行（见第 4 节「面包屑 / 文章层级」） |
| `layouts/partials/og-image.html` | 分享图的**唯一**取值处：长文页按 `.Slug` 找 `images/og/<slug>.png`，取不到回落 `site.Params.images` 第一张；返回绝对 URL | `og:image` / `twitter:image` / JSON-LD `image` 三处都调它，免得三份逻辑各自漂移。⚠️ 调用方别再套 `absURL`。见 8.8 |
| `layouts/partials/noindex.html` | `noindex` 判定的**唯一**来源（`tags` / `404` / `.Params.noindex`），返回 bool | `baseof.html` 与 `sitemap.xml` 都调它；两处各写一份时，漂移的后果是 sitemap 混进 noindex 页而构建 0 警告。见 8.9 |
| `layouts/partials/inline-links.html` + `data/inline-links.json` | 渲染层正文内链：在 `single.html` 的 `$content` 上，把词表里的锚点词包成 `<a>` | 大部分文章正文没有内链，又不想挨篇改手写的 `.md`。⚠️ 新增词条前先确认那个词确实出现在别的文章正文里。见 8.10 |
| `layouts/partials/orphan-safe.html` | 标题末 2 字包 `nowrap` | 中文标题最后一个字单独掉到下一行的问题 |
| `layouts/partials/heading-slug.html` | 把 Goldmark 的标题 id 翻成拼音 slug（构建期算，查 `data/pinyin.json`） | md 里只写 `## 标题`，不用手写 `{#…}`。⚠️ 输入必须是 `.Anchor`，不是 `.PlainText`；表里缺字会回退成 `#%E4…`，跑 `scripts/sync-pinyin.py` 补。见 8.1 |
| `layouts/partials/toc-anchors.html` | 把目录里的 href 换成拼音锚点 | 目录由 Hugo 从正文 AST 生成，href 还是原始中文 id，不换的话点目录没反应。⚠️ 用字符串替换而不是重画目录：重画容易弄错嵌套结构，而且错了不报错 |
| `layouts/partials/back-top.html` | 返回顶部（只长文页），纯 CSS 滚动驱动动画，零 JS | 上游没有 |
| `layouts/partials/code-copy.html` + `assets/js/code-copy.js` | 代码块复制按钮，只在含代码块的页面加载 | 上游没有 |
| `layouts/partials/footnote.html` + `assets/js/footnote.js` | 脚注就地预览，只在含脚注的页面加载 | 上游没有（2026-11-24）；Hugo 没有脚注渲染钩子，所以是运行时增强，链接本身不动 |
| `layouts/partials/giscus.html` + `assets/js/giscus.js` | 评论区：「评论」+ 细线「＋ 变 －」开合，无外框 | 上游没有评论区。评论区主题跟随 `applyTheme`，所以 `palette.js` 必须先执行 |
| `layouts/partials/hello.html` | 「打个招呼」邮箱浮层的标记：触发词是 `mailto:` 链接，卡片里只有邮箱 + 复制按钮 | 页脚与正文（`mail-link` 短代码）共用；脚本 `hello.js`，样式第 48 段。⚠️ 卡片里别加装饰（用户只要邮箱和复制）；复制按钮是 `<button>` 不是 `<a>`（它的动作是复制，不是导航） |
| `layouts/_partials/tool-icon.html` | `/tools/` 的 Feather 风格线性 SVG 图标，按 `data/tools.yaml` 的 `icon` 名输出 | 加图标就在这里加一个分支。⚠️ 未知名字什么都不输出、也不报错 |

#### 站点层新增的短代码

| 文件 | 做什么 | 为什么 / 注意 |
| --- | --- | --- |
| `layouts/shortcodes/home-stats.html` | 首页身份条「文章 N 篇，周刊 N 篇，运行 N 天。」的 shortcode | **2026-11-27 起首页不再调用，文件保留**；要恢复就在 `content/_index.md` 加回 `{{< home-stats >}}`。只输出纯内联文本 + 句号，不加 span / class / `<br>` |
| `layouts/shortcodes/writing-stats.html` | 关于页「写作统计」+ 过去 365 天发布热力图，构建期算好输出静态 span | 只统计 posts + weekly；字数算法同 byline（汉字每字 1、英文每词 1）；热力图按发布日期。⚠️ 别把 `.Plain` 换成 `.Content`（会把 HTML 标签算进字数）；样式第 51 段 |
| `layouts/shortcodes/mail-link.html` | 正文里的邮箱浮层（`about.md`「联系我」、`roll.md`「交友原则」） | 复用 `hello.html`，不另写标记。⚠️ `hello.js` 必须遍历页面上所有 `.hello`；正文里的卡片左对齐（`content .hello-card`），居中会在窄屏溢出 |
| `layouts/shortcodes/photo-collage.html` | 关于页相册拼贴，读 `data/photo-collage.yaml`，输出照片 / 视频 / 邮票等绝对定位元素（数量与位置全由 YAML 决定） | 画布宽度跟正文一致，内部坐标全用百分比（2026-12-01 起不能拖动，位置只由 YAML 决定）；图片 240 / 邮票 160（q78）；视频按 `canPlayType` 只选 MP4 或 WebM 之一，悬停才设 `src`；照片 / 邮票点击放大（1200 / 600px，原生 Popover；VT 从缩略图长出来，白框 + 毛玻璃 + 说明）；无彩虹光晕、无音效；样式第 72 段、脚本 `motion.js` 第 5/6 段。⚠️ 不要给 `.hl-collage` 加 `container-type`（实测和顶层 Popover 一起会卡死）；⚠️ `style` 里有 `3 / 4` 这类带斜杠的 CSS 值，必须整串 `safeCSS`，否则输出 `ZgotmplZ` |

#### 样式、脚本与生成器

| 文件 | 做什么 | 为什么 / 注意 |
| --- | --- | --- |
| `assets/css/theme.css` | 主题 CSS 的生效副本（复制自主题 `style.html`，有六处登记过的改动，见本节开头） | 主题的内联 `<style>` 被 `style.html` 空覆盖压掉，换成外部文件可以长缓存 |
| `assets/css/custom.css` | 站点补丁，按「第 N 段」编号 | 本文件里的「第 N 段」都指这里。⚠️ 新补丁都写这里；空号保留，不复用 |
| `assets/css/upgrade.css` | 升级包原样样式（`--hl-*` 令牌、`.hl-*` 组件、站点令牌桥接） | ⚠️ 管道里必须排**最后**（theme → custom → upgrade），它靠「后出现」覆盖旧设计；新补丁别写这里 |
| `assets/js/palette.js` | 命令面板 / 深浅色切换（View Transitions 从点击处圆形绽开）/ 随机漫游；`loadIndex()` 把 `t/u/g/h/k/d` 映射成面板字段 | ⚠️ 必须在 `giscus.js` 之前执行（它要读 `applyTheme` 写好的主题），别挪到 `<body>` 末尾；⚠️ 别改索引的数据形状；`applyTheme` 同时同步 `theme-color`、giscus 主题和按钮 `aria-label`；`vtSeq` 防连点时旧过渡提前摘类 |
| `assets/js/hello.js` | 邮箱浮层交互：悬停 / 聚焦浮出，点击复制；触屏改为点开 | 拼进全站 site.js |
| `assets/js/toc.js` | 右侧目录显隐 + 当前节高亮（IntersectionObserver） | 没有 `div.toc` 的页面直接 return |
| `assets/js/motion.js` | 全站小动效：图片加载淡入、`#` 跳转并复制本节链接、图表入场生长、列表 ↔ 文章的标题过渡、图片放大的 View Transition（样式第 64–68 段） | ⚠️ 所有「先藏后显」的类都由它自己加：它没加载成功时，什么都不会被藏住。减少动态效果时什么都不做 |
| `scripts/gen-og.js` | sharp 把 SVG 光栅化成 1200×630 分享卡：每篇一张 `images/og/<slug>.png`，外加站点兜底卡 `images/share.png`（站名 + 简介，`siteSvg()`）；按 SVG 原文的 sha1 增量重画 | 色值取升级包浅色令牌：`--hl-bg` `#FCFCFA` 底 / `--hl-ink` `#111315` 墨 / `--hl-mute` `#6B7280` 灰 / `--hl-hair` `#E5E7EB` 虚线；只画浅色一套。**不用强调色**（卡片上没有可点的东西，用了会让强调色失去语义）。⚠️ 改了 `upgrade.css` 这四个值要同步改脚本顶部的常量，下次发布会自动全部重画 |

### ⚠️ `render-link.html` 那个换行

上游模板最后一行是 `<a {{ $attributes }}>{{ $text }}</a>` **加一个换行**，Hugo 原样写进产物；
行内链接后面紧跟中文标点时 HTML 把换行折叠成一个空格 → 渲染成「花墨 ：一个很有设计感的网站」。
**26 个页面、70 处**中招（`/roll/` 15 处）。对照 yinji.org/roll 的产物**没有**这个换行 ——
是上游模板的疏漏，不是设计。

站点层覆盖那份只在末尾加了 `{{- /* … */ -}}` 把空白吃掉，其余与上游逐字一致。
- 验收：`re.findall(r"</a>\n[，。：；！？、）」』》〈【（]", html)` 应为 **0**。
- ⚠️ 内容层**不要**在 `</a>` 和中文标点之间手写空格来「补」—— 源文件贴紧写就对了。

### 订阅源：两个 feed、只收文章页、以及「RSS 页面」长什么样

**全站只有两个 `.xml`**，靠 `hugo.toml` 的 `[outputs]` 把 section / taxonomy / term 都压回 HTML-only：

| 地址 | 内容 | 条数上限 |
| --- | --- | --- |
| `/index.xml` | **全站文章**（`posts` + `weekly`），导航最右那项和页脚 `RSS` 都指这儿 | 20 |
| `/weekly/index.xml` | **只有周刊**（`content/weekly/_index.md` 的 front matter 单独开了 `outputs: ["HTML","RSS"]`） | 20 |

`/posts/index.xml` **不存在**（`section = ["HTML"]`）—— 想知道「全站文章」看主源就够了。

**① 只收文章页。** 首页那一路的页面集合是
`where site.RegularPages "Type" "in" (slice "posts" "weekly")`。
`/about/` `/now/` `/roll/` `/privacy/` `/donate/` `/archive/` 都是 `content/` **根目录**下的
普通页，`Type` 是 `page`，一条都进不来。
⚠️ **不要改成按 `front matter` 的 `noindex` 过滤** —— `noindex` 表达的是「别让搜索引擎收录」，
与「要不要进订阅」是两件事（`/donate/` 恰好两者都占，但挡住它的是这里的 Type 白名单）。
⚠️ 周刊那一路走 `.RegularPages`（本 section 自己的页面），本来就是全文章，不用再过滤。

**② 「浏览器打开 feed 看到的那一页」改由边缘函数分派。**
feed 本身是一份**纯 RSS 2.0** —— 顶部不再有 `<?xml-stylesheet?>`，`static/rss.xsl` 已删除。
原因是 Chromium 正在移除 XSLT（见本节末尾那条 ⚠️）。现在分成两条腿：

| 谁在请求 | 拿到什么 |
| --- | --- |
| 浏览器地址栏导航（`Sec-Fetch-Dest: document`） | `/feed/` 或 `/feed/weekly/` —— 站点层生成的 HTML 页 |
| 订阅器 / 聚合站 / curl（不带那个头） | 原样返回 `/index.xml`（RSS 2.0） |

分派逻辑在 `functions/_middleware.js`（Cloudflare Pages Functions）。⚠️ 它**不在 `layouts/` 里**，
所以不占「站点层 25 个文件」的名额，但它是这套方案唯一会**静默失效**的一环 ——
Pages 项目里 Functions 目录被改过或关掉的话，横幅消失、页面却退回 raw XML，构建和部署都不报错。
判定**只认 `Sec-Fetch-Dest: document`**：那是现代浏览器顶层导航才会带的头，订阅器一律不发；
头不存在时才退回看 `Accept` 是否以 `text/html` 开头。判定不成立就 `next()` ——
宁可在浏览器里露出 raw XML，也不让订阅器拿到 HTML（后者是用户察觉不到的故障）。

两页的内容在 `layouts/partials/feed-view.html`：标题 + 站点简介 + **订阅地址（`<code>`，
刻意不做成链接** —— 点了就会打开 raw XML）+ 条目列表（日期 / 标题 / 摘要，摘要与 feed 的
`<description>` 同源，都是 `.Summary`）。`content/feed/_index.md` 与 `content/feed/weekly.md`
只是两个壳，负责给出 URL、`feedScope` 与 `noindex`。

⚠️ **页面集合口径必须与 `rss.xml` 逐字一致**：`site` 用
`where site.RegularPages "Type" "in" (slice "posts" "weekly")`，`weekly` 用周刊 section 的
`.RegularPages`，条数上限同样取 `params.RSS.pageLimit`。不一致就是「网页上比订阅里少一篇」，
而且**构建 0 警告** —— 验收脚本会逐条比对两个视图的标题与链接序列。
⚠️ 样式在 `custom.css` 第 28 段，**按 `.Type` / `.Section` 守卫**：只有那两页输出，
其余 330 多页 0 字节。
⚠️ 别把 `<?xml-stylesheet?>` 加回来，也**别把 `/feed/` 挂进导航** —— 它是「浏览器打开 feed」
的落点，不是一条页面入口；导航最右的 RSS 与页脚 `RSS` 仍然指 `/index.xml`，
地址一个字没变，所以订阅者与聚合站完全无感。
⚠️ 两页都设了 `noindex`（`content/feed/*.md` 的 front matter）：它们与 `/archive/` 是同一批
内容，旧版由 XSLT 渲染时它根本不是 HTML 页，本来就进不了索引。

**③ 条目字段。** 除 `title` / `link` / `pubDate` / `guid` 外还发：

- `atom:updated`（`Lastmod`，RFC3339）—— 文章页有「更新于」靠 `scripts/sync-lastmod.py` 刷，
  feed 只有 `pubDate` 的话订阅端感知不到一篇被修订过。`Lastmod` 等于 `Date` 的也照发。
- `<category>` —— 分类与标签各来一遍（浏览器视图那两页不渲染它，是给订阅器/聚合站分类用的）。
- `<description>` = `.Summary | plainify | htmlUnescape`（**摘要**，纯文本）。
- `<content:encoded>` = `.Content | transform.XMLEscape | safeHTML`（**全文**，HTML 当文本带走）。
  ⚠️ 旧站这里还套过一个 `partials/formula.html` 把 `$$…$$` 换成 `<p class="formula">`，
  那个 partial 随自建主题删了，**别照抄那一行**（会直接构建失败）。

**④ `<lastBuildDate>` 用「最新一篇的 `Lastmod`」，不是构建时间。** 否则每天推送的
跑步数据 / 依赖同步这类不带新内容的构建，会让订阅端以为 feed 更新了。

⚠️ **为什么不用 XSLT 了**：Chromium 家族会弹
`This site uses XSLT; that functionality is being removed from this browser very soon.`
（实测 Chromium 155）。等它真移除，靠 `<?xml-stylesheet?>` 渲染的那一页就**直接退化成
raw XML**。旧方案（`static/rss.xsl` + feed 顶部那行）因此整体撤掉，换成上面 ② 的内容协商 ——
`static/_headers` 里那条 `/rss.xsl` 规则也一并删了。
Firefox / Safari 目前仍支持 XSLT，但**这套方案已经不需要任何浏览器支持 XSLT**，
所以那边的支持与否不再影响本站。想回退到旧方案：`git show <本次改动前的提交> -- static/rss.xsl`
能取回样式表，但**不建议** —— 回退等于把横幅一起带回来。

### ⚠️ robots / `noindex` 的现状

`baseof.html` 里恢复的条件与旧站**逐字相同**：

```
{{- $noindex := or (eq .Data.Plural "tags") (eq .Data.Plural "categories") (eq .Kind "404") (eq .Params.noindex true) -}}
```

生效范围实测 **219 页** = 213 个标签词条页 + 8 个分类词条页
+ `/privacy/` + `/posts/` + `/donate/` + `/404.html`，
与线上旧站口径一致（`curl` 逐页比对过；`/donate/` 是 2026-10-11 新加的一页）。
⚠️ 标签数会随内容与合并变化，验收以 `ls public/tags | wc -l` 为准。

⚠️ **只恢复了 meta，没有恢复 `layouts/sitemap.xml`**（用户 2026-10-11 的选择）——
所以 `/privacy/`、`/posts/`、`/donate/` **仍然留在 sitemap 里**。爬虫读到 meta 不会收录，
但地址仍会先交给它一次。要彻底干净，得再加一份 sitemap 模板把 `not .Params.noindex` 排掉。

### `custom_head.html` 现在做六件事

1. **CSS 管道**：把 `assets/css/theme.css` + `assets/css/custom.css` 拼成 `/css/main.min.<hash>.css`。顺序不能反，站点补丁靠「后出现者胜」覆盖主题。
2. **升级包主题引导 + 完整样式**：文件开头的 `data-theme` 脚本（防深色闪白），以及末尾原样引入的 `<style>`（`--hl-*` + 组件 + 站点令牌桥接）。这是唯一允许内联大段 CSS 的地方。
3. **图床预连**：只有当前页 `.Content` 同时含 `img.hulatu.com` 与 `<img` 时才输出 `preconnect` / `dns-prefetch`（不要加 `crossorigin`，`<img>` 走的是 no-cors 连接池）。
4. **单个 `theme-color`**：`<meta id="hl-theme-color">` 初始 `#FCFCFA`，由 `assets/js/palette.js` 的 `applyTheme()` 在切换时改成 `#111214`（浅色回 `#FCFCFA`）。不要再写两条 media 版本 —— 手动切换后它们不会跟。
5. **GoatCounter**。
6. **Speculation Rules**：站内预渲染。

样式段号（01–59）仍指 `assets/css/custom.css`；升级包组件的 `.hl-*` 在 `assets/css/upgrade.css`，不在 custom.css。新的站点补丁继续写 custom.css，不要再往 upgrade.css 里加东西。

⚠️ 别加回 `<link rel=preload as=style>`：它与带 `integrity` + `crossorigin` 的 stylesheet 凭据模式不一致，浏览器会把同一个 CSS 当成两个缓存键、下载两次。

## 6. Do / Don't

### Do

- **先判断改哪一层**：`theme.css`（上游基础）→ `custom.css`（站点旧补丁）→ `assets/css/upgrade.css`（`.hl-*` 与令牌桥接）。`.hl-*` 组件只改第三层，旧组件只改前两层。
- 改视觉先问「这是上游的东西还是站点层的？」—— 上游的东西去 `themes/` 改，改完在本文件第 5 节登记。
- 用 `hr` 就直接写 `<hr>`，它本来就是虚线。
- 加独立页时记得两个键：`hideDate: true`（不挂日期行）+ `toc: false`（短页面不挂目录）。
- 新增根级内容页**不用**再改 `static/_headers`：`/*` 已统一给 HTML 300 秒缓存。
- 改完 CSS 重新量体积：直接量产物 `/css/main.min.*.css` 的字节与 `gzip -9`。
- **文章里加了新图（或换了图床）→ 重跑 `scripts/sync-image-dims.py`**，否则新图没有
  `width` / `height`，会退化回「加载时页面跳动」。⚠️ 脚本只认图床 `img.hulatu.com` 上的图。
- 验证产物用 `/tmp` 目录 + `--cleanDestinationDir`：`hugo server` 开着会覆盖 `public/`。

### Don't

- **别在站点层叠规则去修上游的问题**。上一版自建主题就是这条路走到 6 个 CSS 模块、
  一层覆盖一层，最后没人能说清某个值是从哪来的。
- 别引入 `--space-*` / `--radius-*` / `--shadow-*` / `--font-serif` / `--font-meta` —— 这些令牌**不存在**了。升级包的 `--hl-shadow` 只属于 `.hl-*` 组件。
- **别在 `theme.css` / `custom.css` 里再写 `@media (prefers-color-scheme: …)`** —— 深色一律用 `[data-theme="dark"]`，否则手动切换会半明半暗。
- **别把 `.hl-*` 样式拆进 `custom.css`** —— 升级包要能整段替换；拆散之后下次升级无法对照。
- 别给列表页加可见的页面级 `<h1>`（上游没有；文章页的 h1 是文章标题）。首页的 `.sr-only` h1 是 2026-11-28 评审后补的，列表页 / 词条页仍保持 0 个 h1；要加也得一次改模板并登记。
- 别把链接拆成两页（`/roll/` 收藏 + `/links/` 友链）—— 2026-10-11 已合并成一页，
  拆开就是「两份清单互不重叠」那套说法，用户已经否掉了。
- 别把 `&copy;` 写进 `hugo.toml` 的 `copyright`，会被转义成字面量。
- **别在 Go 模板注释里写 C 风格注释的收尾符**（星号紧跟斜杠）。它会把注释提前收掉，
  后半段当普通文字输出到页面上；落在 `<style>` 里时还会**吞掉紧随其后的那条 CSS 规则**，
  而**构建 0 警告**。2026-10-11 因此让首页列表缩进了 40px（见第 5 节末尾）。
- 别在 `<style>` 里塞任何会输出中文的东西 —— 中文字符出现在样式块里就是「注释泄漏」的信号。
- 别为了「以后可能用」加匹配不到文件的 `_headers` 规则；`/css/*` 与 `/js/*` 是例外，它们对应真实产物。

---

## 7. 已知缺口

1. **非文章页大多没有页面级 `<h1>`**：页头站名是 `<p class="title">`，文章页唯一 h1 = 文章标题；首页现在有一个 `.sr-only` h1（2026-11-28 评审后补），列表页、词条页仍是 0 个 h1。这是有意接受的上游行为。`/about/` `/roll/` 有可见 h1；`hideTitle: true` 的极简页仍输出 `.sr-only` h1。
2. **`scripts/sync-lastmod.py`**：`lastmod` 喂 RSS / sitemap，以及文章页日期行的「更新于」（`lastmod` 晚于 `date` 且日历日不同才显示）。

---

## 8. 实现备忘（现行机制）

> 这一节只写「现在怎么运作」和「改的时候会踩什么」。历史审计、逐次体积对比、
> 试过又撤回的方案都已删除 —— 需要追溯就读 `git log`。

### 8.1 标题锚点（拼音，构建期生成）

正文照常写 `## 标题`。`layouts/_default/_markup/render-heading.html` 给长文页（posts / weekly）的 h2/h3/h4 末尾加一个 `#`；`#` 默认常显、链接蓝、字号 1em、打印隐藏，样式在 `custom.css` 第 19 段。

id 由 `partials/heading-slug.html` 从 `.Anchor` 算出：汉字逐字查 `data/pinyin.json` 转拼音，非汉字原样保留，`{#custom}` 原样用 `custom`。`partials/toc-anchors.html` 用同一个 partial 改目录 href，两处不会错位。

⚠️ `data/pinyin.json` 缺字会让锚点退化；补字用 `python3 scripts/sync-pinyin.py`（需要 macOS），CI 用 `--check`。锚点的 `aria-label` / `title` 必带标题文本，否则读屏的链接列表全是「链接到本节」。

### 8.2 周刊标题

周刊 `<h1>` 的期号用阿拉伯数字（「第 30 期」）。标题整段用 `span.nowrap` 防孤行；`span.nowrap` 同时覆盖 `orphan-safe.html` 输出的片段，别改成裸 `.nowrap`（会把作用域放大到别的元素）。

列表页与订阅视图把标题拆成「`#N` / `发条周刊` / `|` / 钩子」四段（`partials/weekly-title.html`），刊名读 `params.weeklyName`，标语读 `params.weeklySlogan`。标语出现在 `/weekly/` 的 h1 下方、首页最新一期卡片、`/feed/weekly/` 的 h1 下方；导航与分类仍叫「周刊」。

`/weekly/` 的标语做成「刊头线」：`partials/weekly-slogan.html` 在分号处留 `<wbr>`，两半各包 `span.nowrap`，窄屏只在「；」后换行；`partials/weekly-mark.html` 输出 15px 钟表标记。样式在 `custom.css` 第 53 段（`.weekly-slogan` / `.weekly-slogan-mark` / `.weekly-slogan-text`）。

导读卡片（`.weekly-brief`）按 frontmatter `brief` 固定输出四个板块，顺序为 `observe`→本周生活、`idea`→本周思考、`read`→本周看到、`use`→本周发现；标签与 emoji 在 `partials/weekly-brief.html`，空值整行不输出。

### 8.3 `/tools/`

`content/tools.md`（必须写 `layout: "tools"`）+ `layouts/_default/tools.html`。数据在 `data/tools.yaml`，加工具只改数据文件；图标由 `partials/tool-icon.html` 按 `icon` 字段输出；样式在 `custom.css` 第 41 段。漏写 `layout` 不会报错，但整份工具列表会消失。2026-11-21 追加第 4、5 个工具：Medium 免费阅读（`unlock`）与 Pin-MacOS（`shield`）。

- **整张卡片可点**：主链接 `GitHub ↗`，`.tool-repo::after` 铺满 `.tool`（stretched link）；悬停整卡时图标与链接一起变蓝，键盘聚焦链接时图标同样变蓝。卡片文字不能拖选是已知代价。
- **可选字段**（`data/tools.yaml`）：`url` → GitHub 左边多一个「打开 ↗」（`.tool-open`，目前只有文章分发台 `https://publish.hulatu.com`）；`kind` → 介绍下面一行 0.8rem 三级灰，只用三种写法：网页应用 / 浏览器脚本 · 需 Tampermonkey 等扩展 / macOS 终端脚本。
- ⚠️ 卡片里任何额外的链接 / 按钮都要 `position: relative; z-index: 1` 浮在铺满层之上（照 `.tool-open`）；悬停「打开」时整卡悬停态让开（`:not(:has(.tool-open:hover))`），只有它自己变蓝。
- **读屏**：链接 `aria-label="GitHub 仓库：<工具名>（在新窗口打开）"`，以可见文字开头（WCAG 2.5.3），`↗` 是 `aria-hidden` 装饰。
- **不写数量**：`tools.md` 的 description 与导语不再写「五个」，数量以 `data/tools.yaml` 为准。

### 8.4 滚动条

`custom.css` 第 42 段：`* { scrollbar-width: none }` + 全局 `::-webkit-scrollbar`。**必须用 `*`**：Chrome 的 `scrollbar-width` 不继承，只写 `html` 的话 Firefox 会在表格 / 图表里继续显示。隐藏的只是指示条，`overflow` 一律没动，滚轮 / 触控板 / 方向键照常。类选择器会盖掉 `*`，所以 `.chart` 的 `scrollbar-width: thin` 已删，别再写回去。

`/run/` 的 `.chart` 用 24px 右内边距 + 右侧渐隐遮罩提示「右边还有内容」，两者必须同时存在，否则最右一根柱子会被削掉或右边留白。

### 8.5 图片管线

`layouts/_default/_markup/render-image.html` 一个文件做四件事：补 `width` / `height`（取自 `data/image-dims.json`，由 `scripts/sync-image-dims.py` 采集）、生成 `srcset`（400 / 720 / 1080）、走 Cloudflare Image Resizing（`quality=82`，别再往 70 以下调）、首图 `fetchpriority="high"`。

⚠️ 首图不能同时写 `loading="lazy"`，否则 high 会被忽略。`sizes` 的 `680px` 是**正文内容盒宽度**（`body` 是 content-box，`max-width: 680px`，左右 20px padding 在盒外）；媒体阈值 `720px` 对应 `calc(100vw - 40px)` 的窄屏分支。改 `--width-max` 要回来同步这两个数。宽高属性必须配 `img { height: auto }`（第 21 段），否则图会被竖向拉伸。图片放大 overlay 只画背景，不再重复渲染 `<img>`。

### 8.6 站点图标 / 分享图

`partials/favicon.html` 输出 SVG / 512 / 192 / apple-touch / ico 五条，外加 `rel="manifest"`；feed 图标走 `hugo.toml` 的 `params.feedIcon`（144×144）。

换图标：从母版 `H_avatar.jpg` 用 potrace 描摹成 `static/favicon.svg`，再生成各档光栅；`favicon.ico` 必须带 `-type TrueColorAlpha`（少了抗锯齿全丢）；最后把 `favicon.html` 里的 `$iconV` 加 1，否则浏览器 7 天内不会重抓。光栅图别手工裁，会和 SVG 分叉。分享图兜底是 `static/images/share.png`（`scripts/gen-og.js` 的 `siteSvg()` 生成，与文章卡同版式），宽高在 `params.ogImageWidth` / `ogImageHeight`。

### 8.7 站内搜索

**站内搜索只有全局命令面板**（`partials/custom_body.html`），`⌘K` / `/` 呼出，页面上没有搜索输入框。
面板读 `layouts/index.json` 生成的 `/index.json`，`loadIndex()` 把
`t/u/g/h/k/d` 映射成 `title/url/summary/date/section/headings/keywords`；
搜索按**标题 > 章节（h）> 关键词（k）> 引用（d）**四级打分，
章节/关键词命中时在右侧胶囊显示「章节 · …」「相关 · …」，同分保持索引里的日期倒序。
索引只收这四类重点信息（不再收正文全文），体积见 MAINTENANCE.md 第 0 节自动区块。
空查询展示最近 10 篇 +「随机读一篇文章」「切换深浅色」两条快捷指令。

↑↓ 键盘选择时，如果选中项移出结果列表的可视区，只改 `.hl-cmd-results` 的
`scrollTop` 把它带进来；**不要用 `scrollIntoView`** —— 命令面板是 fixed 覆盖层，
后者会把背后的页面一起滚。选到最后一项再按 ↓ 会回到第一项并滚回顶部。

⚠️ 升级包原版用 `innerHTML` 拼结果项。本站标题全部由作者控制，暂时没有注入面；
（结果在拼 HTML 前一律转义，命中处才包 `<mark>`；以前「不可信文本进索引前要先改成 textContent」的提醒已经不需要了。）
⚠️ 面板脚本是 `assets/js/palette.js`（`<head>` 里 `defer`，DOM 解析完才执行），
对话框标记仍在 `custom_body.html`，所以可以直接 `getElementById`。将来若再加页内输入框，它通常仍在 `<head>` 之后，
必须等 `DOMContentLoaded` 再跑，否则 `querySelectorAll` 拿到空列表、打字零反应且零报错。
这类问题 DOM stub 测不出来，要用真浏览器。

### 8.8 分享卡与结构化数据

`partials/og-image.html` 是 `og:image` 的唯一来源：长文页按 `.Slug` 找 `images/og/<slug>.png`，找不到回落 `site.Params.images` 第一张，返回绝对 URL。

`partials/seo_tags.html` 整份覆盖上游：不输出 `<meta name="keywords">` / `<meta name="title">`，不带微数据，补 `og:image:width/height`，按页型输出 JSON-LD；BlogPosting 带 `inLanguage` / `articleSection` / `keywords`。`partials/favicon.html` 里的 manifest 负责安卓「添加到主屏幕」。

### 8.9 分类页与 noindex

`partials/noindex.html` 是唯一判定处（`tags` / `404` / `.Params.noindex`），`baseof.html` 与 `sitemap.xml` 都调它。标签页 `noindex, follow`；分类页可索引并进 sitemap；`/tags/` `/categories/` 两个索引页已关。改判定只改这一处，两处会同时生效。

### 8.10 正文内链

词表 `data/inline-links.json`（`{a: 锚点, u: 目标URL}`）+ 逻辑 `partials/inline-links.html`，挂在 `single.html` 的 `$content` 管线末尾。

加词条前确认三件事：锚点逐字出现在**其他**文章正文里；锚点之间不互为子串（否则嵌套 `<a>`）；目标 URL 以构建产物为准。数据键带连字符，模板里必须 `index hugo.Data "inline-links"`（写成 `inlineLinks` 会静默 nil）；Hugo 0.170 没有 `strings.ReplaceAll`，用 `strings.Replace … -1`。

### 8.11 页面级 h1

页头站名是 `<p class="title">`，不是 h1。文章页唯一 h1 = 文章标题；`/about/` `/roll/` 也有可见 h1；`hideTitle: true` 的极简页仍输出一个 `.sr-only` h1（clip 方案，不是 `display:none`）；列表页没有 h1，这是有意接受的上游行为。

### 8.12 HTML 边缘缓存

HTML 走 300 秒边缘缓存，配置与验证命令见 MAINTENANCE.md 第 5 节。规则由 `static/_headers` 与 Pages Functions 共同决定；只删 `bypass_cache_for_html` 不够，别凭印象改。

### 8.13 跨页转场 / skip-link / 打印

`custom.css` 第 29 / 30 段：skip-link、`main:focus`、`@media print`、`@view-transition`。转场与平滑滚动都包在 `prefers-reduced-motion` 判定里。
