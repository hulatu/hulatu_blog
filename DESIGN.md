# 设计规范

hulatu.com 的当前视觉与版式。全站基础在 `base.css`，首页 / 列表 / 长文页族分别在 `home.css` / `lists.css` / `article.css`；周刊、页面专属、代码高亮分别在 `weekly.css` / `pages.css` / `code.css`，由模板按页合并；搜索面板在 `palette.css` 按需加载。Twikoo 基本使用自带样式，只有折叠条、提交栏、点状分割线、隐藏页脚与取消单条长评论折叠写在 `article.css`。本文件只记录现行规则，不记录历史版本。

## 方向

编辑体、单栏、大留白。衬线正文、系统字体、黑白灰为主，蓝色只用于链接和交互强调。页面不堆卡片、不靠装饰撑版面。

## 颜色

| 用途 | 浅色 | 深色 |
|---|---|---|
| 背景 | `#FCFBF9` | `#111110` |
| 正文 | `#171512` | `#E8E4D9` |
| 次要文字 | `#6B675F` | `#9A9588` |
| 边框 | `#E6E1D6` | `#35322B` |
| 日期等元信息 | `--c-meta-faded`（muted 80%） | 同 |
| 强调色 | `#1D4ED8` | `#60A5FA` |

- 浅色背景为暖白 `#FCFBF9`（纸面感，与深色暖黑 `#111110` 成对），Safari 地址栏 `theme-color` 同步该值。
- 浅色表面统一用 `--c-bg-tint`（`color-mix(in srgb, var(--c-text) 4%, var(--c-bg))`）：代码块、搜索面板、周刊卡片等。
- `<mark>` 高亮底为半透明黄：浅色 38%、深色 20%（`--mark-bg`）。
- 日期等元信息统一用 `--c-meta-faded`（`color-mix(in srgb, var(--c-muted) 94%, transparent)`）：
  列表日期、文章 byline、相关文章日期、分类页篇数行共用。**一处定义，四处引用**——
  这四类信息此前分别写着 `--c-muted`，同一页上出现两个灰度。对比度：浅色 4.78:1、深色 5.71:1，
  满足 WCAG AA 对正文级文本（4.5:1）的要求。12px 日期不属于大字号文本，不能按 3:1 放宽；再淡就掉到 4.5 以下。
- 深色跟随系统 `prefers-color-scheme`；没有手动开关、没有 `data-theme`、站点自身不写 LocalStorage。
- 评论组件 Twikoo 使用组件自带样式；站点只适配提交栏按钮、提示文字、页脚显示与展开状态，提交栏颜色跟随站点强调色与深浅模式。

## 字体

- 正文：`"Iowan Old Style", "Palatino Linotype", Palatino, "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "Noto Serif SC", Georgia, "Times New Roman", "Microsoft YaHei", serif`。
  `Noto Serif SC` / `Microsoft YaHei` 放在末尾兜底 Windows（没有宋体-简时不让 18px 正文落到发虚的 SimSun）。
- 日期等 `<time>` 只继承所在组件的字号（byline 14px / 列表 12px），不单独设全局字号。
- 导航 / 元信息：`ui-sans-serif, -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Helvetica Neue", Arial, sans-serif`。
- 代码：`ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, ...`。
- 不加载网络字体。

## 字号与间距

| 项 | 值 |
|---|---|
| 正文 | 18px / 行高 1.8（`--leading-body`）；≤600px 16px / 1.8；界面文字行高 1.75（`--leading-ui`） |
| 文章 H1 | 30px（`--text-h1`，800 字重），移动端不缩小 |
| 列表 / 独立页 H1 | 30px（`--text-h1`） |
| H2 / H3 | 1.25em / 1.125em（18px 正文下 22.5 / 20.25px），800 / 700 字重、行高 1.8；上下边距 0.83em / 1em；H4 及更深统一渲染为加粗段落 |
| 导航 | 16px，字距 0.02em，系统无衬线；内页顶栏移动端保持 16px，仅首页菜单在 ≤380px 降 13px |
| 站名标识（首页） | 13px，字距 0.32em，次要文字色 |
| 首页自述 | 26px；移动端 23px |
| byline | 16px（`--text-ui`），次要文字色，无图标，项目间距 16px |
| 页脚 | 12px |
| 列表标题 | 18px（`--text-body`）、700 字重、行高 1.55；日期 12px |
| 页面宽度 | 696px（43.5rem，含左右 24px padding），阅读列 648px（约 36 个汉字一行），全站共用 `--width-max` |
| 正文块间距 | 段落、列表、引用、图、表、代码块、公式、脚注统一 `margin-block: 1em`（`--content-gap`） |
| 间距阶梯 | 4 / 8 / 12 / 16 / 24 / 32 / 40 / 48px（`--space-1`–`--space-8`） |
| 分页断点 | 400 / 480 / 560 / 600 / 700 / 800 / 1176px；局部补丁：340（导航回退） |

字号统一使用 `--text-*` 角色 token；结构间距使用 `--space-*`，小于 12px 的光学微调可以保留原值。
语义字号：caption 12 / small 13 / meta 14 / ui 16 / body 18 / h1 30，另有两个展示型字号
hero 26（首页自述）、stat 26（数字墙）——它们不参与标题层级，所以可以比 h1 大。
正文 h2 / h3 用 em 写在 `content h2/h3`（1.25em / 1.125em），移动端正文降到 16px 时标题同步降到 20 / 18px。
长文排版对齐 geedea：18px / 1.8 行高、1em 块间距、900/800/700 的字重层级；代码块 16px / 1.5 行高、
上下 8px 左右 16px 内边距；行内代码 90% 字号、600 字重、次要色、无底色；图注 0.9rem 次要色居中。

圆角固定 4 档：`--radius-xs` 2px / `--radius-md` 6px / `--radius-pill` 999px / `--radius-round` 50%。阴影分 `--shadow-sm / md / lg` 三层，深色模式只覆盖这三层；焦点环用 `--ring-soft / strong / border / accent`，不混进阴影。动效时长 `--t-fast` .15s / `--t-base` .2s / `--t-slow` .25s，只用于悬停、聚焦与浮层显隐过渡；没有入场动画和滚动动画。跨页只有原生 View Transitions 的整页淡入淡出与标题联动（见文末）。

## 页面骨架

### 页面开头

- 列表 / 独立页：标题下 18px 进入说明或元信息；说明 / 元信息下 18px 进入列表或正文。
- 周刊：标语和统计下 18px 进入列表。
- 实现：页头统一用 `.page-bar`，间距用 `--page-head-pad` / `--page-gap`。
- 文章页：标题 25px，byline 跟随现有节奏。

### 首页

`layouts/index.html` 自绘，不渲染页头页脚：

1. 一段自述（`content/_index.md`）。
2. 一行菜单链接（左）。
3. 同一行右端：小站名标识 + 搜索图标按钮 + RSS 图标按钮（`.home-aside`，`align-items: center`、间距 12px），
   搜索按钮是 26px 描边方块（`#hlOpenCmdBtn`，复用 `.subscribe-icon.subscribe-icon--quiet` + `page-mark` 的 `search` 变体），
   与内页顶栏搜索同源，点按或 `/`、`⌘K` 打开同一个命令面板；首页也输出命令面板与 `palette.js` 的 meta。
   图标指向 `/index.xml`。
   站名 13px、字距 0.32em、`aria-hidden`；颜色是 `--c-muted` 再打 50% 透明度，只做装饰、不抢视线。
   透明用带 alpha 的 `color` 而不是 `opacity`。
   ≤600px 隐藏站名标识（纯装饰，`aria-hidden`），菜单 4 项与两个图标收紧间距后压回同一行（≤380px 链接降 13px、间距 8px）。

桌面垂直居中（光学居中：上下 `5vh / 11vh`，视觉重心略高于几何中心），最小高度 `100svh`；移动端取消整屏高度，`12vh / 8vh`。自述 26px / 行高 1.6。

### 列表补充

- 列表标题单行显示，超出宽度用省略号截断，不换行；周刊行带「#33 发条周刊 |」前缀，宽度不够时同样截断。描述行高 1.62。
- 精选、邻居页的说明前有强调色图标（星 / 链接），版式与周刊标语一致（`.page-slogan`）。
- 工具页已于 2026-12-25 移除（内容、模板、图标 partial、`data/tools.yaml` 与 `pages.css` 里的 `.tool*` 样式一并删除）。

### 页头

- 内页才显示；首页没有页头。
- 左侧「主页 + 4 个菜单项」：关于 / 归档 / 精选 / 周刊。
- 右侧「搜索」和「订阅」都是 `26×26` 图标方块、图标 14px，与首页 hero 的按钮组完全一致：
  搜索是**描边款**（`.subscribe-icon.subscribe-icon--quiet` + `page-mark` 的 `search` 变体，`id="hlOpenCmdBtn"`，
  `aria-label` / `title` 写明「站内搜索（/）」），订阅是**实心款**（RSS 图标，指向 `/index.xml`）。
  不用文字：文字版比 24px 的导航链接高出一截，一行里显得突兀；换成图标后与链接同一节奏，还省下宽度。
  26px 是「略高于 16px 导航文字、低于 24px 链接行高」之间的折中——30px 仍偏重，24px 又压不住图标。
  `/` 与 `⌘K` 快捷键仍然可用，提示放在 `title` 与命令面板底部，不再在顶栏画键帽。
- 当前页和悬停只用强调色，不使用下划线。
- 手机端内页顶栏保留「主页、归档、周刊、精选、关于」五个文字导航，按此顺序排列；搜索与 RSS 图标保留，不再隐藏任何入口（2027-01-02 补回「主页」，此前窄屏没有回首页的路）。
  ≤560px 文字维持 16px，不靠缩字号塞入口；≤360px 把顶栏与图标组的间距各收一档（392px 实测导航行 273px，320px 内容区 280px 只剩 7px 余量）。
  首页 hero 菜单不属于内页顶栏，仍显示全部 4 项。
  图标方块固定 `26px`，触摸设备通过透明 `::after` 扩大热区。

### 列表

- 归档（`/archive/`）、周刊、分类词条、精选共用 `.post-list`。
- 每项：标题左、日期右、上下 `12px` padding；列表不显示描述。
- **移动端 ≤480px 改为单列纯标题**（2026-12-24）：日期视觉隐藏（保留给读屏，不是 `display:none`），
  标题用满可用宽度并完整换行，不再用省略号截断；行高 1.55、`text-wrap: pretty`，390px 与 320px 下 0 条被截。
- 周刊品牌在 **≤700px** 隐藏「发条周刊」与 `|`，只留 `#33`；网页端保留「#33 发条周刊 |」。
  桌面端用 `.wk-no` 的 `min-width: 2.3em` 对齐；手机端标题改为两列网格，期号在左、可换行标题在右并悬挂对齐。
- 相关文章标题在桌面端仍是单行省略；**移动端 ≤480px 显示完整标题，日期放到标题下方一行**，不再截断标题，也不挤压标题宽度。
- 列表不加分隔线，靠 12px 间距区分。
- 屏外跳过渲染（2026-12-25，参考 geedea `.lazy-render`）：通用工具类 `.lazy-render { content-visibility: auto; contain-intrinsic-size: auto 500px }` 写在 `base.css`；长列表 `.post-item` 都带这个类，兜底高度在 `lists.css` 改为 `auto 28px`（内容盒：单行标题行高 28px，加上下各 12px 内边距恰好 52px），滚近视口才排版绘制。
- 归档（`/archive/`）单列按日期倒序；顶部筛分类，无 JS 时链接到该分类页。周刊、分类词条、精选按日期倒序。
- 精选页只输出 `featured: true` 的文章，按日期倒序，只显示标题 + 日期；周刊在这里去掉「#N 发条周刊 |」前缀，只留标题（`weekly-hook.html`），避免短列表里全是同一个前缀。

### 文章 / 周刊

- 标题、byline（品牌 / 分类 / 日期）、摘要、目录、正文。
- 标题：**30px**（`--text-h1`，800 字重，移动端不缩小，与全站页面 H1 同一档）。H1 与摘要用 `text-wrap: pretty`，手机端换行时避免末行只剩一个孤字；正文段落同样启用 `pretty`。
  2026-12-25 起对齐 geedea：h1 30 > 正文 h2 1.25em（22.5）> h3 1.125em（20.25）> 正文 18。
- 正文 h2：1.25em / 800 字重、行高 1.8、上下 0.83em（约 18.7px）；h3：1.125em / 700 字重、行高 1.8、上下 1em（约 20.25px）。
  标题不加装饰标记，只靠字号、字重与留白区分；与段落（上下各 1em）共用同一套折叠后的垂直节奏。
  移动端正文 16px 时 h2 20px、h3 18px，边距按 em 同步缩到 16.6 / 18px。
- 周刊单页的 H1 **不带**「#N 发条周刊 |」前缀：`single.html` 按第一个 `|` 拆开，前缀放进 byline
  （`.byline-brand`，链到 `/weekly/`，与分类同款「次要色 → 悬停强调色」）。H1 只留真正的标题——
  一条 24 字的周刊标题从 2 行变 1 行（移动端 4 行变 2 行）。`<title>` / og:title 仍是完整原标题，SEO 不受影响。
- byline：16px（`--text-ui`）、次要文字色、`margin: 12px 0 32px`。分类 / 品牌、日期依次排列，只靠 16px 间距分隔；不显示阅读数。
  当 `lastmod` 比 `date` 晚 **7 天以上**（实质修订，不是改错字）时，日期后追加「更新于 YYYY-MM-DD」（`.byline-updated`，与发布日同色同样式；minify 会吃掉文字与 `<time>` 之间的空格，用 `time { margin-left: 0.3em }` 补）。
  周刊可选填最多 1 个 `categories`（取值同 8 个分类，不默认「周刊」）：有分类时排成「发条周刊 · 分类 · 日期」，并进入对应分类词条页、面包屑与结构化数据；不填时只有品牌与日期。
- 文末区块：正文后 `--space-8`（48px）进入操作按钮行（`.post-actions`），再后面是评论区。
  **「打印」与「分享」按钮常驻**（`<button data-print>` / `<button data-copy-link>`，`printer` / `link` 描边图标 + 文字；打印走 `head.js` 的 `printArticle()`，分享复制 canonical 链接、按钮 1.6s 显示「已复制」并给轻提示）；「支持作者」与周刊「邮件订阅」按各自条件追加在同一行。
  `.post-action-btn` 同时用于 `<a>` 和 `<button>`，所以共用规则里带 `border: 0` / `cursor: pointer` / `appearance: none`，否则 `<button>` 会多出一圈浏览器默认边框。
  ≤480px 时周刊页四个按钮用 `:has(.weekly-subscribe-toggle)` 切成两列网格排成 2×2（2027-01-02）——flex 折行会变成 3+1、第二行只剩「邮件订阅」一个；三按钮的文章页仍是一行 flex。触屏（`pointer: coarse`）按钮提到 40px 高。
  2026-12-25 起移除「上一篇 / 下一篇」板块（用户觉得累赘，模板与样式都已删）。
  评论区 `.comments-wrap` 上方有一条**浅色点状分割线**：`margin-top: 48px; padding-top: 32px; border-top: 1px dotted var(--c-border)`。
- 文末：「支持作者」**描边胶囊**（`.post-action-btn`，34px 高、1px 32% 强调色描边、heart 描边图标 + 文字，
  悬停填 `--c-accent-soft`；不再用 emoji——与描边图标语言不一致）。桌面鼠标移入时在按钮上方悬浮 208×208 微信赞赏码，移出隐藏；点击或手机点按打开原图。
  仅保留微信赞赏码，不再单独成页。随后直接是评论。
  普通文章末尾不放订阅入口；周刊单页在「支持作者」同一行并排放「邮件订阅」按钮（同款描边胶囊 + mail 图标），
  点击在下方展开邮箱表单面板（见「周刊」）。
- 分类强制同一行、垂直居中；超出宽度横向滚动。
- 脚注就近显示（2026-12-25）：`partials/inline-footnotes.html` 在构建期把脚注定义从文末搬到引用段落正下方（`.inline-footnote`），
  14px 次要色、行高 1.5；编号 `[n]` 与脚注文字同字号、占左列，≥768px 时整块左移 2em（28px）、编号挂进页边、正文仍与段落左边对齐
  （为此在 ≥768px 把长文页的 `main` 横向裁切改为 `visible`，编号探出正文左边界 28px，仍不出视口）；
  正文引用编号带方括号，点编号跳到脚注、点 ↩︎ 回到引用处。找不到落脚段落（如写在引用块里）的脚注仍留在文末 `.footnotes` 兜底。
  桌面端（`hover: hover` 且 `pointer: fine`）脚注默认 `opacity: 0.55`，悬停、键盘聚焦（`:focus-within`）或锚点命中（`:target`）时点亮到 1；触屏保持全亮，减少动态效果时不做过渡。
- 视口上下边缘渐隐已于 2027-01-02 移除（纯装饰，`motion.js` 少一段滚动监听）。
- 目录：宽于 1176px 为右侧固定 200px 侧栏；≤1176px 为正文顶部（摘要 / 本期内容之后、正文之前）的 `<details class="toc-mobile">`，
  收起态是 44px 高的「目录」条，展开后 H2 16px / H3 14px、每项 44px 高，展开区 `max-height: 60vh` 内部滚动；
  锚点跳转和移动端折叠都走原生行为，不用 JavaScript 锁定滚动或自动收起。两侧共用同一份带拼音锚点的链接，
  只由约 50 行的 `toc.js` IntersectionObserver 同步当前小节高亮。侧栏按层级缩进：H2 为空心圆点串在主线（x=8）上，H3 为缩进一级、改用小实心点，每个 H3 从主线画一段四分之一圆弧枝杈接到自己的圆点。当前项用强调色 + 粗体；子目录高亮时，所属的上一级目录同时亮起（`.is-parent`：强调色文字 + 圆点描边，`toc.js` 沿 `li` 向上标记，`aria-current` 仍只给当前项），该子项的枝杈转强调色，且父级圆点底部到当前子项 `li` 顶部之间的主线由 `li.is-branch::after` 补成强调色（起点与长度由 `toc.js` 实测写进 `--toc-branch-start` / `--toc-branch-len`，子项排第 2、3 个或父级标题换行都连续不断）；移动端折叠目录同样跟随父级高亮。
  两个目录的 `aria-label` 必须不同（「目录」/「文章目录」），否则重复 landmark 检查不通过；打印时都隐藏。

### 周刊

- 列表页头部：标语左、期数与订阅图标在右，字体一致、同一行基线对齐；窄屏统计折到下一行右侧。
- 「订阅周刊」是**描边款 RSS 图标按钮**（`.subscribe-icon.subscribe-icon--quiet`）：与顶栏同尺寸 26px、同图标，
  只把实心底换成 1px 32% 强调色描边 + 强调色图标，悬停才填 `--c-accent-soft`。
  实心强调色全站只留顶栏一个，页内二级入口不跟它抢。`.weekly-head .list-count` 用 `align-items: center`，
  实测图标中心与 31.5px 文字行盒中心相差 0.6px 以内，不会撑高行高。
- 单篇「本期内容」是一张浅底卡片（`<details class="weekly-brief" open>`）：1px 边框、左侧 3px 强调色竖条、6px 圆角；每条为「emoji + 栏目 + 文字」。
- 桌面端默认展开；**≤600px 折叠成 44px 一行「本期内容 · N 条」**（右侧箭头，点开展开），
  由模板内联脚本在绘制前移除 `open`，无 JS 时仍是展开。目的：让首段进入 844px 首屏（实测 922 → 575px）。
- 移动端栏目一行、内容一行。
- **手机端减法（≤600px）**：周刊列表页的标语（纯装饰，2 行）隐藏，头部只留「共 N 期 + 订阅」一行贴右；
  周刊单篇的摘要 `.dek-weekly` 隐藏（与「本期内容」重复），首段从 y=922 提前到 406，标题 → byline → 本期内容折叠条 → 目录 → 正文。
- 单篇文末的「邮件订阅」与「打印」「分享」「支持作者」同一行（`.post-actions`，居中、间距 12px、可换行），
  复用 `.post-action-btn` 的 34px 描边胶囊 + mail 描边图标 + 文字；按钮是 `<button>`，
  `aria-expanded` / `aria-controls` 控制下方的 **Buttondown 订阅面板**（`.weekly-subscribe-panel`，`partials/weekly-subscribe.html`），
  默认 `hidden`，点击展开并聚焦邮箱输入框，Esc 收起；展开态保持强调色浅底 + 强调色描边。
  面板与顶部「本期内容」同一张纸（浅底、1px 边框、3px 强调色竖条、6px 圆角）：16px 说明 +
  原生表单（42px 输入框 + 描边胶囊「订阅周刊」）+ 12px 注释；≤480px 内边距收到 16px。
  表单直接 POST 到 `https://buttondown.com/api/emails/embed-subscribe/<username>`（`target="_blank"`，
  带 `embed=1` 与 `tag=weekly`），不加载 Buttondown 的脚本或样式。用户名在 `hugo.toml` 的
  `params.buttondown.username`，留空则按钮与面板都不渲染；打印时隐藏。

### 归档（`/archive/`）

- `/posts/` 不渲染，301 到 `/archive/`。
- 分类筛选（左）和「共 N 篇」（右）同一行，**与周刊页标语行同一套排版**：
  衬线（`--font-primary`）、`--text-body` 18px、行高 1.75、字距 0；≤480px 一起降到 16px。
  分类保留「次要色 → 强调色」的交互色（它是筛选器，不跟着标语变深）。
- 归档不提供随机文章按钮；`palette.js` 只负责搜索。
- **手机端减法（≤600px）**：9 个分类在 390px 已占满 350px，`.archive-head .list-count`（「共 N 篇」）隐藏，
  头部只剩分类筛选一行；不再出现第二行只有右对齐篇数的情况。
  （2026-12-12 曾把篇数收到第二行右侧，2026-12-17 改为手机端直接隐藏。）
- 单列按日期倒序；点分类在原页筛选，右上角篇数跟着变。

### 分类索引（`/categories/`）

- 标题下：说明段（`.list-intro`）→「共 N 篇 · M 个分类」→ 分类行，各段间距 18px。
- 篇数行用 `.category-summary`：衬线 `--font-primary`、`--text-body` 18px、行高 1.75、次要色——
  与归档「共 N 篇」、周刊「共 N 期」同一套排版。原来是 13px 无衬线，压在一列 18px 分类名上面像个小尾巴。
- 顺序「篇数在前」：篇数是这条页面的规模信息，分类数次要。

### 关于

- 标题后是 6 张照片的一行倾斜照片墙，所有照片统一 -3.2°；桌面一行铺满，移动端横向滑动。
- 照片可点击放大。
- 正文为长自述，含支持方式说明、写作统计热力图和联系方式。QQ、WeChat、公众号均用二维码链接：桌面悬停显示 208×208 悬浮码，移出隐藏；点击或手机点按直接打开原图，不再有独立联系页。

### 页脚

RSS / 关于 / 写信 / 隐私 / 地图 / 开往 + 版权行。首页不显示页脚。「写信」仍是 `mailto:` 链接；桌面端平时只显示链接，鼠标移入或键盘聚焦时在链接上方浮出轻量「复制邮箱」按钮，点击后保留「已复制」状态并给轻提示。手机无 hover，复制按钮直接常驻显示。复制逻辑由全局 `head.js` 完成。「开往」指向开往官方跳转页 `https://www.travellings.cn/go.html`，新窗口打开。

## 组件

### 订阅

- 机器入口：`/index.xml`（全站）、`/weekly/index.xml`（周刊），永远输出纯 XML，**不做内容协商**（Pages 边缘缓存按 URL 存、不认 Accept，同一地址会随机吐 XML 或 HTML）。
- 人看入口：顶栏图标、首页 hero 图标、页脚「RSS」都指向 `/index.xml`，周刊列表的图标指向 `/weekly/index.xml`；
  普通文章末尾不放订阅入口，周刊单页文末是「邮件订阅」按钮 + 可展开的 Buttondown 表单（见「周刊」）。
- 全站只有一种图标订阅控件：`partials/subscribe-icon.html`（传 `href` / `label` / 可选 `class`），图标来自 `partials/page-mark.html` 的 `rss` 变体
  （16 视框、描边 2.2、左下实心圆点 + 两道同心圆弧）。文字版按钮已删除，不要再加回来——它比导航链接高出一截，会破坏单行节奏。
  邮件订阅是周刊单页文末的原生表单，不属于图标控件。
- 旧 `/feed/`、`/feed/weekly/` 说明页已下线，301 到对应订阅源。
- 别名：`/feed.xml`、`/rss.xml` 301 到 `/index.xml`，兜住别人猜地址。
- 聚合站提交的地址是 `/index.xml`，不随按钮变化。

### 搜索

- `⌘K` / `/` 打开原生 `<dialog>` 命令面板。
- 索引字段：标题、摘要、分类用于匹配，日期用于展示。
- 标题、摘要、分类任一包含关键词即命中；不评分、不排序，按索引顺序最多显示 10 条。
- `palette.js` 与 `palette.css` 不在首屏加载：首次按 `/`、`⌘K`、悬停或点按搜索按钮时才注入；索引只在打开面板后请求，
  索引 URL 带构建版本 `?v=`（取全部文章 / 周刊里最新的 `lastmod` 的 Unix 时间，写在 `meta[name=index-version]`）。
  首页与内页都输出命令面板和这份 meta，首页的搜索图标按钮与内页共用 `#hlOpenCmdBtn`。
- 404 页的「搜一搜」按钮（`[data-open-search]`）由 `head.js` 委托点击、打开同一个面板；**不要给第二个按钮再写 `id="hlOpenCmdBtn"`**，`getElementById` 只会拿到第一个。无 JS 时 `<noscript>` 一并隐藏。
  ≤480px 四个按钮（`.notfound-actions`）排成 2×2 网格、文字居中（2027-01-02），触屏时按钮提到 40px 高；否则 flex 折行是 3+1。
- 输入框 16px，结果最多 10 条，支持方向键、Enter、Esc。
- 结果项：标题 `flex: 1 1 auto` 可换行，右侧日期 `flex: 0 0 auto` 不收缩——窄屏下日期保持完整，不再被截成 `2026-1…`。
- 触屏（`hover: none` + `pointer: coarse`）隐藏输入框左侧的 `/` 提示与 `ESC` 键帽，只留关闭按钮。

### 打印

给把文章打印出来读的人准备的：页面上的「打印」按钮、RSS 里的「打印本文」链接、以及整套 `@media print` 纸面版式。

- **入口**：文章 / 周刊文末 `.post-actions` 里的「打印」按钮（`[data-print]`）；RSS 的 `<content:encoded>` 底部同位置输出 `<a class="post-action-btn" href="文章地址?print=1">🖨 打印本文</a>`（阅读器不执行脚本，只能是链接）。
- **`?print=1`**：`head.js` 检测到参数后等 `load` 再调用 `printArticle()`，并用 `history.replaceState` 抹掉参数，刷新不重复弹框。`printArticle()` 先把正文里 `loading="lazy"` 的图改成立即加载、等就绪（最多 1.5s）再 `window.print()`，避免没滚到的图印成空白。
- **折叠内容**：`beforeprint` 展开正文里折叠的 `<details>`（`> [!tip]-` 提示块），`afterprint` 恢复折叠。
- **纸面版式**（`base.css` 末尾 `@media print`）：`:root` 把颜色变量切回浅色墨色（含代码高亮与提示块），深色模式下打印不会印出灰淡文字；隐藏页头、页脚、目录、评论区、订阅面板；`body` 去最大宽度铺满纸面，行高 1.65，段落 / 列表 `orphans / widows: 3`；`pre / table / figure / blockquote` 不跨页断开；外链在文字后印 `(URL)`，站内链接不印；`.table-wrap` 取消横向滚动。`article.css` 的 `@media print` 负责长文页独有的目录、锚点、评论、**`.post-actions`**。
- **文末落款**（`baseof.html`，屏幕 `display: none`，只在打印显示）：`.print-url` 印原文地址，`.print-license` 印「本文首发于胡拉图说（hulatu.com），采用 CC BY-NC-SA 4.0 许可，转载请注明出处。」（许可名取 `hugo.toml` 的 `licenseName`）。
- **归属坑**：`.post-actions` 的打印隐藏必须写在 `article.css` 的 `@media print`——合并后 `article.css` 在 `base.css` 之后，它的 `display: flex` 会盖掉 `base.css` 里的 `display: none`。

### 评论

Twikoo 以原生样式为底（2026-12-24）：评论列表、输入区、头像、站长标签、排序、操作图标、加载动画和弹层继续使用组件自带样式，仓库没有 `comments.css`。`article.css` 只做局部适配：评论区留白与点状分割线、默认收起的折叠条、隐藏页脚、取消单条长评论折叠、重排提交栏。

- **表情与面板**：D1 的 `SHOW_EMOTION=true`，恢复 Twikoo 默认 OwO 表情按钮；默认从 `https://owo.imaegoo.com/owo.json` 读取颜文字、Emoji、Bilibili 三组数据（2026-12-24 实测 85 项，Bilibili 21 张图可加载）。图片上传 `SHOW_IMAGE` 仍关闭。
- **评论区默认收起**（2026-12-25 恢复）：Twikoo 整体包在 `<details class="comments-box" id="comments-box">` 里，默认关闭，只露出一行 44px 的「评论」折叠条（`.comments-toggle`，右侧 + / − 两条 12px 细线，展开时竖线转平）；`aria-expanded` 随 `toggle` 事件同步；URL 带 `#comments` 或 `#comments-box` 时自动展开。展开后 `.comments-body` 顶部留 16px。
- **评论内容始终展开**：单条长评论 `.tk-content` 与回复串 `.tk-replies` 取消 `max-height` 和裁切，`.tk-expand-wrap` 的展开 / 收起入口隐藏，所有回复默认完整显示。`.tk-footer`（Powered by Twikoo）隐藏。
- **评论分隔**：`.tk-comments-title`（「N 条评论」与排序操作所在行）顶部加 1px `dotted --c-border` 点状细线，与评论区上方的 `.comments-wrap` 点状分割线同一款式；线下用 16px 内边距与列表标题拉开距离；颜色随深浅模式切换。
- **提交栏布局**：只适配 `.tk-submit > .tk-row.actions`。左侧是 34px 圆形幽灵按钮（表情、Markdown），右侧是 34px 高胶囊按钮「预览」「发送」：预览为强调色描边，发送为强调色实底、`--c-bg` 文字，禁用时回到次要文字、浅底与边框；悬停、焦点环和深浅模式沿用站点变量。工具组与按钮之间由 Markdown 按钮的 `margin-right: auto` 拉开（欢迎语已移回折叠条，不再占提交栏弹性空间）。回复时「取消」使用中性描边，与预览、发送成组。
- **窄屏**：≤600px 时提交栏允许换行（行距 10px）、间距统一 8px；回复表单带「取消 / 预览 / 发送」三按钮时用零高换行节点把按钮整体换到下一行并靠右。
- **懒加载**：`twikoo.js` 用 `IntersectionObserver` 观察折叠条本身（`#comments-box`，收起时也有 44px 高度），`rootMargin: 300px 0px`，距视口 300px 内即加载本地 Twikoo 脚本并初始化——**不要求评论区已点开**（没有点开也预加载），触发一次后断开观察；点开折叠时若尚未加载，`toggle` 事件也会触发初始化。不支持 `IntersectionObserver` 时直接加载，预渲染阶段等 `prerenderingchange` 后再观察。
- **欢迎语**：模板把欢迎与邮件兜底文案放在折叠条右侧（`.comments-head` 内的 `.comments-hint`，绝对定位到右上，与 44px 折叠条等高、右对齐、13px 次要文字色）；折叠和展开时都停在那一行，不跟着正文滚动。`≤600px` 一行放不下，直接隐藏；写信入口沿用页脚的 `.hello`（mailto + 复制邮箱）。

### 图片

- 首图 `fetchpriority="high"`，其余 `loading="lazy" decoding="async"`。
- 图床图片生成 400 / 720 / 1080 的 `srcset`，带 `sizes` 和真实宽高。
- 点击用原生 Popover 放大，不加淡入或共享元素过渡。
- 图片说明边框：浅色 `rgba(0,0,0,0.08)`，深色 `rgba(255,255,255,0.14)`（深色下白底图片需要可见的边界，避免发光感）。

### 代码 / 引用

- 代码块使用 Chroma 配色，支持横向滚动和复制按钮；`pre code` 保持 `white-space: pre` 不折行，
  窄屏横向滚动，而不是把 URL / 路径拦腰折断。内联代码里的无空格长路径由 `motion.js` 在 `/`、`.`、`-`、`_` 后插入 `<wbr>`，断行落在路径分段边界而不是词中间（2027-01-02 从只认 `/` 扩展）。
- 代码块横向滚动提示（2027-01-02）：真正滚动的容器是 `pre > code`（`pre code` 带 `overflow-x: auto`）。
  `motion.js` 在 `code.scrollWidth > clientWidth` 时给 `pre` 加 `.is-overflow-right`（还能往右滚）与 `.is-overflow-left`（向左滚过），
  `code.css` 对 `pre.is-overflow-* > code` 用 20px `mask-image` 渐隐对应边缘，滚到末尾取消；打印时关闭遮罩。
  测量在 `load` 与 `document.fonts.ready` 各跑一次——等宽字体加载会改变溢出状态；resize 150ms 防抖后重算。
  注意别把测量挂回 `pre` 本身：`pre.scrollWidth` 永远等于 `clientWidth`，溢出发生在内层 `code`。
- **手机代码与表格（2026-12-24）**：≤600px 时所有 `content pre`（含没有语言标记的普通代码块）用 15px / 1.65 行高、12px 上下与 16px 左右内边距，普通 `pre` 也有浅底、边框、圆角与横向滚动；正文表格用 16px / 1.6 行高、`.55em .5em` 单元格内边距，宽表仍在 `.table-wrap` 内横向滚动。
- 代码块、宽表格（`.table-wrap`）这两个真实会横向溢出的区域保留 6px 细滚动条（边框色），其余滚动条依旧全局隐藏。
- 普通引用为细灰竖线 + 次要文字色。
- `> [!NOTE]` / TIP / IMPORTANT / WARNING / CAUTION 输出带颜色的提示框。

### 交互

- 页面切换只做原生 `@view-transition`：整页 0.18s 淡入淡出，加标题联动（2026-12-25）——列表页 `.post-item-title` 与文章页 H1 带同一个 `view-transition-name: vt-title-<RelPermalink 的 md5 前 10 位>`，
  点进文章时标题从列表位置过渡到标题位置（`::view-transition-group(*)` 0.22s、`--ease-out`）；不支持的浏览器自动降级为整页淡入。`prefers-reduced-motion: reduce` 时全部关闭。首屏不做入场动画，没有滚动时间线、骨架闪烁或图片淡入。
- 链接预取用本地托管的 instant.page v5.2.0（`js/vendor/instant-page-5.2.0.min.js`，全站 `defer` + SRI），设置与 geedea 一致：桌面悬停 65ms 后预取（移出取消），触屏 `touchstart` 预加载；支持 Speculation Rules 的浏览器按单条链接注入 `{"prefetch":[{"source":"list","urls":[url]}]}`，其余回退 `<link rel="prefetch" as="document" fetchpriority="high">`。跳过外链、带查询串的站内链接、同页锚点和 `data-no-instant` 链接；RSS 图标、支持作者赞赏码、二维码链接都标了 `data-no-instant`。不整页预渲染。
- 预连接：正文引用图床时预连接 `img.hulatu.com`；带评论区的长文页（posts / weekly 且未关闭评论）在 head 里 `preconnect` Twikoo 后端 `twk.hulatu.com`（`crossorigin`，让 CORS fetch 复用连接）。
- 所有动效尊重 `prefers-reduced-motion`。
- 悬停效果全部收在 `@media (hover: hover)` 内：触摸端点过的列表标题、照片不再保持悬停态；
  与 `:focus-visible` / `.is-open` 合写的规则拆开，键盘与点按状态不受影响。
- 滚动条：照片墙横向滚动区隐藏滚动条（`scrollbar-width: none`）；目录、代码块、表格、热力图各自有作用域内规则，
  页面本身的滚动条保留——全局 `* { scrollbar-width: none }` 会让 Windows / Linux 桌面失去阅读位置指示。

## 无障碍

- skip link、`main` 可聚焦、当前导航 `aria-current`。
- 图标按钮都有 `aria-label`；装饰性图标 `aria-hidden`。
- 搜索面板使用 combobox/listbox + `role=status`。
- 分类、导航、页脚链接至少 24px 高；首页导航链接、页脚「写信」与版权链接、byline 里的分类链接、代码复制按钮同样撑到 24px；
- 移动端（`pointer: coarse`）常驻控件的触控热区扩到约 44px、不改视觉：顶栏链接 / 归档分类 / 文末胶囊用透明 `::after`，
  顶栏图标 38px（相邻间距 12px 的上限），宽屏返回顶部 44px，移动目录项与相关文章行 44px，搜索结果行内边距 10px；
  文末按钮、404 按钮、归档筛选项本体在触屏提到 40px 高（2027-01-02，桌面保持 34 / 32px 密度）；
  标题锚点 `#` 在触屏直接 `display: none`（`hover: none` 且 `pointer: coarse`）——没有 hover 它只能常显，
  每个小节标题后都挂一个像误留的字符；整页链接已有「分享」按钮，节链接属于桌面场景。
  正文对比度满足 WCAG AA（4.5:1），日期等元信息 `--c-meta-faded` 实测浅色 4.78:1 / 深色 5.71:1。
- 归档页的分类筛选是链接，选中态用 `aria-current="true"`（`aria-pressed` 只属于按钮角色）。
- 打印样式一律切浅色纸面变量，隐藏页头、页脚、目录、评论、文末操作区等交互元素；折叠提示块打印前自动展开，懒加载图先加载再打印，外链附 URL，文末印原文地址与许可声明（详见「打印」）。

## 不要做

- 不引入网络字体、前端框架、CDN 样式或主题分层。
- 不恢复手动深浅色开关或 `data-theme`。
- 不给链接加下划线，hover / focus 也不加；链接只靠强调色区分。
- 不为了视觉效果增加分割线、卡片堆叠或装饰动画。
- 不在正文或文档里手写篇数、文件数、体积。
