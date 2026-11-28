import { useState, type FormEvent } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';

type Notice = { kind: 'idle' | 'error' | 'success'; message: string };

type Product = { name: string; unitPrice: number; unitLabel: string; category: string };
type Location = 'debou' | 'comptoir';
type OpeningCount = { product: string; location: Location; quantity: number };
type StockMovement = {
  product: string;
  location: Location;
  quantity: number;
  kind: 'opening' | 'sale' | 'undo' | 'transfer';
};
type SaleEntry = { product: string; quantity: number; unitPriceSnapshot: number };
type Totals = { quantity: number; money: number };
type DayTotals = { date: string; morning: Totals; afternoon: Totals; combined: Totals };

function tunisiaToday(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string): string => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

const totalText = (totals?: Totals): string =>
  totals ? `Quantity: ${totals.quantity} · Money: ${totals.money}` : '—';

const movementLabel: Record<StockMovement['kind'], string> = {
  opening: 'Opening count',
  sale: 'Sale deduction',
  undo: 'Undo reversal',
  transfer: 'Transfer',
};

// The token payload is readable; the Worker still verifies its signature on every request.
function isOwnerToken(token: string): boolean {
  try {
    const raw = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(raw.padEnd(Math.ceil(raw.length / 4) * 4, '=')));
    return claims?.role === 'owner';
  } catch {
    return false;
  }
}

export function App() {
  // Short-lived token lives in React state only; it is never persisted across reloads.
  const [token, setToken] = useState<string | null>(null);
  const [ownerUsername, setOwnerUsername] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [workerUsername, setWorkerUsername] = useState('');
  const [workerPassword, setWorkerPassword] = useState('');
  const [workerShift, setWorkerShift] = useState<'morning' | 'afternoon'>('morning');
  const [notice, setNotice] = useState<Notice>({ kind: 'idle', message: '' });
  const [categories, setCategories] = useState<string[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categoryName, setCategoryName] = useState('');
  const [productName, setProductName] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [unitLabel, setUnitLabel] = useState('');
  const [productCategory, setProductCategory] = useState('');
  const [renameFrom, setRenameFrom] = useState('');
  const [renameTo, setRenameTo] = useState('');
  const [priceProduct, setPriceProduct] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [openingCounts, setOpeningCounts] = useState<OpeningCount[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [stockProduct, setStockProduct] = useState('');
  const [stockLocation, setStockLocation] = useState<Location>('debou');
  const [stockQuantity, setStockQuantity] = useState('');
  const [transferProduct, setTransferProduct] = useState('');
  const [transferQuantity, setTransferQuantity] = useState('');
  const [totalSaleQuantity, setTotalSaleQuantity] = useState(0);
  const [saleQuantities, setSaleQuantities] = useState<{ product: string; quantity: number }[]>([]);
  const [totalsDate, setTotalsDate] = useState(tunisiaToday);
  const [dayTotals, setDayTotals] = useState<DayTotals | null>(null);

  const isSet = (product: string, location: Location) =>
    openingCounts.some((count) => count.product === product && count.location === location);
  const availablePairs = products.flatMap((product) =>
    (['debou', 'comptoir'] as const)
      .filter((location) => !isSet(product.name, location))
      .map((location) => ({ product: product.name, location })),
  );
  const availableProducts = [...new Set(availablePairs.map((pair) => pair.product))];
  const effectiveProduct = availableProducts.includes(stockProduct) ? stockProduct : (availableProducts[0] ?? '');
  const transferProductName = products.some((product) => product.name === transferProduct)
    ? transferProduct
    : (products[0]?.name ?? '');
  const availableLocations = availablePairs
    .filter((pair) => pair.product === effectiveProduct)
    .map((pair) => pair.location);
  const effectiveLocation = availableLocations.includes(stockLocation) ? stockLocation : (availableLocations[0] ?? 'debou');

  async function loadStock(token: string) {
    const response = await fetch('/stock', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error('stock failed');
    const data = (await response.json()) as {
      openingCounts: OpeningCount[];
      stockMovements: StockMovement[];
    };
    setOpeningCounts(data.openingCounts);
    setStockMovements(data.stockMovements);
  }

  async function loadSales(token: string) {
    const response = await fetch('/sale-entries', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error('sales failed');
    const data = (await response.json()) as { entries: SaleEntry[]; totalQuantity: number };
    const totals = new Map<string, number>();
    for (const entry of data.entries) totals.set(entry.product, (totals.get(entry.product) ?? 0) + entry.quantity);
    setSaleQuantities([...totals].map(([product, quantity]) => ({ product, quantity })));
    setTotalSaleQuantity(data.totalQuantity);
  }

  async function loadTotals(token: string, date: string) {
    const response = await fetch(`/totals?date=${date}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error('totals failed');
    setDayTotals((await response.json()) as DayTotals);
  }

  async function chooseTotalsDate(date: string) {
    setTotalsDate(date);
    if (!token) return;
    try {
      await loadTotals(token, date);
    } catch {
      setNotice({ kind: 'error', message: 'Totals could not load.' });
    }
  }

  async function loadCatalogue(token: string) {
    const response = await fetch('/catalogue', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error('catalogue failed');
    const data = (await response.json()) as { categories: string[]; products: Product[] };
    setCategories(data.categories);
    setProducts(data.products);
    setProductCategory(data.categories[0] ?? '');
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice({ kind: 'idle', message: '' });
    try {
      const response = await fetch('/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: ownerUsername, password: ownerPassword }),
      });
      if (!response.ok) throw new Error('sign-in failed');
      const { token: issued } = (await response.json()) as { token: string };
      if (!isOwnerToken(issued)) throw new Error('not an owner');
      setToken(issued);
      setOwnerPassword('');
      setNotice({ kind: 'success', message: 'Signed in as Owner.' });
      try {
        await loadCatalogue(issued);
        await loadStock(issued);
        await loadSales(issued);
        await loadTotals(issued, totalsDate);
      } catch {
        setNotice({ kind: 'error', message: 'Dashboard data could not load.' });
      }
    } catch {
      setNotice({ kind: 'error', message: 'Owner sign-in failed.' });
    }
  }

  async function createWorker(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setNotice({ kind: 'idle', message: '' });
    try {
      const response = await fetch('/auth/worker-credentials', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ username: workerUsername, password: workerPassword, shift: workerShift }),
      });
      if (!response.ok) throw new Error('create failed');
      setWorkerPassword('');
      setNotice({ kind: 'success', message: 'Worker credential created.' });
    } catch {
      setNotice({ kind: 'error', message: 'Could not create Worker credential.' });
    }
  }

  async function catalogueRequest(path: string, body: object) {
    if (!token) return;
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error('catalogue write failed');
    await loadCatalogue(token);
  }

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice({ kind: 'idle', message: '' });
    try {
      await catalogueRequest('/catalogue/categories', { name: categoryName });
      setCategoryName('');
      setNotice({ kind: 'success', message: 'Category created.' });
    } catch {
      setNotice({ kind: 'error', message: 'Could not create Category.' });
    }
  }

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice({ kind: 'idle', message: '' });
    try {
      await catalogueRequest('/catalogue/products', {
        name: productName,
        unitPrice: Number(unitPrice),
        unitLabel,
        category: productCategory,
      });
      setProductName('');
      setUnitPrice('');
      setUnitLabel('');
      setNotice({ kind: 'success', message: 'Product created.' });
    } catch {
      setNotice({ kind: 'error', message: 'Could not create Product.' });
    }
  }

  async function renameProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice({ kind: 'idle', message: '' });
    try {
      await catalogueRequest('/catalogue/products/rename', { currentName: renameFrom, newName: renameTo });
      setRenameFrom('');
      setRenameTo('');
      setNotice({ kind: 'success', message: 'Product renamed.' });
    } catch {
      setNotice({ kind: 'error', message: 'Could not rename Product.' });
    }
  }

  async function changePrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice({ kind: 'idle', message: '' });
    try {
      await catalogueRequest('/catalogue/products/price', { name: priceProduct, unitPrice: Number(newPrice) });
      setPriceProduct('');
      setNewPrice('');
      setNotice({ kind: 'success', message: 'Unit Price changed.' });
    } catch {
      setNotice({ kind: 'error', message: 'Could not change Unit Price.' });
    }
  }

  async function setOpeningCount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setNotice({ kind: 'idle', message: '' });
    try {
      const response = await fetch('/stock/opening-count', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          product: effectiveProduct,
          location: effectiveLocation,
          quantity: Number(stockQuantity),
        }),
      });
      if (!response.ok) throw new Error('opening count failed');
      setStockQuantity('');
      await loadStock(token);
      setNotice({ kind: 'success', message: 'Opening count set.' });
    } catch {
      setNotice({ kind: 'error', message: 'Could not set Opening count.' });
    }
  }

  async function recordTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setNotice({ kind: 'idle', message: '' });
    try {
      const response = await fetch('/stock/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ product: transferProductName, quantity: Number(transferQuantity) }),
      });
      if (!response.ok) throw new Error('transfer failed');
      setTransferQuantity('');
      await loadStock(token);
      setNotice({ kind: 'success', message: 'Transfer recorded.' });
    } catch {
      setNotice({ kind: 'error', message: 'Could not record Transfer.' });
    }
  }

  const signedInAsOwner = token !== null && isOwnerToken(token);

  return (
    <Card maxWidth={520}>
      <VStack gap={4} padding={5}>
        <Heading level={1}>Café Operations</Heading>
        <Text>Owner access and Worker credentials.</Text>

        <form onSubmit={signIn}>
          <VStack gap={3}>
            <Heading level={2}>Owner sign-in</Heading>
            <TextInput label="Owner username" value={ownerUsername} onChange={setOwnerUsername} isRequired />
            <TextInput label="Password" type="password" value={ownerPassword} onChange={setOwnerPassword} isRequired />
            <Button type="submit" label="Sign in" variant="primary" />
          </VStack>
        </form>

        {signedInAsOwner && (
          <form onSubmit={createWorker}>
            <VStack gap={3}>
              <Heading level={2}>Create Worker credential</Heading>
              <TextInput label="Worker username" value={workerUsername} onChange={setWorkerUsername} isRequired />
              <TextInput label="Password" type="password" value={workerPassword} onChange={setWorkerPassword} isRequired />
              <label>
                <Text>Assigned Shift</Text>
                <select value={workerShift} onChange={(event) => setWorkerShift(event.target.value as 'morning' | 'afternoon')} required>
                  <option value="morning">Morning, 06:00–14:00</option>
                  <option value="afternoon">Afternoon, 14:00–22:00</option>
                </select>
              </label>
              <Button type="submit" label="Create Worker credential" variant="primary" />
            </VStack>
          </form>
        )}

        {signedInAsOwner && (
          <VStack gap={3}>
            <Heading level={2}>Catalogue</Heading>

            <form onSubmit={createCategory}>
              <VStack gap={2}>
                <Heading level={3}>Create Category</Heading>
                <TextInput label="Category name" value={categoryName} onChange={setCategoryName} isRequired />
                <Button type="submit" label="Create Category" variant="primary" />
              </VStack>
            </form>

            <form onSubmit={createProduct}>
              <VStack gap={2}>
                <Heading level={3}>Create Product</Heading>
                <TextInput label="Product name" value={productName} onChange={setProductName} isRequired />
                <TextInput
                  label="Unit Price"
                  inputMode="decimal"
                  value={unitPrice}
                  onChange={setUnitPrice}
                  isRequired
                />
                <TextInput label="Unit label" value={unitLabel} onChange={setUnitLabel} isRequired />
                <label>
                  <Text>Category</Text>
                  <select value={productCategory} onChange={(event) => setProductCategory(event.target.value)} required>
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </label>
                <Button type="submit" label="Create Product" variant="primary" />
              </VStack>
            </form>

            <form onSubmit={renameProduct}>
              <VStack gap={2}>
                <Heading level={3}>Rename Product</Heading>
                <label>
                  <Text>Product</Text>
                  <select value={renameFrom} onChange={(event) => setRenameFrom(event.target.value)} required>
                    {products.map((product) => (
                      <option key={product.name} value={product.name}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                </label>
                <TextInput label="New name" value={renameTo} onChange={setRenameTo} isRequired />
                <Button type="submit" label="Rename Product" variant="primary" />
              </VStack>
            </form>

            <form onSubmit={changePrice}>
              <VStack gap={2}>
                <Heading level={3}>Change Unit Price</Heading>
                <label>
                  <Text>Product</Text>
                  <select value={priceProduct} onChange={(event) => setPriceProduct(event.target.value)} required>
                    {products.map((product) => (
                      <option key={product.name} value={product.name}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                </label>
                <TextInput
                  label="New Unit Price"
                  inputMode="decimal"
                  value={newPrice}
                  onChange={setNewPrice}
                  isRequired
                />
                <Button type="submit" label="Change Unit Price" variant="primary" />
              </VStack>
            </form>

            {categories.map((category) => (
              <VStack key={category} gap={1}>
                <Heading level={3}>{category}</Heading>
                {products
                  .filter((product) => product.category === category)
                  .map((product) => (
                    <Text key={product.name}>
                      {product.name} — {product.unitPrice} per {product.unitLabel}
                    </Text>
                  ))}
              </VStack>
            ))}
          </VStack>
        )}

        {signedInAsOwner && (
          <VStack gap={3}>
            <Heading level={2}>Opening stock counts</Heading>
            {openingCounts.map((count) => (
              <Text key={`${count.product}-${count.location}`}>
                {count.product} — {count.location === 'debou' ? 'Debou' : 'Comptoir'}: {count.quantity} (set once)
              </Text>
            ))}
            {availablePairs.length > 0 ? (
              <form onSubmit={setOpeningCount}>
                <VStack gap={2}>
                  <Heading level={3}>Set opening count</Heading>
                  <label>
                    <Text>Product</Text>
                    <select value={effectiveProduct} onChange={(event) => setStockProduct(event.target.value)} required>
                      {availableProducts.map((product) => (
                        <option key={product} value={product}>
                          {product}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <Text>Location</Text>
                    <select
                      value={effectiveLocation}
                      onChange={(event) => setStockLocation(event.target.value as Location)}
                      required
                    >
                      {availableLocations.map((location) => (
                        <option key={location} value={location}>
                          {location === 'debou' ? 'Debou' : 'Comptoir'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <TextInput
                    label="Opening count"
                    inputMode="numeric"
                    value={stockQuantity}
                    onChange={setStockQuantity}
                    isRequired
                  />
                  <Button type="submit" label="Set opening count" variant="primary" />
                </VStack>
              </form>
            ) : (
              openingCounts.length > 0 && <Text>All opening counts are set.</Text>
            )}
            <form onSubmit={recordTransfer}>
              <VStack gap={2}>
                <Heading level={3}>Transfer from Debou to Comptoir</Heading>
                <label>
                  <Text>Product</Text>
                  <select
                    value={transferProductName}
                    onChange={(event) => setTransferProduct(event.target.value)}
                    required
                  >
                    {products.map((product) => (
                      <option key={product.name} value={product.name}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                </label>
                <TextInput
                  label="Quantity to transfer"
                  inputMode="numeric"
                  value={transferQuantity}
                  onChange={setTransferQuantity}
                  isRequired
                />
                <Button type="submit" label="Record Transfer" variant="primary" />
              </VStack>
            </form>
          </VStack>
        )}

        {signedInAsOwner && (
          <VStack gap={3}>
            <Heading level={2}>Recorded sales</Heading>
            <Text>Total quantity: {totalSaleQuantity}</Text>
            {saleQuantities.map(({ product, quantity }) => (
              <Text key={product}>
                {product} — {quantity}
              </Text>
            ))}
          </VStack>
        )}

        {signedInAsOwner && (
          <VStack gap={3}>
            <Heading level={2}>Shift totals</Heading>
            <label>
              <Text>Date (Tunisia)</Text>
              <input
                type="date"
                value={totalsDate}
                onChange={(event) => void chooseTotalsDate(event.target.value)}
                required
              />
            </label>
            <Text>Morning Shift, 06:00–14:00: {totalText(dayTotals?.morning)}</Text>
            <Text>Afternoon Shift, 14:00–22:00: {totalText(dayTotals?.afternoon)}</Text>
            <Heading level={3}>Combined Total</Heading>
            <Text>{totalText(dayTotals?.combined)}</Text>
          </VStack>
        )}

        {signedInAsOwner && (
          <VStack gap={3}>
            <Heading level={2}>Stock movement history</Heading>
            <Text>Recorded activity only — no entry can be edited or deleted.</Text>
            {stockMovements.length === 0 ? (
              <Text>No stock movements recorded.</Text>
            ) : (
              stockMovements.map((movement, index) => (
                <Text key={index}>
                  {`${movementLabel[movement.kind]} — ${movement.product}, ${
                    movement.location === 'debou' ? 'Debou' : 'Comptoir'
                  }: ${movement.quantity}`}
                </Text>
              ))
            )}
          </VStack>
        )}

        {notice.kind !== 'idle' && <Text>{notice.message}</Text>}
      </VStack>
    </Card>
  );
}
