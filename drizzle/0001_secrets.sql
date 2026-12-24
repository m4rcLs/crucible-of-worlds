CREATE TABLE `secret` (
	`lobby` text NOT NULL,
	`seat` text DEFAULT '' NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	PRIMARY KEY(`lobby`, `seat`, `key`),
	FOREIGN KEY (`lobby`) REFERENCES `lobby`(`id`) ON UPDATE no action ON DELETE cascade
);
