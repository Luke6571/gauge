"use client";

import { isGroup, newId, type Calc, type Column, type Filter, type Rule, type RuleGroup, type Table } from "@/lib/lattice/model";
import { NO_VALUE, OPS, ruleKind } from "@/lib/lattice/query";
import type { Act } from "./cells";
import { Chip } from "./cells";
import { box, choice, DraftBox, Item } from "./pop";

export function SortPanel({ table, act }: { table: Table; act: Act }) {
  const free = table.columns.filter((c) => !table.sorts.some((s) => s.col === c.id));
  const set = (f: (s: Table["sorts"]) => Table["sorts"]) => act.update((t) => ({ ...t, sorts: f(t.sorts) }));
  return (
    <div className="space-y-2">
      {table.sorts.map((s, i) => (
        <div key={s.col} className="flex items-center gap-1">
          <select aria-label={`Sort ${i + 1} column`} value={s.col} onChange={(e) => set((l) => l.map((x, j) => (j === i ? { ...x, col: e.target.value } : x)))} className={`${choice} flex-1`}>
            {table.columns.filter((c) => c.id === s.col || free.includes(c)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select aria-label={`Sort ${i + 1} direction`} value={s.desc ? "desc" : "asc"} onChange={(e) => set((l) => l.map((x, j) => (j === i ? { col: x.col, ...(e.target.value === "desc" ? { desc: true } : {}) } : x)))} className={choice}>
            <option value="asc">Ascending</option>
            <option value="desc">Descending</option>
          </select>
          <button type="button" aria-label={`Move sort ${i + 1} up`} disabled={i === 0} onClick={() => set((l) => l.map((x, j) => (j === i - 1 ? l[i] : j === i ? l[i - 1] : x)))} className="px-1 text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-30">↑</button>
          <button type="button" aria-label={`Remove sort ${i + 1}`} onClick={() => set((l) => l.filter((_, j) => j !== i))} className="px-1 text-[var(--muted)] hover:text-[var(--ink)]">×</button>
        </div>
      ))}
      <div>
        <Item disabled={!free.length} onPick={() => set((l) => [...l, { col: free[0].id }])}>+ Add sort</Item>
        {table.sorts.length > 0 && <Item onPick={() => set(() => [])}>Clear sorting</Item>}
      </div>
    </div>
  );
}

export function newRule(table: Table, calc: Calc, colId: string): Rule {
  const col = table.columns.find((c) => c.id === colId) ?? table.columns[0];
  return { id: newId(), col: col.id, op: Object.keys(OPS[ruleKind(col, table, calc)])[0] };
}
export const ruleCount = (f: Filter) => f.rules.reduce((n, r) => n + (isGroup(r) ? r.rules.length : 1), 0);

type Rules = (Rule | RuleGroup)[];
function Join({ value, onChange }: { value: "and" | "or"; onChange: (j: "and" | "or") => void }) {
  return (
    <label className="flex items-center gap-2 px-1 text-[var(--muted)]">
      Show rows matching
      <select aria-label="Match" value={value} onChange={(e) => onChange(e.target.value as "and" | "or")} className={choice}>
        <option value="and">all of these</option>
        <option value="or">any of these</option>
      </select>
    </label>
  );
}

export function FilterPanel({ table, calc, act }: { table: Table; calc: Calc; act: Act }) {
  const f = table.filter;
  const set = (g: (f: Filter) => Filter) => act.update((t) => ({ ...t, filter: g(t.filter) }));
  const rules = (g: (r: Rules) => Rules) => set((x) => ({ ...x, rules: g(x.rules) }));
  const put = (id: string, r: Rule | RuleGroup | null) => rules((l) => l.flatMap((x) => (x.id === id ? (r ?? []) : x)));
  const fresh = () => newRule(table, calc, table.columns[0].id);
  return (
    <div className="space-y-2">
      {f.rules.length > 1 && <Join value={f.join} onChange={(join) => set((x) => ({ ...x, join }))} />}
      {f.rules.map((r) =>
        isGroup(r) ? (
          <div key={r.id} role="group" aria-label="Filter group" className="space-y-2 rounded-md border border-[var(--border)] p-2">
            <Join value={r.join} onChange={(join) => put(r.id, { ...r, join })} />
            {r.rules.map((x) => (
              <RuleRow key={x.id} rule={x} table={table} calc={calc} onChange={(n) => {
                const inner = r.rules.flatMap((y) => (y.id === x.id ? (n ?? []) : y));
                put(r.id, inner.length ? { ...r, rules: inner } : null);
              }} />
            ))}
            <Item onPick={() => put(r.id, { ...r, rules: [...r.rules, fresh()] })}>+ Add rule to group</Item>
          </div>
        ) : (
          <RuleRow key={r.id} rule={r} table={table} calc={calc} onChange={(n) => put(r.id, n)} />
        ),
      )}
      <div>
        <Item onPick={() => rules((l) => [...l, fresh()])}>+ Add rule</Item>
        <Item onPick={() => rules((l) => [...l, { id: newId(), join: f.join === "and" ? "or" : "and", rules: [fresh()] }])}>+ Add group</Item>
        {f.rules.length > 0 && <Item onPick={() => rules(() => [])}>Clear filters</Item>}
      </div>
    </div>
  );
}

function RuleRow({ rule, table, calc, onChange }: { rule: Rule; table: Table; calc: Calc; onChange: (r: Rule | null) => void }) {
  const col = table.columns.find((c) => c.id === rule.col);
  if (!col) return null;
  const kind = ruleKind(col, table, calc);
  const list = Array.isArray(rule.value) ? rule.value : [];
  const value = typeof rule.value === "string" ? rule.value : "";
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1">
        <select aria-label="Filter column" value={col.id} onChange={(e) => onChange({ ...newRule(table, calc, e.target.value), id: rule.id })} className={`${choice} flex-1`}>
          {table.columns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select
          aria-label="Filter rule"
          value={rule.op}
          onChange={(e) => {
            const op = e.target.value;
            // "Between" needs two days; everything else keeps what was filled in.
            const pair = (o: string) => kind === "date" && o === "between";
            onChange({ id: rule.id, col: rule.col, op, ...(pair(op) === pair(rule.op) && rule.value !== undefined ? { value: rule.value } : {}) });
          }}
          className={choice}
        >
          {!Object.hasOwn(OPS[kind], rule.op) && <option value={rule.op}>choose…</option>}
          {Object.entries(OPS[kind]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button type="button" aria-label="Remove rule" onClick={() => onChange(null)} className="px-1 text-[var(--muted)] hover:text-[var(--ink)]">×</button>
      </div>
      {!NO_VALUE.has(rule.op) &&
        (kind === "one" || kind === "many" ? (
          <OptionPick col={col} ids={list} onChange={(v) => onChange({ ...rule, value: v })} />
        ) : kind === "date" && rule.op === "between" ? (
          <div className="flex gap-1">
            <input type="date" aria-label="From" value={list[0] ?? ""} onChange={(e) => onChange({ ...rule, value: [e.target.value, list[1] ?? ""] })} className={`${box} flex-1`} />
            <input type="date" aria-label="To" value={list[1] ?? ""} onChange={(e) => onChange({ ...rule, value: [list[0] ?? "", e.target.value] })} className={`${box} flex-1`} />
          </div>
        ) : kind === "date" ? (
          <input type="date" aria-label="Filter value" value={value} onChange={(e) => onChange({ ...rule, value: e.target.value })} className={`${box} w-full`} />
        ) : (
          <DraftBox key={`${rule.col}/${kind}`} label="Filter value" placeholder="Value" inputMode={kind === "number" ? "decimal" : undefined} initial={value} save={(v) => onChange({ ...rule, value: v })} className="w-full" />
        ))}
    </div>
  );
}

function OptionPick({ col, ids, onChange }: { col: Column; ids: string[]; onChange: (ids: string[]) => void }) {
  if (!col.options?.length) return <p className="px-1 text-xs text-[var(--muted)]">This column has no options yet.</p>;
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 px-1">
      {col.options.map((o) => (
        <label key={o.id} className="flex items-center gap-1">
          <input type="checkbox" checked={ids.includes(o.id)} onChange={(e) => onChange(e.target.checked ? [...ids, o.id] : ids.filter((x) => x !== o.id))} />
          <Chip option={o} />
        </label>
      ))}
    </div>
  );
}
