CREATE TABLE `chat_message` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lobby` text NOT NULL,
	`seat` text NOT NULL,
	`event` integer,
	`text` text NOT NULL,
	`at` integer NOT NULL,
	`hidden` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`lobby`) REFERENCES `lobby`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `chat_lobby` ON `chat_message` (`lobby`,`id`);--> statement-breakpoint
CREATE TABLE `event` (
	`lobby` text NOT NULL,
	`seq` integer NOT NULL,
	`type` text NOT NULL,
	`version` integer NOT NULL,
	`seat` text,
	`body` text NOT NULL,
	`at` integer NOT NULL,
	PRIMARY KEY(`lobby`, `seq`),
	FOREIGN KEY (`lobby`) REFERENCES `lobby`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `lobby` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'waiting' NOT NULL,
	`language` text DEFAULT 'en' NOT NULL,
	`engine_version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`last_activity` integer NOT NULL,
	`warned_at` integer,
	`deadline` integer,
	`read_token` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lobby_code_unique` ON `lobby` (`code`);--> statement-breakpoint
CREATE INDEX `lobby_activity` ON `lobby` (`last_activity`);--> statement-breakpoint
CREATE INDEX `lobby_deadline` ON `lobby` (`deadline`);--> statement-breakpoint
CREATE TABLE `meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `push_subscription` (
	`endpoint` text NOT NULL,
	`seat` text NOT NULL,
	`keys` text NOT NULL,
	`events` text NOT NULL,
	PRIMARY KEY(`endpoint`, `seat`),
	FOREIGN KEY (`seat`) REFERENCES `seat`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `receipt` (
	`lobby` text NOT NULL,
	`id` text NOT NULL,
	`at` integer NOT NULL,
	PRIMARY KEY(`lobby`, `id`),
	FOREIGN KEY (`lobby`) REFERENCES `lobby`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `report` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lobby` text NOT NULL,
	`seat` text,
	`reason` text NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `seat` (
	`id` text PRIMARY KEY NOT NULL,
	`lobby` text NOT NULL,
	`token_hash` text NOT NULL,
	`language` text DEFAULT 'en' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`lobby`) REFERENCES `lobby`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `seat_lobby` ON `seat` (`lobby`);--> statement-breakpoint
CREATE INDEX `seat_token` ON `seat` (`token_hash`);--> statement-breakpoint
CREATE TABLE `snapshot` (
	`lobby` text NOT NULL,
	`seq` integer NOT NULL,
	`state` text NOT NULL,
	PRIMARY KEY(`lobby`, `seq`),
	FOREIGN KEY (`lobby`) REFERENCES `lobby`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `webhook` (
	`lobby` text PRIMARY KEY NOT NULL,
	`address` text NOT NULL,
	`events` text NOT NULL,
	FOREIGN KEY (`lobby`) REFERENCES `lobby`(`id`) ON UPDATE no action ON DELETE cascade
);
