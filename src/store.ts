import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { applyTheme } from "./themes";
import type {
  AppSettings,
  BootstrapState,
  HistoryRecord,
  NetworkMeta,
  SpeedNode,
  SpeedProgressEvent,
  SpeedUnit,
  TestStage,
  ThemeId,
} from "./types";

const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

interface LiveMetrics {
  stage: TestStage;
  progress: number;
  currentMbps: number;
  downloadMbps: number;
  uploadMbps: number;
  pingMs: number;
  jitterMs: number;
  packetLoss: number;
  dnsMs: number;
  tlsMs: number;
  ttfbMs: number;
  loadedDlPingMs: number;
  loadedUlPingMs: number;
  bufferbloatGrade: string;
  dlSeries: number[];
  ulSeries: number[];
  message: string;
  error: string | null;
}

const initialLive: LiveMetrics = {
  stage: "idle",
  progress: 0,
  currentMbps: 0,
  downloadMbps: 0,
  uploadMbps: 0,
  pingMs: 0,
  jitterMs: 0,
  packetLoss: 0,
  dnsMs: 0,
  tlsMs: 0,
  ttfbMs: 0,
  loadedDlPingMs: 0,
  loadedUlPingMs: 0,
  bufferbloatGrade: "-",
  dlSeries: [],
  ulSeries: [],
  message: "点击「开始测速」启动 4 阶段实测流水线",
  error: null,
};

interface SpeedStore {
  initialized: boolean;
  testing: boolean;
  activeRunId: string | null;
  settings: AppSettings;
  nodes: SpeedNode[];
  history: HistoryRecord[];
  selectedHistoryId: string | null;
  meta: NetworkMeta;
  metaLoading: boolean;
  live: LiveMetrics;
  unlisten: UnlistenFn | null;

  bootstrap: () => Promise<void>;
  refreshMeta: (bypass?: boolean) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  setTheme: (themeId: ThemeId) => Promise<void>;
  toggleUnit: () => Promise<void>;
  setStreams: (streams: number) => Promise<void>;
  setBypassProxy: (bypass: boolean) => Promise<void>;
  selectNode: (nodeId: string) => Promise<void>;
  toggleDrawer: () => Promise<void>;

  startTest: () => Promise<void>;
  cancelTest: () => Promise<void>;
  selectHistory: (id: string) => void;
  togglePinHistory: (id: string) => Promise<void>;
  deleteHistory: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;

  saveCustomNode: (node: SpeedNode) => Promise<void>;
  deleteCustomNode: (nodeId: string) => Promise<void>;
}

const DEFAULT_SETTINGS: AppSettings = {
  themeId: "slate-teal",
  unit: "Mbps",
  streams: 8,
  bypassProxy: false,
  selectedNodeId: "cn-multi",
  drawerOpen: true,
};

export function formatSpeed(mbps: number, unit: SpeedUnit): string {
  const val = unit === "Mbps" ? mbps : mbps / 8;
  if (!Number.isFinite(val) || val <= 0) return "0";
  return val >= 100 ? val.toFixed(0) : val.toFixed(1);
}

export const useSpeedStore = create<SpeedStore>((set, get) => ({
  initialized: false,
  testing: false,
  activeRunId: null,
  settings: DEFAULT_SETTINGS,
  nodes: [],
  history: [],
  selectedHistoryId: null,
  meta: {
    exitIp: "探测中…",
    isp: "正在识别网络出口",
    colo: "-",
    country: "-",
    proxySuspected: false,
    proxyEnvHint: null,
  },
  metaLoading: false,
  live: initialLive,
  unlisten: null,

  bootstrap: async () => {
    if (get().initialized) return;

    if (!isTauri()) {
      applyTheme("slate-teal");
      set({
        initialized: true,
        nodes: [
          {
            id: "cn-multi",
            name: "国内多源聚合",
            region: "CN",
            category: "domestic",
            downloadUrl: "https://mirrors.huaweicloud.com/ubuntu-releases/24.04/ubuntu-24.04.4-desktop-amd64.iso",
            downloadUrls: [],
            uploadUrl: null,
            pingUrl: "https://mirror.sjtu.edu.cn/",
            isBuiltin: true,
            supportsUpload: false,
            notes: "浏览器预览模式（请使用 Tauri 开发模式启动实测）",
          },
        ],
        meta: {
          exitIp: "预览模式",
          isp: "非 Tauri 环境",
          colo: "-",
          country: "-",
          proxySuspected: false,
        },
      });
      return;
    }

    try {
      const data = await invoke<BootstrapState>("get_bootstrap_state");
      const themeId = (data.settings.themeId || "slate-teal") as ThemeId;
      applyTheme(themeId);

      // 确保所选节点仍然存在
      const validNode = data.nodes.some((n) => n.id === data.settings.selectedNodeId)
        ? data.settings.selectedNodeId
        : (data.nodes[0]?.id ?? "cf-auto");

      const firstHist = data.history[0] ?? null;
      const liveFromHist: LiveMetrics = firstHist
        ? {
            stage: "done",
            progress: 100,
            currentMbps: firstHist.downloadMbps,
            downloadMbps: firstHist.downloadMbps,
            uploadMbps: firstHist.uploadMbps,
            pingMs: firstHist.pingMs,
            jitterMs: firstHist.jitterMs,
            packetLoss: firstHist.packetLoss,
            dnsMs: firstHist.dnsMs,
            tlsMs: firstHist.tlsMs,
            ttfbMs: firstHist.ttfbMs,
            loadedDlPingMs: firstHist.loadedDlPingMs,
            loadedUlPingMs: firstHist.loadedUlPingMs,
            bufferbloatGrade: firstHist.bufferbloatGrade,
            dlSeries: firstHist.dlSeries ?? [],
            ulSeries: firstHist.ulSeries ?? [],
            message: `已加载最近一次记录（${firstHist.timestamp}）`,
            error: null,
          }
        : initialLive;

      const unlisten = await listen<SpeedProgressEvent>("speedtest:progress", (event) => {
        const p = event.payload;
        const st = get();
        if (st.activeRunId && p.runId !== st.activeRunId) return;

        set((cur) => {
          const dlSeries =
            typeof p.dlPoint === "number"
              ? [...cur.live.dlSeries, p.dlPoint]
              : cur.live.dlSeries;
          const ulSeries =
            typeof p.ulPoint === "number"
              ? [...cur.live.ulSeries, p.ulPoint]
              : cur.live.ulSeries;

          let history = cur.history;
          let selectedHistoryId = cur.selectedHistoryId;
          if (p.record) {
            history = [p.record, ...cur.history].sort(
              (a, b) => Number(b.pinned) - Number(a.pinned)
            );
            selectedHistoryId = p.record.id;
          }

          return {
            testing: !p.done,
            activeRunId: p.done ? null : p.runId,
            history,
            selectedHistoryId,
            live: {
              stage: p.stage,
              progress: p.progress,
              currentMbps: p.currentMbps,
              downloadMbps: p.downloadMbps,
              uploadMbps: p.uploadMbps,
              pingMs: p.pingMs,
              jitterMs: p.jitterMs,
              packetLoss: p.packetLoss,
              dnsMs: p.dnsMs,
              tlsMs: p.tlsMs,
              ttfbMs: p.ttfbMs,
              loadedDlPingMs: p.loadedDlPingMs,
              loadedUlPingMs: p.loadedUlPingMs,
              bufferbloatGrade: p.bufferbloatGrade,
              dlSeries: p.record?.dlSeries?.length ? p.record.dlSeries : dlSeries,
              ulSeries: p.record?.ulSeries?.length ? p.record.ulSeries : ulSeries,
              message: p.message,
              error: p.error ?? null,
            },
          };
        });

        if (p.done && p.record) {
          const prevMeta = get().meta;
          set({
            meta: {
              ...prevMeta,
              exitIp: p.record.exitIp || prevMeta.exitIp,
              isp: p.record.isp || prevMeta.isp,
              colo: p.record.colo || prevMeta.colo,
            },
          });
        }
      });

      set({
        initialized: true,
        settings: { ...data.settings, themeId, selectedNodeId: validNode },
        nodes: data.nodes,
        history: data.history,
        selectedHistoryId: firstHist?.id ?? null,
        live: liveFromHist,
        unlisten,
      });

      void get().refreshMeta(data.settings.bypassProxy);
    } catch (err) {
      set({
        initialized: true,
        live: {
          ...initialLive,
          stage: "error",
          error: String(err),
          message: "初始化状态失败",
        },
      });
    }
  },

  refreshMeta: async (bypass) => {
    if (!isTauri()) return;
    set({ metaLoading: true });
    try {
      const meta = await invoke<NetworkMeta>("fetch_network_meta", {
        bypassProxy: bypass ?? get().settings.bypassProxy,
      });
      set({ meta, metaLoading: false });
    } catch {
      set({ metaLoading: false });
    }
  },

  updateSettings: async (patch) => {
    const next = { ...get().settings, ...patch };
    set({ settings: next });
    if (isTauri()) {
      await invoke("save_settings", { settings: next }).catch(() => {});
    }
  },

  setTheme: async (themeId) => {
    applyTheme(themeId);
    await get().updateSettings({ themeId });
  },

  toggleUnit: async () => {
    const unit: SpeedUnit = get().settings.unit === "Mbps" ? "MB/s" : "Mbps";
    await get().updateSettings({ unit });
  },

  setStreams: async (streams) => {
    await get().updateSettings({ streams });
  },

  setBypassProxy: async (bypassProxy) => {
    await get().updateSettings({ bypassProxy });
    void get().refreshMeta(bypassProxy);
  },

  selectNode: async (selectedNodeId) => {
    await get().updateSettings({ selectedNodeId });
  },

  toggleDrawer: async () => {
    await get().updateSettings({ drawerOpen: !get().settings.drawerOpen });
  },

  startTest: async () => {
    const { settings, testing } = get();
    if (testing) {
      await get().cancelTest();
      return;
    }
    if (!isTauri()) {
      set({
        live: {
          ...initialLive,
          stage: "error",
          error: "当前处于纯浏览器预览环境，请通过 npm run tauri:dev 启动桌面实测。",
        },
      });
      return;
    }

    set({
      testing: true,
      live: {
        ...initialLive,
        stage: "ping",
        progress: 2,
        message: "正在发起异步测速任务…",
      },
    });

    try {
      const runId = await invoke<string>("start_speed_test", {
        req: {
          nodeId: settings.selectedNodeId,
          streams: settings.streams,
          bypassProxy: settings.bypassProxy,
        },
      });
      set({ activeRunId: runId });
    } catch (err) {
      set({
        testing: false,
        activeRunId: null,
        live: {
          ...initialLive,
          stage: "error",
          error: String(err),
          message: "启动测速失败",
        },
      });
    }
  },

  cancelTest: async () => {
    if (!isTauri()) return;
    const runId = get().activeRunId;
    await invoke("cancel_speed_test", { runId }).catch(() => {});
    set((cur) => ({
      testing: false,
      activeRunId: null,
      live: {
        ...cur.live,
        stage: "cancelled",
        message: "已手动取消测速",
      },
    }));
  },

  selectHistory: (id) => {
    if (get().testing) return;
    const h = get().history.find((item) => item.id === id);
    if (!h) return;
    set({
      selectedHistoryId: id,
      live: {
        stage: "done",
        progress: 100,
        currentMbps: h.downloadMbps,
        downloadMbps: h.downloadMbps,
        uploadMbps: h.uploadMbps,
        pingMs: h.pingMs,
        jitterMs: h.jitterMs,
        packetLoss: h.packetLoss,
        dnsMs: h.dnsMs,
        tlsMs: h.tlsMs,
        ttfbMs: h.ttfbMs,
        loadedDlPingMs: h.loadedDlPingMs,
        loadedUlPingMs: h.loadedUlPingMs,
        bufferbloatGrade: h.bufferbloatGrade,
        dlSeries: h.dlSeries ?? [],
        ulSeries: h.ulSeries ?? [],
        message: `查看历史快照 · ${h.nodeName}（${h.timestamp}）`,
        error: null,
      },
    });
  },

  togglePinHistory: async (id) => {
    if (!isTauri()) return;
    const history = await invoke<HistoryRecord[]>("toggle_pin_history", { id });
    set({ history });
  },

  deleteHistory: async (id) => {
    if (!isTauri()) return;
    const history = await invoke<HistoryRecord[]>("delete_history", { id });
    set((cur) => ({
      history,
      selectedHistoryId: cur.selectedHistoryId === id ? (history[0]?.id ?? null) : cur.selectedHistoryId,
    }));
  },

  clearHistory: async () => {
    if (!isTauri()) return;
    const history = await invoke<HistoryRecord[]>("clear_history");
    set({ history, selectedHistoryId: null, live: initialLive });
  },

  saveCustomNode: async (node) => {
    if (!isTauri()) return;
    const nodes = await invoke<SpeedNode[]>("save_custom_node", { node });
    set({ nodes });
  },

  deleteCustomNode: async (nodeId) => {
    if (!isTauri()) return;
    const nodes = await invoke<SpeedNode[]>("delete_custom_node", { nodeId });
    const selectedNodeId =
      get().settings.selectedNodeId === nodeId
        ? (nodes[0]?.id ?? "cf-auto")
        : get().settings.selectedNodeId;
    set({ nodes });
    if (selectedNodeId !== get().settings.selectedNodeId) {
      await get().updateSettings({ selectedNodeId });
    }
  },
}));
