CREATE TABLE `work_installer_files` (
	`id` text PRIMARY KEY NOT NULL,
	`profile_id` text NOT NULL,
	`invoice_id` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`object_key` text NOT NULL,
	`iv` text NOT NULL,
	`created_at` text NOT NULL,
	`uploaded_by` text NOT NULL
);
