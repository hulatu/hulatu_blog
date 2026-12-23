# 胡拉图说

个人博客：[hulatu.com](https://hulatu.com/)。记录生活、思考、跑步与写作，也分享 Mac、AI 和效率工具。

## 技术栈

- Hugo 0.172，静态构建，Cloudflare Pages 托管。
- 没有主题：模板在 `layouts/`，样式按页面族拆在 `assets/css/`，构建时合并内联，脚本在 `assets/js/`。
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

## 常用命令

```bash
bash scripts/new-post.sh posts/标题     # 新建文章
bash scripts/new-post.sh weekly/周刊-N  # 新建周刊
bash ./publish.sh "提交信息"             # 同步派生数据、提交并推送
bash ./deploy.sh                         # 干净构建 + 链接检查
```

`publish.sh` 会依次同步拼音锚点、lastmod、图片尺寸、图片主色和分享卡，然后跑发布前校验（构建 + 内容 / 链接 / HTML / 拼音）；校验不过就不提交。通过后只提交白名单路径并推送，Cloudflare Pages 自动构建。

完整的目录说明、发布链路、模板地图、已知的坑和验收清单都在 [MAINTENANCE.md](MAINTENANCE.md)；视觉规范在 [DESIGN.md](DESIGN.md)。本文件只保留「怎么跑起来」。

## 许可

文章内容采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)；代码可参考，转载内容请注明来源。
