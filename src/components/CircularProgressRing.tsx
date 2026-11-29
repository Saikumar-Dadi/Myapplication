import React, { useEffect, useState } from 'react';

interface CircularProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  trackClassName?: string;
  progressClassName?: string;
  centerLabel?: string;
  centerClassName?: string;
  ariaLabel?: string;
}

export const CircularProgressRing: React.FC<CircularProgressRingProps> = ({
  percent,
  size = 64,
  strokeWidth = 6,
  trackClassName = 'text-slate-200',
  progressClassName = 'text-blue-700',
  centerLabel,
  centerClassName = 'text-xs font-bold text-slate-900 font-mono tabular-nums',
  ariaLabel,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const [animatedPercent, setAnimatedPercent] = useState<number>(0);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setAnimatedPercent(clamped);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [clamped]);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (animatedPercent / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className={trackClassName}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className={`${progressClassName} transition-[stroke-dashoffset] duration-700 ease-out`}
        />
      </svg>
      {centerLabel !== undefined && (
        <span className={`absolute inset-0 flex items-center justify-center ${centerClassName}`}>
          {centerLabel}
        </span>
      )}
    </div>
  );
};
