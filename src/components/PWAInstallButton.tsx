import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState<boolean>(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      {isInstallable && (
        <button
          onClick={install}
          className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-950 hover:bg-indigo-900 border border-indigo-800 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs whitespace-nowrap"
          title="Install Fuji Japanese Academy app onto your device"
        >
          <span>📲</span>
          <span>Install Mobile App</span>
        </button>
      )}

      {isIOS && !isInstallable && (
        <button
          onClick={() => setShowIOSGuide(true)}
          className="px-2.5 py-1 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 border border-stone-200 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
          title="Install on iPhone / iPad Safari"
        >
          <span>📲</span>
          <span>Install App</span>
        </button>
      )}

      {/* iOS Safari Installation Guide Modal */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 border border-stone-200 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
                <span>📲</span>
                <span>Install on iPhone / iPad</span>
              </h3>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="text-stone-400 hover:text-stone-700 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              To install <strong>Fuji Japanese Academy</strong> as a standalone mobile app with offline capability:
            </p>

            <div className="bg-stone-50 p-3.5 rounded-xl border border-stone-200 space-y-2 text-xs text-stone-700">
              <div className="flex items-start gap-2">
                <span className="font-bold text-indigo-900">1.</span>
                <span>Tap the <strong>Share</strong> button (box with upward arrow) at the bottom of Safari.</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="font-bold text-indigo-900">2.</span>
                <span>Scroll down and tap <strong>Add to Home Screen</strong>.</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="font-bold text-indigo-900">3.</span>
                <span>Tap <strong>Add</strong> at top right to launch from your home screen anytime.</span>
              </div>
            </div>

            <button
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
