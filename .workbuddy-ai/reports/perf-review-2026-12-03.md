# 博客「打开速度」复审报告（2026-12-03）

范围：首次加载（体积 / 渲染阻塞 / 缓存）、页面内交互（点击 / 滚动 / 输入）、站内跳转（路由切换 / 预加载）。
对象：`hulatu.com` 线上（`497d297`，部署于 03:15 GMT）+ 仓库源码。前序记录见 `perf-audit-2026-12-02.md`，本报告只写「仍值得做」的项。

## 测量口径

- 网络：`curl` 响应头与 TTFB 采样；无头 Chromium（Helium）+ CDP，**4× CPU 降速**模拟中低端设备。
- ⚠️ 本机经代理出口，`remote_ip=127.0.0.1`，接入点在 LAX / HKG 之间漂移。**绝对延迟反映的是代理链路，不是国内直连**；同一次会话内的相对比较可用。
- 每个场景独立浏览器实例 + 独立 profile；冷加载禁用 HTTP 缓存。
- 无头环境里 Speculation Rules 的预加载被禁用，**预取 / 预渲染是否真的触发未能实测**。
- 主题切换（View Transition）一跑就触发环境 SIGTERM，两项各试 2 次都没拿到数据，该项只有代码层判断。

---

## 一、已确认做对、不需要再动的项

| 项 | 实测 |
| --- | --- |
| 渲染阻塞 | 首页零阻塞资源：关键 CSS 内联，完整 CSS 走 `preload → onload`，全部 JS `defer`。文章页冷加载时完整 CSS 在代理上卡了 6.7 s，LCP 仍是 2.6 s（TTFB 2.0 s），说明绘制不等 CSS |
| 首屏 | 首页冷加载 LCP 412 ms / CLS 0（4× 降速）；文章页 CLS 0.0057 |
| 滚动 | 文章页程序化滚完整页：**0 条长任务**。目录跟随走 IntersectionObserver + rAF，阅读进度 / 回顶按钮走 `scroll-timeline`（合成器驱动） |
| 输入 | 搜索框逐字过滤：同步耗时 0 ms，DOM 更新 4–12 ms（4× 降速下） |
| 静态资源缓存 | CSS / JS 指纹 + `immutable` 生效；热跳转时 CSS、JS、manifest、`count.js` 全部命中磁盘缓存（0–40 ms） |
| HTML 分层边缘 TTL | 已生效：`/archive/`、文章、标签、`/about/` 的 `age` 到 2235 仍 `HIT`；首页 `age` 193 `HIT` |
| 每页请求数 | 首页自有请求 7 个；无第三方渲染阻塞脚本 |

---

## 二、问题清单（按优先级）

### P0-1 搜索索引 `/index.json` 从不进边缘缓存，且体积偏大

- **当前表现**：命令面板本身 21–31 ms 就画出来，但结果要等索引：实测 401–2018 ms，`curl` 最差一次总耗时 8.06 s。
- **瓶颈原因**：
  1. 采样 8/8 次 `cf-cache-status: DYNAMIC`。`.json` 不在 Cloudflare 默认缓存扩展名里，`_headers` 写的 `s-maxage=300` 不会让它变成可缓存；每次冷开搜索都回源。
  2. 体积 147.6 KB / gzip 65 KB，其中关键词字段 `k` 占 62%（90.5 KB，平均每篇 19 条，最长单条 169 字），引用字段 `d` 占 17%。
- **优化方向**：
  1. Dashboard 加一条 Cache Rule：`http.request.uri.path eq "/index.json"` → Eligible for cache，Edge TTL 1 天。索引只在发布时变化，发布流程里一并 Purge。
  2. `layouts/index.json`：`k` 只留 ≤ 24 字的条目且每篇最多 8 条，`d` 截到 100 字。
- **预期收益**：边缘命中后冷开搜索从 0.4–8 s 降到一次边缘往返（本链路约 0.3–0.5 s）；裁剪后 147.6 → 68.2 KB、gzip 65 → 30.5 KB（−53%），下载和 `JSON.parse` 同比例缩短。≤ 12 字的关键词占 83%，命中率基本不受影响。
- **代价**：模板改 10 行 + 一条后台规则。注意 `MAINTENANCE.md` 明确「索引只在面板第一次打开时拉」，本项不改变这个约定。

### P0-2 站内跳转每跳仍要一次 HTML 往返，预加载是否生效未经真机确认

- **当前表现**：热缓存下 5 跳 HTML TTFB 272–450 ms（另有 1 次 30.9 s 的代理离群值），传输 300 B（304）或 12–21 KB（首次访问）。渲染本身只占其中 100–560 ms（4× 降速）。
- **瓶颈原因**：
  1. HTML 是 `max-age=0, must-revalidate`，浏览器对访问过的页面也必须条件请求，所以每跳至少 1 个 RTT。
  2. 仓库里的 Speculation Rules（`/tags/*`、`/posts/*`、`/weekly/*` prefetch，`/posts/*` prerender，均 moderate）正是为了隐藏这个 RTT，但无头环境里 `disabledByPreference`，规则被解析了却没法验证激活。返回操作此前已验证命中 bfcache，是瞬时的。
  3. 冷接入点：新部署或换接入点后 `EXPIRED / MISS` 要 0.93–1.46 s。个人站流量小，每个接入点的副本都容易冷。
- **优化方向**：
  1. 先验证：真机 Chrome 打开 DevTools → Application，看 Preloading / Speculation rules 面板（名称随版本不同），悬停文章链接 200 ms 后确认出现预渲染条目。没有就要查原因。
  2. 可选：给 `/posts/*` 设 Browser TTL 覆盖（例如 1 小时）。文章发布后很少改动，Purge 纪律已有，回访已看过的文章可以 0 往返。
  3. Dashboard 确认 Smart Tiered Cache 已开（免费）：接入点副本过期时先问上层，不直接回源。
- **预期收益**：预渲染命中时跳转接近瞬时；Browser TTL 覆盖后回访省 1 个 RTT；Tiered Cache 压低冷接入点的长尾。第 1 项零成本，应当先做。

### P1-1 阅读数接口 `/stats/views` 不进缓存

- **当前表现**：每篇文章页都请求一次，`DYNAMIC`，TTFB 1.1–1.9 s（3/3 次）。阅读数在正文出来约 2 s 后才补上。
- **瓶颈原因**：函数响应带 `s-maxage=300`，但没有 Cache Rule 让 `/stats/*` 可缓存，每次都穿透到 GoatCounter 上游。
- **优化方向**：加 Cache Rule：路径以 `/stats/views` 开头 → Eligible for cache，Edge TTL 5 分钟。`views.js` 顺带加 `document.prerendering` 判断，预渲染阶段不发请求。
- **预期收益**：阅读数出现时间约缩短 4 倍；每次预渲染少一次上游调用。

### P1-2 关键 CSS 是全站并集，非文章页带着用不到的规则

- **当前表现**：每页内联 29.2 KB 关键 CSS，占首页 HTML（41.7 KB）的 70%。首页用不到的部分：目录 3.7 KB、代码高亮配色 3.2 KB、邮箱组件 2.4 KB，合计约 9 KB。
- **瓶颈原因**：`gen-critical-css.mjs` 取 6 类页面 × 3 视口 × 明暗主题的并集。内联内容不进 HTTP 缓存，每次导航重新下载并重新解析。首帧渲染期有一条 473 ms 的长帧（4× 降速，约等于真机 120 ms），HTML 解析和 29 KB 样式编译是主要成分。
- **优化方向**：生成脚本按模板类型输出 2–3 份（列表页 / 文章页 / 其余），模板里按 `.Kind` 选择。冷加载首次访问保持现在的表现不变。
- **预期收益**：每页少约 9 KB 原始体积（gzip 约 2.5–3 KB），首帧样式计算略降。收益明确但不大，排在接口缓存之后。

### P1-3 Cloudflare 注入的两样东西增加了每页成本

- **当前表现**：
  1. 每个页面都多一个 `/cdn-cgi/speculation` 请求（151 B，不缓存，实测 375–870 ms 才返回）。内容是 Speed Brain 注入的 `prefetch: /*`，eagerness conservative。它不阻塞渲染。
  2. 冷加载时多一个 `challenge-platform/jsd` 脚本（16 KB + 1.2 KB 上报），加载后产生一条 135–289 ms 的长任务（4× 降速，约等于 35–70 ms）。
- **瓶颈原因**：都是 Dashboard 开关，不在仓库里。Speed Brain 的 `/*` 规则与仓库里精选的规则重叠，同一链接会被两套规则命中。
- **优化方向**：
  1. Speed → Optimization：Speed Brain 与仓库规则二选一。保留仓库那份（范围可控、已排除 feed / json），关掉 Speed Brain，可少一个请求、少一套规则。
  2. Security → Bots：确认 JavaScript Detections 是否需要。无头浏览器可能被当成机器人而拿到更重的挑战脚本，**这一项的真实开销要在正常浏览器里复测**再决定。
- **预期收益**：每页少 1 个网络请求；冷加载少 17 KB 和加载后的一条长任务。属于小而确定的收益。

### P2-1 文章页 4 个独立 JS 文件

- **当前表现**：`site`、`views`、`giscus`、`code-copy`（有脚注时再加 `footnote`）各自带指纹，全部 `defer`。冷加载要 4 个并行请求，每个在代理上 0.75–1.4 s；热加载全部命中缓存，无影响。
- **优化方向**：把 `views.js`（0.5 KB）、`code-copy.js`（0.9 KB）、`giscus.js`（1.5 KB）合并成一份 `post.js`，或直接内联进文章模板。
- **预期收益**：只改善冷加载的首访，少 3 个请求；不影响 FCP。优先级低。

### P2-2 归档页年份展开用 `block-size` 做动画

- **当前表现**：`details::details-content` 对 `block-size` 做 0.26 s 过渡。归档页 2026 年那组有 104 篇，展开时每帧都要重排整个列表。
- **瓶颈原因**：`block-size` 不是合成器属性，动画期间逐帧布局。
- **优化方向**：对 `.archive-year` 关闭高度过渡（直接展开），保留小 `<details>`（移动端目录、标签）的动画。
- **预期收益**：低端手机上展开 104 篇的那一组更干脆。**本项是从 CSS 推断的，没有实测数据**，需要单独决策。

### P2-3 已知的小项

- `favicon.svg` 13 KB（br 6 KB），是描摹路径，SVGO 降精度可省约 2 KB。
- `/manifest.webmanifest` 也是 `DYNAMIC`，346 B，可并入 P0-1 那条规则。

---

## 三、优先级汇总

| 优先级 | 项 | 改动位置 | 预期收益 |
| --- | --- | --- | --- |
| P0 | `/index.json` 边缘缓存 + 裁剪 | Dashboard 规则 + `layouts/index.json` | 冷开搜索 0.4–8 s → 约 0.3–0.5 s；体积 −53% |
| P0 | 真机验证预渲染，再决定 Browser TTL / Tiered Cache | Dashboard | 验证零成本；命中后跳转接近瞬时 |
| P1 | `/stats/views` 边缘缓存 | Dashboard 规则 + `views.js` | 阅读数出现快约 4 倍 |
| P1 | 关键 CSS 按模板拆分 | `gen-critical-css.mjs` + `custom_head.html` | 每页约 −9 KB 原始 / −3 KB gzip |
| P1 | 关 Speed Brain、复核 JS Detections | Dashboard | 每页 −1 请求；冷加载 −17 KB |
| P2 | 文章页 JS 合并 | 模板 | 冷加载 −3 请求 |
| P2 | 归档年份展开去动画 | `custom.css` | 低端机展开更干脆（未实测） |

---

## 四、本次没能确认的

- Speculation Rules 的预取 / 预渲染激活效果（无头环境禁用）。
- 主题切换（View Transition）的实际耗时（环境 SIGTERM）。
- 国内直连网络下的真实 TTFB 分布。本次全部测量走代理，绝对值偏高。
- Cloudflare 注入脚本在正常浏览器里的体积。无头环境可能被区别对待。

## 五、复测方法

- `/index.json`：`curl -s -o /dev/null -D - https://hulatu.com/index.json | grep -Ei 'cf-cache-status|age'`，连续几次应出现 `HIT` 且 `age` 递增。
- `/stats/views`：同上，带 `?path=/posts/…/`。
- 预渲染：真机 DevTools → Application → Preloading。
- 探针脚本留在 `/tmp/perfprobe/probe.mjs`（Node 22 + 内置 WebSocket，无依赖），场景名 `home` / `post` / `search` / `warm-nav`。

---

## 六、P0-1 仓库部分实施记录（2026-12-03 中午）

`layouts/index.json` 已改：关键词 `k` 每篇最多 12 条、单条 `strings.Truncate 24`（截断不丢弃），引用 `d` 从 300 字截到 100 字（`strings.Truncate 100 "…"`）。

**为什么改成「截断 + cap 12」而不是初版的「丢弃长词 + cap 8」**：用新旧索引跑命令面板同样的四级打分，对比 20 个查询词的用户可见前 10 条结果：

| 方案 | gzip 体积 | 前 10 条与旧版完全一致 | 备注 |
| --- | --- | --- | --- |
| 不裁（线上现状） | 65.0 KB | 20/20 | 基准 |
| 只截 d 到 100 | 59.3 KB | 17/20 | 召回损失全部来自 d（引用层） |
| 截 24 字、cap 16 | 46.0 KB | 12/20 | |
| **截 24 字、cap 12（已采用）** | **38.8 KB** | **10/20** | 其余查询 7–9/10 重合，丢的都是低优先级「相关」层 |
| 丢弃长词、cap 8（初版，已弃） | 30.5 KB | 8/20 | "Hugo" 1/4、"卡片" 0/2，伤召回明显 |

结论：体积收益与召回损失强相关；边缘缓存规则才是延迟的主要修复，裁剪是次要的、可逆的。要调松紧只改 `layouts/index.json` 里的两个数（`12` 与 `24`）。

**构建验证**：`hugo --gc --minify` 0 报错；产物 87.2 KB / gzip 38.8 KB（原 147.7 / 65.0）；146 篇全部仍有关键词（初版有 3 篇为 0）；`d` 最长 101 字符；`k` 单条最长 24 字。

**文档同步**：`MAINTENANCE.md` 第 0 节「站内搜索」行、`DESIGN.md` 第 8.7 节与第 3 节两处描述、`static/_headers` 末尾注释（说明 `.json` 不是默认可缓存扩展名、边缘缓存归后台规则管）。

## 七、两个 P0 的后台操作清单（Cloudflare Dashboard，仓库改不了）

### P0-1 后台：让 `/index.json` 进边缘缓存

1. Dashboard → 选 `hulatu.com` 域 → **Caching → Cache Rules → Create rule**。
2. 表达式（Editor 手写）：
   `(http.host eq "hulatu.com" and http.request.uri.path eq "/index.json")`
3. Cache settings：
   - **Cache eligibility: Eligible for cache**（关键一步，`.json` 不在默认缓存扩展名里）
   - **Edge TTL: Override origin → 1 day**（索引只在发布时变化）
   - Browser TTL 保持默认 Respect origin（浏览器仍每次条件请求，不吃过期索引）
4. 规则顺序放到**最后**（stackable 规则后者胜出；它不与现有四条重叠，放最后最保险）→ Deploy。
5. 验证：`curl -s -o /dev/null -D - https://hulatu.com/index.json | grep -Ei 'cf-cache-status|^age'` 连续几次，出现 `HIT` 且 `age` 递增即生效。
6. **发布纪律**：规则生效后，每次发文章后 Purge 一次 `/index.json`（索引内容会变）。仓库里没有 token，publish.sh 不会代劳。

### P0-2：预渲染真机验证 + 两个可选开关

1. **验证预渲染**（零成本，先做）：真机 Chrome 打开博客 → DevTools → Application 面板 → **Preloading**（部分版本在 Frames 下的 Speculation rules 区）。悬停任意文章链接约 300 ms，应出现对应 URL 的条目，状态从 `Not triggered` → `Prerendering`/`Ready`；随后点进去，跳转应是瞬时的。需要较新的 Chrome / Edge；Firefox 和 Safari 不支持这套规则。
   - 若一直 `Not triggered`：确认没有在无痕窗口、DevTools 没开着 Disable preload 选项，再对照 `custom_head.html` 末尾的 speculationrules 与 Cloudflare 注入的 `/cdn-cgi/speculation`（Speed Brain）是否冲突。
2. **Smart Tiered Cache**（免费，建议开）：Caching → **Tiered Cache** → 选 Smart。接入点副本过期时先问上层节点而不是回源，压低个人站最怕的「冷接入点长尾」。
3. **Browser TTL 覆盖（可选，默认建议不动）**：在「内容 86400」那条规则里把 Browser TTL 改成 Override → 1 小时，回访已看过的文章 0 往返。代价：**Purge 清不掉浏览器缓存**，改过的文章最多 1 小时内老访客看到旧版。博客改动频率低的话可以接受，改完在发布纪律里加一句「改文章 ≠ 发新文章时也要想想这条」。

---

## 八、追加变更（2026-12-03 12:15，用户决策）：索引改为只检索标题 + 开头摘要

用户看了第六节的召回数据后拍板：不折中，直接改成「只检索开头的摘要」。第六节的截断方案被此变更**取代**。

- `layouts/index.json`：字段只留 `t/u/g/d`；`d` = front matter `description`（文章开头渲染成「摘要：」的那行），缺省回落 `.Summary | plainify`，`strings.Truncate 150 "…"`。
- `assets/js/palette.js`：`loadIndex()` 删掉 `headings/keywords` 映射；打分从四级改为两级（标题 4 > 摘要 1），删掉 `arrayHit`；摘要命中的胶囊从「引用 · …」改为「**摘要 · …**」。
- 体积：147.7 → **48.4 KB**（gzip 65.0 → **20.2 KB**，−69%），比任何裁剪方案都小。
- **召回代价（必须知道）**：20 个测试词里 9 个不再有结果——正文里提过但标题和摘要里没有的词（GoatCounter、Notion、参考文献、卡片等）搜不到了；标题/摘要命中的查询基本不受影响（"跑步" 5/6、"综述" 5/6）。想兜底：在 `palette.js` 里给 tags 加一层匹配，或在模板里恢复 `k` 字段。
- 附带影响：`render-blockquote` 的「callout 保持 `<blockquote>`、标题用 `<b>`」约束原本是为索引关键词服务的，现在无消费者，文档标注「暂按惯例保留」。
- 文档同步：MAINTENANCE.md 第 0 节搜索行、DESIGN.md 第 3 节 / 8.7 节 / 模板表 / 渲染钩子表、README.md 功能表。
- 验证：`hugo --gc --minify` 0 报错；`check-html.sh` 415 个 HTML 0 问题；新 `site.min` 指纹含「摘要 · 」且无 `hitKind`/`arrayHit` 残留；`index.json` JSON 解析通过、`d` 最长 151 字、0 空摘要。
- 边缘缓存规则（第七节 P0-1 后台部分）**仍然需要**：体积小了不解决 `DYNAMIC` 不缓存的问题。

### 9.1 追加（12:35，用户反馈）：结果胶囊不显示摘要

用户要求右侧胶囊保持旧版内容（日期 / 栏目），摘要只用于匹配。`palette.js` 已改：删掉「摘要 · …」覆盖分支与 `snippet()`（已无消费者），胶囊恒为 `date || section`；排版不变。构建 0 报错，新产物无 `snippet/hitKind/arrayHit` 残留、无「摘要 · 」字样。

---

## 九、上线复查（2026-12-03 12:24–12:35，`2784ef3` 已部署）

- 新构建已上线：`/?cb=时间戳` 绕缓存取到新指纹 `site.min.2fa4aab0…`；`/index.json` 已是新内容（146 条，字段 `t/u/g/d`，20.2 KB）。
- **P0-1 后台部分用户已做并验证生效**：`/index.json` 连续采样 `HIT` 且 `age` 409 → 429 → 450 → 801 递增，确认 Edge TTL 超过 300 s（1 天规则生效）。P0-1 整体关闭 ✅。
- 新面板线上端到端验证（4× CPU 降速）：面板首绘 165 ms；逐字过滤正常；索引一次 21.7 KB、resp 1.18 s（代理链路）。产物无异常。
- 复查时仍存在的项（即第 2~3 节里未关闭的）：`/stats/views` 仍 `DYNAMIC`；Speed Brain 仍在注入 `prefetch: /*`（`/cdn-cgi/speculation` 每页一个请求）；`challenge-platform/jsd` 仍在（16 KB + 冷加载长任务）；关键 CSS 仍为全站并集 29.2 KB；文章页 4 个 defer JS；归档年份高度动画；favicon.svg 13 KB；预渲染真机验证未做。

