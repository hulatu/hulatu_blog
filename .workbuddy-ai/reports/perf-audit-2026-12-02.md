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

## 十一、归档页按年折叠 + 视图过渡 120ms（2026-12-02 夜）

### ✅ 归档页按年折叠

- `layouts/partials/post-list.html`：加可选参数 `collapsible`。为 true 时先把 `$pages` 按 `.Date.Year` 分桶，输出 `<details class="archive-year">` + `<summary>`（年份、`N 篇`、`+ / −` 标记），内部复用原 `<li>` 结构（嵌套 `<ul class="blog-posts year-posts">`）。为 false 时原样输出平铺列表，首页 / 列表页 / 标签页不受影响。
- `layouts/_default/archive.html`：唯一传 `"collapsible" true` 的调用点。
- **按用户要求：最新一年默认展开，其余年份折叠**（与 `run.html` 的 `run-year` 交互一致）。当前归档只有 2026（104 篇）/ 2025（10 篇）两年，展开 2026、折叠 2025。
- `assets/css/custom.css`：新增 `.archive-year > summary` 系列规则；用 `ul.blog-posts-collapsible > li.year-group { display: block }` 覆盖外层 `ul.blog-posts li { display:flex }`；用 `ul.blog-posts .archive-year > summary span { flex: none }` 抵消 `ul.blog-posts li span { flex:0 0 130px }`，否则年份/篇数会被拉成固定宽度。
- 已重跑 `scripts/gen-critical-css.mjs`，折叠样式进入 `critical.css`（33.3 KB，308/799 条规则）。

### ✅ 视图过渡 200ms → 120ms

- `assets/css/custom.css` 中 `::view-transition-old(root) / new(root)` 的 `animation-duration: 0.2s` 改为 `0.12s`。主题切换专用的 `html.hl-vt-theme` 规则本来就是 `animation: none`，不受影响。

### 实测（本地 1280×900，独立无头浏览器，HEAD 基线 vs 改动后）

| 指标 | 改造前 | 改造后 |
| --- | --- | --- |
| FCP | 128 ms | 104 ms |
| load | 107 ms | 84 ms |
| LayoutDuration | 50 ms | 43 ms（约 −14%） |
| TaskDuration | 89 ms | 77 ms（约 −13%） |
| DOM 元素总数 | 1060 | 1066 |
| 视口内可见文章条目 | 17 | 17 |

两版各测两轮，绝对值有 ±20ms 波动，但改动后 consistently 更快；`LayoutDuration` / `TaskDuration` 两轮都是下降的。

DOM 节点数几乎不变是 `<details>` 的预期行为——折叠内容仍在 DOM 里，收益来自**折叠年份不参与布局/绘制**；受当前年份分布影响（2026 有 104 篇且默认展开），整体收益有限。若后续年份更多，折叠收益会线性放大。

**验收**：`hugo --minify --cleanDestinationDir -d /tmp/blogbuild` 零报错；`check-html.sh` 检查 415 个 HTML、0 问题；截图人工核对年份行、篇数、`+ / −` 与列表对齐均正常。

## 十二、样式 / 动画瘦身审计（2026-12-02 夜，仅建议，未实施）

### 基础数据

- 构建后主样式表：`main.min.*.css` **77 KB / 16.3 KB gzip，822 条规则**；首屏内联 `critical.css` **33.8 KB / 8.0 KB gzip，341 条规则**。
- 按功能分组估算（压缩后 CSS 字节占比）：拼贴 8.5 KB、灯箱 5.7 KB、命令面板 3.9 KB、hello 名片 4.0 KB、目录 4.6 KB、giscus 2.8 KB、跑步/图表 2.9 KB、callout 1.8 KB、视图过渡 1.1 KB。
- 实际使用范围：拼贴只在 `/about/`（1 页）、图表只在 `/style/`（1 页）、跑步只在 `/run/`、Mermaid 只在 1 篇文章、callout 在 3 篇文章——但 CSS 全站加载。

### 可见元素上的重样式计数（1280×900，CDP 计算样式）

| 页面 | 可见元素 | 带 transition | backdrop-filter | filter | mix-blend-mode | box-shadow | mask |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 首页 | 103 | 36 | 0 | 0 | 0 | 0 | 0 |
| 归档 | 999 | 378 | 0 | 0 | 0 | 0 | 0 |
| 关于（拼贴） | 606 | 60 | 0 | 3 | 15 | 12 | 4 |
| 跑步 | 984 | 36 | 0 | 0 | 0 | 0 | 1 |

隐藏 popover 上的 `backdrop-filter` 不计入渲染成本，故按可见元素重新统计。

### P0 — 建议直接删，视觉损失极小

1. **`theme.css:284` `.toc-nav a { transition: all 0.2s ease }`**：已被 `custom.css:1823` 的 `transition: color 0.15s ease` 及伪元素上的精确 transition 完全覆盖，是死规则；`all` 还会扩大样式失效面。删掉零视觉变化。
2. **`custom.css:3643` `@keyframes hl-focus-in` + `:focus-visible` 上的调用**：动画的是 `outline-offset`（paint 属性），每次 Tab 聚焦都跑 0.14s。保留静态 `outline`，删掉动画即可，键盘可达性不受影响。
3. **`custom.css:3649` `@keyframes hl-target-flash`（1.4s，同时动画 background-color 和 box-shadow）**：点目录锚点后 84 帧连续重绘。建议缩到 0.3s 且只变背景色，去掉 `box-shadow` 那两层。

### P1 — 真正的成本大头，建议按需加载 / 简化

4. **拼贴页（`/about/`）的 15 个 `mix-blend-mode: overlay` + 3 个双层 `filter: drop-shadow`**（`custom.css:4357–4378`）：这是全站唯一一页出现混合层与滤镜的地方，其余页面均为 0。建议：删掉 `.hl-collage-grain`（SVG feTurbulence 噪点纹理 + 混合层，每卡一层，视觉收益有限）；`.hl-collage-stamp` 的两层 drop-shadow 合并为一层。
5. **拼贴灯箱的 `backdrop-filter: blur(14px) saturate(0.9)`**（`custom.css:4315`）：背景已经是 `rgba(14,14,16,.78)`，模糊的额外观感有限，但全屏合成开销明显（移动端尤甚）。建议直接删。命令面板的 `blur(3px)`（`upgrade.css:128`）同理，可保留观察。
6. **单页功能 CSS 拆包**：拼贴 8.5 KB、灯箱 5.7 KB、跑步/图表 2.9 KB、giscus 2.8 KB 合计约 **19 KB 原始 / 4.6 KB gzip**，目前每页都下载。拆成页面专属资源可让普通首访少约 4–5 KB gzip；代价是这些页面多一次请求（已 immutable 缓存，回访无损）。若不想增加请求，优先只拆拼贴。
7. **`details::details-content` 的 `block-size` 过渡**（`custom.css:3676–3689`，0.18s / 0.26s）：归档年份、标签、移动端目录展开时逐帧触发布局。可保留 `content-visibility` 的离散过渡、去掉高度动画（瞬时展开）。会牺牲刚做的折叠观感，需权衡。

### P2 — 收益有限，看取舍

8. **全局 `a { transition: color .15s, text-decoration-color .15s }`**（`custom.css:3540`）：归档页 999 个可见元素里有 378 个因此带 transition。静态时零成本，但会扩大样式失效范围。可限定到 `content a` 或直接删，链接 hover 变成硬切。
9. **主题切换 `hl-theme-spin 0.55s`**（`custom.css:3204`）与 `hl-skel 1s infinite`（仅命令面板打开时）：一次性/条件触发，留着无妨；追求极致可删旋转动画。
10. **`img-fade` 的 0.32s opacity/transform**（`custom.css:3498–3512`）：382 张图片首次加载时触发淡入，成本很低，但删掉后图片会硬切。

### 明确不建议删

- **scroll-timeline 的 `.back-top` / `.reading-progress`**（`custom.css:913–1006`）：合成器驱动、无 JS 滚动监听，是滚动动画里最便宜的实现。
- **View Transition 120ms**：仅 11 条规则 / 0.26 KB gzip，刚从 200ms 调下来，保留。
- **异步完整 CSS + 内联关键 CSS + noscript 兜底**：这是当前 FCP 的主要收益来源，不要为了省 8 KB 内联而退回阻塞式加载。

**总体判断**：本地首屏 FCP 已在 ~100ms 量级，线上热缓存 384ms。删除微交互不会带来可测量的加载提速；真正能做的是第 4/5/6 项——它们减少的是首访字节与拼贴页的合成/绘制工作，而不是已经很快的首屏时间。

## 十三、P0 三项 + 拼贴页简化实施记录（2026-12-02 夜）

### 已实施

1. **死规则**：`assets/css/theme.css` 删除 `.toc-nav a { transition: all 0.2s ease }`。生效副本里这条本来就被 `custom.css` 的精确 transition 覆盖；主题镜像 `themes/.../style.html` 的同一行保留未动（该文件已被引擎的空覆盖压掉，不参与构建）。
2. **焦点动画**：`assets/css/custom.css` 删除 `:focus-visible { animation: hl-focus-in }` 与 `@keyframes hl-focus-in`。静态 `outline: 2px solid …; outline-offset: 3px` 仍在，键盘可达性不变。
3. **锚点闪烁**：`hl-target-flash` 从 1.4s 缩到 0.3s，且只动画 `background-color`，删掉两层 `box-shadow`。
4. **拼贴页**：
   - `layouts/shortcodes/photo-collage.html` 两处 `<span class="hl-collage-grain">` 删除（邮票款和普通款各一处）。
   - `custom.css` 删除 `.hl-collage-grain` 和 `.hl-collage-item-stamp .hl-collage-grain` 两条规则（SVG feTurbulence 噪点 + `mix-blend-mode: overlay`）。
   - `.hl-collage-stamp` 的两层 `drop-shadow` 合并为 `drop-shadow(0 6px 14px rgba(17,19,21,.18))`。
   - `.image-zoom-overlay[data-collage-zoom]` 去掉 `backdrop-filter: blur(14px) saturate(.9)`，背景不透明度由 `.78` 提到 `.88` 保持对比度。

### 实测

| 指标 | 改造前 | 改造后 |
| --- | --- | --- |
| 主 CSS | 79,338 B / 16,283 B gzip / 822 规则 | 78,374 B / 15,989 B gzip / 818 规则 |
| `critical.css` | 33.3 KB / 308 条 | 33.1 KB / 307 条 |
| `/about/` 可见元素 | 606 | 591（少 15 个 grain span） |
| `/about/` 可见 `mix-blend-mode` 元素 | 15 | **0** |
| `/about/` 可见 `filter` 元素 | 3 | 3（仍是单层 drop-shadow） |

产物中 `hl-collage-grain`、`transition:all`、`hl-focus-in` 均为 0 处残留。

**验收**：Hugo 构建零报错；`check-html.sh` 415 个 HTML 0 问题；`/about/` 截图人工核对卡片、邮票造型、阴影与文字标签正常；模板文件无 `data-page-node-id` 污染。

**未做**：报告第十二节 P1 第 6 项「单页功能 CSS 拆包」和第 7 项「details 高度动画」未实施——前者会多一次请求，后者会牺牲刚做的折叠观感，都留作独立决策。

## 十四、第二轮优化机会（网络 / 图片 / 字体 / 预取，2026-12-02 夜，仅建议）

### 实测基线（本地构建，禁用缓存，1280×900）

| 页面 | 请求数 | 传输量（未压缩） | DOM | LCP | CLS |
| --- | --- | --- | --- | --- | --- |
| 首页 | 7 | 163 KB | 169 | 128 ms | 0.0000 |
| 归档 | 7 | 196 KB | 1066 | 100 ms | 0.0000 |
| 文章页（带图） | 11 | 179 KB | 280 | 88 ms | 0.0054 |
| `/about/`（拼贴） | 23 | 325 KB | 732 | 88 ms | 0.0000 |

首页请求构成：CSS 78.6 KB、HTML 42.1 KB、JS 21.2 KB、`favicon.svg` 13.2 KB、`icon-192.png` 7.1 KB、manifest 0.8 KB。

### P0 — 线上仍在发生的浪费

1. **Cloudflare Web Analytics 的 beacon 仍未关闭**。用真实浏览器访问 `https://hulatu.com/` 仍发出 1 个请求：
   `https://static.cloudflareinsights.com/beacon.min.js/vce701823e78c4301a35b7e07294d87301792088814092`。
   注意 `curl` 拿到的原始 HTML 里看不到它（Cloudflare 按请求特征注入），必须用浏览器验证。需在 **账户级 Web Analytics** 和 **Pages 项目级 Metrics** 两处都设为 Disable，然后 Purge `/` 或等 HTML 缓存过期。与自托管 GoatCounter 完全重叠。

### P1 — 代码层，收益明确

2. **搜索索引偏大**：`layouts/index.json` 生成的 `/index.json` 为 **144 KB / 65 KB gzip**，在鼠标悬停「搜索」按钮时才拉取（`palette.js` 的 `pointerenter → loadIndex()`）。`d` 字段每篇截取 300 字引文、`k` 字段收集所有 `<strong>` 和「」短语。建议 `d` 截到 120 字、`k` 限 12 条，预计减半到 ~30 KB gzip；代价是搜索召回率下降。
3. **`palette.js` 18 KB / 5.5 KB gzip 全站加载**，但搜索面板只有按 `/` 或 `⌘K` 才用。⚠️ 它同时负责创建工具栏、主题切换按钮和归档页「随机阅读」按钮（`palette.js:208–234`），所以不能简单改成按需加载——必须先拆出常驻的小脚本（工具栏 + 主题 + 随机），再把搜索面板逻辑动态 import。拆分后可省 5.5 KB gzip + 18 KB 解析，改动中等。
4. **按页面类型生成 `critical.css`**：目前 307 条规则是首页/归档/周刊/分类/标签/文章的并集，而首页只命中 146 条、归档 134 条。按模板类型各生成一份（或至少拆成「列表型 / 文章型」两份）可把内联 CSS 从 8 KB gzip 降到约 4–5 KB gzip，每页 HTML 少 ~3 KB gzip。需要改 `gen-critical-css.mjs` 和 `custom_head.html` 的选择逻辑。
5. **单页功能 CSS 拆包**（沿用第十二节 P1 第 6 项）：拼贴 + 灯箱 + 图表 + giscus 约 4.6 KB gzip，普通页用不到。

### P2 — 取舍项

6. **收窄 speculation rules**：`custom_head.html:78` 目前对 `/*` 全部以 `eagerness: moderate` 预渲染，归档页 114 个链接都可能被预渲染。建议改成 `prefetch`，或限定路径为文章页并设 `conservative`。无头浏览器模拟悬停未触发预渲染，所以这是**风险预防、不是实测收益**；此前 `gen-critical-css.mjs` 遇到的 `net::ERR_ABORTED` 与预渲染有关。
7. **精简 `favicon.svg`**：13.2 KB / 6.3 KB gzip，是 potrace 描摹的书法字形路径。SVGO 降精度（`--precision 1`）预计可到 5–8 KB 原始体积，每页省 ~2 KB gzip；风险是字形细节变化，改完要和 PNG 图标比对。
8. **归档页旧年份按需渲染**：归档 HTML 75.5 KB 原始 / 20.9 KB gzip，其中折叠的 2025 年 10 篇仍完整留在 DOM 里。改为点击时再取片段可省 ~2 KB gzip；DOM 节点数也会下降。
9. `details` 高度动画去除（第十二节 P1 第 7 项，牺牲折叠观感）。

### 不建议动

- **图片链路已经做得很好**：`render-image.html` 已有 width/height 预占、400/720/1080 srcset、Cloudflare `format=auto,quality=82`、首图 `fetchpriority=high`、其余 `loading=lazy`、主题色占位。文章页 CLS 仅 0.0054，不必再改。
- **字体全为系统字体**，没有网络字体和 FOIT 问题。
- **GoatCounter 已是 idle 加载 + DNT/GPC 尊重**，保留；要删的是 Cloudflare 那份重复的。
- **请求数已经很少**（首页 7 个），不要为了合并请求牺牲缓存粒度。

**总体判断**：当前真正的浪费是「Cloudflare 重复统计」和「搜索索引/命令面板这两块只在用户主动使用时才需要、却提前下载的资源」。其余微优化收益都在 2–3 KB gzip 量级，建议按上面顺序做前两项即可。

## 十五、标签页切换 / 站内跳转偶发变慢分析（2026-12-02 夜）

### 实测数据

**本地（无网络因素）**：4 轮 × 6 跳，首页→标签→文章→标签→归档→标签。FCP 绝大多数 28–108 ms，只有首跳 152–192 ms（首次编译样式/DOM），归档 44–48 ms。**本地渲染不是瓶颈**。

**线上（15 次导航）**：

| 指标 | p50 | p95 | max |
| --- | --- | --- | --- |
| TTFB | 364 ms | 988 ms | 1136 ms |
| FCP | 408 ms | 1036 ms | 1172 ms |

`curl` 对 5 个 URL 各采样 4 次：TTFB 0.68–2.31 s。**关键是 `cf-cache-status: HIT` 也慢**（`/tags/ai/` 有一次 HIT 却用了 2.31 s），所以「偶发很慢」不能只归因于缓存未命中。EXPIRED 时 0.77–1.64 s，确实偏慢但不是唯一因素。

**导航中止排查**：CDP 连续导航中出现 `net::ERR_ABORTED`，但移除 speculation rules 的对照构建中同样出现、且位置一致（首次导航后立刻发下一次），判定为测试工具时序假象，**不是站点问题**。

### 原因排序

1. **网络 TTFB 主导（主因）**。页面本身渲染只要 28–108 ms，线上 FCP 的 90%+ 是等待首字节。跨境链路抖动、TLS 握手、边缘节点选择都会造成 1–2 s 的偶发长尾。
2. **HTML 边缘 TTL 只有 300 秒**。过期后一次重验证/回源明显变慢（EXPIRED 样本 0.77–1.64 s）。标签页和文章页内容几乎不变，却和动态页共用 5 分钟 TTL。
3. **当前 speculation rules 没起到「隐藏 TTFB」的作用**。规则是 `/*` 全量 `prerender` + `moderate`，范围过宽反而容易被浏览器降级；无头悬停测试未观察到预渲染 target。最该被预取的恰恰是标签页和文章页，现在没有针对性。
4. **View Transition 120 ms 是固定附加时长**。网络慢时旧页快照被保持，用户感觉「点了没反应」。
5. **每次跳转都重新拉 CSS 78.6 KB / JS 21.2 KB**（未压缩）。虽 immutable 缓存，但首访或缓存被清时与 HTML 争抢带宽。
6. **Cloudflare Web Analytics 的模块脚本**（仍未关闭）会参与 `load` 事件，并多一次第三方连接。
7. 归档页 HTML 21.3 KB gzip、折叠年份仍在 DOM 里——占比小，不是主因。

### 优化建议（按收益排序）

**P0-1 · 分层 HTML 边缘缓存（无需改代码，Cloudflare Dashboard）**

- 新建 Cache Rule：`http.host eq hulatu.com and http.request.uri.path matches "^/(posts|tags|categories|series|weekly)/.*"` → **Edge TTL 86400s**，Browser TTL 0（保留浏览器条件请求）。
- 另一条：`http.request.uri.path matches "^/(archive|about|style|run)/?$"` → Edge TTL 3600s。
- 首页和 feed 保持 300s。
- 预期：把标签/文章页的缓存未命中率压到极低，消除 EXPIRED 带来的长尾。
- 注意：`_headers` 的 `s-maxage` 对 Pages 资产无效，必须在 Dashboard 建规则；更新文章后 Purge 对应路径。

**P0-2 · 关掉 Cloudflare Web Analytics**（见第十四节），减少第三方连接与 `load` 延迟。

**P1-1 · 精确预取，替代当前的宽泛 prerender**

实现思路：把 `custom_head.html:78` 的单条规则拆成两条——

```html
<script type="speculationrules">
{
  "prefetch": [{
    "source": "document",
    "where": { "and": [
      {"href_matches": "/*"},
      {"not": {"href_matches": "/*.xml"}},
      {"not": {"href_matches": "/*.json"}},
      {"not": {"href_matches": "/stats/*"}},
      {"not": {"href_matches": "/feed/*"}}
    ]},
    "eagerness": "immediate"
  }],
  "prerender": [{
    "source": "document",
    "where": { "href_matches": "/posts/*" },
    "eagerness": "moderate"
  }]
}
</script>
```

- `prefetch` 只取 HTML（成本低），让视口内所有站内链接的 TTFB 提前发生；`prerender` 只给文章页，避免全站预渲染的带宽浪费。
- 预期：标签页之间切换命中 prefetch 时，TTFB 从 p95 988 ms 降到接近 0。
- 验证：CDP `Preload.ruleSetUpdated` / `Preload.prefetchWillBeUsed` 事件，或 Chrome 地址栏 `chrome://speculation`；对比开启/关闭时导航 p95。

**P1-2 · Service Worker 缓存标签页与归档页（stale-while-revalidate）**

- 手写约 40 行 SW：只对 `navigation` 请求做策略，命中缓存先返回、后台 revalidate；排除 `/stats/`、`/feed/`、`/*.xml`。
- 预期：回访时标签页切换几乎瞬时，且不依赖 Cloudflare 边缘是否命中。
- 风险：双层缓存（SW + Cloudflare）会让更新延迟，必须配合 Purge 和版本号；调试复杂度上升。建议只在 P1-1 仍不达标时做。

**P1-3 · 弱网下关闭 View Transition**

- 实现：`const c = navigator.connection; if (c && (c.saveData || /2g|3g|slow/.test(c.effectiveType))) {}` 不满足时才注入 `@view-transition { navigation: auto }`；或在 `custom.css` 的 media query 里按 `prefers-reduced-motion` 之外的条件关闭。
- 预期：弱网/慢设备省掉固定 120 ms，点击反馈更直接。

**P2 · 103 Early Hints**：需 Cloudflare Worker 发 `Link: </css/...>; rel=preload`，让浏览器在等 HTML 首字节时先下载 CSS/JS。Pages 原生 `_headers` 做不到。收益约 200–400 ms，实现成本较高。

### 性能指标目标

| 指标 | 当前线上 | 目标 |
| --- | --- | --- |
| TTFB p50 / p95 | 364 / 988 ms | < 250 / < 500 ms |
| FCP p50 / p95 | 408 / 1036 ms | < 450 / < 800 ms |
| LCP p95 | ~1.1 s | < 1.2 s |
| CLS | 0.0054 | < 0.05（已达标） |
| 导航中止率 | 0（线上） | 0 |
| `cf-cache-status: HIT` 比例 | 约 12/20 | ≥ 95% |
| 预取命中率 | 未启用 | ≥ 50%（标签页切换） |

### 验证方式

1. **CDP 批量导航脚本**：每个 URL 至少 20 次，记录 `PerformanceNavigationTiming.responseStart`、FCP、LCP、`cf-cache-status`、失败导航；输出 p50/p95/max，而不是只看平均。
2. **`curl -w` 采样**：`for u in ...; do curl -s -o /dev/null -w '%{time_starttransfer}' ...; done`，配合 `curl -sI` 读 `cf-cache-status`，快速判断边缘缓存是否生效。
3. **预取验证**：CDP 订阅 `Preload` 域事件；或 `chrome://speculation` 看规则命中。
4. **慢网模拟**：限速 4G / RTT 150 ms，对比开关 View Transition 与 prefetch 的 p95。
5. **线上真实数据**：在 `palette.js` 里加 6 行 `performance.getEntriesByType('navigation')` 采样，通过 GoatCounter 自定义事件上报 p50/p95，避免只靠实验室数据。
6. **回归检查**：每次改缓存规则后跑 `bash scripts/check-cache.sh`，确认 HTML 仍是 `HIT + age ≤ 300`（或新 TTL 内）。

**结论**：标签页本身的 DOM 只有 121–207 个元素、本地 FCP 28–44 ms，页面不慢；偶发长加载几乎全部来自首字节等待。优先做「分层 TTL + 精确 prefetch + 关闭重复统计」三件事，其余收益都在百毫秒以内。

## 十六、预加载功能设计分析（2026-12-02 夜）

### 现状盘点

| 机制 | 位置 | 触发条件 | 预取内容 | 评价 |
| --- | --- | --- | --- | --- |
| CSS `preload as=style` + `onload→stylesheet` | `custom_head.html:39` | 每页 | `main.min.css` 78.6 KB | 有效；preload 与 stylesheet 都带 `integrity`+`crossorigin=anonymous`，凭据模式一致，实测 CSS 只下载 1 次。`DESIGN.md:1241` 的「别加回 preload」警告针对的是凭据不一致的旧写法，已过时 |
| `preconnect` / `dns-prefetch` 图床 | `custom_head.html:30–31` | 内容含 `img.hulatu.com` 且有 `<img>` | 连接 | 精准，避免无图页白建连 |
| giscus `preconnect` + IO 300px | `giscus.js:104–187` | 评论框进入视口前 300px | `giscus.app/client.js` | 优雅；还做了 `document.prerendering` 判断 |
| 搜索索引 `loadIndex()` | `palette.js:24, 221` | 鼠标 `pointerenter` 搜索按钮 | `/index.json` 65 KB gzip | 思路对，但只对 mouse 指针生效；触屏用户首次点搜索仍要等 |
| Speculation Rules `prerender` | `custom_head.html:78` | 所有 `/*` 站内链接，`moderate` | 整页 HTML+CSS+JS+执行 | 范围过宽，最该加速的标签页没有被针对性覆盖 |
| 首图 `fetchpriority=high` / 其余 `lazy` | `render-image.html:32–35` | 图片顺序 | 图片 | 合理 |
| GoatCounter idle 加载 | `custom_head.html:60–74` | `requestIdleCallback` / 首次交互 | 统计脚本 | 合理，且 prerender-aware |
| Mermaid IO 300px | `mermaid-init.js:98–105` | 图表进入视口前 300px | 3.41 MB 库 | 合理，且 prerender-aware |
| 视频 `preload="none"` | `photo-collage.html` | 悬停才赋 `src` | 视频 | 合理 |

**缺口**：站点有「当前页资源预加载」和「整页 prerender」，但**没有针对站内导航的 `prefetch`（只取下一页 HTML）**。而实测瓶颈正是 TTFB（p50 364 ms / p95 988 ms，curl 最高 2.31 s），prefetch 恰好能把这段等待提前发生。

### 作用与适用场景

- **`preload`**：当前页确定要用的资源。适用 CSS、字体、首图；不适用跨页。
- **`preconnect` / `dns-prefetch`**：消除第三方域名的 DNS/TCP/TLS。适用图床、giscus。
- **`prefetch`**：只取下一页 HTML、不解析执行，优先级低。适用「大概率会点」的导航——标签页、文章页、上一篇/下一篇。**这是本站最缺的一环**。
- **`prerender`**：连 JS 一起执行，点击瞬时。仅适用于高置信度目标（文章页），带宽与 CPU 代价大。
- **Service Worker 预缓存**：回访时命中本地缓存。适用导航结构固定的站点，但会形成双层缓存。
- **懒加载**（图片/Mermaid/视频）：与预加载相反，减少首屏带宽争抢——本站已经做得很好，不要反向优化。

### 常见做法对比

| 方案 | 优点 | 问题 |
| --- | --- | --- |
| A. 全站 `prerender`（现状） | 命中时点击瞬时 | 归档页 114 个链接都可能被整页预渲染，浏览器可能因电量/带宽降级；实际未观察到生效 |
| B. Quicklink / IO 批量 prefetch | 接入快 | 归档页会把 114 份 HTML 全拉下来（~1.4 MB gzip），是灾难 |
| C. `hover` 时 JS `fetch()` 塞缓存 | 可控 | 缓存键、凭据模式、SRI 都要自己处理，容易重复下载 |
| D. **Speculation Rules 分层**（推荐） | 浏览器原生管理优先级/缓存/电量；语义声明式；不支持时自动退化 | 仅 Chromium 系；规则写宽了同样会浪费 |
| E. Service Worker stale-while-revalidate | 回访近乎瞬时，不依赖边缘缓存 | 双层缓存、更新延迟、调试复杂 |

### 推荐方案与理由

**推荐 D：分层 Speculation Rules，且把范围收窄。** 先修掉当前「全站 prerender」的过宽规则：

```html
<script type="speculationrules">
{
  "prefetch": [{
    "source": "document",
    "where": { "or": [
      { "href_matches": "/tags/*" },
      { "href_matches": "/posts/*" },
      { "href_matches": "/weekly/*" }
    ]},
    "eagerness": "moderate"
  }],
  "prerender": [{
    "source": "document",
    "where": { "href_matches": "/posts/*" },
    "eagerness": "moderate"
  }]
}
</script>
```

理由：
1. **与瓶颈匹配**：prefetch 只取 HTML（标签页 12 KB gzip），就能把 988 ms 的 p95 TTFB 提前到用户点击之前，成本远低于 prerender。
2. **用 `moderate` 而不是 `immediate`**：`immediate` 会无条件预取所有匹配链接，归档页 114 个标签链接会被批量拉取。`moderate` 只在悬停/接近视口时触发，避免浪费。
3. **prerender 只给文章页**：用户从列表点进文章的意图最明确；标签页之间反复切换用 prefetch 已足够。
4. **与现有风格一致**：giscus、Mermaid 都用「进入视口前 300px」的渐进式预取，这套规则是同一思路的延伸。
5. **无新依赖、可渐进增强**：不支持的浏览器退化成普通导航，不破坏功能。

配套两处小改：
- `palette.js:220` 的 `pointerenter` 预取加 `pointerdown`/`touchstart` 触发，覆盖触屏用户。
- 若 HTML TTL 按第十五节延长，预取到的旧 HTML 会留在浏览器缓存，需在发布后 Purge 标签/文章路径。

### 需要权衡的因素

1. **带宽浪费**：预取范围越宽命中率越高、浪费也越大。归档页是重灾区，必须限定路径 + `moderate`。
2. **缓存一致性**：边缘 TTL 变长 + 浏览器 prefetch 缓存 = 更新延迟。需要 Purge 流程配合，或浏览器 TTL 保持条件请求。
3. **与 View Transition 叠加**：prerender 激活时的快照与 120 ms 动画叠加，弱网下反而感觉「卡住」，建议弱网禁用 VT。
4. **统计口径**：prerender 页里的脚本可能在后台执行；现有 GoatCounter / Mermaid / giscus 都已有 `document.prerendering` 保护，新增预取目标也要保持这一点。
5. **浏览器覆盖**：Speculation Rules 目前主要是 Chromium；Safari/Firefox 用户没有预取收益，需要保证普通导航路径本身够快（这正是分层 TTL 的价值）。
6. **验证成本**：headless 环境下点击导航会被视图过渡与预渲染干扰，CDP 计时口径不可信（本次对照实验得到 10 s 级假 TTFB），必须靠真实浏览器或规范化脚本验证。

### 验证方式

1. CDP 订阅 `Preload` 域事件：`Preload.attemptSucceeded` / `prefetchWillBeUsed` / `prerenderWillBeUsed`，确认规则真的命中。
2. `chrome://speculation` 查看规则状态与命中率。
3. 在目标页读 `performance.getEntriesByType('navigation')[0].responseStart` 与 `transferSize`，命中 prefetch 时 TTFB 应显著低于未命中。
4. 对比实验需**用真实浏览器点击**（非 CDP 直接导航）、每目标 ≥20 次，输出 TTFB/FCP 的 p50/p95，而不是平均值。
5. 4G / RTT 150 ms 限速下复测，确认预取收益在弱网仍成立。
6. 回归：跑 `bash scripts/check-cache.sh` 与 `check-html.sh`，确认缓存与页面结构未被破坏。

## 十七、分层预取实施记录（2026-12-02 夜）

### 已实施

1. **`layouts/partials/custom_head.html`**：把原来单条 `prerender` + `href_matches: "/*"` 的规则替换为分层规则：
   - `prefetch`：`/tags/*`、`/posts/*`、`/weekly/*`，`eagerness: moderate`
   - `prerender`：仅 `/posts/*`，`eagerness: moderate`
   - 移除了原来对 `/*.xml`、`/*.json`、`/stats/*`、`/feed/*` 的排除项——新规则按路径白名单匹配，这些路径自然不会命中。
2. **`assets/js/palette.js:219–225`**：搜索索引预取从只监听 `pointerenter`（mouse）改为共用 `warmIndex()`，额外绑定 `touchstart`（`once` + `passive`），覆盖触屏用户。
3. **`MAINTENANCE.md`**：新增「站内预取规则」小节，写明不能用 `immediate`、不能恢复 `/*`，以及 TTL 延长后必须 Purge 已预取路径的缓存一致性约束。
4. **`DESIGN.md`**：第 6 项改为「分层预取」；把第 1241 行关于 `preload as=style` 的过时警告改写为当前事实（preload 与 stylesheet 凭据一致，实测只下载一次）。

### 验收

- Hugo 生产构建零报错；从构建产物提取 `speculationrules` 后 `JSON.parse` 通过，`prefetch` / `prerender` 两项路径与 eagerness 均符合要求。
- 浏览器 CDP 收到 `Preload.ruleSetUpdated` 事件，`sourceText` 包含新规则 → 浏览器成功解析（注：无头环境预加载被禁用，**这只验证语法，不验证激活**）。
- 产物 JS 中确认 `touchstart` 监听已绑定在搜索按钮上；另一处 `touchstart` 来自既有模块，非本次改动。
- 旧全站 `"/*"` 规则在产物中 0 处残留。
- `check-html.sh`：415 个 HTML、0 问题；模板无 `data-page-node-id` 污染。

### 仍需用户侧完成

- Cloudflare Dashboard 的**分层 TTL** 尚未配置（报告第十五节 P0-1），Cloudflare Web Analytics beacon 也仍在。
- 一旦延长 HTML 边缘 TTL，发布文章后必须在 Dashboard Purge `/tags/*` 与 `/posts/*` 路径；仓库无 `CF_API_TOKEN`，发布脚本不会代劳。
