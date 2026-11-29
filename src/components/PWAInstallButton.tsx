import { useEffect, useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../utils/usePWAInstall';

export function PWAInstallButton() {
  const { isInstalled, hasNativePrompt, platform, promptInstall } =
    usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (hasNativePrompt) {
      const outcome = await promptInstall();
      if (outcome === 'guide') setShowGuideModal(true);
    } else {
      setShowGuideModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="Install Sankalp Prep App"
        title="Install Android / iOS / Desktop App"
        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="hidden md:inline">Install App</span>
        <span className="md:hidden">App</span>
      </button>

      {showGuideModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="pwa-install-title"
                    className="text-base font-bold text-slate-900"
                  >
                    Install Sankalp Prep App
                  </h2>
                  <p className="text-xs text-slate-500">
                    Offline access · Full-screen study mode
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install guide"
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {platform === 'ios' ? (
              <div className="space-y-3 text-sm text-slate-700">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Install Sankalp Prep directly on your iPhone or iPad Home Screen:
                </p>
                <ol className="space-y-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl p-4 list-decimal list-inside">
                  <li>
                    Open this page in <strong>Safari</strong>.
                  </li>
                  <li className="inline-flex items-center gap-1 flex-wrap">
                    <span>Tap the</span>
                    <Share className="w-3.5 h-3.5 text-blue-700 inline" aria-hidden="true" />
                    <strong>Share</strong>
                    <span>button at the bottom bar.</span>
                  </li>
                  <li>
                    Scroll and tap <strong>Add to Home Screen</strong>.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-700">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Install Sankalp Prep as a fast native app on Android or Desktop Chrome/Edge:
                </p>
                <ol className="space-y-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl p-4 list-decimal list-inside">
                  <li>
                    Tap your browser menu (<strong>⋮</strong> on Android Chrome or install icon in Desktop address bar).
                  </li>
                  <li>
                    Select <strong>Install App</strong> or{' '}
                    <strong>Add to Home Screen</strong>.
                  </li>
                  <li>
                    Launch directly from your home screen with offline note & quiz support.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 right-4 z-50 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg inline-flex items-center gap-2"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
      <span>Offline Mode · Saved notes ready</span>
    </div>
  );
}
