# 布朗尼蛋糕的博客

基于 [Hexo](https://hexo.io/) 重构的个人博客，视觉风格参考 [blog.lyc8503.net](https://blog.lyc8503.net/)：等宽字体、绿色强调色、右侧目录与代码高亮，支持深色 / 浅色两套配色。

## 本地运行

```bash
npm install
npm run start
```

打开 <http://localhost:4000/>。修改文章或主题后浏览器刷新即可，Hexo 会自动重新生成。

生成静态文件：

```bash
npm run build   # 输出到 public/
```

## 目录结构

```
_config.yml              # 站点配置（标题、描述、URL、永久链接等）
source/
  _posts/                # 文章 Markdown 与同名图片目录
  images/                # 站点图片（头像等）
  about/                 # 关于页
  links/                 # 友链页
  talks/                 # Talk 页与发布的 BrownieSlide（静态 HTML）
  _data/talks.json       # Talk 列表数据
  tags/                  # 标签云页
  categories/            # 分类页
  search/                # 搜索页
tools/
  publish-talk.mjs       # 发布 BrownieSlide 的脚本
themes/lyc/
  _config.yml            # 主题配置（导航、首页介绍、版权）
  layout/                # EJS 模板
  source/css/style.css   # 深色模式样式
  source/css/light.css   # 浅色模式样式（cactus light 配色）
  source/js/main.js      # 主题切换、目录、代码复制、搜索等脚本
  source/lib/            # 本地化的 Font Awesome 与 MathJax
```

## 常用修改

- **站点标题 / 副标题 / 描述**：编辑根目录 `_config.yml` 的 `title`、`subtitle`、`description`。
- **首页自我介绍、导航**：编辑 `themes/lyc/_config.yml`。
- **深色 / 浅色配色**：深色在 `themes/lyc/source/css/style.css`，浅色在 `themes/lyc/source/css/light.css`。右上角的按钮会记住访客的选择（localStorage），默认深色。
- **友链**：编辑 `source/links/index.md` 中的卡片。
- **关于页**：编辑 `source/about/index.md`。
- **Talk 页**：底栏导航项在 `themes/lyc/_config.yml`，列表数据在 `source/_data/talks.json`，页面模板是 `themes/lyc/layout/talks.ejs`。

## 写文章

在 `source/_posts/` 新建 Markdown 文件（文件名会成为 URL）：

```markdown
---
title: 文章标题
date: 2026-10-23 12:00:00
tags: [技术, 学习]
mathjax: true
---

正文……
```

- 需要数学公式时在 front-matter 加 `mathjax: true`，支持 `$...$` 与 `$$...$$`。
- 图片放在与文章同名的文件夹中，例如 `source/_posts/文章标题/图片.png`，然后在正文中使用：

```markdown
<figure>
  {% asset_img 图片.png 图片说明 %}
  <figcaption>图片说明</figcaption>
</figure>
```

- 文章的 `tags` 会显示在标签页；也可以添加 `categories` 字段使用分类页。

## 发布 Talk（BrownieSlide）

底栏的 **Talk** 指向 `/talks/`，里面列出所有已发布的讲稿，点击标题直接打开对应幻灯片。

1. 在 BrownieSlide 项目里改好 `slides.md`。封面第一行的一级标题会作为 Talk 标题。运行 `npm run build`，或在网页编辑器里导出新的 `BrownieSlide.html`。
2. 回到博客目录，运行发布脚本：

   ```powershell
   npm run talk -- --slug essential-computer-knowledge
   ```

   - 默认从博客同级的 `../BrownieSlide` 读取 `BrownieSlide.html` 和 `assets/`。新讲稿的日期取当天；重复发布同一个 `slug` 时保留原日期。
   - 项目在别处时，用 `--project` 指定；想覆盖标题或日期时，加 `--title`、`--date`：

   ```powershell
   node tools/publish-talk.mjs --project "D:\slides\my-talk" --slug my-talk --title "标题" --date 2026-12-25
   ```

   - 脚本会检查讲稿里引用的每个 `assets/...` 是否存在，然后复制整套 `assets/`，把 HTML 写到 `source/talks/<slug>/index.html`，并更新 `source/_data/talks.json`。
3. 本地预览 `npm run start`，打开 <http://localhost:4000/talks/> 检查。
4. 提交并推送到 `hexo-source` 分支，GitHub Actions 会自动构建和部署。

幻灯片是独立的静态 HTML，`_config.yml` 的 `skip_render` 已把 `talks/*/index.html` 和 `talks/*/assets/**` 排除在 Hexo 渲染之外，只做原样复制。`assets/` 必须随 HTML 一起部署：BrownieSlide 只内嵌 `assets/` 第一层的图片，子目录（如本例的 `assets/lec1/`）会保留为相对路径引用。

## 部署

当前线上地址：<https://bluemicro233.github.io/>

- 源码在 `hexo-source` 分支，部署后的静态站点在 `main` 分支。
- 推送到 `hexo-source` 后，`.github/workflows/deploy.yml` 会自动执行 `npm ci`、`hexo generate`，并把 `public/` 覆盖推到 `main`（每次使用全新的孤儿提交，避免旧内容留在历史里）。
- 本地手动部署：`npm run build`，然后把 `public/` 的内容提交到 `main`。
- 修改站点域名时同步修改 `_config.yml` 的 `url`。

> 部署时请确保服务器为 `.xml` 文件返回 `charset=utf-8`（Nginx 可配置 `charset utf-8;`）。本地 `hexo server` 已通过 `themes/lyc/scripts/server.js` 自动补上，否则部分浏览器直接打开 `atom.xml` 时会按 Latin-1 解码而显示乱码。

## 数学公式

支持 `$...$`、`$$...$$`、`\(...\)`、`\[...\]`，显示公式不需要手动包 `<div>`；行内矩阵可以跨行书写，`\\` 不会被 Markdown 破坏。页面中检测到公式时会自动加载 MathJax，代码块里的 `$` 不会被当成公式。

## 说明

- Font Awesome 与 MathJax 已本地化到主题中，不依赖 CDN。
- 本站不开放评论系统，主题未集成任何评论组件。
