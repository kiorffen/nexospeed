import { useEffect, useRef } from "react";
import type { ThemeId } from "../types";

interface SparklineChartProps {
  dlSeries: number[];
  ulSeries: number[];
  themeId: ThemeId;
  height?: number;
}

export function SparklineChart({
  dlSeries,
  ulSeries,
  themeId,
  height = 106,
}: SparklineChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const cs = getComputedStyle(document.documentElement);
      const border = cs.getPropertyValue("--border").trim() || "#2d353e";
      const accent = cs.getPropertyValue("--accent").trim() || "#5ea6a0";
      const ulColor = cs.getPropertyValue("--ul").trim() || "#8e9aa7";
      const subtle = cs.getPropertyValue("--fg-subtle").trim() || "#64707d";

      const pad = { l: 8, r: 8, t: 10, b: 14 };
      const w = rect.width - pad.l - pad.r;
      const h = rect.height - pad.t - pad.b;

      const values = [...dlSeries, ...ulSeries];
      const maxVal = Math.max(...values, 50) * 1.15;

      // 水平参考虚线
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.6;
      for (let i = 0; i <= 2; i++) {
        const y = pad.t + (h / 2) * i;
        ctx.beginPath();
        ctx.moveTo(pad.l, y);
        ctx.lineTo(pad.l + w, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      if (dlSeries.length < 2 && ulSeries.length < 2) {
        ctx.fillStyle = subtle;
        ctx.font = '12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("等待测速采样数据…", rect.width / 2, rect.height / 2);
        return;
      }

      const maxLen = Math.max(dlSeries.length, ulSeries.length, 16);
      const plot = (data: number[], color: string) => {
        if (data.length < 2) return;
        ctx.beginPath();
        data.forEach((v, i) => {
          const x = pad.l + (i / (maxLen - 1)) * w;
          const y = pad.t + h - Math.min(1, v / maxVal) * h;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.stroke();
      };

      plot(dlSeries, accent);
      plot(ulSeries, ulColor);
    };

    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [dlSeries, ulSeries, themeId]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height }}
      className="w-full block"
    />
  );
}
