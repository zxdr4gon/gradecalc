import type { CurrentGrade, RequiredScore } from '../domain/calculations';
import { letterFor } from '../domain/calculations';
import { floorGradeText, gradeText, needPercentText, needPointsText, numText } from '../domain/format';
import type { GradeClass } from '../domain/types';
import { MAX_TARGET, numberOr } from '../domain/validation';
import { Field } from './Field';
import { GradeRuler } from './GradeRuler';

export function CurrentGradeCard({ cls, current }: { cls: GradeClass; current: CurrentGrade }) {
  const letter = current.percent === null ? null : letterFor(current.percent, cls.scale);
  const skipped = current.totalCategories - current.countedCategories;
  let note = '';
  if (current.percent === null) note = 'Enter points earned and possible to see your grade.';
  else if (cls.gradingMode === 'points') note = `${numText(current.earned)} of ${numText(current.possible)} points so far.`;
  else if (skipped > 0 && current.problems.length > 0) {
    note = `Based on ${current.countedCategories} of ${current.totalCategories} categories. See below for what’s left out.`;
  } else if (skipped > 0) {
    note = `Based on ${current.countedCategories} of ${current.totalCategories} categories. ${skipped === 1 ? 'The other has' : 'The others have'} no usable points yet, so the remaining weights are scaled to 100%.`;
  } else note = 'Based on the work graded so far.';

  return (
    <section className="panel current" aria-labelledby="current-h">
      <div className="current-row">
        <h2 id="current-h">Current grade</h2>
        <output className="current-num">
          {current.percent === null ? '—' : gradeText(current.percent)}
        </output>
        {letter && <span className={`letter letter-${letter}`} aria-label={`Letter grade ${letter}`}>{letter}</span>}
      </div>
      <p className="muted">{note}</p>
      {current.problems.length > 0 && (
        <ul className="problems">
          {current.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function describe(r: RequiredScore) {
  const target = r.targetPercent === null ? '' : `${numText(r.targetPercent)}%`;
  const many = r.unresolvedCount > 1;
  const meets = (g: number) => (Math.round(g * 100) / 100 >= r.targetPercent! ? 'meets' : 'misses');

  switch (r.status) {
    case 'secured':
      return {
        tone: 'secured', badge: '✓ Already secured', big: '0%',
        message: `Even 0 points on the remaining work leaves you at ${floorGradeText(r.projectedAtZero!)}, which meets your ${target} target.`,
      };
    case 'achievable':
      return {
        tone: 'ok', badge: '● Achievable', big: needPercentText(r.requiredFraction!),
        message: many
          ? `You need an average of ${needPercentText(r.requiredFraction!)} across your ${r.unresolvedCount} remaining assignments to finish at ${target}.`
          : `You need ${needPercentText(r.requiredFraction!)} on your remaining assignment to finish at ${target}.`,
      };
    case 'unreachable':
      return {
        tone: 'warn', badge: '▲ Needs extra credit', big: needPercentText(r.requiredFraction!),
        message: `A perfect score would bring you to ${floorGradeText(r.projectedAtFull!)}, so a ${target} target isn’t reachable without extra credit.`,
      };
    case 'no-impact':
      return {
        tone: 'idle', badge: 'No effect on grade', big: '—',
        message: `The unknown work can’t change your grade (it’s worth 0 points or its category has 0% weight). You’d finish at ${gradeText(r.projectedAtZero!)}, which ${meets(r.projectedAtZero!)} your ${target} target.`,
      };
    case 'no-unresolved': {
      const locked = r.lockedCount > 0 && r.projectedAtZero !== null;
      return {
        tone: 'idle', badge: 'Nothing to solve', big: '—',
        message: locked
          ? `With your locked scores you’d finish at ${gradeText(r.projectedAtZero!)}, which ${meets(r.projectedAtZero!)} your ${target} target. Add or unlock an assignment to solve for a score.`
          : 'Add an upcoming assignment to see the score you need.',
      };
    }
    case 'incomplete':
      return { tone: 'idle', badge: 'Needs information', big: '—', message: 'Finish these to calculate your score:' };
  }
}

export function TargetCard({
  cls, result, current, onTarget,
}: {
  cls: GradeClass;
  result: RequiredScore;
  current: number | null;
  onTarget: (value: string) => void;
}) {
  const d = describe(result);
  const target = numberOr(cls.targetPercentage, null, MAX_TARGET);
  const presets = (['A', 'B', 'C'] as const).map((l) => ({ letter: l, value: cls.scale[l] }));
  const showPoints = result.status === 'achievable' || result.status === 'unreachable';

  return (
    <section className={`panel target tone-${d.tone}`} aria-labelledby="target-h">
      <h2 id="target-h">Score you need</h2>
      <div className="answer">
        <output className="need">{d.big}</output>
        <span className="badge">{d.badge}</span>
      </div>
      <div aria-live="polite">
        <p className="message">{d.message}</p>
        {showPoints && (
          <p className="muted">
            That’s {needPointsText(result.requiredPoints!)} of {numText(result.availablePoints)} points.
          </p>
        )}
        {result.status === 'incomplete' && (
          <ul className="problems">
            {result.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
      </div>

      {result.projectedAtZero !== null && result.projectedAtFull !== null && target !== null && (
        <GradeRuler current={current} low={result.projectedAtZero} high={result.projectedAtFull} target={target} />
      )}

      <div className="target-controls">
        <Field label="Target grade" value={cls.targetPercentage} onChange={onTarget} numeric max={MAX_TARGET} suffix="%" className="target-input" />
        <input
          type="range" min={0} max={100} step={0.5}
          value={Math.min(100, target ?? 0)}
          aria-label="Target grade slider"
          aria-valuetext={`${target ?? 0}%`}
          onChange={(e) => onTarget(e.target.value)}
        />
        <div className="chips" role="group" aria-label="Target presets">
          {presets.map((p) => (
            <button type="button" key={p.letter} className="chip" aria-pressed={target === p.value} onClick={() => onTarget(String(p.value))}>
              {p.letter} ({p.value}%)
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
