import React from 'react';

export function SubjectPerformanceChart({ subjects = [], isRtl = true }) {
  if (!subjects || subjects.length === 0) return null;

  return (
    <div className="space-y-3">
      {subjects.map((subj) => {
        const pct = Number(subj.negativePercentage ?? subj.rawPercentage ?? 0);
        const barWidth = Math.max(4, Math.min(100, Math.abs(pct)));
        const isNegative = pct < 0;
        const barColor = isNegative
          ? 'bg-gradient-to-r from-red-500 to-rose-400'
          : pct >= 60
            ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
            : pct >= 35
              ? 'bg-gradient-to-r from-sky-500 to-cyan-400'
              : 'bg-gradient-to-r from-amber-500 to-orange-400';

        return (
          <div key={subj.subjectId} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs sm:text-sm gap-2">
              <div className="font-medium truncate">
                {isRtl ? subj.nameFa : subj.nameEn}
                <span className="text-[11px] text-[var(--text-muted)] ms-2">
                  ({subj.correct}✓ / {subj.wrong}✕ / {subj.blank}−)
                </span>
              </div>
              <div className={`font-bold shrink-0 ${isNegative ? 'text-red-500' : 'text-[var(--primary)]'}`} dir="ltr">
                {pct}%
              </div>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-500/15 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                style={{ width: `${barWidth}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function AccuracyDonut({ correct = 0, wrong = 0, blank = 0, labels }) {
  const total = correct + wrong + blank;
  if (total === 0) return null;

  const r = 42;
  const c = 2 * Math.PI * r;
  const correctLen = (correct / total) * c;
  const wrongLen = (wrong / total) * c;
  const blankLen = (blank / total) * c;

  return (
    <div className="flex items-center gap-6 flex-wrap justify-center">
      <svg width="120" height="120" viewBox="0 0 120 120" className="-rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth="14" />
        {correctLen > 0 && (
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="#10b981"
            strokeWidth="14"
            strokeDasharray={`${correctLen} ${c - correctLen}`}
            strokeDashoffset="0"
          />
        )}
        {wrongLen > 0 && (
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="#ef4444"
            strokeWidth="14"
            strokeDasharray={`${wrongLen} ${c - wrongLen}`}
            strokeDashoffset={-correctLen}
          />
        )}
        {blankLen > 0 && (
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="#64748b"
            strokeWidth="14"
            strokeDasharray={`${blankLen} ${c - blankLen}`}
            strokeDashoffset={-(correctLen + wrongLen)}
          />
        )}
      </svg>

      <div className="space-y-2 text-xs sm:text-sm">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-emerald-500" />
          <span>{labels.correct}:</span>
          <strong>{correct}</strong>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-red-500" />
          <span>{labels.wrong}:</span>
          <strong>{wrong}</strong>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-slate-500" />
          <span>{labels.blank}:</span>
          <strong>{blank}</strong>
        </div>
      </div>
    </div>
  );
}
