import { useState } from 'react';
import type { ISODate } from '@six/core';
import { useStore } from '../data/store.tsx';
import { workoutReportMarkdown, type Snapshot } from '../data/workoutHistory.ts';
import { BackLink, useToast } from '../components/ui.tsx';
import { Markdown } from '../components/Markdown.tsx';
import { href } from '../router.ts';

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The workout report: your whole workout history in one report, made in one tap from the data on
 * this device, to copy into a chat with Claude for coaching.
 */
export function WorkoutReport() {
  const { data, today } = useStore();
  const toast = useToast();
  const [months, setMonths] = useState(6);
  const [asOf, setAsOf] = useState<ISODate>(today);
  const [made, setMade] = useState<{ snapshot: Snapshot; markdown: string } | null>(null);

  const generate = () => {
    const at = asOf > today ? today : asOf;
    setMade(workoutReportMarkdown(data, at, months));
  };

  return (
    <div className="stack">
      <BackLink label="Back" fallback="/settings" />
      <h1>Workout report</h1>
      <p className="small muted" style={{ margin: '-6px 0 0' }}>
        Everything about your workouts in one report: the plan and every change to it, each workout set by set, how each exercise is trending and your notes. Copy it into a chat with Claude for coaching. It's made fresh each time from your data, so an edited log is always reflected.
      </p>

      <div className="card stack-sm">
        <div className="report-controls">
          <label className="field">
            Covering
            <select value={months} onChange={(e) => setMonths(Number(e.target.value))}>
              <option value={3}>Last 3 months</option>
              <option value={6}>Last 6 months</option>
              <option value={12}>Last 12 months</option>
              <option value={24}>Last 2 years</option>
            </select>
          </label>
          <label className="field">
            As of
            <input type="date" value={asOf} max={today} onChange={(e) => setAsOf(e.target.value || today)} />
          </label>
          <button type="button" className="btn primary" onClick={generate}>
            Generate report
          </button>
        </div>
        {made && (
          <div className="row-start" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn small"
              onClick={async () => toast((await copy(made.markdown)) ? 'Report copied' : "Couldn't copy here: use Download instead")}
            >
              Copy
            </button>
            <button type="button" className="btn small" onClick={() => download(`workout-history-${made.snapshot.meta.as_of}.md`, made.markdown)}>
              Download .md
            </button>
            <button type="button" className="btn small ghost" onClick={() => download(`workout-history-${made.snapshot.meta.as_of}.json`, JSON.stringify(made.snapshot, null, 2))}>
              Data (.json)
            </button>
          </div>
        )}
      </div>

      {made && (
        <div className="card">
          <Markdown text={made.markdown} />
        </div>
      )}

      <a className="card week-sheet-link" href={href('/workouts/week')}>
        <span className="stack-xs">
          <b>Week sheet (PDF)</b>
          <span className="small muted">Every workout day by day: weights, sets and reps, and what you did last time.</span>
        </span>
        <span aria-hidden="true">›</span>
      </a>
    </div>
  );
}
