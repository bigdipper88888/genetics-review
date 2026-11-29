# 生物竞赛 · 遗传学复习

一套代码、两种交付：**网页版**（GitHub Pages，可装到主屏离线用）和 **小红书小工具版**（按容器规范打包成 zip）。

> 10 个板块 · 43 道联赛真题（2023 / 2024 / 2026）· 逐题答案与解析 · 错题本

<p align="center">
  <img src="docs/preview-home.png" width="240" alt="首页">
  <img src="docs/preview-judge.png" width="240" alt="判断题">
  <img src="docs/preview-list.png" width="240" alt="板块题目">
</p>

---

## 两个产物

| 产物 | 面向 | 形态 | 额外能力 |
|---|---|---|---|
| `genetics-review/` | GitHub Pages / 任意静态托管 | 外置 CSS/JS + 图标 + PWA | Service Worker 离线缓存、可安装到主屏 |
| `dist-minitool/` | 小红书小工具（创服平台） | `index.html`(内联样式) + `app.js` + `data.js` | 容器 Storage 持久化、`vibrateShort` 触感 |

两者共用同一份 `style.css` / `app.js` / `data.js`，只是打包方式不同；**逻辑和样式不会漂移**。

## 功能

| 模块 | 说明 |
|---|---|
| 按板块复习 | 10 个板块，先看「知识要点」，再按顺序刷题 |
| 三种题型 | 单选、多选、2026 新题型「判断正误」（A—D 逐项判 T/F，逐项给理由） |
| 逐题解析 | 每题固定四段：答案 → 考点 → 解析 → 易错提醒 |
| 题目配图 | 8 道题的表格 / 棒眼 / 小提琴图 / 节律曲线 / 基因矩阵从原卷裁出，卡片内显示，**点图全屏放大** |
| 错题本 | 答错自动收录、可重练；答对后自动移出 |
| 进度与正确率 | 首页 / 板块内显示完成度，数据存在本机 |
| 知识速查 | 7 组公式与结论 |
| 搜索 | 搜题干、选项、解析、考点、要点（输入 120ms 防抖） |
| 深色模式 | 跟随系统（新内核生效，Chrome 61 保持浅色） |
| 静态首屏 | JS 未执行时也能看到标题、进度与板块结构 |

## 目录结构

```
genetics-review/                # 网页版
├── index.html                  # 静态首屏 + 外置脚本
├── manifest.webmanifest        # PWA 清单
├── sw.js                       # 离线缓存（仅网页版注册）
├── .nojekyll                   # 让 GitHub Pages 跳过 Jekyll
├── assets/
│   ├── css/style.css           # 含 Chrome 61 兼容层
│   ├── js/{app.js,data.js}     # 与 minitool 版同一份
│   ├── icons/                  # SVG / PNG / ICO
│   ├── img/q/                  # 8 张题目配图（WebP，共约 130 KB）
│   └── img/share-cover.png     # 小红书封面 1080×1440
├── docs/                       # README 预览图
├── LICENSE / README.md
```

```
dist-minitool/                  # 小工具版（3 个文件，扁平）
├── index.html                  # 根目录入口，样式内联
├── app.js                      # 外置经典脚本
└── data.js                     # 题库数据
```

## 本地预览

```bash
python -m http.server 8080
# 打开 http://127.0.0.1:8080/genetics-review/
```

> 直接双击 `index.html`（`file://`）也能用，只是 Service Worker 不生效。

## 部署到 GitHub Pages

1. 建一个 Public 仓库，把 `genetics-review/` **里面的内容**传到仓库根目录（`index.html` 要在根）。
2. **Settings → Pages**：Source 选 `Deploy from a branch`，Branch 选 `main` + `/ (root)`，保存。
3. 等约 1 分钟，访问 `https://<用户名>.github.io/<仓库名>/`。

命令行：

```bash
cd genetics-review
git init && git add . && git commit -m "genetics review"
git branch -M main
git remote add origin https://github.com/<用户名>/<仓库名>.git
git push -u origin main
```

所有资源都是相对路径，放在 `用户名.github.io/仓库名/` 子路径下不需要改配置。`.nojekyll` 已包含，避免下划线文件被 Jekyll 忽略。

## 打包成小红书小工具 zip

小工具是“离线 H5 + zip”，容器有额外限制（不能联网、禁止内联脚本、JS 需兼容 Chrome 61）。本仓库的 `dist-minitool/` 已按规范产出，可直接上传：

```bash
# 校验（Node 或 Python 任一）
node <skill>/scripts/audit_artifact.mjs ./dist-minitool
node <skill>/scripts/audit_artifact.mjs ./tool.zip

# 打包：进入目录，压缩“目录内容”，不要多套一层
cd dist-minitool && zip -r ../tool.zip .
```

要求摘要：`index.html` 在 zip 根目录、只含 `.html/.css/.js/图片/字体/.json`、脚本外置且为经典脚本（无 `type="module"`）、无外部域名、无 `eval`、zip ≤ 10 MB。

## 数据与存储

同一份 `app.js` 按运行环境自动选择存储：

| 环境 | 判定 | 存储方案 |
|---|---|---|
| 小工具容器 | 存在 `window.xhs` | 容器 `Storage`（客户端 ≥ 9.46.0）；**明确低于 9.46.0** 才用 `localStorage` 兼容；版本未知 / SDK 缺失 / 调用失败 → 仅内存并提示，**不回退** |
| 普通网页 | 没有 `window.xhs` | `localStorage` |

另：容器内客户端 ≥ 9.50.0 时，提交答案会调用 `vibrateShort` 给一次轻/中振动；网页端不调用。

## 兼容性

- **JS**：ES5 + Promise，未使用箭头函数、模板字符串、`import/export`、可选链等 ES2018+ 语法，目标 Chrome 61 / ES2017。
- **CSS**：Chrome 61 基线层 + 新能力增强。Flex `gap` 统一改为子元素外边距并 `gap:0`；Grid 用 `grid-gap`；`env(safe-area-inset-*)` 前有普通值回退，`--tab-h` 用 `@supports` 保护；`backdrop-filter` 不生效时保留半透明底色。
- **首屏**：入口 HTML 直接写标题、进度卡、4 个快捷入口与 10 个板块，JS 仅做接管与数据刷新。

**验证状态**：功能与静态检查已在本机（Edge/CDP，390×844@2x）通过；**Chrome 61 / Android 8.1 实机未实测**，**真机性能未实测**。小工具上传后请先在创服平台模拟器验证，再用 Android / iOS 真机各扫一次。

## 更新题库

题库在 `assets/js/data.js`（或小工具版的 `data.js`），结构：

```js
window.GT_DATA = {
  meta: { title, subtitle, version, updated, total, perYear, sources },
  sections: [ { id, num, title, intro, count,
                subs: [ { id, title, points: ["…"], qids: ["2024-79"] } ] } ],
  questions: [ { id, year, no, kind,        // single | multi | judge
                 kindLabel, stem, fig,        // fig 为配图相对路径，可留空
                 opts, answer,                // judge 用 "TFFF"；multi 用 "AC"
                 detail: ["A．F——…"], kp: ["…"], analysis: ["…"], tip: "…",
                 section, sub } ],
  cheatsheet: [ { title, items: ["…"] } ]
};
```

新增一题：往 `questions` 加一条 → 把 `id` 加进对应 `subs[].qids` → 改 `sections[].count` 与 `meta.total`。

有图的题目加 `fig: "assets/img/q/xxx.webp"`，图片放 `assets/img/q/`（网页版与小工具版用同一相对路径）。配图由原卷裁出：2026 卷按 PDF 内嵌图 bbox 精确裁剪，2024 卷按比例裁后自动去白边，统一转 WebP（quality 82）。

正文支持轻量标记：`X^D` → 上标，`^{R H}` → 多字符上标，`p_m` → 下标，渲染时转成 `<sup>/<sub>`。

## 图标

`assets/icons/`：`icon.svg`（矢量）、`icon-192/384/512.png`（PWA）、`apple-touch-icon.png`（180）、`favicon.ico`（多尺寸）、`maskable-512.png`（Android 自适应，留安全边距）。配色 `#1F3864 → #3C6EB2`，主体为 DNA 双螺旋。小工具版不需要图标，容器提供入口样式。

## 版权

- **代码**：MIT，可自由修改与二次分发。
- **题目与解析**：整理自 2023 / 2024 / 2026 全国中学生生物学联赛真题及公开解析，版权归原命题方与解析作者。仅供个人复习与非商业分享，**请勿商业售卖**；如原作者认为不妥，请联系删除。
