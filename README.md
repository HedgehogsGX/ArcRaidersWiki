# ARC Raiders 维基

非官方的 ARC Raiders 中英双语资料站：物品（附玩家攻略）、任务、技能树、工坊、ARC、地图与互动地图、商人、计划，同步自官网的公告和地图条件，以及可下载 4K 原图的官方美术图库。中文使用简中客户端的官方译名。

网站：https://arcraiderswiki.pages.dev

## 本地预览

```bash
npm run serve    # 然后打开 http://localhost:8000
```

纯静态站点，不需要构建。

## 目录

```
index.html, pages/       页面
assets/                  样式、脚本、图片、字体；界面文字在 js/strings.js
data/                    游戏数据（build-data.mjs 生成，不要手动修改）
content/                 公告、地图条件、地图标记、图库（同步脚本生成，不要手动修改）
guides/                  物品的玩家攻略（手写，见下文「物品攻略」）
scripts/                 构建与同步脚本，每个脚本开头有详细说明
worker.js, functions/    公告原图的 /news-full/ 路由（Workers 与 Pages 各一个入口）
vendor/arctracker        arctracker.io 的物品、任务、工坊、计划（fetch-arctracker.mjs 生成）
vendor/skill-tree.json   2.0 技能树（fetch-skill-tree.mjs 生成）
vendor/arcraiders-data   上游游戏数据（git 子模块，停在 1.42；ARC、商人、地图仍取自这里）
```

## 自动更新

| 内容 | 来源 | 频率 | 上线方式 |
|---|---|---|---|
| 地图条件 | arcraiders.com 地图条件页 | 每小时 | 直接提交到 `main` |
| 官方公告与中文翻译 | arcraiders.com 公告页 | 每 30 分钟 | 直接提交到 `main` |
| 官方图库 | ARC Raiders 官网、Embark 媒体资料包、Steam、Nexon 图库与新闻稿 | 每小时 | 直接提交到 `main` |
| 互动地图标记 | MetaForge | 每周一 | 开 "Sync map markers" PR |
| 物品、任务、工坊、计划、技能树 | arctracker.io API、Raider Tools | 每天 | 开 "Sync game data" PR |

需要两项仓库设置：

- Settings → Secrets and variables → Actions 中添加 `DEEPSEEK_API_KEY`（公告翻译和图库选图共用，缺少时公告只有英文，图库不收录新图）；
- Settings → Actions → General 中勾选 "Allow GitHub Actions to create and approve pull requests"。

公告列表、文章或地图条件页连续返回 HTTP 403 时，工作流会在新任务中等 60 秒再试一次。若仍然只收到 403，定时同步会保留已发布的数据，在运行摘要中记录跳过原因，不触发失败通知。手动运行遇到持续的 403 仍会报错。

在 `main` 以外的分支手动运行公告同步只算测试：不提交到 `main`，结果作为构件上传。

## 手动更新

```bash
node scripts/fetch-arctracker.mjs        # 物品、任务、工坊、计划的原始数据
node scripts/fetch-skill-tree.mjs        # 技能树
node scripts/build-data.mjs              # 游戏数据，先 git submodule update --init
TRANSLATE_API_KEY=… npm run news         # 公告，先 npm install
python3 scripts/fetch-store-skin.py      # 首页外观（只手动更新），先 pip install onnxruntime numpy pillow；--image 换成指定图片
node scripts/sync-gallery.mjs            # 检查新图，先 npm install 并设置 DEEPSEEK_API_KEY
node scripts/fetch-gallery.mjs           # 根据已选条目重建图库，无需模型
node scripts/fetch-map-conditions.mjs    # 地图条件
node scripts/fetch-map-markers.mjs       # 互动地图标记
```

### 图库选图与去重

[Gallery sync](.github/workflows/gallery-sync.yml) 每小时检查官网公告与首页、Embark 媒体资料包、Steam 官方公告、Nexon 主视觉、壁纸和新闻稿。仅在 `main` 检查线上来源与调用模型。手动运行默认只预览，勾选 `publish` 才会提交。定时任务自动提交，托管平台随后更新网站。某个来源访问失败时，其余来源继续检查。

脚本先核对网址、文件哈希与现有图片的构图，过滤改尺寸、轻度裁切、重新压缩和加页脚的重复图。同批次保留分辨率较高的版本。定时任务只把通过初筛的新图缩略图发送给 [DeepSeek Flash](https://api-docs.deepseek.com/guides/vision/) 选图并生成中英文标题，按 API 用量计费。手动勾选 `check_vision` 时，还会用已有的风景图和商店横幅验证模型。选图侧重有明确构图的场景、人物、机械、静物和主视觉，排除普通游戏截图、界面、促销卡片、信息图和判断不确定的图片。

原有手选条目在 `scripts/fetch-gallery.mjs` 中。新图和检查记录保存在 `content/gallery-sync.json`，不会随网站发布。修改自动添加的标题或分类时，编辑 `entries` 并重新运行 `node scripts/fetch-gallery.mjs`。要重审被跳过的图片，从 `ignored` 移除原图网址。首页会复用原图网址，脚本每次都会核对 `home` 中的文件哈希。

## 部署

`npm run build` 把要发布的文件复制到 `dist/`。托管平台连接本仓库，`main` 有新提交就自动重新部署。

- **Cloudflare Pages**（当前网站）：构建命令 `npm run build`，输出目录 `dist`。
- **腾讯云 EdgeOne Pages**（中国大陆）：设置相同；自定义域名要先完成 ICP 备案，页脚需显示备案号。

公告和图库图片点开后可查看大图、下载或存到手机相册。公告页与早期手选图库条目使用的官网公告原图不进仓库，由 `/news-full/<文件名>` 从 assets.arcraiders.com 取来再从本站发出（`worker.js`，Cloudflare Pages 通过 `functions/` 自动启用，本地用 `npm run serve`）。没有这个路由的托管平台会直接载入官网原图，下载时在新标签页打开。自动收录的新图和其他图库图片按原分辨率放在 `content/gallery-full/`，保留 JPEG，PNG 转为高质量 JPEG。列表使用 `content/gallery-img/` 下的 WebP 预览图。

## 物品攻略

物品详情里的「玩家攻略」写在 `guides/*.json`，按类别分文件：一句话结论（`verdict`）、怎么用（`use`）、怎么获得（`obtain`）、增强型（`amplified`，仅武器），每段都有 `en` 和 `zh`，`sources` 记参考过的网页。一条攻略可以覆盖多件物品（同一把武器的 I–IV 级和增强型共用一条）。内容综合社区 wiki 和攻略站点的玩家经验改写而成，不照抄原文；数字、配方以游戏数据为准。中文名称用客户端译名。

`build-data.mjs` 把它们打包成 `data/guides.js`（物品页在网格渲染后再加载），并给每件物品标上 `guide`。游戏删掉的物品会被跳过并在输出里列出，不会让数据同步失败。文件顶部的 `version` 是攻略对应的游戏版本，大版本更新后要重新核对。

## 地图条件提醒

地图页的排期可以只看一张地图、一种地图条件或两者的组合（`?map=`、`?cond=`），列出排期内每一次出现的时间，并可设置提醒。提醒保存在浏览器本地，没有服务器端：网站在浏览器标签页中打开时（任意页面）弹出通知，`sw.js` 只负责显示通知和点击后打开网站；关闭网站后的提醒靠「添加到日历」导出的 .ics 文件，覆盖官方排期的范围（约 24 小时）。官网不公布哪些地图条件会出现在哪张地图上，`fetch-map-conditions.mjs` 把历次排期里出现过的组合记在 `seen` 里，选项据此筛选。

## 译名

以客户端术语表为准：简中客户端 1.47.0 的译名，加上 2.0「霜痕小径」新增内容的官方名（取自 2.0 游戏数据和 Embark 在 Steam 发布的简中公告）。导入在 `scripts/glossary-client.json`，术语表更新后运行 `node scripts/import-glossary.mjs`。公告和客户端说法不同时用客户端的，如 Research Station 写「研究站」，不写公告里的「研究工作站」。术语表没有的名称写在 `scripts/glossary.mjs`：游戏数据用 `NAMES`，公告里的名称用 `NEWS_TERMS`（如 Frozen Trail = 霜痕小径）。本站自译的句子在 `scripts/translations.mjs`。

## 致谢

- **游戏数据**：[arctracker.io](https://arctracker.io) 与 [RaidTheory/arcraiders-data](https://github.com/RaidTheory/arcraiders-data)（MIT）。2.0 的技能树取自 [baschny/arcraiders-raider-tools](https://github.com/baschny/arcraiders-raider-tools) 从游戏数据生成的文件，左右顺序对照 arctracker.io 的技能树页。2.0 新增的 ARC 和地图在两者更新前取自官方公告（`scripts/additions.mjs`）；上游没有的彭多拉山口地图图块取自 arctracker.io，与其他地图同一格式（`npm run images`）
- **互动地图标记**：[MetaForge](https://metaforge.app/arc-raiders) 社区。按其 API 条款注明来源并链接，互动地图页和页脚的链接请保留；网站如要盈利，需先联系 MetaForge。
- **官方公告、地图条件与商店横幅**：[arcraiders.com](https://arcraiders.com)
- **图库**：[ARC Raiders 官网](https://arcraiders.com)、[Embark 媒体资料包](https://www.embark-studios.com/press)、[Nexon 图库](https://arcraiders.nexon.com/ja-JP/media?category=keyart)与新闻稿、[Steam 公告](https://store.steampowered.com/news/app/1808500)、Xbox Wire 和 PlayStation Blog。每张图片均附出处，版权归 Embark Studios AB
- **物品攻略**：综合 [arcraiders.wiki](https://arcraiders.wiki) 社区 wiki 与 Dexerto、KeenGamer、Nerdschalk、Destructoid 等攻略站点的玩家经验改写，每条攻略下列出参考网页
- **中文译名**：ARC Raiders 简中客户端
- **公告翻译和图库选图**：[DeepSeek](https://www.deepseek.com)
- **首页抠图**：[BiRefNet](https://github.com/ZhengPeng7/BiRefNet)（MIT），模型文件来自 [rembg](https://github.com/danielgatis/rembg)
- **地图组件**：[Leaflet](https://leafletjs.com) 1.9.4（BSD-2）
- **字体**：[Jost](https://github.com/indestructible-type/Jost)（SIL OFL 1.1）

## 版权

ARC Raiders 及相关商标归 Embark Studios AB 所有。本站为玩家制作的非官方项目，与 Embark Studios、Nexon 无关。本站文字内容采用 CC BY-NC-SA 4.0 协议。
