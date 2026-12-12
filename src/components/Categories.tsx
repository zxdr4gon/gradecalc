import { categoryStanding } from '../domain/calculations';
import { gradeText, numText } from '../domain/format';
import type { GradeCategory, GradeClass, GradingMode } from '../domain/types';
import { numberOr } from '../domain/validation';
import { Field } from './Field';

interface Props {
  cls: GradeClass;
  focusId: string | null;
  onMode: (mode: GradingMode) => void;
  onChange: (id: string, patch: Partial<GradeCategory>) => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
}

export function Categories({ cls, focusId, onMode, onChange, onAdd, onDelete }: Props) {
  const weighted = cls.gradingMode === 'weighted';
  const total = cls.categories.reduce((s, c) => s + numberOr(c.weight, 0), 0);

  return (
    <section className="panel" aria-labelledby="cats-h">
      <div className="panel-head">
        <h2 id="cats-h">Grades so far</h2>
        <div className="seg" role="group" aria-label="Grading system">
          <button type="button" aria-pressed={weighted} onClick={() => onMode('weighted')}>Category weights</button>
          <button type="button" aria-pressed={!weighted} onClick={() => onMode('points')}>Total points</button>
        </div>
      </div>
      <p className="muted">
        {weighted
          ? 'Each category counts for its weight, however many points are in it.'
          : 'Every point counts the same. Weights are saved but ignored.'}
      </p>

      {cls.categories.length === 0 && <p className="empty">No categories yet. Add one to enter the points you have so far.</p>}
      <ul className="rows">
        {cls.categories.map((c) => {
          const s = categoryStanding(c);
          const name = c.name.trim() || 'Unnamed category';
          return (
            <li key={c.id} className={`row cat ${weighted ? '' : 'cat-points'}`}>
              <Field label="Category" value={c.name} maxLength={40} autoFocus={focusId === c.id} onFocus={focusId === c.id ? (e) => e.target.select() : undefined} onChange={(v) => onChange(c.id, { name: v })} className="cat-name" />
              {weighted && <Field label="Weight" numeric suffix="%" value={c.weight} onChange={(v) => onChange(c.id, { weight: v })} className="cat-weight" />}
              <Field label="Earned" numeric value={c.earnedPoints} onChange={(v) => onChange(c.id, { earnedPoints: v })} className="cat-earned" />
              <Field label="Possible" numeric value={c.possiblePoints} onChange={(v) => onChange(c.id, { possiblePoints: v })} className="cat-possible" />
              <button type="button" className="icon-btn" aria-label={`Delete ${name}`} title={`Delete ${name}`} onClick={() => onDelete(c.id)}>✕</button>
              <p className="row-note">
                {s.percent !== null && s.totals
                  ? `${gradeText(s.percent)} (${numText(s.totals.earned)} of ${numText(s.totals.possible)} points)`
                  : (s.problem ?? 'No points yet, so this doesn’t count toward your current grade.')}
              </p>
            </li>
          );
        })}
      </ul>
      <div className="panel-foot">
        <button type="button" onClick={onAdd}>Add category</button>
        {weighted && cls.categories.length > 0 && (
          <p className="muted">
            {Math.abs(total - 100) < 0.005
              ? 'Weights total 100%.'
              : total === 0
                ? 'Give at least one category a weight above 0%.'
                : `Weights total ${numText(total)}%, so they’re scaled to 100%.`}
          </p>
        )}
      </div>
    </section>
  );
}
