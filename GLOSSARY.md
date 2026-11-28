# Café Operations App

Internal operations app for one café: workers record product quantities on their own devices; the owner reviews sales, quantities and money in a dashboard.

## Language

**Owner**:
The person who reviews sales, quantities, and money figures in the dashboard.
_Avoid_: Admin, administrator, manager

**Worker**:
A staff member who records product quantities on their own device with their own credential, and only while their shift is active.
_Avoid_: Staff, barman, user

**SaleEntry**:
A single product-quantity recording created by one tap by a **Worker**.
_Avoid_: Sale, transaction, order, order line

**StockMovement**:
A recorded change to stock quantity: a sales deduction, the reversal of a sales deduction, a **Transfer**, or an opening stock count.
_Avoid_: Stock transaction, stock adjustment

**Debou**:
The café's storage location, holding most of its stock.
_Avoid_: Storage, back room, warehouse

**Comptoir**:
The counter location stocked from **Debou** for serving customers.
_Avoid_: Counter, front stock

**Transfer**:
A recorded **StockMovement**, entered by the **Owner** in the dashboard, that moves an explicit quantity from **Debou** to **Comptoir**.
_Avoid_: Restock, replenishment

**Undo**:
A recorded action that reverses a **Worker**'s own last **SaleEntry** within 2 minutes. The original entry stays in the full history.
_Avoid_: Delete, correction, refund

**Product**:
An item the café sells, carrying a name, **Unit Price**, unit label and category.
_Avoid_: Item, SKU, article

**Category**:
A named group of **Product**s used to group and filter them in the dashboard, e.g. coffee grouping expresso, cappuccino and direct.
_Avoid_: Group, type, department

**Shift**:
One of the two fixed recording windows, 06:00–14:00 or 14:00–22:00 in Tunisia time, to which a **SaleEntry** belongs.
_Avoid_: Work period, session

**Combined Total**:
The money and quantity figures summed across the two **Shift**s that start on the same calendar date in Tunisia time.
_Avoid_: Daily total, business-day total

**Unit Price**:
The amount the **Owner** sets for a product and a **SaleEntry** snapshots when recorded, so later price changes leave past figures unchanged. Hidden from **Worker**s.
_Avoid_: Price tag, selling price
