"use client";

import { Bar, BarChart, CartesianGrid, ErrorBar, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ChartRow } from "./metricsView";
import { pctNumber } from "./metricsView";

/** Full gate vs rules-only catch rate per seeded error type, with 95% interval whiskers (spec 16.8). */
export function CatchRateChart({ rows, title }: { rows: ChartRow[]; title: string }) {
  if (rows.length === 0) return null;
  return (
    <figure className="space-y-2">
      <figcaption className="text-sm font-medium">{title}</figcaption>
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 48, left: 0 }}>
            <CartesianGrid stroke="var(--lm-border)" vertical={false} />
            <XAxis dataKey="label" interval={0} angle={-30} textAnchor="end" tick={{ fill: "var(--lm-muted)", fontSize: 11 }} />
            <YAxis domain={[0, 100]} unit="%" tick={{ fill: "var(--lm-muted)", fontSize: 11 }} width={44} />
            <Tooltip
              contentStyle={{ background: "var(--lm-raised)", border: "1px solid var(--lm-border)", color: "var(--lm-text)" }}
              formatter={(v) => `${pctNumber(Number(v) / 100).toFixed(1)}%`}
            />
            <Legend verticalAlign="top" wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="full" name="Full gate (rules + AI check)" fill="var(--lm-accent)">
              <ErrorBar dataKey="fullErr" stroke="var(--lm-text)" width={4} />
            </Bar>
            <Bar dataKey="rules" name="Rules only (no AI)" fill="var(--lm-neutral)">
              <ErrorBar dataKey="rulesErr" stroke="var(--lm-text)" width={4} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* The wrapper is what is visually hidden: a table ignores sr-only's 1px width and would widen the page on phones. */}
      <div className="sr-only">
      <table>
        <caption>{title}</caption>
        <thead><tr><th>Error type</th><th>Full gate</th><th>Rules only</th><th>Cases</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.type}><td>{r.label}</td><td>{r.full.toFixed(1)}%</td><td>{r.rules.toFixed(1)}%</td><td>{r.n}</td></tr>)}</tbody>
      </table>
      </div>
    </figure>
  );
}
