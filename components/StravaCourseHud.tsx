'use client';

import {useEffect, useRef, useState} from 'react';
import {Check, ChevronDown, ChevronUp, MapPin, Route} from 'lucide-react';
import type {StravaCourseTelemetry} from '@/lib/parimutuel';

interface StravaCourseHudProps {
  telemetry: StravaCourseTelemetry;
  isActive: boolean;
  className?: string;
}

function interpolateRoutePoint(
  points: [number, number][],
  fraction: number
): {x: number; y: number; completedSegmentIndex: number} {
  if (points.length === 0) return {x: 50, y: 50, completedSegmentIndex: 0};
  if (points.length === 1) {
    return {x: points[0][0], y: points[0][1], completedSegmentIndex: 0};
  }

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1][0] - points[i][0];
    const dy = points[i + 1][1] - points[i][1];
    const len = Math.hypot(dx, dy);
    segLengths.push(len);
    totalLen += len;
  }

  if (totalLen <= 0) {
    return {x: points[0][0], y: points[0][1], completedSegmentIndex: 0};
  }

  const clamped = Math.min(1, Math.max(0, fraction));
  const targetDist = clamped * totalLen;
  let accum = 0;

  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    if (accum + segLen >= targetDist || i === segLengths.length - 1) {
      const localT = segLen > 0 ? (targetDist - accum) / segLen : 0;
      const [x1, y1] = points[i];
      const [x2, y2] = points[i + 1];
      return {
        x: x1 + (x2 - x1) * localT,
        y: y1 + (y2 - y1) * localT,
        completedSegmentIndex: i,
      };
    }
    accum += segLen;
  }

  const last = points[points.length - 1];
  return {x: last[0], y: last[1], completedSegmentIndex: points.length - 2};
}

export default function StravaCourseHud({
  telemetry,
  isActive,
  className = 'mt-2',
}: StravaCourseHudProps) {
  const [expanded, setExpanded] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let frameId = 0;
    let phase = 0;

    const drawMap = () => {
      const width = 112;
      const height = 56;
      const dpr =
        typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Subtle topographic grid & contour backdrop
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 0.75;
      for (let gx = 18; gx < width; gx += 22) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = 14; gy < height; gy += 14) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(252, 76, 2, 0.14)';
      ctx.beginPath();
      ctx.ellipse(width * 0.52, height * 0.5, 40, 18, -0.25, 0, Math.PI * 2);
      ctx.stroke();

      const toPx = ([nx, ny]: [number, number]): [number, number] => [
        (nx / 100) * width,
        (ny / 100) * height,
      ];

      const pts = telemetry.routePoints;
      if (pts.length >= 2) {
        // Remaining full course track
        ctx.strokeStyle = 'rgba(252, 76, 2, 0.32)';
        ctx.lineWidth = 2.25;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        const [sx, sy] = toPx(pts[0]);
        ctx.moveTo(sx, sy);
        for (let i = 1; i < pts.length; i++) {
          const [px, py] = toPx(pts[i]);
          ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Active completed orange Strava GPS track
        const baseFrac = telemetry.progressPct / 100;
        const drift =
          isActive && !prefersReducedMotion
            ? Math.sin(phase) * 0.035
            : 0;
        const activeFrac = Math.min(0.96, Math.max(0.08, baseFrac + drift));
        const head = interpolateRoutePoint(pts, activeFrac);

        ctx.strokeStyle = '#FC4C02';
        ctx.lineWidth = 2.75;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        for (let i = 1; i <= head.completedSegmentIndex; i++) {
          const [px, py] = toPx(pts[i]);
          ctx.lineTo(px, py);
        }
        const [hx, hy] = toPx([head.x, head.y]);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        // Start marker
        ctx.fillStyle = '#FAF4EA';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Finish marker
        const [fx, fy] = toPx(pts[pts.length - 1]);
        ctx.fillStyle = 'rgba(254, 199, 10, 0.85)';
        ctx.beginPath();
        ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Live athlete / checkpoint halo + dot
        const haloRadius =
          isActive && !prefersReducedMotion ? 5 + Math.sin(phase * 2) * 1.4 : 5;
        ctx.fillStyle = 'rgba(252, 76, 2, 0.28)';
        ctx.beginPath();
        ctx.arc(hx, hy, haloRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FEC70A';
        ctx.beginPath();
        ctx.arc(hx, hy, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    drawMap();

    if (isActive && !prefersReducedMotion) {
      const tick = () => {
        phase += 0.045;
        drawMap();
        frameId = requestAnimationFrame(tick);
      };
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, [telemetry, isActive]);

  const activeCheckpoint =
    telemetry.checkpoints.find((c) => c.status === 'active') ??
    telemetry.checkpoints[0];

  return (
    <div
      aria-label="Strava course mini-map and event status"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`${className} rounded-xl border border-[#FC4C02]/35 bg-zinc-950/75 backdrop-blur-md px-2.5 py-2`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-mono tracking-wide text-zinc-300">
        <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-[#FC4C02]">
          <Route className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{telemetry.sourceLabel}</span>
        </span>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-label={
            expanded ? 'Hide Strava course splits' : 'Show Strava course splits'
          }
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
        >
          <MapPin className="h-3 w-3 text-[#FC4C02]" aria-hidden="true" />
          <span>{telemetry.eventPhase}</span>
          {expanded ? (
            <ChevronUp className="h-3 w-3 text-zinc-400" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3 w-3 text-zinc-400" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mini GPS Course Map + Live Status Readout */}
      <div className="mt-1.5 flex items-center gap-2.5 border-t border-white/10 pt-1.5">
        <div className="relative shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#0A090C]">
          <canvas
            ref={canvasRef}
            aria-label={`Route map for ${telemetry.routeTitle}`}
            className="block h-[56px] w-[112px]"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-1 font-mono tabular-nums">
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span className="truncate font-semibold text-[#FAF4EA]">
              {telemetry.routeTitle}
            </span>
            {activeCheckpoint && (
              <span className="shrink-0 text-[#FEC70A]">
                {activeCheckpoint.split}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 divide-x divide-white/10 text-center">
            <div className="pr-1 text-left">
              <div className="text-[9px] text-zinc-400">Course</div>
              <div className="text-[11px] font-bold text-[#FAF4EA]">
                {telemetry.distanceLabel}
              </div>
            </div>
            <div className="px-1">
              <div className="text-[9px] text-zinc-400">Avg Pace</div>
              <div className="text-[11px] font-bold text-[#FC4C02]">
                {telemetry.paceLabel}
              </div>
            </div>
            <div className="pl-1 text-right">
              <div className="text-[9px] text-zinc-400">
                {telemetry.clubOrElevHeading}
              </div>
              <div className="text-[11px] font-bold text-[#FEC70A]">
                {telemetry.clubOrElevLabel}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Expandable Course Checkpoint Splits */}
      {expanded && (
        <div className="mt-2 divide-y divide-white/10 border-t border-white/10 pt-1 text-[10px] font-mono tabular-nums">
          {telemetry.checkpoints.map((cp) => (
            <div
              key={cp.name}
              className="flex items-center justify-between py-1 text-zinc-200"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5">
                {cp.status === 'done' ? (
                  <Check
                    className="h-3 w-3 shrink-0 text-[#FC4C02]"
                    aria-hidden="true"
                  />
                ) : (
                  <MapPin
                    className={`h-3 w-3 shrink-0 ${
                      cp.status === 'active'
                        ? 'text-[#FEC70A]'
                        : 'text-zinc-500'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`truncate ${
                    cp.status === 'active'
                      ? 'font-bold text-[#FEC70A]'
                      : cp.status === 'done'
                        ? 'text-zinc-200'
                        : 'text-zinc-400'
                  }`}
                >
                  {cp.name}
                </span>
              </span>
              <span
                className={`shrink-0 ${
                  cp.status === 'active'
                    ? 'font-bold text-[#FEC70A]'
                    : 'text-zinc-400'
                }`}
              >
                {cp.split}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
