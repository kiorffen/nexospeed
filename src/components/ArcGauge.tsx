import { formatSpeed } from "../store";
import type { SpeedUnit, TestStage } from "../types";

interface ArcGaugeProps {
  valueMbps: number;
  unit: SpeedUnit;
  stage: TestStage;
  size?: number;
}

const STAGE_LABEL: Record<TestStage, string> = {
  idle: "待启动",
  ping: "延迟探测",
  download: "下行测速 ↓",
  upload: "上行测速 ↑",
  bloat: "负载延迟",
  done: "稳态下行",
  cancelled: "已取消",
  error: "连接异常",
};

export function ArcGauge({ valueMbps, unit, stage, size = 216 }: ArcGaugeProps) {
  // 自适应量程：2000M 超千兆自动扩展至 2500 Mbps，常规宽带 600 / 1200 Mbps
  const maxScale = valueMbps > 900 ? 2500 : valueMbps > 450 ? 1200 : 600;
  const ratio = Math.min(1, Math.max(0, valueMbps / maxScale));
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const arcLength = circumference * 0.72;
  const dash = arcLength * ratio;
  const strokeColor =
    stage === "upload"
      ? "var(--ul)"
      : stage === "error"
        ? "var(--err)"
        : "var(--accent)";

  return (
    <div
      className="relative flex items-center justify-center shrink-0 select-none"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 220 220" className="w-full h-full">
        <circle
          cx="110"
          cy="110"
          r={radius}
          fill="none"
          stroke="var(--track)"
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${arcLength} ${circumference}`}
          transform="rotate(140.4 110 110)"
        />
        <circle
          cx="110"
          cy="110"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
          transform="rotate(140.4 110 110)"
          style={{ transition: "stroke-dasharray 140ms linear, stroke 180ms ease" }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
        <span className="text-xs" style={{ color: "var(--fg-muted)" }}>
          {STAGE_LABEL[stage]}
        </span>
        <span
          className="font-mono font-semibold tabular-nums tracking-tight text-4xl mt-1"
          style={{ color: "var(--fg)" }}
        >
          {formatSpeed(valueMbps, unit)}
        </span>
        <span className="text-xs font-mono mt-0.5" style={{ color: "var(--fg-subtle)" }}>
          {unit}
        </span>
      </div>
    </div>
  );
}
