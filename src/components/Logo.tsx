interface LogoProps {
  size?: number;
  className?: string;
}

/**
 * NexoSpeed · 方案 2「双轨吞吐 (Dual Flow)」哑光几何 Logo
 * 颜色跟随 NexoGrip 4 套主题 CSS 变量实时切换
 */
export function Logo({ size = 20, className = "" }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="NexoSpeed Logo"
    >
      <rect width="256" height="256" rx="58" fill="var(--logo-tile)" />
      <rect
        x="6"
        y="6"
        width="244"
        height="244"
        rx="52"
        fill="none"
        stroke="var(--logo-border)"
        strokeWidth="4"
      />
      {/* 下行轨（accent） */}
      <path
        d="M88 64 H110 C116 64 120 68 120 74 V142 H140 C145 142 148 148 144 152 L106 192 C102 196 96 196 92 192 L54 152 C50 148 53 142 58 142 H78 V74 C78 68 82 64 88 64 Z"
        fill="var(--logo-accent)"
      />
      {/* 上行轨（primary） */}
      <path
        d="M168 192 H146 C140 192 136 188 136 182 V114 H116 C111 114 108 108 112 104 L150 64 C154 60 160 60 164 64 L202 104 C206 108 203 114 198 114 H178 V182 C178 188 174 192 168 192 Z"
        fill="var(--logo-primary)"
      />
      <rect x="60" y="64" width="14" height="14" rx="4" fill="var(--logo-muted)" />
      <rect x="182" y="178" width="14" height="14" rx="4" fill="var(--logo-muted)" />
    </svg>
  );
}
