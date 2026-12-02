# 胡拉图说 · 加载性能审计

- 审计对象：https://hulatu.com（Hugo 0.170.0 + Cloudflare Pages）
- 审计时间：2026-12-02
- 审计范围：首页、标签页（/tags/*）、归档页、周刊页、样式说明页（/style/），以及它们之间的切换行为
- 测量环境：本机（中国大陆网络）→ Cloudflare 边缘（观测到的 POP：HKG / LAX / PDX），无头 Chromium 158，CDP 采集 Performance 时间线；同时用本地干净生产构建（`hugo --minify`，15MB，420 页）做前端侧对照

---

## 一、结论摘要

**主瓶颈不在页面本身，而在"每次导航都要付一次跨洋往返"。**

页面本身极轻：首页自有资源 5 个、117KB（未压缩；线上含 Cloudflare 注入共 10 个）、170 个 DOM 节点、CLS = 0、零长任务。首屏时间几乎完全由两个串行环节决定：

```
TTFB（HTML 回源）  +  CSS 下载与解析（render-blocking）
   339–670 ms            756–1018 ms
```

三项改动即可把首访 FCP 从 **1.79 s 压到 0.6–0.8 s**，回访从 **452 ms 压到 200 ms 级**：

1. 让 HTML 真正进边缘缓存（现在 5 次采样全部 `cf-cache-status: DYNAMIC`，`s-maxage=300` 没有生效）
2. 关键 CSS 内联，把 77KB 样式表从关键路径上摘掉
3. 修正 `/js/*` 的缓存头（现在每次导航都条件请求一次 20.5KB 的 JS）

---

## 二、测量口径

| 项 | 说明 |
|---|---|
| 冷启动 | `Network.setCacheDisabled(true)`，模拟首次访问（含 TLS + 无缓存） |
| 热启动 | 正常缓存，模拟回访（HTML 会条件请求，静态资源走缓存） |
| 指标 | TTFB、FCP、LCP、load、请求数、解码字节、`renderBlockingStatus`、CLS、长任务 |
| 页面隔离 | 每个页面独立标签页，避免前一次导航污染时间线 |
| 数据来源 | 线上真实网络为主；本地生产构建用于隔离前端因素（本地各页 FCP 50–100 ms，说明前端本身不慢） |

> 说明：仓库 `public/` 目录当前是带 livereload 的本地预览产物（`baseURL=localhost:1313`），不能作为线上基准，因此另建了干净构建 `/tmp/blogbuild` 做对照。

---

## 三、逐页数据

### 3.1 线上真实网络

| 页面 | TTFB | FCP | LCP | load | 请求数 | 传输（解码） | DOM 节点 | CLS |
|---|---|---|---|---|---|---|---|---|
| 首页 `/` 冷 | 670 ms | **1788 ms** | 1788 ms | 2163 ms | 10 | 140 KB | 170 | 0 |
| 首页 `/` 热 | 339 ms | **452 ms** | 452 ms | 1306 ms | 9 | 124 KB | 170 | 0 |
| 标签页 `/tags/ai/` 冷 | 348 ms | **1604 ms** | 1604 ms | 2614 ms | 9 | 123 KB | 208 | 0 |
| 标签页 `/tags/hugo/` 冷 | 746 ms | 1752 ms | 1752 ms | 2504 ms | 9 | 121 KB | 134 | 0 |
| 归档 `/archive/` 冷 | 372 ms | 1788 ms | 1788 ms | 2225 ms | 7 | 153 KB | **1061** | 0 |
| 周刊 `/weekly/` 冷 | 360 ms | 1420 ms | 1420 ms | 2253 ms | 9 | 132 KB | 452 | 0 |
| 文章页 冷 | 292–313 ms | 572–924 ms | — | 864–1797 ms | 9 | 137 KB | 279 | 0 |

同一批页面的 TTFB 在 348–973 ms 之间跳动，多次采样的 `cf-ray` 落在 **HKG / LAX / PDX** 三个不同 POP——这是"体感时快时慢"的直接来源。

### 3.2 首页关键路径（冷启动，毫秒）

```
0        670        681                                    1699   1788
|--TTFB--|--HTML---|------------CSS 77KB (blocking)---------|--FCP--|
                    |--JS 20.5KB (non-blocking)------------------→ 2159
```

- CSS：`renderBlockingStatus = blocking`，耗时 1018 ms，**FCP 落在 CSS 结束点 + 89 ms**，是唯一的关键路径资源。
- JS：`defer` 被浏览器降为 Low 优先级，起点与 CSS 相同、结束在 2159 ms → 搜索/动效等功能在冷启动下约 **2.2 s** 才可用。
- 热启动下 JS 仍然 382 → 1299 ms（917 ms），原因是缓存头为 `max-age=0`，每次都要回源验证。

### 3.3 资源构成

| 资源 | 解码 | 压缩传输 | 是否关键路径 |
|---|---|---|---|
| `css/main.min.<hash>.css` | 77.0 KB | 16.9 KB (br) | **是（render-blocking）** |
| `js/site.min.<hash>.js` | 20.5 KB | 7.3 KB (br) | 否（defer，但延迟可交互） |
| HTML（首页 / 归档） | 13.9 KB / 45.2 KB | ~5.6 KB / ~12 KB | 是 |
| `favicon.ico` | 14.7 KB | 2.5 KB | 否 |
| `icon-192.png` | 2.6 KB | 2.6 KB | 否 |
| `stats/count.js`（GoatCounter） | 9.0 KB | 3.4 KB | 否（idle 后加载） |
| `cdn-cgi/.../email-decode.min.js` | 1.2 KB | 0.6 KB | 否（但 parser-blocking） |
| `cdn-cgi/speculation`（CF Speed Brain） | 0.1 KB | 0.1 KB | 否 |
| `static.cloudflareinsights.com/beacon.min.js` | — | — | 否 |
| `js/vendor/mermaid.min.js`（仅 /style/） | **3.41 MB** | **979 KB (gzip)** | 否（defer，但吃满带宽） |

---

## 四、瓶颈分析

### 4.1 网络层：HTML 从未进入边缘缓存（首要瓶颈）

实测（10 秒内连续 5 次请求 `/`、`/tags/ai/`）：

```
cache-control: public, max-age=0, s-maxage=300, must-revalidate
cf-cache-status: DYNAMIC     ← 5/5 次
```

`_headers` 里给 HTML 设的 `s-maxage=300` **没有产生边缘缓存**。Cloudflare Pages 的静态资源由 Workers 资产层直接响应，响应被标记为 DYNAMIC，`s-maxage` 不参与缓存判定。结果是：**每一次页面导航都是一次完整的"浏览器 → 边缘 → 源站"往返**，TTFB 300–1000 ms 全花在路上，与页面复杂度无关。

对比证据：同一站点的 `/css/*` 是 `cf-cache-status: HIT`（TTFB 数十毫秒），说明"能缓存"和"没缓存"的差距就是这一整段。

### 4.2 关键路径：单文件 77KB CSS 阻塞首屏

- 77KB 未压缩 / 16.9KB br，单一 bundle（`theme.css` 9.7KB + `custom.css` 90.9KB + `upgrade.css` 5.3KB 合并）。
- 它把"HTML 到达"和"首次绘制"之间强行插入一次完整往返：冷启动 756–1018 ms。
- 首页只需要其中一部分（排版、导航、列表、footer）；工具页、地图页、周刊专属样式也被首页一起下载。
- 已经做得好的部分：无 `@font-face`（用系统字体）、无 `@import`、无 base64 内嵌图、`minify` 已开、fingerprint 已开。

### 4.3 缓存策略：`/js/*` 规则未生效

| 路径 | 配置期望 | 实测 | 结论 |
|---|---|---|---|
| `/css/*` | `max-age=31536000, immutable` | immutable + HIT | ✅ 生效 |
| `/images/*` | `max-age=2592000` | 生效 + HIT | ✅ 生效 |
| `/robots.txt` | `max-age=86400` | 生效 | ✅ 生效 |
| `/js/*` | `max-age=31536000, immutable` | `max-age=0, s-maxage=300` | ❌ **未生效** |
| `/favicon.ico`、`/icon-192.png` | `max-age=604800` | `max-age=0, s-maxage=300` | ❌ 未生效 |
| `/manifest.webmanifest` | `max-age=604800` | 生效 | ✅ 生效 |

同一条 `_headers` 规则块里的 `/css/*` 生效、`/js/*` 不生效，且同一 favicon 块里 manifest 生效、ico/png 不生效——说明不是写法错误，而是这些路径的响应被别的机制接管了（Pages 资产层默认策略 / 后台 Cache Rule 覆盖）。**后果**：回访时 20.5KB JS 每次都要一次 304 往返，实测让可交互时间多出约 900 ms。

### 4.4 请求开销：10 个请求里有 4 个与首屏无关

| 请求 | 性质 | 判断 |
|---|---|---|
| `email-decode.min.js` | Cloudflare 邮箱混淆，`data-cfasync="false"` → **parser-blocking**，位于 `</body>` 前 | 站点邮箱本来就以明文 + 复制按钮呈现，混淆无收益，却让 DCL/load 多等一次往返（冷启动 322–652 ms） |
| `static.cloudflareinsights.com/beacon.min.js` | Cloudflare Web Analytics | 与 GoatCounter 功能重叠，可关 |
| `cdn-cgi/speculation` | Cloudflare Speed Brain 注入的 prefetch 规则 | 与站点自带 prerender 规则并存，存在重复预取可能 |
| `stats/count.js` + beacon | GoatCounter | 已延迟到 idle，合理，保留 |
| `favicon.ico` + `icon-192.png` | 5 个 `<link rel=icon>` 声明导致浏览器抓 2 个位图 | 只保留 svg + apple-touch-icon 即可省 17KB / 2 请求 |

### 4.5 渲染层：没有明显问题

- CLS 全站 0；无长任务；DOM 规模合理（首页 170、标签页 208、周刊 452）。
- 图片策略已经很好：`srcset` + 尺寸占位 + 首图 `fetchpriority=high` + 其余 `loading=lazy` + Cloudflare Image Resizing。
- 唯一偏大的是 `/archive/`：单页 45.2KB HTML、1061 节点，且随文章数线性增长（当前 159 篇）。它会持续变差，是唯一有"技术债"性质的渲染项。
- 样式里 88 处 `transition`、26 处 `animation`、3 处 `backdrop-filter`：静态首屏无影响，滚动时的合成开销需要在低端机上单独验证。

### 4.6 切换体验（首页 ↔ 标签页 ↔ 文章）

1. **架构是整页导航（MPA）**，没有客户端路由，每次切换都是完整文档加载，因此 §4.1 的 TTFB 会重复支付。
2. **站点已配置 prerender**（`speculationrules`，`eagerness: moderate`）。通过 CDP `Preload` 域确认规则**已被正确解析**（`ruleSetUpdated` 事件收到了完整规则文本），但测试用的无头配置把预加载整体关闭了（`disabledByPreference: true`，写 Preferences 也无效），因此**无法在本环境实测激活效果**，需要真机确认。若生效，鼠标悬停 200 ms 后的切换应接近瞬时。
3. **Cloudflare Speed Brain 另外注入了一份 prefetch 规则**（`/cdn-cgi/speculation`，`eagerness: conservative`，即 pointerdown 时预取 HTML）。它与站点的 prerender 规则并存：prefetch 只能省掉 TTFB，页面仍需完整解析与渲染；两者同时触发时可能重复请求同一 URL。
4. **返回操作命中了 bfcache**：实测 `/tags/ai/` → 文章 → 后退，页面 JS 堆上的标记仍然存活，说明是从 bfcache 恢复，返回是瞬时的。这点是当前体验里最好的一环，不要用 `Cache-Control: no-store` 破坏它。
5. **跨文档视图过渡固定 200 ms**（`@view-transition { navigation: auto }` + `animation-duration: 0.2s`）。它让切换"更顺"，但也给每次导航加了一段固定等待，在 TTFB 本来就 300–700 ms 的情况下会放大"慢"的感受。
6. **标签页之间没有互链**：`/tags/` 被 301 到 `/archive/`（`disableKinds = ["taxonomy"]`），240 个标签页只能从文章正文点进去。要"从一个标签切到另一个标签"，实际路径是"文章 → 标签页 → 后退 → 文章 → 另一个标签"，等于 2–3 次整页加载。这是结构问题，不是资源问题。

### 4.7 极端页面：`/style/`

该页通过 `partials/mermaid.html` 无条件引入 `mermaid.min.js`：**3.41 MB（gzip 979 KB）**。它 `defer` 加载，不阻塞 FCP，但会长时间占用带宽并拖后可交互时间；在移动网络下这一页的体感会明显差于全站其他页面（全站仅 1 篇文档使用 mermaid）。

---

## 五、优化建议（按优先级）

### P0 — 预期收益最大，建议优先做

#### P0-1 让 HTML 真正进边缘缓存

- **现状**：`cf-cache-status: DYNAMIC`，每次导航付一次回源往返（300–1000 ms）。
- **做法**：在 Cloudflare 后台加 Cache Rule（`hulatu.com/*`，Cache Eligibility = Eligible，Edge TTL = 5 分钟），并在部署后按路径 purge。注意 HTML 的 `Vary` 只应保留 `Accept-Encoding`，不要带 `Accept`。
- **若 Cache Rule 对 Pages 资产不生效**（需先验证），退路是把 HTML 也当作可缓存静态产物处理：构建后写入带内容哈希的路径 + 一个短的入口跳转，或迁到普通静态托管（R2 + 自定义域）再套缓存规则。
- **预期效果**：TTFB 670 → 50–150 ms；冷启 FCP 1788 → ~1000 ms；回访 FCP 452 → ~250 ms；切换的"等待感"基本消失。
- **代价**：发新文章后最多 5 分钟部分访客看到旧列表页——与 `_headers` 注释里已经接受的策略一致，不引入新风险。

#### P0-2 关键 CSS 内联，把 77KB 从关键路径摘掉

- **现状**：单一 77KB 样式表 render-blocking，冷启动 756–1018 ms，FCP 就落在它结束的位置。
- **做法**：把首屏必需部分（约 4–6KB：变量、reset、header/nav、main 排版、列表、footer、暗色变量）抽成 `critical.css` 内联进 `<head>`；其余改为 `<link rel="stylesheet" media="print" onload="this.media='all'">` 或 `rel=preload as=style` + `onload` 切换。首页/列表页/文章页可以共用同一份 critical（结构差异不大）。
- **预期效果**：首访 FCP 省掉一次完整 CSS 往返（本地 4G 模拟实测内联 vs 外链 = **100 ms**；线上该请求耗时 756–1018 ms，保守估计省 **400–700 ms**）。回访无收益（CSS 已缓存），但少一个请求。
- **代价**：HTML 增大 4–6KB；critical 与主样式存在双份维护，建议用构建脚本从主 CSS 中切分，而不是手写两份。

#### P0-3 修正 `/js/*` 的缓存头

- **现状**：`max-age=0, s-maxage=300`，每次导航条件请求；回访时 JS 仍要 917 ms 才就绪，搜索/动效全部延后。
- **做法**：先按 §4.3 的表逐条 `curl -I` 复核；若 `_headers` 规则确实不命中，改用后台 Cache Rule 对该路径设 Browser TTL = 1 年 + Edge TTL = 1 年（文件名已带指纹，可安全 immutable），或把 JS 输出到已验证生效的 `/css/` 同级路径（如 `/assets/js/`）再测。
- **预期效果**：回访时 JS 从内存缓存直接命中，可交互时间省 **300–600 ms**；冷启动不变。
- **代价**：无（fingerprint 已保证缓存安全）。

### P1 — 收益明确，改动小

#### P1-1 关掉 Cloudflare 邮箱混淆

- **做法**：Dashboard → Scrape Shield → Email Address Obfuscation 关闭。
- **预期效果**：去掉 1 个 parser-blocking 请求（冷启动 322–652 ms），DCL/load 提前；同时避免复制邮箱时拿到 `[email protected]` 的问题。
- **风险**：邮箱对爬虫可见——但页面上本来就是明文 + 复制按钮，混淆在事实上没有保护作用。

#### P1-2 精简图标声明

- **现状**：`favicon.html` 声明 5 个 icon，浏览器实际抓 `favicon.ico`（14.7KB）+ `icon-192.png`（2.6KB）。
- **做法**：只保留 `favicon.svg` + `apple-touch-icon.png`；`icon-192/512` 交给 `manifest.webmanifest` 的 `icons` 字段（安装时才取）。
- **预期效果**：少 2 个请求、少 ~17KB；对 FCP 无影响，但 load 提前 200–400 ms。

#### P1-3 mermaid 改为按需加载

- **做法**：`mermaid.html` 不再直接输出 `<script src>`，改为 `IntersectionObserver` 观察到 `pre.mermaid` 进入视口再注入；或在构建期用 headless 渲染成静态 SVG（该页只有 1 张图，收益更高）。
- **预期效果**：`/style/` 传输减少 **3.41 MB / 979 KB(gzip)**，可交互时间从数秒降到与其他页持平。

#### P1-4 去掉重复的分析与预取请求

- **做法**：确认 GoatCounter 已覆盖统计后，关闭 Cloudflare Web Analytics；评估 Speed Brain 与站点 prerender 是否重复，二者保留其一（建议保留站点自己的 prerender，语义更可控）。
- **预期效果**：少 2 个请求、少一次跨域 DNS/TLS；减少重复预取造成的带宽浪费。

### P2 — 结构与体验打磨

#### P2-1 补一个标签索引页，缩短"标签间切换"的跳数

- **现状**：`/tags/` 301 → `/archive/`，240 个标签页之间没有互链，切换一个标签平均要 2–3 次整页加载。
- **做法**：恢复 taxonomy 列表页（或单独做一个 `/tags/` 页面，按文章数排序、给 top 30 标签），并让标签页底部出现"相关标签"。
- **预期效果**：切换跳数 3 → 1；配合 prerender，实际感知接近瞬时。

#### P2-2 归档页做折叠或分页

- **现状**：45.2KB HTML / 1061 节点，随文章线性增长（159 篇）。
- **做法**：按年 `<details>` 折叠 + 列表项加 `content-visibility: auto` + `contain-intrinsic-size`；或每 100 篇分页。
- **预期效果**：HTML 稳定在 20KB 内，首屏渲染节点降到 300 级；文章数翻倍时不退化。

#### P2-3 视图过渡时长从 200ms 降到 120–150ms

- **做法**：`::view-transition-old/new(root) { animation-duration: 0.12s }`，保留标题 morph 即可。
- **预期效果**：每次导航感知延迟 -50~80 ms，切换更"脆"。

#### P2-4 按页拆分样式

- **现状**：首页要下载工具页、地图页、周刊专属的全部样式。
- **做法**：把 `.hl-tools-*`、`.map-*`、`.weekly-*` 等页面级样式拆成独立小文件，用 Hugo 的 `resources` 在对应模板里条件引入。
- **预期效果**：首页阻塞 CSS 从 77KB 降到约 45–55KB（br 再省 3–5KB），慢网下省 150–250 ms。优先级低于 P0-2，做完 P0-2 后收益会被部分抵消。

---

## 六、优先级与预期汇总

| 优先级 | 项目 | 影响的指标 | 预期收益 |
|---|---|---|---|
| P0-1 | HTML 边缘缓存 | TTFB | **-300~600 ms / 每次导航** |
| P0-2 | 关键 CSS 内联 | FCP（首访） | **-400~700 ms** |
| P0-3 | `/js/*` 缓存头 | 可交互（回访） | **-300~600 ms** |
| P1-1 | 关闭邮箱混淆 | DCL / load | -300~600 ms（首访） |
| P1-2 | 精简图标 | 请求数 / load | -2 请求 / -17KB |
| P1-3 | mermaid 按需 | `/style/` 传输 | -3.41 MB |
| P1-4 | 去重复统计/预取 | 请求数 | -2 请求 |
| P2-1 | 标签索引页 | 切换跳数 | 3 → 1 次加载 |
| P2-2 | 归档折叠 | HTML / 节点 | 45KB → <20KB |
| P2-3 | 过渡时长 | 感知延迟 | -50~80 ms |
| P2-4 | 样式拆分 | 阻塞 CSS | -20~30KB |

**组合预期（P0 全部落地）**

| 场景 | 现在 | 预期 |
|---|---|---|
| 首页首访 FCP | 1788 ms | 600–800 ms |
| 首页回访 FCP | 452 ms | 200–250 ms |
| 标签页首访 FCP | 1604 ms | 500–700 ms |
| 页面切换（鼠标，prefetch 生效） | 300–700 ms 空白 | <200 ms |
| 请求数（首页） | 10 | 6 |

---

## 七、验证方法

改完后按这个顺序复核，避免"看起来改了其实没生效"：

```bash
# 1. HTML 是否进边缘缓存（连发 3 次，看 cf-cache-status 是否为 HIT）
for i in 1 2 3; do curl -s -o /dev/null -D - https://hulatu.com/ | grep -i cf-cache-status; done

# 2. JS/CSS 缓存头
curl -s -o /dev/null -D - https://hulatu.com/js/<hash>.js | grep -iE "cache-control|cf-cache-status"

# 3. 首屏是否还被 CSS 阻塞（Chrome DevTools → Performance → 看 stylesheet 的 renderBlockingStatus）
#    或直接看 Network 面板里 CSS 的 "Priority: Highest" 与 FCP 标记的相对位置
```

浏览器侧建议在 DevTools 的 Performance 面板勾选 "Web Vitals" 轨道复核 FCP/LCP，并在 Network 面板确认 `email-decode.min.js`、`icon-192.png`、`cloudflareinsights` 已消失。

---

## 八、附：本次未能确认的项

1. **prerender 是否在真实浏览器生效**：规则解析正常，但测试用无头 Chromium 的预加载被偏好关闭（`disabledByPreference: true`），无法实测激活。建议在自己日常浏览器的 DevTools → Application → Speculative loads 面板确认，或看 Performance 里导航条目是否出现 `activationStart > 0`。
2. **`/js/*` 规则未生效的确切原因**：现象稳定可复现（4 个 JS 文件全部为 `max-age=0`，CSS 全部为 immutable），但无法从外部区分是 Pages `_headers` 匹配问题还是后台 Cache Rule 覆盖。需要登录 Dashboard 核对 Cache Rules 列表。
3. **低端移动设备的滚动流畅度**：本次只测加载，未测滚动帧率；样式里有 3 处 `backdrop-filter` 与 26 处动画，建议在真机上用 Rendering → Paint flashing 复核。

---

## 九、P0 实施记录（2026-12-02 晚）

### ✅ P0-2 关键 CSS 内联 —— 已完成

**改动文件**
- `assets/css/critical.css`（新增，自动生成）：首屏关键样式，32.4 KB 源文本 / 内联后首页 HTML 从 11.2 KB → 41.0 KB（gzip 5.6 KB → 12.0 KB）
- `layouts/partials/custom_head.html`：改为 `<style>` 内联关键样式 + `<link rel=preload as=style onload>` 异步加载完整样式表 + `<noscript>` 兜底
- `scripts/gen-critical-css.mjs`（新增）：可复现的生成脚本

**生成方式**：起本地静态服务 + 无头 Chromium，在首页 / 归档 / 周刊 / 分类 / 一个标签页 / 一篇文章上，分别按 1280、768、390 三种宽度和明暗主题取样，把「选择器命中视口内元素」的规则取并集（298/791 条），按 CSSOM 源顺序输出。判定包含「零尺寸元素看父容器」一条，否则 `display:none` 类的显隐规则会漏掉。

**验证结果**
- 用「只留关键样式、阻断完整样式表」的对照页截图，与完整样式页逐像素比对：
  - 首页 / 标签页（1280）：7 像素差（0.0006%，抗锯齿），其余 6 组 **0 像素差**
  - 归档 / 周刊（1280）、四页（390）：**完全一致**
- 本地 4G 模拟：首页 FCP 284 → **160 ms**，标签页 256 → **112 ms**
- 300 ms 延迟模拟（更接近真实跨境链路）：首页 FCP 2340 → **900 ms**，省 **1440 ms**
- `bash scripts/check-html.sh /tmp/blogbuild`：420 个页面、0 问题

**注意**：首页 HTML 增大约 6.4 KB(gzip)。回访时 HTML 走条件请求（304，无正文），这部分不重复付费；代价可接受。

### ✅ P0-3 修正 `/js/*` 缓存头 —— 已完成

**根因确认**：用 `?cb=<random>` 绕过边缘缓存后，源站对 `/js/*` 返回的仍是 `max-age=0, s-maxage=300`，而同一规则块里的 `/css/*` 返回 `immutable`。对比所有规则块后确认：**Cloudflare Pages 的多路径块只有最后一个路径生效**——`/js/*`+`/css/*` 只有 CSS 生效；`/index.xml`+`/weekly/index.xml`+`/sitemap.xml` 只有 sitemap 生效；6 个图标路径里只有最后的 manifest 生效。不是边缘缓存了旧响应，也不是文件名/扩展名问题。

**改动文件**
- `static/_headers`：13 个缓存规则全部拆成单路径块，并把这条约束写进文件注释
- `MAINTENANCE.md` 第 5 节：补充同一约束

**验证**：按「每块取最后路径」的规则模拟解析，13/13 条路径的 `Cache-Control` 全部符合预期。**线上生效需要推送后由 Cloudflare 重新构建**；推送后用 `curl -I https://hulatu.com/js/<hash>.js` 确认返回 `max-age=31536000, immutable`。

### ⚠️ P0-1 HTML 边缘缓存 —— 未执行，需要在 Cloudflare 后台操作

这一项改不了代码：`_headers` 里的 `s-maxage=300` 确实下发到了浏览器（实测可见），但 Pages 的 HTML 响应被边缘标为 `DYNAMIC`，`s-maxage` 不参与缓存判定。`MAINTENANCE.md` 第 5 节说得很清楚：**必须后台有显式的 Cache Rule**（路径结尾为 `/` → 符合条件则缓存 → 边缘 TTL 300 秒），仓库里没有 wrangler / `CF_API_TOKEN`，脚本不做 purge。

当前实测仍是 `cf-cache-status: DYNAMIC`（`check-cache.sh` 第二次请求同样 DYNAMIC，内容指纹与带随机串的版本不同），说明那条规则不存在或没命中。

**顺手修了验收脚本**：`scripts/check-cache.sh` 原来把「HIT 且 age>60」判为失败并建议新建 bypass 规则，这与 `MAINTENANCE.md` 第 5 节的目标（HIT + age<300）直接矛盾——照它操作会永远拿不到目标状态。现已改为：

- HIT + age ≤ 300 → ✅ 目标状态
- HIT + 300 < age ≤ 900 → ⚠️ TTL 偏大但可接受
- HIT + age > 900 → ❌ 被锁住
- BYPASS → ❌ 后台仍有绕过规则
- DYNAMIC / MISS → ⚠️ 未进缓存（不是"被锁"，但也没达标）

**要在后台做的**（完成 P0-1 的最后一步）：Cloudflare → Caching → Cache Rules → 建规则 `http.host eq "hulatu.com" and ends_with(http.request.uri.path, "/")`，缓存资格 = 符合条件则缓存，边缘 TTL = 300 秒；删掉可能存在的 `bypass_cache_for_html`；Deploy 后 Purge 一次 `/`；然后 `bash scripts/check-cache.sh` 应输出 ✅ HIT 且 age ≤ 300。

> 提醒：P0-2 落地后，首屏已经不等 CSS 往返，P0-1 的边际收益比审计时预估的小；但它对「切换页面时的空白时间」仍然是关键项。

---

## 十、P1 第 2、3 项实施记录（2026-12-02 晚）

### ✅ 第 2 项：精简图标声明

- `layouts/partials/favicon.html`：从 5 条 link 减到 3 条，只保留 SVG `icon` + `apple-touch-icon` + `manifest`；删掉 `icon-512`、`icon-192`、`shortcut icon`（favicon.ico）。图标文件本身全部保留，192/512 由 `manifest.webmanifest` 的 `icons` 提供，PWA 安装不受影响。
- **实测**：首页不再请求 `favicon.ico`（15 KB 解码 / 2.5 KB br）。`icon-192.png` 仍会被 Chrome 请求——来源是 manifest 而非 link tag，属于 PWA 必需，不再优化。净收益：每页少 1 个请求、约 2.5 KB 传输。
- 风险已记入 `MAINTENANCE.md`：该文档原写「默认浏览器 Helium 走 /favicon.ico 而不是 SVG」，去掉 shortcut link 后标签页图标可能改用 SVG；如图标观感变化，把那条 link 加回即可。

### ✅ 第 3 项：Mermaid 按需加载

- `layouts/partials/mermaid.html`：不再直接输出 3.4 MB 的 `<script src>`，改为输出一个 `#hl-mermaid-assets` JSON（库路径 + SRI）和 1 KB 的初始化脚本。
- `assets/js/mermaid-init.js`：改为 IntersectionObserver（`rootMargin: 300px`），图表进入视口前才注入 3.4 MB 库；`document.prerendering` 阶段不启动观察，避免预渲染页白拉 big JS；库 onerror 时给 `pre.mermaid` 加 `mermaid-error`，行为与原脚本一致。
- **实测**（本地 1280×900）：
  - 加载后、滚动前：只有 `mermaid-init.js`（1 KB），**3.41 MB 本体未请求**；图表位于页面 y=6382px。
  - 滚动到图表后：本体加载，渲染出 2 个 SVG（浅/深各一），错误数 0。
- 渲染逻辑、SHA256 完整性校验、深浅双主题输出均保持原样。

**验收**：`hugo --minify --cleanDestinationDir -d /tmp/blogbuild` 零报错；`check-html.sh` 检查 415 个 HTML、0 问题。

### 附带验证：HTML 边缘缓存已生效

用户已在 Cloudflare 后台修好 Cache Rule。复测首页连续请求 `MISS → HIT`、`age≈150–160s`，`check-cache.sh` 输出 ✅。缓存后新基线：首页冷 FCP 1392ms、热 **384ms**（原 452ms）、`load` 1245 → **558ms**。

⚠️ 截至本次记录，工作区里的 P0-2 / P0-3 / P1-2 / P1-3 改动**尚未推送上线**（线上 JS 仍是 `max-age=0`、首页 HTML 仍是 5.6KB gzip），需 push 后由 Cloudflare 重新构建才生效。
