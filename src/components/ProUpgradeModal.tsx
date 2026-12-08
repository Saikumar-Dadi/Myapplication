import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Crown,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';

type PricingPlanId = 'monthly' | 'annual';

interface PricingPlan {
  id: PricingPlanId;
  name: string;
  priceLabel: string;
  periodLabel: string;
  amountPaise: number;
  originalPriceLabel?: string;
  tag: string;
  subline: string;
  badgeText?: string;
}

const PRICING_PLANS: PricingPlan[] = [
  {
    id: 'monthly',
    name: 'Monthly Pro',
    priceLabel: '₹99',
    periodLabel: '/ month',
    amountPaise: 9900,
    tag: 'Flexible Monthly',
    subline: '9900 paise · Full Pro access for 30 days · Cancel anytime.',
  },
  {
    id: 'annual',
    name: 'Annual Pro',
    priceLabel: '₹999',
    periodLabel: '/ year',
    amountPaise: 99900,
    originalPriceLabel: '₹1,188',
    tag: 'Save ₹189 · 2 Months Free',
    subline: '99900 paise · Just ₹83.25/month across all 7 exams.',
    badgeText: 'Save ₹189 · 2 Months Free',
  },
];

interface RazorpaySuccessPayload {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayFailurePayload {
  error?: {
    description?: string;
    reason?: string;
  };
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on: (
    event: 'payment.failed',
    handler: (resp: RazorpayFailurePayload) => void
  ) => void;
}

interface RazorpayConstructor {
  new (options: Record<string, unknown>): RazorpayCheckoutInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let razorpayScriptPromise: Promise<boolean> | null = null;

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), {
        once: true,
      });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

interface ProUpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  userEmail?: string | null;
  accessToken?: string | null;
  isGuest: boolean;
  trialExpired?: boolean;
  trialDaysRemaining?: number;
  onOpenFreeNcert?: () => void;
  onSignInClick: () => void;
  onRefreshProStatus: () => Promise<boolean>;
}

export const ProUpgradeModal: React.FC<ProUpgradeModalProps> = ({
  isOpen,
  onClose,
  userEmail,
  accessToken,
  isGuest,
  trialExpired = false,
  trialDaysRemaining = 7,
  onOpenFreeNcert,
  onSignInClick,
  onRefreshProStatus,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<PricingPlanId>('annual');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && !isGuest) {
      void loadRazorpayCheckoutScript();
    }
  }, [isOpen, isGuest]);

  if (!isOpen) return null;

  const selectedPlan =
    PRICING_PLANS.find((p) => p.id === selectedPlanId) || PRICING_PLANS[1];

  const handleRazorpayCheckout = async () => {
    if (isGuest || !accessToken) {
      onClose();
      onSignInClick();
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);
    setStatusNote(null);

    try {
      const alreadyPro = await onRefreshProStatus();
      if (alreadyPro) {
        setStatusNote(
          `${selectedPlan.name} is active on your Sankalp Prep account.`
        );
        window.setTimeout(() => {
          onClose();
        }, 700);
        return;
      }

      setErrorMessage(
        'Direct Razorpay checkout is unavailable in static browser-only deployments without a payment verification server. Tap Continue 7-Day Free Trial or Refresh Pro Status if you have an active pass.'
      );
    } catch {
      setErrorMessage('Could not check Pro status right now. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleManualRefresh = async () => {
    if (isGuest) {
      onClose();
      onSignInClick();
      return;
    }
    setIsRefreshing(true);
    setErrorMessage(null);
    setStatusNote(null);
    try {
      const unlocked = await onRefreshProStatus();
      if (unlocked) {
        onClose();
      } else {
        setStatusNote(
          `No active Pro subscription found yet for ${userEmail || 'this account'}. Complete UPI or Card checkout above for instant activation.`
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
        <div
          className={`${
            trialExpired ? 'bg-slate-950 border-b border-amber-500/30' : 'bg-slate-900'
          } text-white px-5 py-4 flex items-center justify-between gap-3`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              {trialExpired ? (
                <Lock className="w-5 h-5 text-amber-400" aria-hidden="true" />
              ) : (
                <Crown className="w-5 h-5 text-amber-400" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h2 id="pro-upgrade-title" className="text-base font-bold">
                {trialExpired
                  ? 'Your 7-Day Free Trial Has Ended'
                  : 'Sankalp Prep Pro Pass'}
              </h2>
              <p className="text-xs text-slate-300">
                {trialExpired
                  ? 'Unlock Study Plan, Chapters, Audio, Tests, PYQs & Daily News · NCERT Books stay free'
                  : `7-Day Free Full-Access Trial (${trialDaysRemaining} ${
                      trialDaysRemaining === 1 ? 'Day' : 'Days'
                    } Left · NCERT Books Free Forever)`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={trialExpired && onOpenFreeNcert ? onOpenFreeNcert : onClose}
            aria-label={
              trialExpired ? 'Explore Free NCERT Books' : 'Close upgrade modal'
            }
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Highlight Banner */}
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex items-center justify-center gap-2 text-center">
          <Sparkles className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
          <span className="text-xs font-bold text-amber-950">
            {trialExpired
              ? 'Upgrade to Pro: ₹99/month or ₹999/year (Save ₹189 · 2 Months Free)'
              : '7-Day Free Full-Access Trial (NCERT Books Free Forever) · ₹99/mo or ₹999/yr'}
          </span>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Unified 2-Plan Selector */}
          <div className="space-y-2.5" role="radiogroup" aria-label="Choose Pro Plan">
            {PRICING_PLANS.map((plan) => {
              const isSelected = plan.id === selectedPlanId;
              const isAnnual = plan.id === 'annual';

              return (
                <button
                  key={plan.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => {
                    setSelectedPlanId(plan.id);
                    setErrorMessage(null);
                    setStatusNote(null);
                  }}
                  className={`w-full text-left p-3.5 sm:p-4 rounded-xl border transition-all relative ${
                    isSelected && isAnnual
                      ? 'bg-amber-50/70 border-amber-400 ring-2 ring-amber-300/60'
                      : isSelected
                      ? 'bg-indigo-50/60 border-indigo-600 ring-2 ring-indigo-200'
                      : isAnnual
                      ? 'bg-amber-50/25 border-amber-300 hover:border-amber-400'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {plan.name}
                        </span>
                        {plan.badgeText ? (
                          <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-extrabold tracking-wide whitespace-nowrap">
                            {plan.badgeText}
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-indigo-700">
                            · {plan.tag}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">{plan.subline}</p>
                    </div>

                    <div className="text-right shrink-0">
                      {plan.originalPriceLabel && (
                        <div className="text-xs font-mono text-slate-400 line-through tabular-nums">
                          {plan.originalPriceLabel}
                        </div>
                      )}
                      <div className="text-lg font-extrabold text-slate-900 font-mono tabular-nums leading-tight">
                        {plan.priceLabel}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {plan.periodLabel}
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
              <CheckCircle2
                className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Adaptive study plans, smart missed-day recovery &amp; Daily Current Affairs across all 7 exams
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2
                className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Chapters &amp; Audio Revision, Test Series &amp; 30-Yr PYQs (NCERT Books remain 100% free forever)
              </span>
            </li>
          </ul>

          {/* Payment Method Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
              <span>UPI Intent (GPay · PhonePe · Paytm)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-indigo-700" aria-hidden="true" />
              <span>Cards · NetBanking</span>
            </span>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2"
            >
              <AlertCircle
                className="w-4 h-4 text-red-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          )}

          {statusNote && (
            <div
              role="status"
              className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2"
            >
              <ShieldCheck
                className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{statusNote}</span>
            </div>
          )}

          {/* Primary Razorpay Standard Checkout CTA */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={isProcessing || isRefreshing}
              onClick={() => void handleRazorpayCheckout()}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-xs"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Opening Razorpay Checkout...</span>
                </>
              ) : isGuest ? (
                <>
                  <Crown className="w-4 h-4 text-amber-300" aria-hidden="true" />
                  <span>
                    Sign In to Pay {selectedPlan.priceLabel}
                    {selectedPlan.periodLabel}
                  </span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 text-amber-300" aria-hidden="true" />
                  <span>
                    Pay {selectedPlan.priceLabel}
                    {selectedPlan.periodLabel} via UPI / Card
                  </span>
                </>
              )}
            </button>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={isProcessing || isRefreshing}
                onClick={() => void handleManualRefresh()}
                className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {isRefreshing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Refresh Pro Status</span>
              </button>

              <button
                type="button"
                onClick={trialExpired && onOpenFreeNcert ? onOpenFreeNcert : onClose}
                className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
              >
                {trialExpired ? 'Explore Free NCERT Books' : 'Continue 7-Day Free Trial'}
              </button>
            </div>
          </div>

          {/* Trust Footer */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500 text-center">
            <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>
              Secured by Razorpay Standard Checkout · Instant Supabase Activation
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
