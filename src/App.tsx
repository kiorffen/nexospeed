import { useEffect, useRef, useState } from "react";
import {
  Activity,
  PanelRight,
  Pin,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Square,
  Trash2,
} from "lucide-react";
import { ArcGauge } from "./components/ArcGauge";
import { Logo } from "./components/Logo";
import { MatteDropdown } from "./components/MatteDropdown";
import { NodeModal } from "./components/NodeModal";
import { SparklineChart } from "./components/SparklineChart";
import { formatSpeed, useSpeedStore } from "./store";
import { THEMES } from "./themes";

const STREAM_OPTIONS = [
  { value: "1", label: "单流测速", sublabel: "测试单连接真实吞吐" },
  { value: "4", label: "4 流并发", sublabel: "常规宽带均衡" },
  { value: "8", label: "8 流并发", sublabel: "千兆宽带推荐" },
  { value: "16", label: "16 流并发", sublabel: "2000M / 2.5G 压测" },
];

export default function App() {
  const {
    settings,
    nodes,
    history,
    selectedHistoryId,
    meta,
    metaLoading,
    live,
    testing,
    bootstrap,
    refreshMeta,
    setTheme,
    toggleUnit,
    setStreams,
    setBypassProxy,
    selectNode,
    toggleDrawer,
    startTest,
    selectHistory,
    togglePinHistory,
    deleteHistory,
    clearHistory,
    saveCustomNode,
    deleteCustomNode,
  } = useSpeedStore();

  const [themeOpen, setThemeOpen] = useState(false);
  const [nodeModalOpen, setNodeModalOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const themeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!themeRef.current?.contains(e.target as Node)) {
        setThemeOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const currentNode = nodes.find((n) => n.id === settings.selectedNodeId) ?? nodes[0];
  const nodeOptions = nodes.map((n) => ({
    value: n.id,
    label: n.name,
    sublabel:
      n.category === "domestic"
        ? `国内直连 · ${n.supportsUpload ? "双向" : "下行"}`
        : n.category === "global"
          ? `跨境/海外 · ${n.supportsUpload ? "双向" : "下行"}`
          : `自定义 · ${n.supportsUpload ? "双向" : "下行"}`,
    dotColor:
      n.category === "domestic"
        ? "var(--ok)"
        : n.category === "global"
          ? "var(--warn)"
          : "var(--accent)",
    rightText: n.category === "domestic" ? "国内" : n.category === "global" ? "跨境" : "自定义",
  }));

  const statusText = testing
    ? "测速中…"
    : live.stage === "done"
      ? "已完成"
      : live.stage === "cancelled"
        ? "已取消"
        : live.stage === "error"
          ? "异常"
          : "就绪";

  const statusColor = testing
    ? "var(--accent)"
    : live.stage === "done"
      ? "var(--ok)"
      : live.stage === "error"
        ? "var(--err)"
        : "var(--fg-muted)";

  const gaugeValue = testing ? live.currentMbps : live.downloadMbps;

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg)", color: "var(--fg)" }}
    >
      {/* ==================== 顶部标题栏（预留 macOS 红绿灯位置） ==================== */}
      <header
        className="drag-region h-11 pl-[74px] pr-3 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ backgroundColor: "var(--sidebar)", borderColor: "var(--border)" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Logo size={18} className="shrink-0" />
          <span className="text-xs font-semibold tracking-tight truncate">NexoSpeed</span>
          <span
            className="px-2 py-0.5 rounded text-[11px] font-medium border shrink-0"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
              color: statusColor,
            }}
          >
            {statusText}
          </span>
        </div>

        <div className="no-drag flex items-center gap-1.5">
          {/* 测速节点（自定义哑光下拉） */}
          <MatteDropdown
            value={settings.selectedNodeId}
            options={nodeOptions}
            disabled={testing}
            onChange={(val) => void selectNode(val)}
            menuWidth="w-64"
            footer={
              <button
                type="button"
                onClick={() => setNodeModalOpen(true)}
                className="w-full px-2.5 py-1.5 rounded-md text-xs flex items-center gap-1.5 cursor-pointer hover:opacity-85"
                style={{ color: "var(--accent)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                管理 / 添加自定义节点
              </button>
            }
          />

          {/* 并发流数 */}
          <MatteDropdown
            value={String(settings.streams)}
            options={STREAM_OPTIONS}
            disabled={testing}
            onChange={(val) => void setStreams(Number(val))}
            menuWidth="w-44"
          />

          {/* 直连 / 系统代理切换 */}
          <button
            type="button"
            disabled={testing}
            onClick={() => void setBypassProxy(!settings.bypassProxy)}
            title={settings.bypassProxy ? "当前：直连（绕过代理）" : "当前：跟随系统代理"}
            className="matte-btn h-7 px-2 rounded-md border text-xs flex items-center gap-1 disabled:opacity-50 cursor-pointer"
            style={{
              backgroundColor: settings.bypassProxy ? "var(--card-hover)" : "var(--card)",
              borderColor: settings.bypassProxy ? "var(--accent)" : "var(--border)",
              color: settings.bypassProxy ? "var(--accent)" : "var(--fg-muted)",
            }}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>{settings.bypassProxy ? "直连" : "代理"}</span>
          </button>

          {/* 单位切换 */}
          <button
            type="button"
            onClick={() => void toggleUnit()}
            title="切换速率单位"
            className="matte-btn h-7 px-2 rounded-md border text-xs font-mono tabular-nums cursor-pointer"
            style={{
              backgroundColor: "var(--card)",
              borderColor: "var(--border)",
              color: "var(--fg)",
            }}
          >
            {settings.unit}
          </button>

          {/* 4 套 NexoGrip 哑光主题切换 */}
          <div ref={themeRef} className="relative">
            <button
              type="button"
              onClick={() => setThemeOpen((v) => !v)}
              title="切换哑光主题"
              className="matte-btn h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer"
              style={{
                backgroundColor: "var(--card)",
                borderColor: themeOpen ? "var(--accent)" : "var(--border)",
              }}
            >
              <span
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: "var(--accent)" }}
              />
            </button>
            {themeOpen && (
              <div
                className="popover-shadow absolute right-0 top-full mt-1.5 w-48 rounded-lg border p-1 z-40 space-y-0.5"
                style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
              >
                {THEMES.map((t) => {
                  const active = t.id === settings.themeId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        void setTheme(t.id);
                        setThemeOpen(false);
                      }}
                      className="w-full px-2.5 py-2 rounded-md text-xs flex items-center justify-between gap-2 cursor-pointer"
                      style={{
                        backgroundColor: active ? "var(--card-hover)" : "transparent",
                        color: "var(--fg)",
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <span className="flex items-center -space-x-1">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/15"
                            style={{ backgroundColor: t.swatchTile }}
                          />
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/15"
                            style={{ backgroundColor: t.swatchAccent }}
                          />
                        </span>
                        <span className="font-medium">{t.name}</span>
                      </span>
                      {active && (
                        <span className="text-[11px]" style={{ color: "var(--accent)" }}>
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 历史与诊断抽屉开关 */}
          <button
            type="button"
            onClick={() => void toggleDrawer()}
            title={settings.drawerOpen ? "收起诊断抽屉" : "展开诊断抽屉"}
            className="matte-btn h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: settings.drawerOpen ? "var(--card-hover)" : "var(--card)",
              borderColor: settings.drawerOpen ? "var(--accent)" : "var(--border)",
              color: settings.drawerOpen ? "var(--accent)" : "var(--fg-muted)",
            }}
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* ==================== 主体工作区（方案 A：单屏仪表盘 + 可折叠右侧抽屉） ==================== */}
      <main className="flex-1 min-h-0 flex overflow-hidden">
        {/* 左主区 */}
        <section className="flex-1 min-w-0 p-4 md:p-5 flex flex-col gap-4 overflow-y-auto slim-scroll">
          {/* 主测速仪表卡 */}
          <div
            className="rounded-xl border p-5 flex flex-col lg:flex-row items-center gap-6"
            style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
          >
            <ArcGauge
              valueMbps={gaugeValue}
              unit={settings.unit}
              stage={live.stage}
              size={216}
            />

            <div className="flex-1 w-full min-w-0 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">
                    {currentNode?.name ?? "Cloudflare 自动优选"}
                  </div>
                  <div className="text-xs mt-0.5 truncate" style={{ color: "var(--fg-muted)" }}>
                    {settings.streams} 流并发 ·{" "}
                    {settings.bypassProxy ? "直连绕过系统代理" : "跟随系统代理"} ·{" "}
                    {currentNode?.supportsUpload ? "双向吞吐 + 负载延迟" : "仅下行 + 延迟"}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void startTest()}
                  className="matte-btn h-9 px-4 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: testing ? "var(--err)" : "var(--accent)",
                    color: testing ? "#f8fafc" : "var(--accent-fg)",
                  }}
                >
                  {testing ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {testing ? "停止测速" : "开始测速"}
                </button>
              </div>

              {/* 极简进度条 */}
              <div
                className="h-1.5 rounded-full overflow-hidden"
                style={{ backgroundColor: "var(--track)" }}
              >
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${live.progress}%`,
                    backgroundColor: live.stage === "error" ? "var(--err)" : "var(--accent)",
                  }}
                />
              </div>

              {/* 实时双线吞吐波形 */}
              <div
                className="rounded-lg border p-2.5"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="flex items-center gap-1.5" style={{ color: "var(--fg-muted)" }}>
                    <Activity className="w-3.5 h-3.5" />
                    实时吞吐波形
                  </span>
                  <span className="flex items-center gap-3 font-mono text-[11px]">
                    <span style={{ color: "var(--accent)" }}>● 下行</span>
                    <span style={{ color: "var(--ul)" }}>● 上行</span>
                  </span>
                </div>
                <SparklineChart
                  dlSeries={live.dlSeries}
                  ulSeries={live.ulSeries}
                  themeId={settings.themeId}
                  height={108}
                />
              </div>
            </div>
          </div>

          {/* 错误提示条 */}
          {live.error && (
            <div
              className="rounded-lg border px-3.5 py-2.5 text-xs"
              style={{
                borderColor: "var(--err)",
                backgroundColor: "var(--surface)",
                color: "var(--err)",
              }}
            >
              {live.error}
            </div>
          )}

          {/* 4 项核心指标卡片 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div
              className="rounded-xl border p-3.5"
              style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
            >
              <div className="text-xs" style={{ color: "var(--fg-muted)" }}>
                下行 Download
              </div>
              <div
                className="text-2xl font-mono font-semibold tabular-nums mt-1"
                style={{ color: "var(--accent)" }}
              >
                {formatSpeed(live.downloadMbps, settings.unit)}
                <span className="text-xs font-normal ml-1" style={{ color: "var(--fg-subtle)" }}>
                  {settings.unit}
                </span>
              </div>
            </div>

            <div
              className="rounded-xl border p-3.5"
              style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
            >
              <div className="text-xs" style={{ color: "var(--fg-muted)" }}>
                上行 Upload
              </div>
              <div
                className="text-2xl font-mono font-semibold tabular-nums mt-1"
                style={{ color: "var(--ul)" }}
              >
                {currentNode && !currentNode.supportsUpload && live.uploadMbps <= 0
                  ? "—"
                  : formatSpeed(live.uploadMbps, settings.unit)}
                <span className="text-xs font-normal ml-1" style={{ color: "var(--fg-subtle)" }}>
                  {currentNode && !currentNode.supportsUpload && live.uploadMbps <= 0
                    ? "仅下行节点"
                    : settings.unit}
                </span>
              </div>
            </div>

            <div
              className="rounded-xl border p-3.5"
              style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
            >
              <div className="text-xs" style={{ color: "var(--fg-muted)" }}>
                延迟 / 抖动
              </div>
              <div className="text-2xl font-mono font-semibold tabular-nums mt-1">
                {live.pingMs > 0 ? live.pingMs.toFixed(1) : "—"}
                <span className="text-xs font-normal ml-1" style={{ color: "var(--fg-subtle)" }}>
                  {live.pingMs > 0 ? `±${live.jitterMs.toFixed(1)}ms` : "ms"}
                </span>
              </div>
            </div>

            <div
              className="rounded-xl border p-3.5"
              style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
            >
              <div className="text-xs" style={{ color: "var(--fg-muted)" }}>
                丢包 / Bufferbloat
              </div>
              <div className="text-2xl font-mono font-semibold tabular-nums mt-1 flex items-center gap-2">
                <span>{live.packetLoss.toFixed(1)}%</span>
                <span
                  className="text-xs font-semibold px-2 py-0.5 rounded border"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color:
                      live.bufferbloatGrade === "A+" || live.bufferbloatGrade === "A"
                        ? "var(--ok)"
                        : live.bufferbloatGrade === "B"
                          ? "var(--warn)"
                          : live.bufferbloatGrade === "-"
                            ? "var(--fg-subtle)"
                            : "var(--err)",
                  }}
                >
                  {live.bufferbloatGrade}
                </span>
              </div>
            </div>
          </div>

          {/* 建连与满载延迟概览条 */}
          <div
            className="rounded-xl border px-4 py-3 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs font-mono tabular-nums"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          >
            <div>
              <div style={{ color: "var(--fg-subtle)" }}>DNS 解析</div>
              <div className="font-semibold mt-0.5">{live.dnsMs > 0 ? `${live.dnsMs} ms` : "—"}</div>
            </div>
            <div>
              <div style={{ color: "var(--fg-subtle)" }}>TLS 握手</div>
              <div className="font-semibold mt-0.5">{live.tlsMs > 0 ? `${live.tlsMs} ms` : "—"}</div>
            </div>
            <div>
              <div style={{ color: "var(--fg-subtle)" }}>稳态 TTFB</div>
              <div className="font-semibold mt-0.5">{live.ttfbMs > 0 ? `${live.ttfbMs} ms` : "—"}</div>
            </div>
            <div>
              <div style={{ color: "var(--fg-subtle)" }}>下载满载 RTT</div>
              <div className="font-semibold mt-0.5">
                {live.loadedDlPingMs > 0 ? `${live.loadedDlPingMs} ms` : "—"}
              </div>
            </div>
            <div>
              <div style={{ color: "var(--fg-subtle)" }}>上传满载 RTT</div>
              <div className="font-semibold mt-0.5">
                {live.loadedUlPingMs > 0 ? `${live.loadedUlPingMs} ms` : "—"}
              </div>
            </div>
          </div>
        </section>

        {/* 右侧可折叠抽屉：测速历史 */}
        {settings.drawerOpen && (
          <aside
            className="w-[300px] shrink-0 border-l flex flex-col min-h-0"
            style={{ backgroundColor: "var(--sidebar)", borderColor: "var(--border)" }}
          >
            <div
              className="h-10 px-3 border-b flex items-center justify-between shrink-0"
              style={{ borderColor: "var(--border)" }}
            >
              <span className="text-xs font-semibold">
                测速历史{" "}
                <span className="font-mono font-normal ml-1" style={{ color: "var(--fg-subtle)" }}>
                  {history.length}
                </span>
              </span>
              {history.length > 0 &&
                (confirmClear ? (
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        void clearHistory();
                        setConfirmClear(false);
                      }}
                      className="px-1.5 py-0.5 rounded cursor-pointer font-medium"
                      style={{ backgroundColor: "var(--err)", color: "#f8fafc" }}
                    >
                      确认
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-1.5 py-0.5 rounded cursor-pointer"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="text-[11px] hover:opacity-80 cursor-pointer"
                    style={{ color: "var(--fg-muted)" }}
                  >
                    清空
                  </button>
                ))}
            </div>

            <div className="flex-1 overflow-y-auto slim-scroll p-2 space-y-1">
              {history.length === 0 ? (
                <div
                  className="h-32 flex items-center justify-center text-xs px-4 text-center"
                  style={{ color: "var(--fg-subtle)" }}
                >
                  暂无历史记录，完成一次测速后自动持久化到本地
                </div>
              ) : (
                history.map((h) => {
                  const active = h.id === selectedHistoryId;
                  return (
                    <div
                      key={h.id}
                      onClick={() => selectHistory(h.id)}
                      className="row-fixed px-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? "var(--card)" : "transparent",
                        borderColor: active ? "var(--accent)" : "transparent",
                      }}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: h.pinned ? "var(--warn)" : "var(--fg-subtle)" }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">{h.nodeName}</div>
                          <div
                            className="text-[11px] font-mono tabular-nums truncate"
                            style={{ color: "var(--fg-subtle)" }}
                          >
                            {h.timestamp.slice(5, 16)} · {h.pingMs.toFixed(0)}ms
                          </div>
                        </div>
                      </div>

                      <div className="text-right font-mono tabular-nums text-[11px] shrink-0">
                        <div style={{ color: "var(--accent)" }}>
                          {formatSpeed(h.downloadMbps, settings.unit)} ↓
                        </div>
                        <div style={{ color: "var(--ul)" }}>
                          {formatSpeed(h.uploadMbps, settings.unit)} ↑
                        </div>
                      </div>

                      {/* 悬停绝对定位操作栏，绝不造成列表晃动 */}
                      <div
                        className="row-hover-actions flex items-center gap-0.5 p-0.5 rounded-md border"
                        style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
                      >
                        <button
                          type="button"
                          title={h.pinned ? "取消置顶" : "置顶"}
                          onClick={(e) => {
                            e.stopPropagation();
                            void togglePinHistory(h.id);
                          }}
                          className="p-1 rounded hover:opacity-80 cursor-pointer"
                          style={{ color: h.pinned ? "var(--warn)" : "var(--fg-muted)" }}
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="删除记录"
                          onClick={(e) => {
                            e.stopPropagation();
                            void deleteHistory(h.id);
                          }}
                          className="p-1 rounded hover:opacity-80 cursor-pointer"
                          style={{ color: "var(--err)" }}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div
              className="p-3 border-t text-[11px] space-y-1 shrink-0"
              style={{ borderColor: "var(--border)", color: "var(--fg-subtle)" }}
            >
              <div className="flex items-center justify-between">
                <span>本地持久化</span>
                <span className="font-mono">JSON · 最多 200 条</span>
              </div>
              <button
                type="button"
                onClick={() => setNodeModalOpen(true)}
                className="w-full h-7 mt-1 rounded-md border text-xs flex items-center justify-center gap-1 cursor-pointer matte-btn"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--fg-muted)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                自定义测速节点
              </button>
            </div>
          </aside>
        )}
      </main>

      {/* ==================== 底部状态栏 ==================== */}
      <footer
        className="h-8 px-3 border-t flex items-center justify-between gap-3 text-xs shrink-0"
        style={{
          backgroundColor: "var(--sidebar)",
          borderColor: "var(--border)",
          color: "var(--fg-muted)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0 truncate">
          <span className="font-mono tabular-nums truncate">
            {meta.domesticInfo
              ? `国内: ${meta.domesticInfo}`
              : `${meta.exitIp} · ${meta.isp}`}
          </span>
          {meta.splitProxyDetected && (
            <span
              className="px-1.5 py-0.5 rounded text-[11px] border shrink-0"
              style={{
                borderColor: "var(--warn)",
                color: "var(--warn)",
              }}
              title={`检测到分流/透明代理：国内直连，Cloudflare/海外走 ${meta.country} (${meta.colo})`}
            >
              海外走 {meta.country} 分流
            </span>
          )}
          {!meta.splitProxyDetected && meta.proxySuspected && (
            <span
              className="px-1.5 py-0.5 rounded text-[11px] border shrink-0"
              style={{
                borderColor: "var(--warn)",
                color: "var(--warn)",
              }}
              title={meta.proxyEnvHint ?? "检测到代理环境变量"}
            >
              代理环境
            </span>
          )}
          <button
            type="button"
            onClick={() => void refreshMeta()}
            className="p-0.5 rounded hover:opacity-80 cursor-pointer shrink-0"
            title="刷新网络出口信息"
          >
            <RefreshCw className={`w-3 h-3 ${metaLoading ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <span className="hidden md:inline truncate max-w-[300px]">{live.message}</span>
          <span className="font-mono opacity-70">Tauri v2 · tokio</span>
        </div>
      </footer>

      {nodeModalOpen && (
        <NodeModal
          nodes={nodes}
          onClose={() => setNodeModalOpen(false)}
          onSave={saveCustomNode}
          onDelete={deleteCustomNode}
        />
      )}
    </div>
  );
}
