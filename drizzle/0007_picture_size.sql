ALTER TABLE `picture` ADD `size` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `picture` SET `size` = length(`body`);
