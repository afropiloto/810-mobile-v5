'use client';

import {useCallback, useEffect, useState, useSyncExternalStore} from 'react';
import Image from 'next/image';
import {AnimatePresence, motion} from 'motion/react';

interface AppLaunchSplashProps {
  onComplete?: () => void;
}

const subscribeReducedMotion = (onStoreChange: () => void) => {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return () => {};
  }
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', onStoreChange);
  return () => mq.removeEventListener('change', onStoreChange);
};

const getReducedMotionSnapshot = () => {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

const SPECTRUM_BANDS = [
  {color: '#FEC70A', width: '58vw', top: '26%', delay: 0.04, startX: '-72vw', midX: '-6vw', endX: '82vw'},
  {color: '#FC7705', width: '52vw', top: '38%', delay: 0.1, startX: '-68vw', midX: '4vw', endX: '78vw'},
  {color: '#ED0A2C', width: '64vw', top: '50%', delay: 0.06, startX: '-74vw', midX: '0vw', endX: '84vw'},
  {color: '#D50385', width: '50vw', top: '62%', delay: 0.14, startX: '-66vw', midX: '-4vw', endX: '76vw'},
  {color: '#004ABA', width: '60vw', top: '74%', delay: 0.08, startX: '-70vw', midX: '8vw', endX: '80vw'},
] as const;

const EQUALIZER_BARS = [
  {color: '#FEC70A', height: 22, delay: 0.05},
  {color: '#FC7705', height: 30, delay: 0.12},
  {color: '#ED0A2C', height: 26, delay: 0.18},
  {color: '#D50385', height: 34, delay: 0.24},
  {color: '#004ABA', height: 24, delay: 0.3},
] as const;

export default function AppLaunchSplash({onComplete}: AppLaunchSplashProps) {
  const [visible, setVisible] = useState(true);
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false
  );

  const dismiss = useCallback(() => {
    setVisible(false);
    onComplete?.();
  }, [onComplete]);

  useEffect(() => {
    const duration = prefersReducedMotion ? 550 : 1650;
    const timer = setTimeout(dismiss, duration);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        dismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [dismiss, prefersReducedMotion]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="810-launch-splash"
          role="dialog"
          aria-modal="true"
          aria-label="810 Launching"
          initial={{opacity: 1}}
          animate={{opacity: 1}}
          exit={{opacity: 0, scale: prefersReducedMotion ? 1 : 1.04}}
          transition={{duration: prefersReducedMotion ? 0.2 : 0.38, ease: [0.22, 1, 0.36, 1]}}
          onClick={dismiss}
          className="fixed inset-0 z-[95] flex flex-col items-center justify-center overflow-hidden bg-black px-6 select-none cursor-pointer"
        >
          {/* Spectrum Radial Bloom Backdrop */}
          <motion.div
            aria-hidden="true"
            initial={{opacity: 0.2, scale: 0.82}}
            animate={{opacity: [0.25, 0.72, 0.55], scale: [0.85, 1.12, 1]}}
            transition={{duration: prefersReducedMotion ? 0.3 : 1.35, ease: 'easeOut'}}
            className="pointer-events-none absolute h-[420px] w-[420px] rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(254,199,10,0.34) 0%, rgba(252,119,5,0.22) 28%, rgba(237,10,44,0.24) 52%, rgba(213,3,133,0.18) 74%, rgba(0,74,186,0.2) 100%)',
            }}
          />

          {/* High-Velocity Broadcast Spectrum Beams */}
          {!prefersReducedMotion && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              {SPECTRUM_BANDS.map((band) => (
                <motion.div
                  key={band.color}
                  initial={{x: band.startX, opacity: 0}}
                  animate={{
                    x: [band.startX, band.midX, band.endX],
                    opacity: [0, 0.9, 0],
                  }}
                  transition={{
                    duration: 1.25,
                    delay: band.delay,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  style={{
                    top: band.top,
                    width: band.width,
                    backgroundColor: band.color,
                    boxShadow: `0 0 28px ${band.color}`,
                  }}
                  className="absolute left-1/2 h-[3px] -translate-x-1/2 rounded-full"
                />
              ))}
            </div>
          )}

          {/* Focal 810 Wordmark + Spectrum Energy Ring */}
          <div className="relative z-10 flex flex-col items-center">
            <motion.div
              initial={prefersReducedMotion ? {opacity: 0} : {opacity: 0, scale: 0.78, y: 14}}
              animate={prefersReducedMotion ? {opacity: 1} : {opacity: 1, scale: [0.78, 1.05, 1], y: 0}}
              transition={{duration: prefersReducedMotion ? 0.25 : 0.72, ease: [0.22, 1, 0.36, 1]}}
              className="relative flex flex-col items-center"
            >
              {/* Glowing Spectrum Frame */}
              <div className="relative rounded-2xl p-[2px] bg-gradient-to-r from-[#FEC70A] via-[#ED0A2C] to-[#004ABA] shadow-[0_0_48px_rgba(254,199,10,0.28)]">
                <div className="rounded-[14px] bg-black px-7 py-5 sm:px-9 sm:py-6">
                  <span className="relative block h-[64px] w-[280px] sm:h-[82px] sm:w-[360px] overflow-hidden bg-black">
                    <Image
                      src="/assets/aistudio/F426A63C-748A-4274-88DF-85598D56D613_a35f8cbe.png"
                      alt="810"
                      fill
                      sizes="360px"
                      priority
                      referrerPolicy="no-referrer"
                      className="object-cover object-[50%_47.8%]"
                    />
                  </span>
                </div>
              </div>

              {/* Animated 5-Color Spectrum Ribbon Under Logo */}
              <motion.div
                aria-hidden="true"
                initial={{scaleX: 0.15, opacity: 0}}
                animate={{scaleX: 1, opacity: 1}}
                transition={{
                  duration: prefersReducedMotion ? 0.2 : 0.65,
                  delay: prefersReducedMotion ? 0 : 0.25,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="mt-5 grid h-[4px] w-56 sm:w-72 grid-cols-5 overflow-hidden rounded-full"
              >
                <span className="bg-[#FEC70A]" />
                <span className="bg-[#FC7705]" />
                <span className="bg-[#ED0A2C]" />
                <span className="bg-[#D50385]" />
                <span className="bg-[#004ABA]" />
              </motion.div>

              {/* Spectrum Equalizer Bars */}
              {!prefersReducedMotion && (
                <div aria-hidden="true" className="mt-4 flex h-8 items-end gap-1.5">
                  {EQUALIZER_BARS.map((bar) => (
                    <motion.span
                      key={bar.color}
                      initial={{scaleY: 0.35, opacity: 0.4}}
                      animate={{
                        scaleY: [0.35, 1, 0.55, 0.9, 0.4],
                        opacity: [0.4, 1, 0.8, 1, 0.65],
                      }}
                      transition={{
                        duration: 1.1,
                        delay: bar.delay,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                      style={{
                        height: `${bar.height}px`,
                        backgroundColor: bar.color,
                        transformOrigin: 'bottom',
                      }}
                      className="w-1.5 rounded-full"
                    />
                  ))}
                </div>
              )}

              <motion.p
                initial={{opacity: 0, y: 6}}
                animate={{opacity: 1, y: 0}}
                transition={{
                  duration: prefersReducedMotion ? 0.2 : 0.45,
                  delay: prefersReducedMotion ? 0 : 0.36,
                }}
                className="mt-4 font-display text-xs sm:text-sm font-bold tracking-[0.28em] text-[#F7DBB0] uppercase"
              >
                Live Social Attention Markets
              </motion.p>
            </motion.div>
          </div>

          <motion.span
            initial={{opacity: 0}}
            animate={{opacity: 0.7}}
            transition={{delay: 0.45, duration: 0.3}}
            className="absolute bottom-8 font-mono text-[11px] tracking-wider text-zinc-400"
          >
            TAP ANYWHERE TO ENTER
          </motion.span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
