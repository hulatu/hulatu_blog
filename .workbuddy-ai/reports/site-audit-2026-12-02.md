# 博客整体检查与审核报告

审核时间：2026-12-02 23:47–23:55 GMT+8
审核对象：`hulatu.com`，本地构建 `/tmp/blogbuild`（415 个 HTML）+ 线上抽样
方法：Hugo 生产构建、`check-html.sh`、`check-links.sh`（lychee）、全量图片/外链 HTTP 探测、CDP 可访问性与横向溢出检查、桌面/390px 移动端截图、元信息与 sitemap 解析

---

## 一、严重（影响线上体验或数据准确性）

### S1. Cloudflare Web Analytics 仍在加载，与 GoatCounter 重复

- **位置**：Cloudflare Dashboard（非仓库代码）；浏览器请求 `https://static.cloudflareinsights.com/beacon.min.js/vce701823e78c4301a35b7e07294d87301792088814092`
- **证据**：真实浏览器访问线上首页仍发出 1 个该请求；`curl` 原始 HTML 看不到，因为 Cloudflare 按请求特征注入。
- **影响**：多一个第三方连接与模块脚本，参与 `load` 事件；统计数据与自托管 GoatCounter 重复。
- **建议**：账户级 Web Analytics 与 Pages 项目级 Metrics **两处都设为 Disable**，然后 Purge `/`；用浏览器复查请求消失。

### S2. HTML 边缘缓存 TTL 过短，导航偶发长加载

- **位置**：Cloudflare Cache Rules，当前 Edge TTL = 300 秒。
- **证据**：线上 15 次导航 TTFB p50 364 ms / p95 988 ms / max 1136 ms；`curl` 20 次采样 TTFB 0.68–2.31 s，且 `cf-cache-status: HIT` 也会慢到 2.31 s。EXPIRED 样本 0.77–1.64 s。
- **影响**：标签页切换、站内跳转偶发 1–2 秒空白等待；页面本身渲染只要 28–108 ms。
- **建议**：分层 TTL —— 文章/标签/周刊路径 86400 s，归档/关于/跑步等 3600 s，首页与 feed 保持 300 s；Browser TTL 保持条件请求。配合 Purge 流程。

---

## 二、一般（功能/内容/文档问题，需处理）

### M1. 移动端完全看不到拼贴照片墙

- **位置**：`assets/css/custom.css:4422–4426`，`@media (max-width: 719px) { .hl-collage-wrap { display: none; } }`
- **证据**：390px 视口下 `.hl-collage-wrap` 计算样式 `display:none`，`.hl-collage` 宽高均为 0；1280px 下宽 680 / 高 340 正常。`/about/` 的短代码确实渲染了 15 张卡片，只是移动端不可见。
- **影响**：手机用户访问关于页时，整块生活相册缺失；文档也未登记这是有意隐藏。
- **建议**：二选一——① 改为响应式（小屏用 2 列网格或缩小卡片，保留 `.hl-collage` 的宽高比）；② 若确定有意隐藏，在 `MAINTENANCE.md` / `DESIGN.md` 登记原因。

### M2. 10 组页面标题重复

- **位置**：`categories/<名>/` 与 `tags/<名>/` 同名页面，以及 `tools/` 与 `categories/工具/`。例如「工具 | 胡拉图说」出现 3 次。
- **证据**：415 页扫描，10 组重复 title；canonical 各自正确且不同，所以不是重复内容惩罚。
- **影响**：搜索结果中多个页面标题无法区分，用户难以判断是分类还是标签；SEO 表达力下降。
- **建议**：在列表/term 模板按类型加前缀，如「分类：工具 | 胡拉图说」「标签：工具 | 胡拉图说」。

### M3. 文档与实现漂移（两处）

- **位置 A**：`DESIGN.md:1232` 仍写「把 `theme.css` + `custom.css` 拼成 `main.min.<hash>.css`」，实际 `custom_head.html:37` 还拼接了 `upgrade.css`。
- **位置 B**：`README.md:53`、`DESIGN.md:7/160/170/1023/1032/1121`、`content/map.md:37` 均写主题镜像只差「六处」且「其余逐字节一致」；本次优化删除了 `theme.css` 的 `transition: all`，但镜像 `themes/.../style.html` 未同步，现已产生第 7 处语义差异。
- **影响**：后续按文档同步上游时会漏改，或误判镜像一致性。
- **建议**：A 补齐 `upgrade.css`；B 要么同步镜像并登记为第 7 处，要么把文档表述改为「镜像仅作参考，生效副本是 `assets/css/theme.css`」。

### M4. 周刊 feed 页 description 过长且缺 og:description

- **位置**：`/feed/weekly/index.html`（415 页元信息扫描中唯一异常页）
- **证据**：description 356 字符（其余页均 ≤160），缺 `og:description`。
- **影响**：社交分享与搜索摘要可能被截断；影响轻微。
- **建议**：把 feed 页描述截到 160 字符内，并补 `og:description`。

---

## 三、建议（优化与验证项，非缺陷）

### L1. 分层预取尚未真机验证

- `custom_head.html` 的新规则（`prefetch` 给 tags/posts/weekly、`prerender` 仅 posts，均 `moderate`）已通过浏览器解析，但无头环境预加载被禁用，无法验证激活。
- 建议用桌面 Chrome 打开 `chrome://speculation` 或 CDP `Preload` 域事件，确认悬停标签链接时命中 prefetch。

### L2. 归档页仍有较大 HTML

- `/archive/` 未压缩 75.5 KB / gzip 21.3 KB，DOM 1066；折叠的 2025 年 10 篇仍在 HTML 与 DOM 中。
- 收益有限（约 2 KB gzip），可在 L1 验证后再决定是否做「旧年份点击时再取片段」。

### L3. 本次改动尚未上线

- 工作区包含归档折叠、视图过渡 120 ms、动画瘦身、分层预取等改动，均未 push；线上仍是旧版本。

---

## 四、通过项（已验证正常）

| 项目 | 结果 |
| --- | --- |
| 页面可达性 | 线上 `/`、`/archive/`、`/tags/ai/`、`/posts/`、`/categories/`、`/series/`、`/tools/`、`/run/`、`/about/`、`/style/`、`/privacy/`、`/feed/`、`/index.json`、`/sitemap.xml`、`/robots.txt`、`/map/`、`/donate/`、`/weekly/` 均 200；不存在的路径正确返回 404；`/tags/` 301 → `/archive/` 属既有设计 |
| 站内链接与锚点 | lychee 离线检查 1662 条 / 420 个唯一链接，0 错误 |
| 图片 | 390 个唯一图床 URL 全部 HTTP 200 |
| 外部链接 | 35 个唯一外链全部可达（含 301/302 跳转） |
| HTML 结构 | `check-html.sh`：415 个 HTML，重复 id / 同名 landmark / img 缺 alt / 标题跳级 / 重复 aria-label / 产物污染 / 打印字号 / 对比度问题均为 0 |
| 可访问性 | 首页/归档/文章页：按钮、链接、输入框均有可访问名称；无空标题；有 skip link；header/nav/main/footer 地标各 1 个（文章页 nav 3 个属正常） |
| 移动端排版 | 首页、归档、标签、文章、关于、跑步、风格、工具 8 页在 390px 下 `scrollWidth == innerWidth`，无横向溢出；截图核对无重叠/遮挡 |
| SEO 元信息 | 415 页均有 title/description/canonical/og:title/og:description/og:image/twitter:card/JSON-LD/lang/viewport；仅 feed/weekly 例外（见 M4） |
| sitemap / robots | sitemap 166 个 URL（146 posts、9 categories 等），robots.txt 声明 sitemap 正常 |
| JS 运行时 | 7 个代表页面无 JS 异常；本地 `/stats/*` 的 404 是 python 静态服务器不提供 Cloudflare Functions，线上对应接口均 200 |

---

## 五、处理优先级建议

1. **立即做（后台）**：S1 关闭 Cloudflare Web Analytics；S2 配置分层 TTL。
2. **本仓库内做**：M1 决定拼贴墙移动端策略；M2 标题加类型前缀；M3 同步文档；M4 截断 feed 描述。
3. **上线后验证**：L1 真机确认预取命中，再评估 L2。

---

## 六、Cloudflare 两项的复核（2026-12-03 10:30–10:38）

用户反馈 S1/S2 已在 Cloudflare 后台处理，实测复核：

### S1 已解决 ✅

真实浏览器（CDP + Helium）分别访问 `/`、`/archive/`、`/posts/2025/12/05/personal-profile/`，`Network.requestWillBeSent` 中 `cloudflareinsights` / `beacon` / `insights` 请求均为 **0**（首页 11 个请求、归档 6 个、文章 9 个）。后台两处关闭已生效，无需 Purge 也能确认。

### S2 未生效 ❌ —— 边缘 TTL 仍是 300 秒

- 响应头仍为 `cache-control: public, max-age=0, s-maxage=300, must-revalidate`；注意此头来自仓库 `_headers`，Cloudflare Cache Rule 覆盖 Edge TTL **不会改写**它，所以要看行为而非头。
- 对 `/tags/ai/` 连续 13 次采样（30 秒间隔，7 分钟），`cf-cache-status` 在 `age` 达到 **299** 后下一次即 `EXPIRED`，期间反复 `HIT → EXPIRED → age 归零`，没有任何一次 `age > 300`。若 86400 秒规则已生效，age 应持续增长。
- `scripts/check-cache.sh` 退出码 0，但判据是旧的 300 秒目标；首页 `age=184`、`HIT`，源站指纹与边缘副本不同，说明仍在 5 分钟重新回源。

**可能原因**：改的是 Browser TTL 而非 Edge TTL；Cache Rule 表达式没覆盖到（当前规则要求路径以 `/` 结尾，`/tags/ai/` 匹配但需确认 Deploy 已点）；改完没有 Deploy 或没有 Purge 旧副本。

**下一步**：Cloudflare Dashboard → Caching → Cache Rules，确认规则 `Edge TTL` 值为 86400（不是 Browser TTL）、表达式覆盖目标路径，点 Deploy，再 Purge 对应路径。验证方式：Purge 后 `curl -sI` 连续采样 `/tags/ai/`，确认 `age` 能超过 300 且保持 `HIT`。MAINTENANCE.md 第 5 节的 300 秒判据在规则真正生效前**仍应视为当前事实**，暂不改动。

### S2 根因确认（2026-12-03 10:50）

用户经 API 排查：Edge TTL 确为 `override_origin 86400`、v14 已部署、Purge 后干净重测 Age 仍卡在 300（15 次探测最高 103）。

**根因**：Cloudflare Cache Rules 是 **stackable** 的——官方文档（cache/how-to/cache-rules/order）原文："If several matching rules set a value for the same setting, **the value in the last matching rule wins**"。用户的规则顺序是「图床 → 内容 86400 → 固定页 3600 → 首页/feed 300」，而 `/tags/ai/`、`/posts/*`、`/archive/` 带尾斜杠**同时命中** 300 秒兜底规则（`ends_with "/"`）和 86400/3600 规则——排最后的 300 规则把 `edge_ttl` 参数覆盖回去了。

**修复**：调整规则顺序为「宽泛在前、具体在后」：图床 → 首页/feed 300（兜底）→ 固定页 3600 → 内容 86400（最具体，最后）。关于表达式笔误：审核时从粘贴文本中看到疑似前导空格（`" /archive"` 等），后经用户 `repr()` 逐字节验证 **API 存储是干净的**，属粘贴引入的误判；仍按干净写法重写了一遍，此教训是核对表达式要看原始字节而非粘贴文本。

另确认：`override_origin` 会忽略源站 Cache-Control（含 `s-maxage`），响应头仍显示 `s-maxage=300` 是正常现象、不代表边缘 TTL，所以 `_headers` 不需要为此改动。

### S2 已解决 ✅（2026-12-03 11:00）

用户把规则重排为 v15（图床 31536000 → 首页/feed 300 → 固定页 3600 → 内容 86400，宽泛在前、具体在后）并 Purge + seed `/tags/ai/` 后探测：**Age 破 300 一路涨**——MIA 副本三次命中 age 337 → 430 → 482 全程 HIT，其他 POP 均 HIT。分层 TTL 生效，S1 + S2 两项严重问题至此全部关闭。

**遗留动作**：
- `_headers` 补丁确认**不需要**，仓库保持原样（用户已确认不用）。
- `MAINTENANCE.md` 第 5 节已改写为分层 TTL 事实：stackable 顺序原则、生效值表、`age` 判据、发布后 Purge 约束。
- 新的发布纪律：发文章后要 Purge `/posts/*`、`/tags/*`、`/weekly/*`（86400 副本）和 `/archive/` 等（3600 副本）。
