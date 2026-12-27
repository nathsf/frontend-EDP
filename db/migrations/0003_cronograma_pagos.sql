CREATE TABLE `cronogramas_pago` (
	`id_cronograma` int unsigned AUTO_INCREMENT NOT NULL,
	`id_programa` int unsigned NOT NULL,
	`id_estudiante` int unsigned NOT NULL,
	`estado` enum('VIGENTE','ANULADO') NOT NULL DEFAULT 'VIGENTE',
	`fecha_creacion` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `cronogramas_pago_id_cronograma` PRIMARY KEY(`id_cronograma`)
);
--> statement-breakpoint
CREATE TABLE `cuotas` (
	`id_cuota` int unsigned AUTO_INCREMENT NOT NULL,
	`id_cronograma` int unsigned NOT NULL,
	`numero` smallint unsigned NOT NULL,
	`monto` decimal(10,2) NOT NULL,
	`fecha_vencimiento` date NOT NULL,
	CONSTRAINT `cuotas_id_cuota` PRIMARY KEY(`id_cuota`),
	CONSTRAINT `uq_cuota` UNIQUE(`id_cronograma`,`numero`),
	CONSTRAINT `chk_cuota_monto` CHECK(`cuotas`.`monto` > 0)
);
--> statement-breakpoint
CREATE TABLE `pagos` (
	`id_pago` int unsigned AUTO_INCREMENT NOT NULL,
	`id_cuota` int unsigned NOT NULL,
	`monto` decimal(10,2) NOT NULL,
	`medio` enum('YAPE','PLIN','TRANSFERENCIA','DEPOSITO','TARJETA','EFECTIVO') NOT NULL,
	`numero_operacion` varchar(40),
	`fecha_pago` date NOT NULL,
	`comprobante_url` mediumtext,
	`estado` enum('POR_VERIFICAR','VERIFICADO','RECHAZADO') NOT NULL DEFAULT 'POR_VERIFICAR',
	`observacion` varchar(300),
	`registrado_por` int unsigned NOT NULL,
	`fecha_registro` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`revisado_por` int unsigned,
	`fecha_revision` datetime(3),
	CONSTRAINT `pagos_id_pago` PRIMARY KEY(`id_pago`)
);
--> statement-breakpoint
CREATE TABLE `planes_pago` (
	`id_programa` int unsigned NOT NULL,
	`monto_matricula` decimal(10,2) NOT NULL,
	`precio` decimal(10,2) NOT NULL,
	`numero_cuotas` smallint unsigned NOT NULL,
	CONSTRAINT `planes_pago_id_programa` PRIMARY KEY(`id_programa`),
	CONSTRAINT `chk_plan_montos` CHECK(`planes_pago`.`monto_matricula` >= 0 AND `planes_pago`.`precio` > 0),
	CONSTRAINT `chk_plan_cuotas` CHECK(`planes_pago`.`numero_cuotas` BETWEEN 1 AND 36)
);
--> statement-breakpoint
ALTER TABLE `cronogramas_pago` ADD CONSTRAINT `cronogramas_pago_id_programa_programas_id_programa_fk` FOREIGN KEY (`id_programa`) REFERENCES `programas`(`id_programa`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `cronogramas_pago` ADD CONSTRAINT `cronogramas_pago_id_estudiante_estudiantes_id_estudiante_fk` FOREIGN KEY (`id_estudiante`) REFERENCES `estudiantes`(`id_estudiante`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `cuotas` ADD CONSTRAINT `cuotas_id_cronograma_cronogramas_pago_id_cronograma_fk` FOREIGN KEY (`id_cronograma`) REFERENCES `cronogramas_pago`(`id_cronograma`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_id_cuota_cuotas_id_cuota_fk` FOREIGN KEY (`id_cuota`) REFERENCES `cuotas`(`id_cuota`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_registrado_por_usuarios_id_usuario_fk` FOREIGN KEY (`registrado_por`) REFERENCES `usuarios`(`id_usuario`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pagos` ADD CONSTRAINT `pagos_revisado_por_usuarios_id_usuario_fk` FOREIGN KEY (`revisado_por`) REFERENCES `usuarios`(`id_usuario`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `planes_pago` ADD CONSTRAINT `planes_pago_id_programa_programas_id_programa_fk` FOREIGN KEY (`id_programa`) REFERENCES `programas`(`id_programa`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `ix_cronograma_estudiante` ON `cronogramas_pago` (`id_estudiante`,`id_programa`);--> statement-breakpoint
CREATE INDEX `ix_pago_cuota` ON `pagos` (`id_cuota`);--> statement-breakpoint
CREATE INDEX `ix_pago_operacion` ON `pagos` (`medio`,`numero_operacion`);