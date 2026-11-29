import { useState, type FormEvent } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import { api, type Catalogue, type Location, type StockData } from '../api.ts';
import { BusyNote, FieldError, LoadError, useAction, useResource } from '../ui.tsx';

// Token-derived fluid column: caps content without fixing a viewport width.
const pageStyle = {
  width: '100%',
  maxWidth: 'var(--breakpoint-xl, 80rem)',
  minWidth: 0,
  marginInline: 'auto',
} as const;
const wrapStyle = { minWidth: 0, overflowWrap: 'anywhere' } as const;
const labelStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--spacing-1)',
  width: '100%',
  minWidth: 0,
} as const;
const formStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--spacing-2)',
  minWidth: 0,
} as const;
// Native controls are unstyled by the Astryx reset; tokens restore the field look.
const controlStyle = {
  width: '100%',
  minWidth: 0,
  minHeight: '2.75rem',
  padding: 'var(--spacing-2)',
  borderWidth: 'var(--border-width)',
  borderStyle: 'solid',
  borderColor: 'var(--color-border-emphasized)',
  borderRadius: 'var(--radius-element)',
  backgroundColor: 'var(--color-background-surface)',
  color: 'var(--color-text-primary)',
  fontFamily: 'var(--font-family-body)',
  fontSize: 'var(--text-body-size)',
} as const;

type StockView = { stock: StockData; catalogue: Catalogue };
const noProducts = (data: StockView): boolean => data.catalogue.products.length === 0;

export function StockPage() {
  const { phase, data, error, busy, reload } = useResource(
    () => Promise.all([api.stock(), api.catalogue()]).then(([stock, catalogue]) => ({ stock, catalogue })),
    noProducts,
  );
  const settingCount = useAction('Opening count set.');
  const transferring = useAction('Transfer recorded.');
  const [product, setProduct] = useState('');
  const [location, setLocation] = useState<Location>('debou');
  const [quantity, setQuantity] = useState('');
  const [transferProduct, setTransferProduct] = useState('');
  const [transferQuantity, setTransferQuantity] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (phase === 'error') return <LoadError message={error} onRetry={() => void reload()} />;
  if (phase === 'loading' || phase === 'idle' || !data) {
    return (
      <VStack gap={3} style={pageStyle}>
        <Skeleton width={160} height={28} />
        <Skeleton width="100%" height={128} />
        <Skeleton width="100%" height={96} />
      </VStack>
    );
  }
  if (phase === 'empty') {
    return (
      <EmptyState
        title="No Products to stock"
        description="Create a Product in the Catalogue before setting opening counts or recording a Transfer."
        actions={<Button label="Go to Catalogue" href="/catalogue" variant="primary" />}
      />
    );
  }

  const { stock, catalogue } = data;
  const current = new Map<string, Record<Location, number>>();
  for (const movement of stock.stockMovements) {
    const row = current.get(movement.product) ?? { debou: 0, comptoir: 0 };
    row[movement.location] += movement.quantity;
    current.set(movement.product, row);
  }
  const used = new Set(stock.stockMovements.map((movement) => `${movement.product}:${movement.location}`));
  const available = catalogue.products.flatMap((item) =>
    (['debou', 'comptoir'] as const)
      .filter((place) => !used.has(`${item.name}:${place}`))
      .map((place) => ({ product: item.name, location: place })),
  );
  const effectiveProduct = available.some((pair) => pair.product === product) ? product : (available[0]?.product ?? '');
  const places = available.filter((pair) => pair.product === effectiveProduct).map((pair) => pair.location);
  const effectiveLocation = places.includes(location) ? location : (places[0] ?? 'debou');
  const transferName = catalogue.products.some((item) => item.name === transferProduct)
    ? transferProduct
    : (catalogue.products[0]?.name ?? '');
  const setError = (key: string, value: string): void => setErrors((previous) => ({ ...previous, [key]: value }));

  async function submitCount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!effectiveProduct) return setError('count', 'Every Product already has an opening count in both locations.');
    if (!/^\d+$/.test(quantity)) return setError('count', 'Enter a whole opening count of zero or more.');
    setError('count', '');
    if (await settingCount.run(async () => {
      await api.setOpeningCount(effectiveProduct, effectiveLocation, Number(quantity));
      setQuantity('');
      await reload();
    })) setQuantity('');
  }

  async function submitTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^[1-9]\d*$/.test(transferQuantity)) return setError('transfer', 'Enter a whole quantity greater than zero.');
    setError('transfer', '');
    if (await transferring.run(async () => {
      await api.transfer(transferName, Number(transferQuantity));
      setTransferQuantity('');
      await reload();
    })) setTransferQuantity('');
  }

  return (
    <VStack gap={4} style={pageStyle}>
      <Heading level={1}>Stock</Heading>
      {busy && <BusyNote>Refreshing stock…</BusyNote>}

      <Card style={{ minWidth: 0 }}>
        <VStack gap={2}>
          <Heading level={2}>Opening counts</Heading>
          {stock.openingCounts.length === 0 ? (
            <Text>No opening counts are set yet.</Text>
          ) : (
            stock.openingCounts.map((count) => (
              <Text style={wrapStyle} key={`${count.product}-${count.location}`}>
                {count.product} — {count.location === 'debou' ? 'Debou' : 'Comptoir'}: {count.quantity} (set once)
              </Text>
            ))
          )}
          <form style={formStyle} onSubmit={(event) => void submitCount(event)}>
            <VStack gap={2}>
              <Heading level={3}>Set opening count</Heading>
              <label style={labelStyle}>
                <Text>Product</Text>
                <select style={controlStyle} value={effectiveProduct} onChange={(event) => setProduct(event.target.value)} required>
                  {[...new Set(available.map((pair) => pair.product))].map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </label>
              <label style={labelStyle}>
                <Text>Location</Text>
                <select style={controlStyle} value={effectiveLocation} onChange={(event) => setLocation(event.target.value as Location)} required>
                  {places.map((place) => (
                    <option key={place} value={place}>{place === 'debou' ? 'Debou' : 'Comptoir'}</option>
                  ))}
                </select>
              </label>
              <TextInput width="100%" label="Opening count" inputMode="numeric" value={quantity} onChange={setQuantity} isRequired />
              <FieldError message={errors['count']} />
              <Button type="submit" label="Set opening count" variant="primary" isLoading={settingCount.phase === 'loading'} />
            </VStack>
          </form>
        </VStack>
      </Card>

      <Card style={{ minWidth: 0 }}>
        <form style={formStyle} onSubmit={(event) => void submitTransfer(event)}>
          <VStack gap={2}>
            <Heading level={2}>Transfer from Debou to Comptoir</Heading>
            <label style={labelStyle}>
              <Text>Product</Text>
              <select style={controlStyle} value={transferName} onChange={(event) => setTransferProduct(event.target.value)} required>
                {catalogue.products.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
              </select>
            </label>
            <TextInput width="100%" label="Quantity to transfer" inputMode="numeric" value={transferQuantity} onChange={setTransferQuantity} isRequired />
            <FieldError message={errors['transfer']} />
            <Button type="submit" label="Record Transfer" variant="primary" isLoading={transferring.phase === 'loading'} />
          </VStack>
        </form>
      </Card>

      <Card style={{ minWidth: 0 }}>
        <VStack gap={2}>
          <Heading level={2}>Current stock by location</Heading>
          {catalogue.products.map((item) => (
            <Text style={wrapStyle} key={item.name}>
              {item.name} — Debou: {current.get(item.name)?.debou ?? 0} · Comptoir: {current.get(item.name)?.comptoir ?? 0}
            </Text>
          ))}
          <Text style={wrapStyle}>Figures are summed from recorded StockMovements only.</Text>
        </VStack>
      </Card>
    </VStack>
  );
}
