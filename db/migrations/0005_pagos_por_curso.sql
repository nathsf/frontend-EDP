-- Orden ajustado a mano: el índice único va antes de quitar la clave primaria porque la llave foránea de id_programa lo necesita.
ALTER TABLE `planes_pago` ADD CONSTRAINT `uq_plan_programa` UNIQUE(`id_programa`);--> statement-breakpoint
ALTER TABLE `planes_pago` DROP PRIMARY KEY, ADD `id_plan` int unsigned AUTO_INCREMENT NOT NULL PRIMARY KEY FIRST;--> statement-breakpoint
ALTER TABLE `planes_pago` MODIFY COLUMN `id_programa` int unsigned;--> statement-breakpoint
ALTER TABLE `cronogramas_pago` MODIFY COLUMN `id_programa` int unsigned;--> statement-breakpoint
ALTER TABLE `cronogramas_pago` ADD `id_curso` int unsigned;--> statement-breakpoint
ALTER TABLE `planes_pago` ADD `id_curso` int unsigned;--> statement-breakpoint
ALTER TABLE `planes_pago` ADD CONSTRAINT `uq_plan_curso` UNIQUE(`id_curso`);--> statement-breakpoint
ALTER TABLE `cronogramas_pago` ADD CONSTRAINT `chk_cronograma_concepto` CHECK ((`cronogramas_pago`.`id_programa` IS NULL) <> (`cronogramas_pago`.`id_curso` IS NULL));--> statement-breakpoint
ALTER TABLE `planes_pago` ADD CONSTRAINT `chk_plan_concepto` CHECK ((`planes_pago`.`id_programa` IS NULL) <> (`planes_pago`.`id_curso` IS NULL));--> statement-breakpoint
ALTER TABLE `cronogramas_pago` ADD CONSTRAINT `cronogramas_pago_id_curso_cursos_id_curso_fk` FOREIGN KEY (`id_curso`) REFERENCES `cursos`(`id_curso`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planes_pago` ADD CONSTRAINT `planes_pago_id_curso_cursos_id_curso_fk` FOREIGN KEY (`id_curso`) REFERENCES `cursos`(`id_curso`) ON DELETE no action ON UPDATE no action;