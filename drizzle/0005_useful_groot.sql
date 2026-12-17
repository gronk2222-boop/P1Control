CREATE TABLE `work_engineering_files` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`version` integer NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`status` text NOT NULL,
	`created_at` text NOT NULL,
	`released_at` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`object_key` text NOT NULL,
	`iv` text NOT NULL,
	`uploaded_by` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `engineering_document_version` ON `work_engineering_files` (`order_id`,`kind`,`title`,`version`);