CREATE TABLE `picture` (
	`lobby` text NOT NULL,
	`key` text NOT NULL,
	`hash` text NOT NULL,
	`mime` text NOT NULL,
	`seat` text NOT NULL,
	`body` blob NOT NULL,
	`at` integer NOT NULL,
	PRIMARY KEY(`lobby`, `key`),
	FOREIGN KEY (`lobby`) REFERENCES `lobby`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `lobby` ADD `pictures` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `seat` ADD `notice` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `seat` ADD `notice_at` integer;