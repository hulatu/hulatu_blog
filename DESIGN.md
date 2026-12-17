# 设计规范

hulatu.com 的当前视觉与版式。唯一实现是 `assets/css/main.css`；本文件只记录现行规则，不记录历史版本。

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
- 评论组件 Twikoo 跟随系统深浅色；注入样式用 `currentColor`，固定色在 `main.css` 里覆盖为站点变量。
- 评论表单上方不再放「头像由邮箱决定」的说明行：这条规则收进邮箱输入框本身——
  占位符 `必填 · 头像`（placeholder 色 `--c-muted` 65%），完整说明挂在 `title`
  （「填 QQ 邮箱显示 QQ 头像，其他邮箱取 Gravatar 头像，不填则显示默认占位图」）。
  由 `assets/js/twikoo.js` 的 `applyMailHint()` 写入，MutationObserver 在 Vue 重绘输入框后重新写回。
  占位符只能这么短：桌面端三输入并排时单个内宽 87px（16px 字号），「必填 · 头像」约 78px，
  再长（如「必填 · 决定头像」110px）会被裁掉。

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
| 正文 | 18px / 行高 1.75 |
| 文章 H1 | `clamp(22px, 3vw, 25px)`；≤480px `clamp(22px, 5.6vw, 25px)` |
| 列表 / 独立页 H1 | 25px（`--text-h1`） |
| H2 / H3 | 22 / 20px，固定 px 写在 `content h2/h3`，不走变量；H4 及更深统一渲染为加粗段落 |
| 导航 | 16px，字距 0.02em，系统无衬线；移动端 ≤560px 降 14px，≤400px 降 13px |
| 站名标识（首页） | 13px，字距 0.32em，次要文字色 |
| 首页自述 | 26px；移动端 23px |
| byline | 14px（`--text-meta`），无图标，项目间距 16px |
| 页脚 | 12px |
| 列表标题 | 18px（`--text-body`）；日期 12px |
| 页面宽度 | 720px（含左右 24px padding），阅读列 672px |
| 间距阶梯 | 4 / 8 / 12 / 16 / 24 / 32 / 40 / 48px（`--space-1`–`--space-8`） |
| 分页断点 | 400 / 480 / 560 / 600 / 700 / 720 / 800 / 1200px；局部补丁：340（导航回退）、720（Twikoo 表单行内布局）、621（首页入场动画） |

字号统一使用 `--text-*` 角色 token；结构间距使用 `--space-*`，小于 12px 的光学微调可以保留原值。
语义字号：caption 12 / small 13 / meta 14 / ui 16 / body 18 / h1 25，另有两个展示型字号
hero 26（首页自述）、stat 26（数字墙）——它们不参与标题层级，所以可以比 h1 大。
正文 h2 22 / h3 20 用固定 px 写在 `content h2/h3` 里，不走变量（标题层级单独管控）。

圆角固定 4 档：`--radius-xs` 2px / `--radius-md` 6px / `--radius-pill` 999px / `--radius-round` 50%。阴影分 `--shadow-sm / md / lg` 三层，深色模式只覆盖这三层；焦点环用 `--ring-soft / strong / border / accent`，不混进阴影。动效时长 `--t-fast` .15s / `--t-base` .2s / `--t-slow` .25s，入场和图片淡入的 0.3s 以上时长单独保留。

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
   透明用带 alpha 的 `color` 而不是 `opacity`——入场动画 `home-rise` 结束时 `fill-mode: both` 会把 `opacity` 钉在 1。
   ≤600px 隐藏站名标识（纯装饰，`aria-hidden`），菜单 6 项与两个图标收紧间距后压回同一行（≤380px 链接降 13px、间距 8px）。

桌面垂直居中（光学居中：上下 `5vh / 11vh`，视觉重心略高于几何中心），最小高度 `100svh`；移动端取消整屏高度，`12vh / 8vh`。自述 26px / 行高 1.6。

### 列表补充

- 列表标题单行显示，超出宽度用省略号截断，不换行；周刊行带「#33 发条周刊 |」前缀，宽度不够时同样截断。描述行高 1.62。
- 精选、工具、邻居页的说明前有强调色图标（星 / 扳手 / 链接），版式与周刊标语一致（`.page-slogan`）。
- 工具页每项：图标、名称（有在线版链在线版，否则链仓库）、类型、右侧 GitHub、描述；项间靠间距分隔，不用分割线和箭头。
  项间距 24px（`.tool` 上下各 24px，首项无上边距），与 `.post-item` 的 12px 上下留白等效；类型与 GitHub 用 14px（`--text-meta`）。
  图标 20px，`margin-top: 0.56rem` 与名称行盒（26px）垂直居中——名称 18px/1.45，视觉重心在 13px 处。

### 页头

- 内页才显示；首页没有页头。
- 左侧「主页 + 6 个菜单项」：关于 / 归档 / 精选 / 周刊 / 工具 / 邻居。
- 右侧「搜索」和「订阅」都是 `26×26` 图标方块、图标 14px，与首页 hero 的按钮组完全一致：
  搜索是**描边款**（`.subscribe-icon.subscribe-icon--quiet` + `page-mark` 的 `search` 变体，`id="hlOpenCmdBtn"`，
  `aria-label` / `title` 写明「站内搜索（/）」），订阅是**实心款**（RSS 图标，指向 `/index.xml`）。
  不用文字：文字版比 24px 的导航链接高出一截，一行里显得突兀；换成图标后与链接同一节奏，还省下宽度。
  26px 是「略高于 16px 导航文字、低于 24px 链接行高」之间的折中——30px 仍偏重，24px 又压不住图标。
  `/` 与 `⌘K` 快捷键仍然可用，提示放在 `title` 与命令面板底部，不再在顶栏画键帽。
- 当前页和悬停只用强调色，不使用下划线。
- 窄屏保持**单行**：7 个菜单项 + 两个 26px 图标按钮必须在一行内装下（390px 下链接约 237px + 按钮组 60px，容器 350px）。
  ≤560px 导航 14px、链接间距 8px；≤400px 再收到 13px、间距 6px；≤340px（320 窄屏）链接 12px、间距 4px、组间距 8px，
  图标方块固定 `26px`（不随字号缩，触控目标不能再小）。320px 实测仍为一行；确实放不下时退回两行，按钮组靠左（`margin-left: 0`）。

### 列表

- 归档（`/archive/`）、周刊、分类词条、精选共用 `.post-list`。
- 每项：标题左、日期右、上下 `12px` padding；列表不显示描述。
- **移动端 ≤480px 改为单列纯标题**：日期视觉隐藏（保留给读屏，不是 `display:none`），
  标题用满 350px 全宽，单行显示、超宽省略，不换行。
- 周刊品牌在 **≤700px** 隐藏「发条周刊」与 `|`，只留 `#33`；网页端保留「#33 发条周刊 |」。
  `.wk-no` 的 `min-width: 2.3em` 撑出悬挂缩进，标题仍然对齐。
- 相关文章标题与文章列表同一规则：单行、超宽省略，不换行；移动端日期保留，不隐藏。
- 列表不加分隔线，靠 12px 间距区分；标题、说明、列表的竖向节奏和工具页一致。
- 归档（`/archive/`）单列按日期倒序；顶部筛分类，无 JS 时链接到该分类页。周刊、分类词条、精选按日期倒序。
- 精选页只输出 `featured: true` 的文章，按日期倒序，只显示标题 + 日期；周刊在这里去掉「#N 发条周刊 |」前缀，只留标题（`weekly-hook.html`），避免短列表里全是同一个前缀。

### 文章 / 周刊

- 标题、byline（品牌 / 分类 / 日期 / 阅读数）、摘要、目录、正文。
- 标题：**25px**（`clamp(22px, 3vw, 25px)`），只设字号，不设行高 / balance / 防孤字。
  实测 147 篇标题的等效宽最大 23.4，25px 下一行约 26.9 字——**全部单行**，防换行的三项设计已清理（空转）。
  层级整体收敛：页面 h1（`--text-h1`）34→30→**25**、正文 h2 26→24→**22**、h3 21→20。
  分档锁单行的设计做过一版已撤（分档让不同文章标题字号不同，节奏不一致，用户不要）。
- 正文 h2：22px / 600，**左侧 4px 强调色圆角竖条**（`::before`，随字号 em 缩放，文字左移 14px）；
  h3 20px / 600，**左侧 2px、45% 透明的竖条**（文字左移 12px）——同一语言、低一级的音量，靠「竖条粗细深浅 + 字号」双重区分。
  强调色仅有的装饰性用色：h2 竖条、页面说明图标、文末分类圆点。
- 周刊单页的 H1 **不带**「#N 发条周刊 |」前缀：`single.html` 按第一个 `|` 拆开，前缀放进 byline
  （`.byline-brand`，链到 `/weekly/`，与分类同款「次要色 → 悬停强调色」）。H1 只留真正的标题——
  一条 24 字的周刊标题从 2 行变 1 行（移动端 4 行变 2 行）。`<title>` / og:title 仍是完整原标题，SEO 不受影响。
- byline：14px（`--text-meta`）、`margin: 12px 0 32px`（原 16px / 40px）。分类 / 品牌、日期、阅读数依次排列，只靠 16px 间距分隔；不再显示更新时间。阅读数只显示数字，读屏仍读作「阅读 N 次」。
- 阅读数走 GoatCounter，加载前隐藏；没有记录或接口失败时保持隐藏。
- 文末四个区块共用上边界 `--space-8`（48px）：`content + .post-actions / .post-related / .post-nav / .comments-wrap`。
  原来是 40 / 40 / 40 / 48 各不相同，间隔落在 20–92px 之间；现在正文到「支持作者」48px、按钮到相关文章 24px、其余统一 48px。
- 文末：「支持作者」**描边胶囊**（`.post-action-btn`，34px 高、1px 32% 强调色描边、heart 描边图标 + 文字，
  悬停填 `--c-accent-soft`；不再用 emoji——与描边图标语言不一致）、相关文章、上一篇/下一篇、评论。
  普通文章末尾不放订阅入口；周刊单页在「支持作者」同一行并排放「邮件订阅」按钮（同款描边胶囊 + mail 图标），
  点击在下方展开邮箱表单面板（见「周刊」）。
- 分类强制同一行、垂直居中；超出宽度横向滚动。
- 目录：宽于 1200px 为右侧固定 200px 侧栏；≤1200px 为正文顶部（摘要 / 本期内容之后、正文之前）的 `<details class="toc-mobile">`，
  收起态是 44px 高的「目录」条，展开后 H2 16px / H3 14px、每项 44px 高，展开区 `max-height: 60vh` 内部滚动；
  点选锚点后自动收起（`toc.js`）。两侧共用同一份带拼音锚点的链接，
  由 `toc.js` 同步当前小节高亮。侧栏按层级缩进：H2 为空心圆点，H3 为缩进一级、改用小实心点，当前项用强调色。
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
- 单篇文末的「邮件订阅」与「支持作者」同一行（`.post-actions`，居中、间距 12px、可换行），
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
- 分类筛选（左）和「共 N 篇 + 随机按钮」（右）同一行，**与周刊页标语行同一套排版**：
  衬线（`--font-primary`）、`--text-body` 18px、行高 1.75、字距 0；≤480px 一起降到 16px。
  分类保留「次要色 → 强调色」的交互色（它是筛选器，不跟着标语变深）。
- 「随机阅读一篇」是**描边 shuffle 图标按钮**（复用 `.subscribe-icon .subscribe-icon--quiet`，26px、图标 14px；
  id `archive-random` 供 palette.js 接管点击，不能改）。shuffle 是 `page-mark.html` 的变体：24 视框、描边 2.8
  （24 视框折算后与 RSS 的 2.2/16 视框同视觉粗细）、lucide 结构（两条交叉路径 + 两个折线箭头）。
  自绘 16 视框版在 14px 下两条曲线会粘成一团，只有 lucide 结构撑得住这个小尺寸——别换回手绘版。
  aria-label / title 兜底含义。句子里没有逗号和句号——按钮是控件，不属于句子。
  实测按钮 26×26px，与 31.5px 文字行盒中心差 1.8px。
  实测 18px 衬线下分类 427.9px + 篇数组 218.5px = 646px，容器 672px，仍是一行（分类间距从 14px 收到 10px 才够）。
- **手机端减法（≤600px）**：9 个分类在 390px 已占满 350px，`.archive-head .list-count`（「共 N 篇」+ 随机按钮）隐藏，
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
- 正文为长自述，含打赏入口、写作统计热力图和联系方式。

### 页脚

RSS / 关于 / 写信 / 隐私 / 地图 / 开往 + 版权行。首页不显示页脚。「写信」使用 `.hello` 邮箱浮层：悬停或点按显示邮箱与复制按钮，无 JS 时仍是 `mailto:`。「开往」指向开往官方跳转页 `https://www.travellings.cn/go.html`，新窗口打开。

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
- 索引字段：标题、分类、摘要、日期、栏目。
- 排序：标题(5) > 摘要(4) > 分类(3.5)。
- 命中分类/摘要时右侧胶囊显示原因，否则显示日期。
- `palette.js` 不在首屏加载：首次按 `/`、`⌘K`、悬停或点按搜索按钮时才注入；之后空闲预取索引，
  索引 URL 带构建版本 `?v=`（取全部文章 / 周刊里最新的 `lastmod` 的 Unix 时间，写在 `meta[name=index-version]`）。
  首页与内页都输出命令面板和这份 meta，首页的搜索图标按钮与内页共用 `#hlOpenCmdBtn`。
- 输入框 16px，结果最多 10 条，支持方向键、Enter、Esc。
- 结果项：标题 `flex: 1 1 auto` 可换行，右侧元信息（日期 / 命中原因）`flex: 0 0 auto` 不收缩——窄屏下日期保持完整，不再被截成 `2026-1…`。
- 触屏（`hover: none` + `pointer: coarse`）隐藏输入框左侧的 `/` 提示与 `ESC` 键帽，只留关闭按钮。

### 评论

Twikoo 的样式全部在 `main.css` 里按 `.comments-body .twikoo .tk-*` 覆盖；组件自己的 CSS 是运行时注入的，所以覆盖靠选择器权重（4 个类），不靠加载顺序。

- **分条**：一级评论之间 24px 留白 + 1px `--c-border` 细线，`≤600px` 收到 16px。Twikoo 默认给每条 `.tk-comment` 加 16px 上边距，和条目内行距太接近，已用 `margin-top: 0` 收掉，间距统一由 `+ .tk-comment` 规则控制。
- **头像**：一级 36px、嵌套 28px、`≤600px` 32/24、`≤400px` 22px。描边用 `outline` + 负 `outline-offset`（不占盒模型），浅色 `rgba(0,0,0,.08)`、深色 `rgba(255,255,255,.14)`，与图片说明边框同一套值。
- **字号层级**：正文 16px/1.75（低于正文 18px 一档）、昵称 15px、时间与操作 13px、嵌套正文 15px/1.7、嵌套昵称 14px。段落间距 0.6em，首末段去边距。
- **嵌套**：`.tk-replies` 左侧 1px 竖线 + 24px 缩进（`≤600px` 16px、`≤400px` 8px），嵌套内部不再画横线。Twikoo 默认只把回复缩到父评论正文左缘、不加线，看起来和一级评论同级。回复的回复缩进不再累加（12px），避免深层被挤窄——320px 下 16px 缩进会把嵌套正文压到 191px，收到 8px 后回到 206px。
- **操作**：`.tk-action` 用 8px `gap`（不是 `.tk-actions`，那是排序图标区），图标默认跟随 `--c-muted`，只有点赞后变强调色；按钮 `padding: 4px 2px` 撑触控热区。
- **站长标签**：Twikoo 默认绿色实心，改成 `--c-accent-soft` 浅底 + 强调色文字、12px、2px 圆角。
- **表单**：输入框与 textarea 16px（防 iOS 聚焦放大）、6px 圆角；textarea 最小高 96px、内边距 10/12；聚焦加 `--ring-soft`。发送按钮 34px 高、`--radius-pill` 胶囊、14px/600，与文末「支持作者」同一语言。
- **表单断点**：行内布局（头像 + 三输入 + 发送一行、textarea 换行）从 **720px** 起（`@media (min-width: 720px)`），
  并清掉 Twikoo ≤767px 规则给后两个输入框加的 `margin-top: .5rem`（否则邮箱/网址比昵称低 4px）。
  Twikoo 自己在 768px 以下就竖排，但 720–767px 宽度放得下；再窄（601–719px）单个输入框内宽不足 84px，
  「必填 · 头像」占位符会被裁掉，所以 ≤719px 直接沿用 Twikoo 的竖排。

### 图片

- 首图 `fetchpriority="high"`，其余 `loading="lazy" decoding="async"`。
- 图床图片生成 400 / 720 / 1080 的 `srcset`，带 `sizes` 和真实宽高。
- 主色占位，解码后淡入；点击用原生 Popover 放大。
- 图片说明边框：浅色 `rgba(0,0,0,0.08)`，深色 `rgba(255,255,255,0.14)`（深色下白底图片需要可见的边界，避免发光感）。

### 代码 / 引用

- 代码块使用 Chroma 配色，支持横向滚动和复制按钮；`pre code` 保持 `white-space: pre` 不折行，
  窄屏横向滚动，而不是把 URL / 路径拦腰折断。内联代码里的无空格长路径由 `motion.js` 在 `/` 后插入 `<wbr>`，断行落在路径边界。
- 代码块、宽表格（`.table-wrap`）这两个真实会横向溢出的区域保留 6px 细滚动条（边框色），其余滚动条依旧全局隐藏。
- 普通引用为细灰竖线 + 次要文字色。
- `> [!NOTE]` / TIP / IMPORTANT / WARNING / CAUTION 输出带颜色的提示框。

### 交互

- 跨页：旧页 110ms 淡出，新页 190ms 上浮淡入，总 300ms，`cubic-bezier(.22,.65,.28,1)`。
- 页头有 `view-transition-name: site-header`，切换时保持稳定。
- 列表 → 文章有标题共享元素过渡。
- 支持 View Transitions 的浏览器走 CSS 转场；不支持的走 300ms JS 入场。
- 文章 / 周刊链接用 Speculation Rules 预取（prefetch，不 prerender），悬停或按下时触发；不整页预渲染，避免提前执行脚本。
- 首页首次访问有站名、自述、链接、按钮依次入场；仅桌面端（悬停 + 指针设备）、外部来源访客播放，刷新 / 站内跳转 / 移动端不播。
- 所有动效尊重 `prefers-reduced-motion`。
- 悬停效果全部收在 `@media (hover: hover)` 内：触摸端点过的列表标题、照片不再保持悬停态；
  与 `:focus-visible` / `.is-open` 合写的规则拆开，键盘与点按状态不受影响。
- 返回顶部：支持 `animation-timeline: scroll()` 且未开启减少动效时由 CSS 滚动时间线控制显隐（400–600px 渐显）；
  其余情况（含减少动效）默认隐藏，由 `motion.js` 在滚动超过 480px 后加 `.is-visible`，不会在页首常驻一个浮动按钮。
- 滚动条：只隐藏装饰性横向滚动区（跑步图表；目录、照片墙、代码块、表格各有作用域内规则），
  页面本身的滚动条保留——全局 `* { scrollbar-width: none }` 会让 Windows / Linux 桌面失去阅读位置指示。

## 无障碍

- skip link、`main` 可聚焦、当前导航 `aria-current`。
- 图标按钮都有 `aria-label`；装饰性图标 `aria-hidden`。
- 搜索面板使用 combobox/listbox + `role=status`。
- 分类、导航、页脚链接至少 24px 高；首页导航链接、页脚「写信」与版权链接、byline 里的分类链接、代码复制按钮同样撑到 24px；
- 移动端（`pointer: coarse`）常驻控件的触控热区扩到约 44px、不改视觉：顶栏链接 / 归档分类 / 文末胶囊用透明 `::after`，
  顶栏图标 38px（相邻间距 12px 的上限），返回顶部 44px，移动目录项与相关文章行 44px，搜索结果行内边距 10px；
  正文对比度满足 WCAG AA（4.5:1），日期等元信息 `--c-meta-faded` 实测浅色 4.78:1 / 深色 5.71:1。
- 归档页的分类筛选是链接，选中态用 `aria-current="true"`（`aria-pressed` 只属于按钮角色）。
- 打印样式隐藏页头、页脚、目录、评论、返回顶部等交互元素。

## 不要做

- 不引入网络字体、前端框架、CDN 样式或主题分层。
- 不恢复手动深浅色开关或 `data-theme`。
- 不给链接加下划线，hover / focus 也不加；链接只靠强调色区分。
- 不为了视觉效果增加分割线、卡片堆叠或装饰动画。
- 不在正文或文档里手写篇数、文件数、体积。
