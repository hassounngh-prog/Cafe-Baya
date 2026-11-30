import { useCallback, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { api, type DayTotals, type SalesData, type Totals } from '../api.ts';
import { controlStyle, labelStyle, pageStyle, wrapStyle } from '../layout.ts';
import { BusyNote, InlineLoadError, LoadError, useResource } from '../ui.tsx';

function tunisiaToday(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string): string => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

type OverviewData = { totals: DayTotals; sales: SalesData };
const noSales = (data: OverviewData): boolean =>
  data.sales.entries.length === 0 && data.sales.undos.length === 0;

const totalText = (totals: Totals): string =>
  `Quantity: ${totals.quantity} · Money: ${totals.money}`;

function TotalsCard({ title, totals }: { title: string; totals: Totals }) {
  return (
    <Card style={{ minWidth: 0 }}>
      <VStack gap={1}>
        <Text style={wrapStyle} weight="semibold">{title}</Text>
        <Text style={wrapStyle}>{totalText(totals)}</Text>
      </VStack>
    </Card>
  );
}

export function OverviewPage() {
  const [date, setDate] = useState(tunisiaToday);
  const load = useCallback(
    (): Promise<OverviewData> => Promise.all([api.totals(date), api.saleEntries()]).then(([totals, sales]) => ({ totals, sales })),
    [date],
  );
  const { phase, data, error, busy, reload } = useResource(load, noSales);

  if (phase === 'error' && !data) return <LoadError message={error} onRetry={() => void reload()} />;
  if (phase === 'loading' || phase === 'idle') {
    return (
      <VStack gap={3} style={pageStyle}>
        <Skeleton width={200} height={28} />
        <Skeleton width="100%" height={80} />
        <Skeleton width="100%" height={80} />
      </VStack>
    );
  }
  if (phase === 'empty') {
    return (
      <EmptyState
        title="No sales recorded yet"
        description="Shift totals and the Combined Total appear once a Worker records a SaleEntry. Add Products first so a Worker has something to record."
        actions={<Button label="Go to Catalogue" href="/catalogue" variant="primary" />}
      />
    );
  }
  if (!data) return null;

  const { entries, undos, totalQuantity } = data.sales;
  const money = Math.round((entries.reduce((sum, entry) => sum + entry.unitPriceSnapshot, 0)
    - undos.reduce((sum, undo) => sum + undo.unitPriceSnapshot, 0)) * 100) / 100;
  const quantities = new Map<string, number>();
  for (const entry of entries) quantities.set(entry.product, (quantities.get(entry.product) ?? 0) + entry.quantity);
  for (const undo of undos) quantities.set(undo.product, (quantities.get(undo.product) ?? 0) + undo.quantity);

  return (
    <VStack gap={4} style={pageStyle}>
      <Heading level={1}>Overview</Heading>
      {busy && <BusyNote>Refreshing figures…</BusyNote>}
      {error && <InlineLoadError message={error} onRetry={() => void reload()} />}
      <label style={labelStyle}>
        <Text style={wrapStyle}>Date (Tunisia)</Text>
        <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required style={controlStyle} />
      </label>
      <Heading level={2}>Shift totals</Heading>
      <TotalsCard title="Morning Shift, 06:00–14:00" totals={data.totals.morning} />
      <TotalsCard title="Afternoon Shift, 14:00–22:00" totals={data.totals.afternoon} />
      <Heading level={2}>Combined Total</Heading>
      <TotalsCard title={`Combined Total for ${data.totals.date}`} totals={data.totals.combined} />
      <Heading level={2}>All-time recorded sales</Heading>
      <Text style={wrapStyle}>Across all dates — not limited to {data.totals.date}. Total quantity: {totalQuantity} · Total money: {money}</Text>
      {[...quantities].map(([product, quantity]) => (
        <Text key={product} style={wrapStyle}>{product} — {quantity}</Text>
      ))}
    </VStack>
  );
}
