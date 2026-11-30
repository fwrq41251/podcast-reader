# Podcast Notes

一个收集英文播客中文导读的静态网站，使用 Astro 和 Markdown 构建，部署在 GitHub Pages。

网站：[Podcast Notes](https://fwrq41251.github.io/podcast-reader/)

## 本地运行

需要 Node.js 和 npm。部署工作流使用 Node.js 24，可以使用同一版本进行本地开发。

```sh
npm ci
npm run dev
```

打开终端显示的本地地址。修改内容或样式后，开发服务器会自动更新页面。

检查 GitHub Pages 子路径下的构建：

```sh
PAGES_BASE=/podcast-reader npm run build
```

构建结果输出到 `dist/`，该目录不提交到仓库。

## 添加一集

先查找并核对节目原文，再撰写中文导读。[内容整理指南](docs/episode-guide.md)记录了资料获取、摘要质量标准、来源标注和发布前检查；[TigerBeetle 一期](src/content/joran-dirk-greef.md)可以作为写作参考。

可以先生成本地草稿：

```sh
npm run episode:new -- 'https://www.youtube.com/watch?v=VIDEO_ID' --slug example
```

命令需要 Node.js；安装并配置 `yt-dlp` 后，还会尝试获取视频信息和英文字幕。它会提示核对资料，草稿保存在已被 Git 忽略的 `drafts/`，字幕保存在系统临时目录，具体路径会显示在终端。未安装工具或获取失败时仍可创建空白草稿；非交互运行时，节目名称和嘉宾留空。视频上传日期不一定是节目发布日期，所有字段和字幕都需核对。脚本不会覆盖已有草稿或同名正式单集，也不会自动发布。完成资料核对和导读撰写后，才将草稿移入 `src/content/`；字幕文件不会自动进入网站或仓库。

也可以手动添加 Markdown 文件。以 `example` 为例：

新建 `src/content/example.md`：

```markdown
---
title: 示例节目的中文标题
originalTitle: 'The Original Episode Title'
show: Podcast Name
guest: Guest Name
date: '2026-01-01'
video: 'https://www.youtube.com/watch?v=VIDEO_ID'
transcript: 'https://example.com/transcript'
topics: ['软件工程', '游戏设计']
description: 用一两句话介绍这期节目的主要内容。
---

这里是整期节目的中文导读。

## 第一个话题

在这里展开描述。

## 第二个话题

在这里继续展开。
```

`originalTitle`、`show`、`guest`、`date`、`video` 和 `description` 必须填写，其中 `date` 必须是带引号的 `YYYY-MM-DD` 格式。`title` 可以作为内容记录保留。`topics` 是可选的主题字符串数组，尽量沿用已有主题；首页可以按主题筛选，也可以搜索标题、节目、嘉宾、简介和主题。`transcript` 是可选的英文逐字稿链接；如果没有可靠的公开链接，删除这一行。也可以用可选的 `references` 字段记录补充资料链接。

正文使用二级标题 `##` 划分章节，页面会自动从二级标题生成目录；三级标题 `###` 可以用于章节内的小标题。整理内容时，区分嘉宾观点、主持人的提问与资料核对的范围。

### 站内英文原文

有可发布的英文逐字稿时，在 `src/transcripts/` 添加与单集文件同名的 Markdown 文件，例如 `src/transcripts/example.md` 对应 `src/content/example.md`：

```markdown
---
note: '英文自动字幕，未经人工校对。'
---

Speaker: Transcript text goes here.
```

`note` 可选，用于说明字幕来源、准确性或覆盖范围。构建时会生成 `/episodes/example/transcript/`，并在该单集的中文导读中显示站内阅读入口。没有原文文件的单集不会显示该入口。已有的 `transcript` 字段仍用于外部逐字稿链接。网站不会自动下载逐字稿；加入公开仓库前应确认有权发布。

保存后，网站会自动生成 `/episodes/example/` 并加入首页；网址取自文件名，建议使用小写字母、数字和连字符。首页按 `date` 从新到旧排列。同一天的节目按文件名排序。

运行本地构建，检查首页入口、文章目录和原节目链接。现有的 Anton 和 Glauber 页面保留各自的特殊来源说明；其他单集使用统一的阅读页面。

## 发布

将更改提交并推送到 GitHub 的 `main` 分支后，`.github/workflows/deploy.yml` 会自动安装依赖、构建并部署到 GitHub Pages。可以在仓库的 **Actions** 页面查看运行结果。

GitHub Pages 站点使用 `/podcast-reader/` 子路径；部署工作流通过 `PAGES_BASE` 设置它。如果仓库名称或部署位置改变，需要相应调整工作流中的值。

## 项目结构

```text
src/content/              单集 Markdown 内容
src/transcripts/          可发布的英文原文，文件名对应单集
src/lib/episodes.js       自动读取、检查并排序单集
src/pages/index.astro     首页入口
src/components/AlbumHome.astro 首页和节目列表
src/pages/episodes/       单集页面
src/layouts/Shell.astro   公共页面布局
src/styles/site.css       网站样式
scripts/new-episode.mjs   本地单集草稿工具
drafts/                   本地草稿，不提交
public/                   图片等静态资源
.github/workflows/        GitHub Pages 部署流程
docs/episode-guide.md     原文获取和中文导读的整理指南
```
