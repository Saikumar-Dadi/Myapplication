import React from 'react';
import { AlertCircle, RefreshCw, X } from 'lucide-react';

interface AudioNoticeBannerProps {
  notice: string | null;
  onRetry?: () => void;
  onDismiss?: () => void;
  dark?: boolean;
}

export const AudioNoticeBanner: React.FC<AudioNoticeBannerProps> = ({
  notice,
  onRetry,
  onDismiss,
  dark = false,
}) => {
  if (!notice) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 border ${
        dark
          ? 'bg-amber-950/70 border-amber-500/40 text-amber-100'
          : 'bg-amber-50 border-amber-200 text-amber-900'
      }`}
    >
      <div className="flex items-start gap-2 min-w-0 flex-1">
        <AlertCircle
          className={`w-4 h-4 shrink-0 mt-0.5 ${
            dark ? 'text-amber-300' : 'text-amber-600'
          }`}
          aria-hidden="true"
        />
        <span className="leading-snug">{notice}</span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
              dark
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                : 'bg-amber-600 hover:bg-amber-700 text-white'
            }`}
          >
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
            <span>Retry Audio</span>
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss audio notice"
            className={`p-1 rounded-lg transition-colors ${
              dark
                ? 'text-amber-200 hover:bg-amber-900/60'
                : 'text-amber-700 hover:bg-amber-100'
            }`}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};
