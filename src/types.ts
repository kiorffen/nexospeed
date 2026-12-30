export type ThemeId = "slate-teal" | "sage-charcoal" | "warm-clay" | "mono-paper";
export type SpeedUnit = "Mbps" | "MB/s";
export type TestStage =
  | "idle"
  | "ping"
  | "download"
  | "upload"
  | "bloat"
  | "done"
  | "cancelled"
  | "error";

export interface SpeedNode {
  id: string;
  name: string;
  region: string;
  category: "domestic" | "global" | "custom";
  downloadUrl: string;
  downloadUrls: string[];
  uploadUrl?: string | null;
  pingUrl: string;
  isBuiltin: boolean;
  supportsUpload: boolean;
  notes: string;
}

export interface AppSettings {
  themeId: ThemeId;
  unit: SpeedUnit;
  streams: number;
  bypassProxy: boolean;
  selectedNodeId: string;
  drawerOpen: boolean;
}

export interface NetworkMeta {
  exitIp: string;
  isp: string;
  colo: string;
  country: string;
  domesticIp?: string | null;
  domesticInfo?: string | null;
  splitProxyDetected?: boolean;
  proxySuspected: boolean;
  proxyEnvHint?: string | null;
}

export interface HistoryRecord {
  id: string;
  timestamp: string;
  nodeId: string;
  nodeName: string;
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
  streams: number;
  bypassProxy: boolean;
  exitIp: string;
  isp: string;
  colo: string;
  pinned: boolean;
  dlSeries: number[];
  ulSeries: number[];
}

export interface BootstrapState {
  settings: AppSettings;
  nodes: SpeedNode[];
  history: HistoryRecord[];
}

export interface SpeedProgressEvent {
  runId: string;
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
  dlPoint?: number | null;
  ulPoint?: number | null;
  message: string;
  done: boolean;
  error?: string | null;
  record?: HistoryRecord | null;
}
