---
# 标题最后再写：从正文里挑最有吸引力的一个点，格式固定为
# #N 发条周刊 | 主题钩子
# 编号和刊名在前，保留系列感；钩子在后，尽量出现具体产品名、场景或数字。
title: "#N 发条周刊 | 主题钩子待定"
date: {{ .Date }}
lastmod: {{ .Date }}
slug: ""
summary: ""
description: ""
categories: ["周刊"]
tags: [""]
comments: true
draft: true
# 导读四个板块（显示顺序固定）：
#   observe → 本周生活
#   idea    → 本周思考
#   read    → 本周看到
#   use     → 本周发现
# 四行都填满，导读才会完整显示四块；空值整行不输出。
brief:
  observe: "一句话说清这周的生活"
  idea: "一句话说清这周在想什么"
  read: "一句话说清看到的内容"
  use: "一句话说清发现的东西"
---

<!--
发条周刊：松一松、紧一紧，一周一圈；不急、不停，一直走！

导读卡片由 frontmatter.brief 自动渲染，正文里不用再写 HTML。
四个 key 固定：observe / idea / read / use；显示名由 partial weekly-brief.html 决定，
要改「本周生活」这类文字，改那一个 partial，frontmatter 的 key 不用动。
-->

## 本周生活



## 本周思考



## 本周看到



## 本周发现



## 结尾

> 这周聊了 AI 和思考。想问问你：**有没有哪个决定，是你后来才发现"其实是 AI 替我做的"？** 欢迎留言，我会挑几条放进下一期。
>
> 下周见。
