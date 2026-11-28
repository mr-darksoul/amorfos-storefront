-- Limited-time offer (lib/promo.ts, 2026-11-28): orders can carry a discount.
-- amount = subtotal - discount + shipping. Existing rows default to 0.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount integer NOT NULL DEFAULT 0
  CHECK (discount >= 0);
