import { tunisiaDate } from './seam.ts';
import type { DayTotals, SaleEntry, Shift, Totals, Undo } from './seam.ts';

const empty = (): Totals => ({ quantity: 0, money: 0 });
// Prices are decimal; round to cents so derived money never shows float noise.
const cents = (money: number): number => Math.round(money * 100) / 100;

// Figures come only from recorded SaleEntries and Undos; an Undo is attributed to the Shift of its target.
export function buildDayTotals(entries: readonly SaleEntry[], undos: readonly Undo[], date: string): DayTotals {
  const totals: Record<Shift, Totals> = { morning: empty(), afternoon: empty() };
  const byId = new Map(entries.map((entry) => [entry.id, entry]));

  for (const entry of entries) {
    if (tunisiaDate(entry.recordedAt) !== date) continue;
    totals[entry.shift].quantity += entry.quantity;
    totals[entry.shift].money += entry.unitPriceSnapshot;
  }
  for (const undo of undos) {
    const target = byId.get(undo.targetId);
    if (!target || tunisiaDate(target.recordedAt) !== date) continue;
    totals[target.shift].quantity += undo.quantity;
    totals[target.shift].money -= target.unitPriceSnapshot;
  }

  const morning = { ...totals.morning, money: cents(totals.morning.money) };
  const afternoon = { ...totals.afternoon, money: cents(totals.afternoon.money) };
  return {
    date,
    morning,
    afternoon,
    combined: {
      quantity: morning.quantity + afternoon.quantity,
      money: cents(morning.money + afternoon.money),
    },
  };
}
