import React, { useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Flame,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';

type PricingTierId = 'monthly' | '6month' | 'annual';

interface PricingTier {
  id: PricingTierId;
  name: string;
  priceLabel: string;
  periodLabel: string;
  originalPriceLabel?: string;
  tag: string;
  subline: string;
  badgeText?: string;
}

const PRICING_TIERS: PricingTier[] = [
  {
    id: 'monthly',
    name: 'Monthly Starter',
    priceLabel: '₹499',
    periodLabel: '/ month',
    tag: 'Low-Risk Trial',
    subline: 'Full access for 30 days. Cancel or upgrade anytime.',
  },
  {
    id: '6month',
    name: '6-Month Exam Sprint',
    priceLabel: '₹1,499',
    periodLabel: '/ 6 months',
    tag: 'Prelims + Mains Focus',
    subline: '₹250/month · Ideal for upcoming exam cycle.',
  },
  {
    id: 'annual',
    name: '1-Year Complete Pro Pass',
    priceLabel: '₹2,499',
    periodLabel: '/ year',
    originalPriceLabel: '₹5,000',
    tag: 'BEST VALUE · 50% OFF',
    subline: 'Just ₹6.80/day — less than a cup of tea!',
    badgeText: 'BEST VALUE · 50% OFF',
  },
];

interface ProUpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  userEmail?: string | null;
  isGuest: boolean;
  onSignInClick: () => void;
  onRefreshProStatus: () => Promise<boolean>;
}

export const ProUpgradeModal: React.FC<ProUpgradeModalProps> = ({
  isOpen,
  onClose,
  userEmail,
  isGuest,
  onSignInClick,
  onRefreshProStatus,
}) => {
  const [selectedTierId, setSelectedTierId] = useState<PricingTierId>('annual');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  if (!isOpen) return null;

  const selectedTier =
    PRICING_TIERS.find((t) => t.id === selectedTierId) || PRICING_TIERS[2];

  const handleCtaAction = async () => {
    if (isGuest) {
      onClose();
      onSignInClick();
      return;
    }

    setIsRefreshing(true);
    setStatusNote(null);
    try {
      const unlocked = await onRefreshProStatus();
      if (unlocked) {
        onClose();
      } else {
        setStatusNote(
          `Selected ${selectedTier.name} (${selectedTier.priceLabel}). Share your registered email (${
            userEmail || 'your account email'
          }) with the Sankalp Prep administrator for instant Pro activation, then tap below again.`
        );
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-upgrade-title"
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden my-auto">
        {/* Top Modal Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-amber-400" aria-hidden="true" />
            </div>
            <div>
              <h2 id="pro-upgrade-title" className="text-base font-bold">
                Sankalp Prep Pro Pass
              </h2>
              <p className="text-xs text-slate-300">
                All 6 Govt Exams · Exhaustive Notes & Audio
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Urgency Offer Banner */}
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex items-center justify-center gap-2 text-center">
          <Flame className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
          <span className="text-xs font-bold text-amber-950">
            🔥 Founding Member Launch Offer: Flat 50% OFF Annual Pass (Only 14 of 50 Launch Seats Left!)
          </span>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* 3-Tier Selectable Cards */}
          <div className="space-y-2.5" role="radiogroup" aria-label="Choose Pro Plan">
            {PRICING_TIERS.map((tier) => {
              const isSelected = tier.id === selectedTierId;
              const isAnnual = tier.id === 'annual';

              return (
                <button
                  key={tier.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => {
                    setSelectedTierId(tier.id);
                    setStatusNote(null);
                  }}
                  className={`w-full text-left p-3.5 sm:p-4 rounded-xl border transition-all relative ${
                    isSelected && isAnnual
                      ? 'bg-amber-50/60 border-amber-400 ring-2 ring-amber-300/60'
                      : isSelected
                      ? 'bg-indigo-50/50 border-indigo-500 ring-2 ring-indigo-200'
                      : isAnnual
                      ? 'bg-amber-50/25 border-amber-300 hover:border-amber-400'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {tier.name}
                        </span>
                        {tier.badgeText ? (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[10px] font-extrabold tracking-wide whitespace-nowrap">
                            {tier.badgeText}
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-indigo-700">
                            · {tier.tag}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">{tier.subline}</p>
                    </div>

                    <div className="text-right shrink-0">
                      {tier.originalPriceLabel && (
                        <div className="text-xs font-mono text-slate-400 line-through tabular-nums">
                          {tier.originalPriceLabel}
                        </div>
                      )}
                      <div className="text-lg font-extrabold text-slate-900 font-mono tabular-nums leading-tight">
                        {tier.priceLabel}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {tier.periodLabel}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Core Pro Features */}
          <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 pt-1">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>Full Day 3+ adaptive schedules & missed-day recovery across all 6 exams</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>Unabridged 5-section study modules, Mains blueprints & Telugu-English audio</span>
            </li>
          </ul>

          {statusNote && (
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{statusNote}</span>
            </div>
          )}

          {/* Dynamic CTA + Dismiss */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={isRefreshing}
              onClick={() => void handleCtaAction()}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {isRefreshing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Verifying Account Status...</span>
                </>
              ) : isGuest ? (
                <>
                  <Crown className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <span>
                    Sign In to Unlock {selectedTier.name} — {selectedTier.priceLabel}
                  </span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <span>
                    Unlock {selectedTier.name} — {selectedTier.priceLabel}
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[38px] text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
            >
              Continue Free Preview
            </button>
          </div>

          {/* Trust Footer */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500 text-center">
            <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>
              Instant Activation · Trusted by Government Exam Aspirants · 100% Exam-Focused
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
