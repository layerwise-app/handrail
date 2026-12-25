CREATE TABLE `article` (
	`id` text PRIMARY KEY,
	`section_id` text NOT NULL,
	`position` integer NOT NULL,
	`owner_id` text,
	`slug` text NOT NULL UNIQUE,
	`title` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`updated_at` integer NOT NULL,
	`updated_by` text,
	`created_at` integer NOT NULL,
	`is_dirty` integer DEFAULT false NOT NULL,
	`published_version_id` text,
	`preview_token` text UNIQUE,
	CONSTRAINT `fk_article_section_id_section_id_fk` FOREIGN KEY (`section_id`) REFERENCES `section`(`id`),
	CONSTRAINT `fk_article_owner_id_user_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `article_view` (
	`article_id` text NOT NULL,
	`day` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `article_view_pk` PRIMARY KEY(`article_id`, `day`),
	CONSTRAINT `fk_article_view_article_id_article_id_fk` FOREIGN KEY (`article_id`) REFERENCES `article`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `change` (
	`id` text PRIMARY KEY,
	`slug` text NOT NULL UNIQUE,
	`date` text NOT NULL,
	`type` text NOT NULL,
	`area` text DEFAULT '' NOT NULL,
	`title` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `counter` (
	`key` text PRIMARY KEY,
	`count` integer DEFAULT 0 NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `feedback` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`article_id` text,
	`is_helpful` integer,
	`text` text DEFAULT '' NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`query` text DEFAULT '' NOT NULL,
	`visitor` text NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`emailed` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_feedback_article_id_article_id_fk` FOREIGN KEY (`article_id`) REFERENCES `article`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `invite` (
	`id` text PRIMARY KEY,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`token_hash` text NOT NULL UNIQUE,
	`invited_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer
);
--> statement-breakpoint
CREATE TABLE `media` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`bytes` integer NOT NULL,
	`sizes` text NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `meta` (
	`key` text PRIMARY KEY,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `presence` (
	`article_id` text NOT NULL,
	`user_id` text NOT NULL,
	`seen_at` integer NOT NULL,
	CONSTRAINT `presence_pk` PRIMARY KEY(`article_id`, `user_id`),
	CONSTRAINT `fk_presence_article_id_article_id_fk` FOREIGN KEY (`article_id`) REFERENCES `article`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_presence_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `redirect` (
	`slug` text PRIMARY KEY,
	`article_id` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_redirect_article_id_article_id_fk` FOREIGN KEY (`article_id`) REFERENCES `article`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `search` (
	`query` text PRIMARY KEY,
	`count` integer DEFAULT 0 NOT NULL,
	`results` integer DEFAULT 0 NOT NULL,
	`clicks` integer DEFAULT 0 NOT NULL,
	`is_handled` integer DEFAULT false NOT NULL,
	`first_at` integer NOT NULL,
	`last_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `search_open` (
	`query` text NOT NULL,
	`target` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `search_open_pk` PRIMARY KEY(`query`, `target`),
	CONSTRAINT `fk_search_open_query_search_query_fk` FOREIGN KEY (`query`) REFERENCES `search`(`query`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `section` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`position` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `synonym` (
	`id` text PRIMARY KEY,
	`terms` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `version` (
	`id` text PRIMARY KEY,
	`article_id` text NOT NULL,
	`number` integer NOT NULL,
	`kind` text NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`summary` text NOT NULL,
	`body` text NOT NULL,
	`records` text,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`created_by` text,
	CONSTRAINT `fk_version_article_id_article_id_fk` FOREIGN KEY (`article_id`) REFERENCES `article`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `article_section_idx` ON `article` (`section_id`,`position`);--> statement-breakpoint
CREATE INDEX `article_published_idx` ON `article` (`published_version_id`);--> statement-breakpoint
CREATE INDEX `change_date_idx` ON `change` (`status`,`date`);--> statement-breakpoint
CREATE INDEX `feedback_created_idx` ON `feedback` (`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `feedback_once_idx` ON `feedback` (`kind`,`article_id`,`visitor`);--> statement-breakpoint
CREATE INDEX `redirect_article_idx` ON `redirect` (`article_id`);--> statement-breakpoint
CREATE INDEX `search_last_idx` ON `search` (`last_at`);--> statement-breakpoint
CREATE INDEX `version_article_idx` ON `version` (`article_id`,`number`);--> statement-breakpoint
CREATE INDEX `version_slug_idx` ON `version` (`slug`);