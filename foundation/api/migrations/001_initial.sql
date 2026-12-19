CREATE TABLE pilot_record (
    id uuid PRIMARY KEY,
    label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 160),
    actor text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE action_log (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor text NOT NULL,
    operation text NOT NULL,
    target text NOT NULL,
    occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE erp_item_request (
    id uuid PRIMARY KEY,
    actor text NOT NULL,
    label text NOT NULL,
    item_code text NOT NULL UNIQUE
);
