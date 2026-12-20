CREATE TABLE procurement_specification (
    id uuid PRIMARY KEY,
    deal_id text NOT NULL REFERENCES crm_deal(id),
    deal_revision integer NOT NULL CHECK (deal_revision >= 0),
    approved_by text NOT NULL,
    approved_at timestamptz NOT NULL DEFAULT now(),
    items jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array'),
    UNIQUE (deal_id, deal_revision)
);
