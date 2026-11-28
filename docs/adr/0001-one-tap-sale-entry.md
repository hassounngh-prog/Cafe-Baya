# One tap = one SaleEntry

V1 recording is a single tap on a product from a Writer's Android device: each tap creates one immutable SaleEntry holding the Product, one unit, the Writer, the time, and a snapshot of the Unit Price. We deliberately did not model Orders, Tickets, baskets, or quantity pickers — the café needs fast quantity recording, and V1 records no line items, payment amounts, or service type. Introducing an aggregate later would change every write path, so the no is recorded explicitly.
