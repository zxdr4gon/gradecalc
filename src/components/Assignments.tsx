import type { RequiredScore } from '../domain/calculations';
import { gradeText, needPercentText, needPointsText, numText } from '../domain/format';
import type { Assignment, GradeClass } from '../domain/types';
import { numberOr } from '../domain/validation';
import { Field } from './Field';

interface Props {
  cls: GradeClass;
  result: RequiredScore;
  focusId: string | null;
  onChange: (id: string, patch: Partial<Assignment>) => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
}

function hint(a: Assignment, r: RequiredScore) {
  const points = numberOr(a.possiblePoints, null);
  if (a.status === 'locked') {
    const score = numberOr(a.earnedPoints, null);
    if (points === null || score === null) return 'Counts in your projection once it has a score and a point value.';
    if (points === 0) return `Adds ${numText(score)} extra credit points.`;
    return `${gradeText((score / points) * 100)} on this one${score > points ? ', including extra credit' : ''}.`;
  }
  if (points === null) return 'Set a point value to include this.';
  if (r.status === 'secured') return 'Any score keeps you at your target.';
  if (r.status === 'achievable' || r.status === 'unreachable') {
    const x = r.requiredFraction!;
    return `Needs ${needPointsText(x * points)} of ${numText(points)} (${needPercentText(x)}).`;
  }
  return 'Included in the score you need.';
}

export function Assignments({ cls, result, focusId, onChange, onAdd, onDelete }: Props) {
  return (
    <section className="panel" aria-labelledby="work-h">
      <div className="panel-head">
        <h2 id="work-h">Upcoming assignments</h2>
      </div>
      {cls.assignments.length === 0 && <p className="empty">Add your next test or project to see what you need on it.</p>}
      <ul className="rows">
        {cls.assignments.map((a, i) => {
          const name = a.name.trim() || `Assignment ${i + 1}`;
          const locked = a.status === 'locked';
          return (
            <li key={a.id} className={`row work ${locked ? 'is-locked' : ''}`}>
              <div className="work-top">
                <Field label="Assignment" value={a.name} maxLength={60} autoFocus={focusId === a.id} onFocus={focusId === a.id ? (e) => e.target.select() : undefined} onChange={(v) => onChange(a.id, { name: v })} className="grow" />
                <button type="button" className="icon-btn" aria-label={`Delete ${name}`} title={`Delete ${name}`} onClick={() => onDelete(a.id)}>✕</button>
              </div>
              <div className="work-mid">
                {cls.gradingMode === 'weighted' && (
                  <div className="field grow">
                    <label htmlFor={`cat-${a.id}`}>Category</label>
                    <select
                      id={`cat-${a.id}`}
                      value={a.categoryId ?? ''}
                      aria-invalid={a.categoryId === null ? true : undefined}
                      onChange={(e) => onChange(a.id, { categoryId: e.target.value || null })}
                    >
                      {a.categoryId === null && <option value="">Choose a category</option>}
                      {cls.categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name.trim() || 'Unnamed category'}</option>
                      ))}
                    </select>
                  </div>
                )}
                <Field label="Points" numeric value={a.possiblePoints} onChange={(v) => onChange(a.id, { possiblePoints: v })} className="work-points" />
                <div className="chips" role="group" aria-label={`Quick point values for ${name}`}>
                  {['20', '50', '100'].map((v) => (
                    <button type="button" key={v} className="chip" aria-pressed={a.possiblePoints === v} onClick={() => onChange(a.id, { possiblePoints: v })}>{v}</button>
                  ))}
                </div>
              </div>
              <div className="work-bottom">
                <div className="seg" role="group" aria-label={`Score for ${name}`}>
                  <button type="button" aria-pressed={!locked} onClick={() => onChange(a.id, { status: 'unresolved' })}>Solve for it</button>
                  <button type="button" aria-pressed={locked} onClick={() => onChange(a.id, { status: 'locked' })}>Lock a score</button>
                </div>
                {locked && <Field label="Score earned" numeric value={a.earnedPoints} onChange={(v) => onChange(a.id, { earnedPoints: v })} className="work-score" />}
                <p className="row-note">{hint(a, result)}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="panel-foot">
        <button type="button" className="primary" onClick={onAdd}>Add assignment</button>
      </div>
    </section>
  );
}
