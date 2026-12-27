import React from 'react';
import { Terminal, Shield, CheckCircle2, Activity } from 'lucide-react';
import { Badge } from '../ui/Badge';

export interface IllustrativeMockupProps {
  compact?: boolean;
}

export function IllustrativeMockup({ compact = false }: IllustrativeMockupProps) {
  if (compact) {
    return (
      <div className="relative rounded-xl border border-border bg-white/95 shadow-xl overflow-hidden backdrop-blur-sm">
        {/* Top Window Bar */}
        <div className="flex items-center justify-between px-3 py-1.5 bg-surface/70 border-b border-border">
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-border" />
            <div className="w-2 h-2 rounded-full bg-border" />
            <div className="w-2 h-2 rounded-full bg-border" />
            <span className="ml-1 text-[10px] font-mono text-slate flex items-center gap-1">
              <Terminal className="w-3 h-3 text-red" />
              telemetry-posture.xgencyber.local
            </span>
          </div>
          <Badge variant="silver-soft" className="text-[10px] py-0 px-1.5">
            Illustrative sample
          </Badge>
        </div>

        {/* 3 Metric Tiles in a single row at every width */}
        <div className="p-2 sm:p-2.5 grid grid-cols-3 gap-1.5">
          {/* Metric 1 */}
          <div className="p-1.5 rounded-lg bg-surface/40 border border-border/60 min-w-0">
            <div className="flex items-start justify-between gap-0.5 text-[9px] text-slate mb-0.5 min-w-0">
              <span className="leading-tight break-words">Scoped Systems</span>
              <Shield className="w-3 h-3 text-red shrink-0" />
            </div>
            <div className="text-sm sm:text-base font-mono font-bold text-ink leading-tight my-0.5">48</div>
            <div className="text-[8.5px] text-slate mt-0.5 flex items-center gap-1 leading-tight min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-success-text shrink-0" />
              <span className="break-words">Active telemetry</span>
            </div>
          </div>

          {/* Metric 2 */}
          <div className="p-1.5 rounded-lg bg-surface/40 border border-border/60 min-w-0">
            <div className="flex items-start justify-between gap-0.5 text-[9px] text-slate mb-0.5 min-w-0">
              <span className="leading-tight break-words">Documented Findings</span>
              <Activity className="w-3 h-3 text-red shrink-0" />
            </div>
            <div className="text-sm sm:text-base font-mono font-bold text-ink leading-tight my-0.5">12</div>
            <div className="text-[8.5px] text-slate mt-0.5 flex items-center gap-1 leading-tight min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-warn-text shrink-0" />
              <span className="break-words">In remediation cycle</span>
            </div>
          </div>

          {/* Metric 3 */}
          <div className="p-1.5 rounded-lg bg-surface/40 border border-border/60 min-w-0">
            <div className="flex items-start justify-between gap-0.5 text-[9px] text-slate mb-0.5 min-w-0">
              <span className="leading-tight break-words">Closed Items</span>
              <CheckCircle2 className="w-3 h-3 text-success-text shrink-0" />
            </div>
            <div className="text-sm sm:text-base font-mono font-bold text-ink leading-tight my-0.5">36</div>
            <div className="text-[8.5px] text-slate mt-0.5 flex items-center gap-1 leading-tight min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-success-text shrink-0" />
              <span className="break-words">Retested and clear</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative rounded-xl border border-border bg-white/90 shadow-xl overflow-hidden backdrop-blur-sm">
      {/* Top Window Bar */}
      <div className="flex items-center justify-between px-4 py-3 bg-surface/70 border-b border-border">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-border" />
          <div className="w-3 h-3 rounded-full bg-border" />
          <div className="w-3 h-3 rounded-full bg-border" />
          <span className="ml-2 text-xs font-mono text-slate flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5 text-red" />
            telemetry-posture.xgencyber.local
          </span>
        </div>
        <Badge variant="silver-soft">
          Illustrative sample
        </Badge>
      </div>

      {/* Main Console Grid */}
      <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Metric 1 */}
        <div className="p-3.5 rounded-lg bg-surface/40 border border-border/60">
          <div className="flex items-center justify-between text-xs text-slate mb-1">
            <span>Scoped Systems</span>
            <Shield className="w-4 h-4 text-red" />
          </div>
          <div className="text-2xl font-mono font-bold text-ink">48</div>
          <div className="text-[11px] text-slate mt-1 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-success-text" /> Active telemetry
          </div>
        </div>

        {/* Metric 2 */}
        <div className="p-3.5 rounded-lg bg-surface/40 border border-border/60">
          <div className="flex items-center justify-between text-xs text-slate mb-1">
            <span>Documented Findings</span>
            <Activity className="w-4 h-4 text-red" />
          </div>
          <div className="text-2xl font-mono font-bold text-ink">12</div>
          <div className="text-[11px] text-slate mt-1 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-warn-text" /> In remediation cycle
          </div>
        </div>

        {/* Metric 3 */}
        <div className="p-3.5 rounded-lg bg-surface/40 border border-border/60">
          <div className="flex items-center justify-between text-xs text-slate mb-1">
            <span>Closed Items</span>
            <CheckCircle2 className="w-4 h-4 text-success-text" />
          </div>
          <div className="text-2xl font-mono font-bold text-ink">36</div>
          <div className="text-[11px] text-slate mt-1 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-success-text" /> Retested and clear
          </div>
        </div>

        {/* Console / Activity Feed */}
        <div className="md:col-span-3 mt-2 rounded-lg bg-carbon text-white p-4 font-mono text-xs">
          <div className="flex items-center justify-between text-silver-soft pb-2 mb-2 border-b border-silver-soft/20">
            <span>AUDIT TRAIL STREAM</span>
            <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-red text-white font-semibold">LIVE FEED</span>
          </div>
          <div className="space-y-1.5 text-silver-soft/90">
            <div className="flex items-start gap-2">
              <span className="px-1 rounded bg-red text-white font-semibold">[PASS]</span>
              <span>Authentication flow rate-limiting evaluated against brute-force vector</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-warn-bg">[FLAG]</span>
              <span>Model inference gateway: input token length ceiling validation missing</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="px-1 rounded bg-red text-white font-semibold">[PASS]</span>
              <span>Cloud storage bucket IAM role boundaries enforced; public read rejected</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
