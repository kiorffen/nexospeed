<p align="center">
  <img src="./assets/logo.svg" width="88" height="88" alt="NexoSpeed Logo" />
</p>

<h1 align="center">NexoSpeed</h1>

<p align="center">
  轻量级哑光桌面网络测速工具 · <strong>Tauri v2 + Rust (tokio / reqwest) + React 19 + Tailwind CSS v4</strong>
</p>

---

## 特性

- **双轨吞吐哑光视觉**：采用极简矢量「双轨吞吐 (Dual Flow)」Logo，内置与 `NexoGrip` 同源的 4 套哑光低饱和主题（**石板青** / **炭墨松绿** / **暖陶灰黑** / **浅岩极简**）。
- **国内多源聚合压测**：并行分段 `Range` 拉取国内高带宽开源镜像（华为云 + 上海交大 SJTU + 清华大学 TUNA），支持 `1 / 4 / 8 / 16` 流并发，满足超千兆宽带下行压测。
- **跨境与分流识别**：内置 Cloudflare 跨境双向测速与 Apple CDN 节点，启动时自动并行探测国内出口（`myip.ipip.net`）与海外出口（Cloudflare Trace），直观提示透明代理/分流状态。
- **四阶段实测引擎**：
  1. DNS / TCP / TLS / TTFB 分段耗时 + 6 次 RTT 采样（Ping / Jitter / 丢包）
  2. 多流流式下行压测（剔除 1.2s 预热样本，EMA 平滑实时波形）
  3. 双向节点支持多流流式上行压测（对端返回 `200 OK` 后入账 + 滑动窗口平滑）
  4. 压测期间并发低频探测负载 RTT，计算 **Bufferbloat** 评级（`A+ / A / B / C / D`）
- **自定义节点与本地历史**：支持添加/删除自定义 HTTP/HTTPS 测速端点（内网 NAS、软路由或自建上传服务），历史记录本地 JSON 持久化（最多 200 条，支持置顶与删除）。
- **直连 / 系统代理切换**：顶栏一键切换 `reqwest::ClientBuilder::no_proxy()`。

## 截图与交互布局

- **方案 A：单屏仪表盘 + 可折叠诊断抽屉**
- macOS 原生 Overlay 标题栏、自定义哑光扁平下拉菜单、自适应量程圆弧仪表盘与 DPR Canvas 双线波形图。

## 本地开发与构建

环境要求：Node.js 20+、Rust（含 `cargo`）。

```bash
# 安装前端依赖
npm install

# 开发模式启动（Vite 端口 1422）
npm run tauri:dev

# 仅构建前端静态检查
npm run build

# 打包正式 macOS 应用（.app / .dmg）
npm run tauri:build
```

本地配置与历史文件默认存储在：`~/Library/Application Support/nexospeed/`。

## 节点说明

- **国内节点（仅下行）**：华为云、上海交大 SJTU、清华大学 TUNA 等国内开源镜像站仅提供高速下载，不开放匿名 `POST` 上传。
- **跨境节点（双向）**：`Cloudflare 跨境测速` 支持上下行，但若本机开启分流/代理，所测为海外代理链路速率。
- **国内双向测速**：可在「管理 / 添加自定义节点」中填入自建云主机或内网 NAS 的上下行 HTTP 端点。

## License

[MIT](./LICENSE)
