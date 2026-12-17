CREATE TABLE `work_notification_config` (
	`id` text PRIMARY KEY NOT NULL,
	`ciphertext` text NOT NULL,
	`iv` text NOT NULL,
	`enabled` integer DEFAULT 0 NOT NULL,
	`enabled_at` integer NOT NULL,
	`last_run` integer DEFAULT 0 NOT NULL,
	`last_result` text DEFAULT '' NOT NULL,
	`bot_username` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `work_notification_outbox` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`entity_id` text NOT NULL,
	`recipient_id` text NOT NULL,
	`due` integer NOT NULL,
	`state` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`message_id` integer,
	`error_code` integer
);
