import { useState } from 'react';
import { sensitivity, type RequiredScore } from '../domain/calculations';
import { gradeText, needPercentText, needPointsText, numText } from '../domain/format';
import type { GradeClass } from '../domain/types';
import { numberOr } from '../domain/validation';
import { Field } from './Field';

/** Temporary scenarios. Nothing here is written back to the class. */
export function WhatIf({ cls, result }: { cls: GradeClass; result: RequiredScore }) {
  const [score, setScore] = useState(85);
  const [chosen, setChosen] = useState('');
  const [custom, setCustom] = useState('');

  const unresolved = cls.assignments.filter((a) => a.status === 'unresolved');
  const solved = ['secured', 'achievable', 'unreachable'].includes(result.status);
  if (!solved || unresolved.length === 0) return null;

  const subject = unresolved.find((a) => a.id === chosen) ?? unresolved[0];
  const nameOf = (id: string) => {
    const i = cls.assignments.findIndex((a) => a.id === id);
    return cls.assignments[i].name.trim() || `Assignment ${i + 1}`;
  };
  const extra = numberOr(custom, null);
  const values = [...new Set([25, 50, 75, 100, ...(extra === null ? [] : [extra])])];
  const rows = sensitivity(cls, subject.id, values);
  const projected = result.projectedAtZero! + (score / 100) * (result.projectedAtFull! - result.projectedAtZero!);
  const saved = numberOr(subject.possiblePoints, null);

  return (
    <section className="panel whatif" aria-labelledby="whatif-h">
      <h2 id="whatif-h">What if</h2>

      <div className="try">
        <label htmlFor="try-score">
          If you average <b>{score}%</b> on {unresolved.length === 1 ? 'the unknown assignment' : 'the unknown assignments'}, your projected grade is <output>{gradeText(projected)}</output>
        </label>
        <input id="try-score" type="range" min={0} max={100} value={score} aria-valuetext={`${score}%`} onChange={(e) => setScore(Number(e.target.value))} />
      </div>

      <div className="scenario-head">
        <div className="field grow">
          <label htmlFor="scenario-for">If this assignment is worth a different number of points</label>
          <select id="scenario-for" value={subject.id} onChange={(e) => setChosen(e.target.value)}>
            {unresolved.map((a) => (
              <option key={a.id} value={a.id}>{nameOf(a.id)}</option>
            ))}
          </select>
        </div>
        <Field label="Try other points" numeric value={custom} onChange={setCustom} className="work-points" />
      </div>
      <table>
        <caption className="sr-only">Score needed if {nameOf(subject.id)} is worth different point values</caption>
        <thead>
          <tr>
            <th scope="col">Worth</th>
            <th scope="col">Score needed</th>
            <th scope="col">Points on it</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ possiblePoints: v, result: r }) => {
            const x = r.requiredFraction;
            return (
              <tr key={v} className={v === saved ? 'is-saved' : undefined}>
                <th scope="row">
                  {numText(v)} pts {v === saved && <span className="tag">saved value</span>}
                </th>
                <td>
                  {r.status === 'secured' ? 'Any score' : x !== null ? `${needPercentText(x)}${r.status === 'unreachable' ? ' (extra credit)' : ''}` : r.status === 'no-impact' ? 'No effect' : '—'}
                </td>
                <td>{x !== null && r.status !== 'secured' ? needPointsText(x * v) : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="muted">These are only previews. Your saved assignment doesn’t change.</p>
    </section>
  );
}
