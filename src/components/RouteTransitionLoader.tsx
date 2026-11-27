import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

/**
 * Smooth top progress bar + brief lightweight loading indicator on every route transition.
 */
export const RouteTransitionLoader: React.FC = () => {
  const location = useLocation();
  const isFirstRender = useRef(true);
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    setVisible(true);
    setProgress(28);

    const t1 = window.setTimeout(() => setProgress(78), 70);
    const t2 = window.setTimeout(() => setProgress(100), 200);
    const t3 = window.setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 340);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [location.pathname, location.search]);

  if (!visible) return null;

  return (
    <>
      {/* Top Progress Bar */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] bg-azota-100/80">
        <div
          style={{ width: `${progress}%` }}
          className="h-full bg-gradient-to-r from-azota-500 via-azota-600 to-sky-400 shadow-[0_0_8px_rgba(37,99,235,0.6)] transition-all duration-150 ease-out"
        />
      </div>

      {/* Lightweight Center Loading Pill */}
      <div className="pointer-events-none fixed inset-0 z-[95] flex items-center justify-center bg-white/35 backdrop-blur-[1px]">
        <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200/90 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-lg">
          <Loader2 className="h-4 w-4 animate-spin text-azota-600" />
          <span>Đang tải trang...</span>
        </div>
      </div>
    </>
  );
};
