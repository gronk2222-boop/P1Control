CREATE TABLE `work_accounting_files` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`record_id` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`object_key` text NOT NULL,
	`iv` text NOT NULL,
	`created_at` text NOT NULL,
	`uploaded_by` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `work_accounting_records` (
	`id` text PRIMARY KEY NOT NULL,
	`identity_key` text NOT NULL,
	`kind` text NOT NULL,
	`payload` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `work_accounting_records_identity_key_unique` ON `work_accounting_records` (`identity_key`);--> statement-breakpoint
CREATE TABLE `work_accounting_staff` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`position` text NOT NULL,
	`duty` text NOT NULL,
	`telegram_id` text,
	`status` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `work_accounting_staff_phone_unique` ON `work_accounting_staff` (`phone`);--> statement-breakpoint
CREATE UNIQUE INDEX `work_accounting_staff_telegram_id_unique` ON `work_accounting_staff` (`telegram_id`);