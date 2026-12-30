CREATE TABLE `past` (
	`lobby` text PRIMARY KEY NOT NULL,
	`source` text,
	`shared` integer DEFAULT false NOT NULL,
	`body` text NOT NULL,
	FOREIGN KEY (`lobby`) REFERENCES `lobby`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source`) REFERENCES `lobby`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `past_source` ON `past` (`source`);