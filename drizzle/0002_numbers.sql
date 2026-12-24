CREATE TABLE `tally` (
	`lobby` text PRIMARY KEY NOT NULL,
	`seq` integer NOT NULL,
	`body` text NOT NULL,
	FOREIGN KEY (`lobby`) REFERENCES `lobby`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `lobby` ADD `practice` integer DEFAULT false NOT NULL;
--> statement-breakpoint
UPDATE `lobby` SET `practice` = 1 WHERE `name` IN ('Practice world', 'Übungswelt');
