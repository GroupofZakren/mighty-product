import { useEffect, useState } from 'react';
import { useStore } from '@/context/StoreContext';
import { BRAND_LOGO_URL } from '@/data/defaults';

interface IntroSplashProps {
  onComplete?: () => void;
}

export function IntroSplash({ onComplete }: IntroSplashProps) {
  const { state } = useStore();
  const { settings } = state;
  const [imgFailed, setImgFailed] = useState(false);
  const [phase, setPhase] = useState<'enter' | 'exit' | 'done'>(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return 'done';
    }
    return 'enter';
  });

  useEffect(() => {
    if (phase === 'done') {
      onComplete?.();
      return;
    }

    const exitTimer = window.setTimeout(() => {
      setPhase('exit');
    }, 1850);

    const doneTimer = window.setTimeout(() => {
      setPhase('done');
      onComplete?.();
    }, 2480);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [phase, onComplete]);

  useEffect(() => {
    if (phase === 'done') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [phase]);

  if (phase === 'done') return null;

  const logoSrc = settings.logoUrl && !imgFailed ? settings.logoUrl : BRAND_LOGO_URL;

  const handleSkip = () => {
    setPhase('exit');
    window.setTimeout(() => {
      setPhase('done');
      onComplete?.();
    }, 450);
  };

  return (
    <div
      role="status"
      aria-label={`Loading ${settings.brandName}`}
      onClick={handleSkip}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#23050d] text-[#faf7f3] select-none transition-all duration-600 ease-[cubic-bezier(0.76,0,0.24,1)] ${
        phase === 'exit' ? 'pointer-events-none opacity-0 scale-[1.04]' : 'opacity-100 scale-100'
      }`}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(114, 24, 46, 0.55) 0%, rgba(59, 10, 22, 0.92) 48%, rgba(24, 3, 9, 1) 100%)',
        }}
      />

      <div className="splash-glow pointer-events-none absolute h-[340px] w-[340px] rounded-full bg-[#c89b5b]/16 blur-3xl sm:h-[420px] sm:w-[420px]" />

      <div className="relative z-10 flex flex-col items-center px-6 text-center">
        <div className="relative flex h-[156px] w-[156px] items-center justify-center sm:h-[188px] sm:w-[188px]">
          <svg
            viewBox="0 0 200 200"
            className="splash-ring-outer pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <circle
              cx="100"
              cy="100"
              r="95"
              fill="none"
              stroke="rgba(226,190,132,0.32)"
              strokeWidth="0.9"
              strokeDasharray="4 6"
            />
          </svg>

          <svg
            viewBox="0 0 200 200"
            className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="splashGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f0d5a3" />
                <stop offset="50%" stopColor="#c89b5b" />
                <stop offset="100%" stopColor="#8c622b" />
              </linearGradient>
            </defs>
            <circle
              cx="100"
              cy="100"
              r="86"
              fill="none"
              stroke="url(#splashGoldGrad)"
              strokeWidth="1.6"
              strokeLinecap="round"
              className="splash-ring-draw"
            />
          </svg>

          <div className="splash-logo-pop relative h-[126px] w-[126px] overflow-hidden rounded-full border border-[#e2be84]/70 bg-[#3b0a16] shadow-[0_20px_50px_rgba(0,0,0,0.55)] sm:h-[152px] sm:w-[152px]">
            {!imgFailed ? (
              <img
                src={logoSrc}
                alt={settings.brandName}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center font-display text-4xl font-semibold tracking-wider text-[#e2be84]">
                MP
              </div>
            )}
            <div className="splash-shimmer pointer-events-none absolute inset-0" />
          </div>
        </div>

        <div className="mt-7 overflow-hidden">
          <p className="splash-title font-display text-[30px] font-medium uppercase leading-none tracking-[0.22em] text-[#faf7f3] sm:text-[40px]">
            {settings.brandName}
          </p>
        </div>

        <div className="splash-rule mt-4 h-[1px] bg-gradient-to-r from-transparent via-[#e2be84] to-transparent" />

        <p className="splash-subtitle mt-3.5 text-[10px] font-medium uppercase tracking-[0.34em] text-[#dcb092] sm:text-[11px]">
          {settings.tagline}
        </p>

        <div className="mt-9 h-[2px] w-28 overflow-hidden rounded-full bg-[#faf7f3]/12">
          <div className="splash-progress h-full bg-gradient-to-r from-[#c89b5b] via-[#f0d5a3] to-[#c89b5b]" />
        </div>
      </div>

      <span className="splash-skip absolute bottom-7 text-[10px] uppercase tracking-[0.24em] text-[#e2be84]/55">
        Tap to enter
      </span>
    </div>
  );
}
