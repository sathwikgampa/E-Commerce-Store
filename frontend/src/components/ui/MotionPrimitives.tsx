import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  useVelocity,
} from 'framer-motion';
import { Check } from 'lucide-react';
import { cn } from '../../lib/utils';
import { ButtonVariant, buttonClasses } from './Button';

/* ───────────────────────────────────────────────────────────────────────────
   1. TOGGLE SQUASH — Knob stretches while sliding, then lands round
   ─────────────────────────────────────────────────────────────────────────── */
export const SquashToggleKnob: React.FC<{
  checked: boolean;
  className?: string;
}> = ({ checked, className }) => {
  const reduced = useReducedMotion();
  const prevRef = useRef(checked);
  const [animKey, setAnimKey] = useState(0);

  useEffect(() => {
    if (prevRef.current !== checked) {
      prevRef.current = checked;
      setAnimKey((k) => k + 1);
    }
  }, [checked]);

  return (
    <motion.span
      key={animKey}
      aria-hidden="true"
      initial={
        reduced || animKey === 0
          ? false
          : {
              x: checked ? 3 : 18,
              scaleX: 1,
              scaleY: 1,
            }
      }
      animate={
        reduced
          ? { x: checked ? 18 : 3 }
          : {
              x: checked ? 18 : 3,
              scaleX: animKey === 0 ? 1 : [1, 1.42, 0.9, 1],
              scaleY: animKey === 0 ? 1 : [1, 0.78, 1.08, 1],
            }
      }
      transition={{
        x: { type: 'spring', stiffness: 480, damping: 30 },
        scaleX: { duration: 0.34, times: [0, 0.35, 0.72, 1], ease: 'easeOut' },
        scaleY: { duration: 0.34, times: [0, 0.35, 0.72, 1], ease: 'easeOut' },
      }}
      className={cn(
        'inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm will-change-transform',
        className
      )}
    />
  );
};

/* ───────────────────────────────────────────────────────────────────────────
   1b. HOLD TO CONFIRM — Safer deletes: stretches/fills on hold, drains back if released early
   ─────────────────────────────────────────────────────────────────────────── */
export const HoldToConfirmButton: React.FC<{
  onConfirm: () => void | Promise<void>;
  label?: string;
  holdingLabel?: string;
  holdDurationMs?: number;
  disabled?: boolean;
  isLoading?: boolean;
  className?: string;
}> = ({
  onConfirm,
  label = 'Hold to delete',
  holdingLabel = 'Keep holding…',
  holdDurationMs = 850,
  disabled = false,
  isLoading = false,
  className,
}) => {
  const reduced = useReducedMotion();
  const progress = useMotionValue(0);
  const scaleX = useTransform(progress, [0, 0.35, 0.85, 1], [1, 1.03, 1.05, 0.98]);
  const scaleY = useTransform(progress, [0, 0.35, 0.85, 1], [1, 0.96, 0.94, 1.02]);
  const fillWidth = useTransform(progress, (v) => `${Math.round(v * 100)}%`);
  const knobLeft = useTransform(progress, (v) => `${Math.min(92, Math.max(4, v * 92))}%`);
  const knobStretch = useTransform(progress, [0, 0.2, 0.75, 1], [1, 1.35, 1.25, 1]);

  const [isHolding, setIsHolding] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const animRef = useRef<ReturnType<typeof animate> | null>(null);

  const startHold = () => {
    if (disabled || isLoading || confirmed) return;
    setIsHolding(true);
    animRef.current?.stop();
    const durationSec = reduced ? 0.15 : (holdDurationMs / 1000) * (1 - progress.get());
    animRef.current = animate(progress, 1, {
      duration: Math.max(0.1, durationSec),
      ease: 'linear',
      onComplete: async () => {
        setIsHolding(false);
        setConfirmed(true);
        await onConfirm();
        setConfirmed(false);
        progress.set(0);
      },
    });
  };

  const cancelHold = () => {
    if (!isHolding) return;
    setIsHolding(false);
    animRef.current?.stop();
    animRef.current = animate(progress, 0, {
      type: 'spring',
      stiffness: 260,
      damping: 26,
    });
  };

  useEffect(() => () => animRef.current?.stop(), []);

  return (
    <motion.button
      type="button"
      disabled={disabled || isLoading}
      style={reduced ? undefined : { scaleX, scaleY }}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          cancelHold();
        }
      }}
      aria-label={`${label}. Press and hold to confirm.`}
      className={cn(
        'relative inline-flex h-11 min-w-[11rem] select-none items-center justify-center overflow-hidden rounded-full bg-rose-100 px-5 text-sm font-semibold text-rose-800 ring-1 ring-rose-300 transition-colors hover:bg-rose-200/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
    >
      {/* Draining / filling progress bar */}
      <motion.span
        aria-hidden="true"
        style={{ width: fillWidth }}
        className="absolute inset-y-0 left-0 bg-rose-700"
      />
      {/* Stretching slider knob */}
      <motion.span
        aria-hidden="true"
        style={reduced ? undefined : { left: knobLeft, scaleX: knobStretch }}
        className={cn(
          'pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-white/80 transition-opacity',
          isHolding ? 'opacity-100' : 'opacity-0'
        )}
      />
      <span
        className={cn(
          'relative z-10 flex items-center gap-1.5 transition-colors',
          isHolding || confirmed ? 'text-white' : 'text-rose-900'
        )}
      >
        {isLoading ? 'Deleting…' : confirmed ? 'Confirmed' : isHolding ? holdingLabel : label}
      </span>
    </motion.button>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
   2. MAGNETIC BUTTON — Outer leans toward cursor, inner label leans further
   ─────────────────────────────────────────────────────────────────────────── */
export const MagneticWrapper: React.FC<{
  children: React.ReactNode;
  className?: string;
  strength?: number;
}> = ({ children, className, strength = 6 }) => {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const outerX = useSpring(rawX, { stiffness: 280, damping: 20, mass: 0.4 });
  const outerY = useSpring(rawY, { stiffness: 280, damping: 20, mass: 0.4 });

  // Inner label leans further (1.65x outer displacement)
  const labelRawX = useMotionValue(0);
  const labelRawY = useMotionValue(0);
  const innerX = useSpring(labelRawX, { stiffness: 250, damping: 18, mass: 0.35 });
  const innerY = useSpring(labelRawY, { stiffness: 250, damping: 18, mass: 0.35 });

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType === 'touch' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2; // -1 .. 1
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    rawX.set(nx * strength);
    rawY.set(ny * (strength * 0.8));
    labelRawX.set(nx * (strength * 1.65));
    labelRawY.set(ny * (strength * 1.35));
  };

  const onPointerLeave = () => {
    rawX.set(0);
    rawY.set(0);
    labelRawX.set(0);
    labelRawY.set(0);
  };

  return (
    <motion.div
      ref={ref}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      style={reduced ? undefined : { x: outerX, y: outerY }}
      className={cn('inline-flex will-change-transform', className)}
    >
      <motion.span
        style={reduced ? undefined : { x: innerX, y: innerY }}
        className="inline-flex w-full items-center justify-center gap-2 will-change-transform"
      >
        {children}
      </motion.span>
    </motion.div>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
   3. TAP PILL GLIDE — Front edge moves first, back edge catches up later
   ─────────────────────────────────────────────────────────────────────────── */
export interface GlideTabItem<T extends string = string> {
  id: T;
  label: React.ReactNode;
  badge?: React.ReactNode;
}

export function GlideTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
  pillClassName = 'bg-white shadow-card',
  activeTextClass = 'text-slate-900',
  inactiveTextClass = 'text-slate-600 hover:text-slate-900',
  size = 'md',
}: {
  items: GlideTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
  pillClassName?: string;
  activeTextClass?: string;
  inactiveTextClass?: string;
  size?: 'sm' | 'md';
}) {
  const reduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const prevLeftRef = useRef<number | null>(null);

  const [pillStyle, setPillStyle] = useState<{
    left: number;
    right: number;
    dir: 'left' | 'right' | 'none';
    ready: boolean;
  }>({ left: 0, right: 0, dir: 'none', ready: false });

  const measure = () => {
    const container = containerRef.current;
    const activeBtn = btnRefs.current[value];
    if (!container || !activeBtn) return;

    const cWidth = container.scrollWidth;
    const left = activeBtn.offsetLeft;
    const right = Math.max(0, cWidth - (left + activeBtn.offsetWidth));

    const prevLeft = prevLeftRef.current;
    const dir: 'left' | 'right' | 'none' =
      prevLeft === null ? 'none' : left > prevLeft ? 'right' : left < prevLeft ? 'left' : 'none';
    prevLeftRef.current = left;

    setPillStyle({ left, right, dir, ready: true });
  };

  useLayoutEffect(() => {
    measure();
  }, [value, items.length]);

  useEffect(() => {
    if (!containerRef.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [value]);

  // Asymmetric spring: leading edge snaps ahead; trailing edge catches up with a slight delay
  const fastSpring = { type: 'spring' as const, stiffness: 520, damping: 32, mass: 0.7 };
  const catchupSpring = { type: 'spring' as const, stiffness: 280, damping: 28, mass: 0.9, delay: 0.045 };

  const transition = reduced
    ? { duration: 0.01 }
    : pillStyle.dir === 'right'
      ? { right: fastSpring, left: catchupSpring }
      : pillStyle.dir === 'left'
        ? { left: fastSpring, right: catchupSpring }
        : { duration: 0.2 };

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'relative inline-flex items-center overflow-x-auto rounded-xl bg-slate-100 p-1 hide-scrollbar',
        className
      )}
    >
      {pillStyle.ready && (
        <motion.span
          aria-hidden="true"
          initial={false}
          animate={{ left: pillStyle.left, right: pillStyle.right }}
          transition={transition}
          className={cn('pointer-events-none absolute inset-y-1 rounded-lg', pillClassName)}
        />
      )}

      {items.map((item, idx) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              btnRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                onChange(items[(idx + 1) % items.length].id);
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                onChange(items[(idx - 1 + items.length) % items.length].id);
              }
            }}
            className={cn(
              'relative z-10 inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-medium transition-colors whitespace-nowrap',
              size === 'sm' ? 'h-8 px-3 text-[12px]' : 'h-9 px-3.5 text-[13px]',
              active ? activeTextClass : inactiveTextClass
            )}
          >
            {item.label}
            {item.badge}
          </button>
        );
      })}
    </div>
  );
}

/* ───────────────────────────────────────────────────────────────────────────
   4. SKELETON HANDOFF — The shimmer itself sweeps across and reveals content
   ─────────────────────────────────────────────────────────────────────────── */
export const SkeletonHandoff: React.FC<{
  isLoading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ isLoading, skeleton, children, className }) => {
  const reduced = useReducedMotion();

  if (isLoading) {
    return (
      <div className={cn('relative overflow-hidden', className)} aria-busy="true">
        {skeleton}
      </div>
    );
  }

  return (
    <div className={cn('relative', className)}>
      {/* Real content revealed via horizontal wipe behind the shimmer */}
      <motion.div
        initial={reduced ? false : { clipPath: 'inset(0 100% 0 0)', opacity: 0.45 }}
        animate={{ clipPath: 'inset(0 0% 0 0)', opacity: 1 }}
        transition={reduced ? { duration: 0.01 } : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>

      {/* Leading shimmer edge that sweeps across to unveil content */}
      {!reduced && (
        <motion.div
          aria-hidden="true"
          initial={{ x: '-100%', opacity: 0.9 }}
          animate={{ x: '110%', opacity: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/75 to-transparent"
        />
      )}
    </div>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
   5. BUTTON TO PROGRESS — Morphs into a sleek progress bar, then turns back
   ─────────────────────────────────────────────────────────────────────────── */
export interface ButtonToProgressProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  isLoading?: boolean;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  progressLabel?: string;
}

export const ButtonToProgress: React.FC<ButtonToProgressProps> = ({
  isLoading = false,
  variant = 'primary',
  size = 'lg',
  fullWidth = false,
  progressLabel = 'Saving…',
  children,
  className,
  disabled,
  type = 'button',
  ...rest
}) => {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<'idle' | 'bar' | 'done'>('idle');
  const prevLoadingRef = useRef(isLoading);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [lockedWidth, setLockedWidth] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (isLoading) {
      if (!fullWidth && wrapRef.current) {
        setLockedWidth(wrapRef.current.offsetWidth);
      }
      setPhase('bar');
    } else if (prevLoadingRef.current && !isLoading) {
      setPhase('done');
      const timer = setTimeout(() => {
        setPhase('idle');
        setLockedWidth(undefined);
      }, 450);
      prevLoadingRef.current = isLoading;
      return () => clearTimeout(timer);
    }
    prevLoadingRef.current = isLoading;
    return undefined;
  }, [isLoading, fullWidth]);

  const activeBar = phase === 'bar' || phase === 'done';

  return (
    <div
      ref={wrapRef}
      style={!fullWidth && activeBar && lockedWidth ? { width: lockedWidth } : undefined}
      className={cn('relative flex items-center justify-center', fullWidth ? 'w-full' : 'inline-flex')}
    >
      <motion.button
        type={type}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        layout={!reduced}
        animate={
          reduced
            ? undefined
            : activeBar
              ? { height: 12, borderRadius: 999, paddingLeft: 0, paddingRight: 0 }
              : { height: size === 'lg' ? 48 : size === 'md' ? 44 : 36, borderRadius: 8 }
        }
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className={cn(
          buttonClasses(variant, size, fullWidth, className),
          'relative overflow-hidden',
          activeBar && '!w-full !bg-slate-200 !text-transparent !border-transparent shadow-inner'
        )}
        {...(rest as Record<string, unknown>)}
      >
        {activeBar ? (
          <>
            <motion.span
              aria-hidden="true"
              initial={{ width: '8%' }}
              animate={{ width: phase === 'done' ? '100%' : ['15%', '78%', '92%'] }}
              transition={
                phase === 'done'
                  ? { duration: 0.25, ease: 'easeOut' }
                  : { duration: 1.6, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }
              }
              className={cn(
                'absolute inset-y-0 left-0 rounded-full',
                phase === 'done'
                  ? 'bg-emerald-600'
                  : variant.startsWith('admin')
                    ? 'bg-navy'
                    : 'bg-store-primary'
              )}
            />
            <span className="sr-only">{progressLabel}</span>
          </>
        ) : (
          <motion.span
            initial={reduced ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.18 }}
            className="inline-flex items-center justify-center gap-2"
          >
            {phase === 'idle' ? children : <Check className="h-4 w-4" />}
          </motion.span>
        )}
      </motion.button>
    </div>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
   8. VELOCITY TILT — Draggable bubble swings with how fast you drag it
   ─────────────────────────────────────────────────────────────────────────── */
export const VelocityBubble: React.FC<{
  children: React.ReactNode;
  onTap?: () => void;
  ariaLabel: string;
  className?: string;
}> = ({ children, onTap, ariaLabel, className }) => {
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const vx = useVelocity(x);
  const vy = useVelocity(y);

  // Map drag velocity to expressive swing tilt + subtle vertical stretch
  const rawRotate = useTransform([vx, vy], ([lx, ly]: number[]) => {
    const clamped = Math.max(-22, Math.min(22, lx * 0.022 + ly * 0.006));
    return clamped;
  });
  const rotate = useSpring(rawRotate, { stiffness: 320, damping: 18, mass: 0.45 });
  const rawSkew = useTransform(vx, (v) => Math.max(-8, Math.min(8, v * -0.008)));
  const skewX = useSpring(rawSkew, { stiffness: 300, damping: 20 });

  const draggingRef = useRef(false);

  return (
    <motion.div
      drag={!reduced}
      dragElastic={0.22}
      dragConstraints={{ top: -260, bottom: 20, left: -260, right: 20 }}
      dragSnapToOrigin={false}
      onDragStart={() => {
        draggingRef.current = true;
      }}
      onDragEnd={() => {
        setTimeout(() => {
          draggingRef.current = false;
        }, 60);
      }}
      style={reduced ? undefined : { x, y, rotate, skewX }}
      whileDrag={{ scale: 1.06, cursor: 'grabbing' }}
      whileHover={{ scale: 1.03 }}
      className={cn('touch-none select-none cursor-grab', className)}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={() => {
          if (!draggingRef.current) onTap?.();
        }}
        className="w-full h-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-store-primary rounded-full"
      >
        {children}
      </button>
    </motion.div>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
   9. LIQUID HEART — Glassmorphic container that fills, sloshes, then settles
   ─────────────────────────────────────────────────────────────────────────── */
export const LiquidHeartButton: React.FC<{
  saved: boolean;
  onClick: () => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  className?: string;
}> = ({ saved, onClick, ariaLabel, size = 'sm', className }) => {
  const reduced = useReducedMotion();
  const rawId = useId();
  const clipId = `heart-clip-${rawId.replace(/:/g, '')}`;
  const [sloshKey, setSloshKey] = useState(0);
  const prevSavedRef = useRef(saved);

  useEffect(() => {
    if (prevSavedRef.current !== saved) {
      prevSavedRef.current = saved;
      setSloshKey((k) => k + 1);
    }
  }, [saved]);

  const iconSize = size === 'md' ? 'h-5 w-5' : 'h-[19px] w-[19px]';

  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-pressed={saved}
      aria-label={ariaLabel}
      whileTap={reduced ? undefined : { scale: 0.9 }}
      className={cn(
        'relative inline-flex items-center justify-center rounded-full border border-white/75 bg-white/80 backdrop-blur-md shadow-sm transition-colors hover:bg-white/95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-store-primary',
        size === 'md' ? 'h-12 w-12' : 'h-10 w-10',
        className
      )}
    >
      {/* Glass specular highlight */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-2 top-1 h-1.5 rounded-full bg-white/70 blur-[0.5px]"
      />
      <svg
        viewBox="0 0 24 24"
        className={cn(iconSize, 'overflow-visible')}
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
          </clipPath>
        </defs>

        {/* Frosted glass back tint */}
        <path
          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
          fill="rgba(255, 255, 255, 0.45)"
        />

        {/* Sloshing liquid layer clipped inside the heart */}
        <g clipPath={`url(#${clipId})`}>
          <motion.g
            key={sloshKey}
            initial={sloshKey === 0 ? false : { y: saved ? 22 : 0, x: 0, rotate: 0 }}
            animate={
              reduced
                ? { y: saved ? 0 : 24 }
                : saved
                  ? {
                      y: [22, 3, -1, 0],
                      x: [0, -5, 4, -2, 0],
                      rotate: [0, -10, 8, -4, 0],
                    }
                  : {
                      y: 24,
                      x: [0, 3, -2, 0],
                      rotate: [0, 6, -3, 0],
                    }
            }
            transition={{
              y: { duration: 0.62, ease: [0.22, 1, 0.36, 1] },
              x: { duration: 0.72, ease: 'easeOut' },
              rotate: { duration: 0.75, ease: 'easeOut' },
            }}
            style={{ originX: '12px', originY: '12px' }}
          >
            {/* Wave crest + deep fill body */}
            <path
              d="M-10 4 Q -4 1 2 4 T 14 4 T 26 4 T 38 4 L 38 30 L -10 30 Z"
              fill="#FF7A50"
            />
            <path
              d="M-10 5.5 Q -3 3.5 3 5.5 T 15 5.5 T 27 5.5 T 38 5.5 L 38 30 L -10 30 Z"
              fill="#B94E17"
              opacity="0.72"
            />
          </motion.g>
        </g>

        {/* Glass heart border */}
        <path
          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
          fill="none"
          stroke={saved ? '#B94E17' : '#4A423D'}
          strokeWidth={1.75}
          strokeLinejoin="round"
        />
      </svg>
    </motion.button>
  );
};
