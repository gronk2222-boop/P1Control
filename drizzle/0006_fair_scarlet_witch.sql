CREATE TABLE `work_knowledge_answers` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`input_hash` text NOT NULL,
	`status` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `work_knowledge_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`brand` text NOT NULL,
	`series` text NOT NULL,
	`title` text NOT NULL,
	`edition` text NOT NULL,
	`kind` text NOT NULL,
	`sha` text NOT NULL,
	`page_count` integer NOT NULL,
	`status` text NOT NULL,
	`pdf_iv` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `work_knowledge_limits` (
	`id` text PRIMARY KEY NOT NULL,
	`used` integer NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `work_knowledge_pages` (
	`doc_id` text NOT NULL,
	`page` integer NOT NULL,
	`text` text NOT NULL,
	`image_iv` text NOT NULL,
	`checksum` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `knowledge_document_page` ON `work_knowledge_pages` (`doc_id`,`page`);--> statement-breakpoint
CREATE VIRTUAL TABLE work_knowledge_search USING fts5(text, tokenize='unicode61 remove_diacritics 2');
