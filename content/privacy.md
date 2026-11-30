---
title: "隐私政策"
description: "胡拉图说的隐私政策：本站不收集个人身份信息，不写入追踪 Cookie。这里说明访问日志、评论系统与统计工具各自会处理哪些数据，以及你有哪些选择。"
noindex: true
date: 2026-09-19T00:00:00+08:00
draft: false
---

本站是个人博客，不提供账号注册，也**不会主动收集你的姓名、电话、邮箱等个人身份信息**。下面说明访问本站时会涉及的数据处理。

本政策适用于 `hulatu.com`（含 `www.hulatu.com`）与图床域名 `img.hulatu.com`。

## 本站自身的数据处理

- **访问日志**：托管平台会自动记录访问请求（IP 地址、访问时间、浏览器类型、访问页面等），用于保障服务稳定与安全。这些日志由托管平台 Cloudflare 保存，本站不自行读取或二次利用。
- **深浅色**：默认跟随操作系统的浅色 / 深色设置；导航右侧有 `☾/☀` 按钮，可手动切换。
- **本地存储**：本站自身**不使用 Cookie**；只在浏览器 LocalStorage 里写一个键 `hl-theme`，用来记住你选的深浅色。它不会上传到服务器，也不会用于统计或广告。全站搜索面板不保存历史记录，也不写 LocalStorage。

## 第三方服务

本站使用以下第三方服务。它们可能按照各自的隐私政策处理数据，请以官方政策为准。

### 托管平台

主站托管在 Cloudflare Pages：

- Cloudflare Pages（`hulatu.com`）：<https://www.cloudflare.com/privacypolicy/>

### 访问统计

本站使用 GoatCounter 进行隐私友好的轻量访问统计，用于了解文章的浏览情况。它不记录是谁访问的，也不需要登录，默认不依赖 Cookie。

统计请求会先发到本站的 `hulatu.com/stats/`，再由本站转发给 GoatCounter。转发时只带上页面地址、来源页（Referer）和浏览器标识（User-Agent），用来区分来源与设备；你的 IP 地址不会被转发，GoatCounter 看到的是 Cloudflare 的地址。因为请求走的是本站域名，部分广告 / 隐私拦截插件不会拦截它。如果你不希望被统计，可以在浏览器里开启「请勿跟踪」或 Global Privacy Control，或者直接屏蔽 `hulatu.com/stats/*`。

文章页会显示这篇文章的累计阅读数，数字来自 GoatCounter 的聚合计数。开启「请勿跟踪」或 Global Privacy Control 时，阅读数也不会加载；屏蔽 `hulatu.com/stats/*` 后同样不显示，文章本身不受影响。

- GoatCounter：<https://www.goatcounter.com/help/privacy>

### 评论系统 giscus

文章评论使用 giscus，评论内容存储在 GitHub Discussions（仓库 `hulatu/hulatu_blog`）。加载评论时，浏览器会请求 `giscus.app` 与 GitHub 的接口。

- 不登录 GitHub 也可以浏览评论；**发表评论或点赞需要 GitHub 账号**，这一过程由 GitHub 处理你的账号信息。
- giscus 可能在浏览器本地存储（LocalStorage）中保存主题等偏好；当你在 giscus 内登录 GitHub 时，GitHub 可能在 `github.com` 域名下设置自己的 Cookie。
- giscus 项目：<https://giscus.app>
- GitHub 隐私政策：<https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement>

### 图片与静态资源

文章图片主要托管在自有域名 `img.hulatu.com`，属于本站自有资源，不向第三方传输你的浏览信息。

### 嵌入视频

少数文章嵌入了腾讯视频的播放器（`v.qq.com`）。打开这些文章时，浏览器会向腾讯视频请求播放器，腾讯可能记录访问信息并设置自己的 Cookie。没有嵌入视频的文章不会产生这类请求。

- 腾讯隐私政策：<https://privacy.qq.com/>

### 外链

某些文章内容会链接到外部网站（如微信公众号、YouTube、B 站、知乎等）。点击外链跳转后，你的信息由对应网站处理，请参考其各自的隐私政策；本站无法控制这些外部站点。

## 评论内容的处理

- 你发表的评论会公开显示在对应文章下方。
- 删除评论需通过 GitHub 账户完成；如需协助删除，可通过文末邮箱联系我。

## 你的权利

由于本站不主动收集个人身份信息，我无法也不打算基于这些数据识别你。若你对第三方（Cloudflare、GoatCounter、GitHub）处理的数据有疑问或想行使相关权利，可直接联系对应服务方；我也可以协助说明本站的接入方式。

## 联系方式

如对本隐私政策有疑问，可通过邮箱联系：`hello@hulatu.com`。

## 政策更新

本页面可能随网站功能变化而更新，更新后仅在本页面说明，不另行通知。

- 2026-11-30：补充文章页阅读数的说明。
