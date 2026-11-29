import { useState, type FormEvent } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import { api, type Catalogue, type Product } from '../api.ts';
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

const emptyCatalogue = (data: Catalogue): boolean => data.products.length === 0 && data.categories.length === 0;
const validPrice = (value: string): boolean => value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) > 0;

export function CataloguePage() {
  const { phase, data, error, busy, reload } = useResource(api.catalogue, emptyCatalogue);
  const creatingCategory = useAction('Category created.');
  const creatingProduct = useAction('Product created.');
  const renaming = useAction('Product renamed.');
  const pricing = useAction('Unit Price changed.');

  const [categoryName, setCategoryName] = useState('');
  const [productName, setProductName] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [unitLabel, setUnitLabel] = useState('');
  const [productCategory, setProductCategory] = useState('');
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (phase === 'error') return <LoadError message={error} onRetry={() => void reload()} />;
  if (phase === 'loading' || phase === 'idle' || !data) {
    return (
      <VStack gap={3} style={pageStyle}>
        <Skeleton width={200} height={28} />
        <Skeleton width="100%" height={96} />
        <Skeleton width="100%" height={96} />
      </VStack>
    );
  }
  const category = productCategory || data.categories[0] || '';
  const fieldError = (key: string): string => errors[key] ?? '';
  const setFieldError = (key: string, value: string): void =>
    setErrors((previous) => ({ ...previous, [key]: value }));
  const editValue = (product: Product, field: 'name' | 'price'): string =>
    edits[`${product.name}:${field}`] ?? (field === 'name' ? product.name : String(product.unitPrice));

  async function submitCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!categoryName.trim()) return setFieldError('category', 'Enter a Category name.');
    setFieldError('category', '');
    if (await creatingCategory.run(async () => {
      await api.createCategory(categoryName.trim());
      await reload();
    })) setCategoryName('');
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!productName.trim()) next.newName = 'Enter a Product name.';
    if (!validPrice(unitPrice)) next.newPrice = 'Enter a Unit Price greater than zero.';
    if (!unitLabel.trim()) next.unitLabel = 'Enter a unit label, e.g. cup.';
    if (!category) next.newCategory = 'Create a Category before adding a Product.';
    setErrors((previous) => ({ ...previous, ...next }));
    if (Object.keys(next).length) return;
    if (await creatingProduct.run(async () => {
      await api.createProduct({ name: productName.trim(), unitPrice: Number(unitPrice), unitLabel: unitLabel.trim(), category });
      await reload();
    })) {
      setProductName('');
      setUnitPrice('');
      setUnitLabel('');
    }
  }

  async function submitRename(event: FormEvent<HTMLFormElement>, product: Product) {
    event.preventDefault();
    const newName = editValue(product, 'name').trim();
    if (!newName) return setFieldError(`${product.name}:name`, 'Enter a new Product name.');
    setFieldError(`${product.name}:name`, '');
    if (await renaming.run(async () => {
      await api.renameProduct(product.name, newName);
      setEdits((previous) => ({ ...previous, [`${product.name}:name`]: '' }));
      await reload();
    })) setEdits((previous) => ({ ...previous, [`${product.name}:name`]: '' }));
  }

  async function submitPrice(event: FormEvent<HTMLFormElement>, product: Product) {
    event.preventDefault();
    const price = editValue(product, 'price');
    if (!validPrice(price)) return setFieldError(`${product.name}:price`, 'Enter a Unit Price greater than zero.');
    setFieldError(`${product.name}:price`, '');
    if (await pricing.run(async () => {
      await api.changePrice(product.name, Number(price));
      await reload();
    })) setEdits((previous) => ({ ...previous, [`${product.name}:price`]: '' }));
  }

  return (
    <VStack gap={4} style={pageStyle}>
      <Heading level={1}>Catalogue</Heading>
      {busy && <BusyNote>Refreshing Catalogue…</BusyNote>}
      {phase === 'empty' && (
        <EmptyState
          title="No Products or Categories yet"
          description="Create a Category first, then add Products to it so Workers can record sales and stock can be counted."
          actions={<Button label="Create a Category" variant="primary" onClick={() => document.getElementById('new-category')?.focus()} />}
        />
      )}

      <Card style={{ minWidth: 0 }}>
        <form style={formStyle} onSubmit={(event) => void submitCategory(event)}>
          <VStack gap={2}>
            <Heading level={2}>Create Category</Heading>
            <TextInput width="100%" id="new-category" label="Category name" value={categoryName} onChange={setCategoryName} isRequired />
            <FieldError message={fieldError('category')} />
            <Button type="submit" label="Create Category" variant="primary" isLoading={creatingCategory.phase === 'loading'} />
          </VStack>
        </form>
      </Card>

      <Card style={{ minWidth: 0 }}>
        <form style={formStyle} onSubmit={(event) => void submitProduct(event)}>
          <VStack gap={2}>
            <Heading level={2}>Create Product</Heading>
            <TextInput width="100%" label="Product name" value={productName} onChange={setProductName} isRequired />
            <FieldError message={fieldError('newName')} />
            <TextInput width="100%" label="Unit Price" inputMode="decimal" value={unitPrice} onChange={setUnitPrice} isRequired />
            <FieldError message={fieldError('newPrice')} />
            <TextInput width="100%" label="Unit label" value={unitLabel} onChange={setUnitLabel} isRequired />
            <FieldError message={fieldError('unitLabel')} />
            <label style={labelStyle}>
              <Text>Category</Text>
              <select style={controlStyle} value={category} onChange={(event) => setProductCategory(event.target.value)} required>
                {data.categories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <FieldError message={fieldError('newCategory')} />
            <Button type="submit" label="Create Product" variant="primary" isLoading={creatingProduct.phase === 'loading'} />
          </VStack>
        </form>
      </Card>

      {data.categories.map((item) => (
        <VStack key={item} gap={2}>
          <Heading level={2}>{item}</Heading>
          {data.products.filter((product) => product.category === item).length === 0 && (
            <Text>No Products in this Category yet.</Text>
          )}
          {data.products.filter((product) => product.category === item).map((product) => (
            <Card key={product.name} style={{ minWidth: 0 }}>
              <VStack gap={2}>
                <Text style={wrapStyle} weight="semibold">{product.name} — {product.unitPrice} per {product.unitLabel}</Text>
                <form style={formStyle} onSubmit={(event) => void submitRename(event, product)}>
                  <TextInput width="100%"
                    label={`Rename ${product.name}`}
                    value={editValue(product, 'name')}
                    onChange={(value) => setEdits((previous) => ({ ...previous, [`${product.name}:name`]: value }))}
                    isRequired
                  />
                  <FieldError message={fieldError(`${product.name}:name`)} />
                  <Button type="submit" label="Rename" isLoading={renaming.phase === 'loading'} />
                </form>
                <form style={formStyle} onSubmit={(event) => void submitPrice(event, product)}>
                  <TextInput width="100%"
                    label={`Unit Price of ${product.name}`}
                    inputMode="decimal"
                    value={editValue(product, 'price')}
                    onChange={(value) => setEdits((previous) => ({ ...previous, [`${product.name}:price`]: value }))}
                    isRequired
                  />
                  <FieldError message={fieldError(`${product.name}:price`)} />
                  <Button type="submit" label="Save Unit Price" isLoading={pricing.phase === 'loading'} />
                </form>
              </VStack>
            </Card>
          ))}
        </VStack>
      ))}
    </VStack>
  );
}
