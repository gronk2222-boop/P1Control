CREATE TABLE `work_browser_codes` (
	`code_hash` text PRIMARY KEY NOT NULL,
	`telegram_id` text NOT NULL,
	`parent_hash` text NOT NULL,
	`expires` integer NOT NULL
);
