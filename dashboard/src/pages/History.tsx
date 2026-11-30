import { useCallback, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { Table } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { api, type SalesData, type StockData, type StockMovement } from '../api.ts';
import { controlStyle } from '../layout.ts';
import { BusyNote, InlineLoadError, LoadError, useResource } from '../ui.tsx';

type HistoryData = { stock: StockData; sales: SalesData };
type Row = {
  key: string;
  date: string;
  product: string;
  location: string;
  kind: string;
  quantity: number;
  stamp: number;
  index: number;
};
const noMovements = (data: HistoryData): boolean => data.stock.stockMovements.length === 0;
const kindLabel: Record<StockMovement['kind'], string> = {
  opening: 'Opening count',
  sale: 'Sale deduction',
  undo: 'Undo reversal',
  transfer: 'Transfer',
};

function tunisiaDate(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(iso));
  const part = (type: string): string => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

// Each SaleEntry writes exactly one sale movement and each Undo one undo movement,
// so same-product rows pair with their timestamps in append order.
function buildRows({ stock, sales }: HistoryData): Row[] {
  const entryTimes = new Map<string, string[]>();
  const undoTimes = new Map<string, string[]>();
  const push = (map: Map<string, string[]>, product: string, value: string): void => {
    map.set(product, [...(map.get(product) ?? []), value]);
  };
  for (const entry of sales.entries) push(entryTimes, entry.product, entry.recordedAt);
  for (const undo of sales.undos) push(undoTimes, undo.product, undo.undoneAt);

  return stock.stockMovements
    .map((movement, index): Row => {
      const times = movement.kind === 'sale' ? entryTimes : movement.kind === 'undo' ? undoTimes : undefined;
      const iso = times?.get(movement.product)?.shift();
      const stamp = iso ? new Date(iso).getTime() : 0;
      return {
        key: `${index}`,
        date: iso ? tunisiaDate(iso) : 'Not recorded',
        product: movement.product,
        location: movement.location === 'debou' ? 'Debou' : 'Comptoir',
        kind: kindLabel[movement.kind],
        quantity: movement.quantity,
        stamp,
        index,
      };
    })
    .sort((a, b) => b.stamp - a.stamp || b.index - a.index);
}

export function HistoryPage() {
  const load = useCallback(
    (): Promise<HistoryData> => Promise.all([api.stock(), api.saleEntries()]).then(([stock, sales]) => ({ stock, sales })),
    [],
  );
  const { phase, data, error, busy, reload } = useResource(load, noMovements);
  const [kind, setKind] = useState('all');

  if (phase === 'error' && !data) return <LoadError message={error} onRetry={() => void reload()} />;
  if (phase === 'loading' || phase === 'idle' || !data) {
    return (
      <VStack gap={3}>
        <Skeleton width={180} height={28} />
        <Skeleton width={200} height={32} />
        {[0, 1, 2, 3].map((row) => <Skeleton key={row} width="100%" height={36} index={row} />)}
      </VStack>
    );
  }
  if (phase === 'empty') {
    return (
      <EmptyState
        title="No StockMovements recorded"
        description="Opening counts, Transfers and recorded sales appear here. Set an opening count in Stock to get started."
        actions={<Button label="Go to Stock" href="/stock" variant="primary" />}
      />
    );
  }

  const rows = buildRows(data).filter((row) => kind === 'all' || row.kind === kindLabel[kind as StockMovement['kind']]);

  return (
    <VStack gap={4}>
      <Heading level={1}>History</Heading>
      <Text>Recorded activity only — no entry can be edited or deleted.</Text>
      {busy && <BusyNote>Refreshing history…</BusyNote>}
      {error && <InlineLoadError message={error} onRetry={() => void reload()} />}
      <label>
        <Text>Kind</Text>
        <select style={controlStyle} value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="all">All kinds</option>
          <option value="opening">Opening count</option>
          <option value="sale">Sale deduction</option>
          <option value="undo">Undo reversal</option>
          <option value="transfer">Transfer</option>
        </select>
      </label>
      <Card>
        {rows.length === 0 ? (
          <EmptyState title="No movements of this kind" description="Choose another kind to see recorded activity." />
        ) : (
          <Table
            aria-label="History"
            data={rows}
            idKey="key"
            columns={[
              { key: 'date', header: 'Date' },
              { key: 'product', header: 'Product' },
              { key: 'location', header: 'Location' },
              { key: 'kind', header: 'Kind' },
              { key: 'quantity', header: 'Quantity' },
            ]}
          />
        )}
      </Card>
    </VStack>
  );
}
