CREATE TABLE crm_workspace (
    id text PRIMARY KEY,
    version integer NOT NULL CHECK (version > 0),
    attributes jsonb NOT NULL
);
CREATE TABLE crm_client (
    id text PRIMARY KEY,
    name text NOT NULL,
    phone text NOT NULL,
    email text NOT NULL
);
CREATE TABLE crm_deal (
    id text PRIMARY KEY,
    kind text NOT NULL CHECK (kind IN ('order', 'inquiry')),
    client_id text NOT NULL REFERENCES crm_client(id),
    linked_order_id text REFERENCES crm_deal(id) DEFERRABLE INITIALLY DEFERRED,
    position integer NOT NULL,
    revision integer NOT NULL CHECK (revision >= 0),
    attributes jsonb NOT NULL
);
CREATE TABLE crm_message (
    deal_id text NOT NULL REFERENCES crm_deal(id) ON DELETE RESTRICT,
    id text NOT NULL,
    origin text NOT NULL CHECK (origin IN ('history', 'card')),
    position integer NOT NULL,
    attributes jsonb NOT NULL,
    PRIMARY KEY (deal_id, origin, id)
);
CREATE UNIQUE INDEX crm_card_message_key ON crm_message(id) WHERE origin = 'card';
CREATE TABLE crm_channel_thread (
    channel text NOT NULL,
    external_thread text NOT NULL,
    deal_id text NOT NULL REFERENCES crm_deal(id),
    PRIMARY KEY (channel, external_thread)
);
CREATE TABLE crm_delivery (
    channel text NOT NULL,
    external_thread text NOT NULL,
    external_id text NOT NULL,
    fingerprint text NOT NULL,
    message_id text NOT NULL,
    PRIMARY KEY (channel, external_thread, external_id),
    FOREIGN KEY (channel, external_thread) REFERENCES crm_channel_thread(channel, external_thread)
);
CREATE TABLE crm_import (
    source text PRIMARY KEY,
    fingerprint text NOT NULL,
    source_version integer NOT NULL,
    imported_at timestamptz NOT NULL DEFAULT now()
);
