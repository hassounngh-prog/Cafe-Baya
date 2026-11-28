# Append-only history with recorded Undo

V1 keeps a full history: no recorded entry is edited or deleted. A Writer may undo only their own most recent SaleEntry within 2 minutes, and the undo is itself recorded, reversing the quantity, money, and stock effect while leaving the original entry visible. We chose this over delete or in-place correction so the café retains a complete audit trail; reversibility is intentionally limited to a short window and the last entry only.
