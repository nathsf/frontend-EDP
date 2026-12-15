CREATE TABLE `alternativas` (
	`id_alternativa` int unsigned AUTO_INCREMENT NOT NULL,
	`id_pregunta` int unsigned NOT NULL,
	`texto` varchar(500) NOT NULL,
	`es_correcta` boolean NOT NULL DEFAULT false,
	`orden` smallint unsigned NOT NULL,
	CONSTRAINT `alternativas_id_alternativa` PRIMARY KEY(`id_alternativa`)
);
--> statement-breakpoint
CREATE TABLE `anuncios` (
	`id_anuncio` int unsigned AUTO_INCREMENT NOT NULL,
	`id_curso` int unsigned NOT NULL,
	`id_usuario` int unsigned NOT NULL,
	`titulo` varchar(150) NOT NULL,
	`contenido` text NOT NULL,
	`imagen_url` text,
	`fecha_publicacion` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`fecha_expiracion` datetime(3),
	CONSTRAINT `anuncios_id_anuncio` PRIMARY KEY(`id_anuncio`)
);
--> statement-breakpoint
CREATE TABLE `asistencias` (
	`id_sesion` int unsigned NOT NULL,
	`id_matricula` int unsigned NOT NULL,
	`estado` enum('PRESENTE','AUSENTE','TARDANZA','JUSTIFICADO') NOT NULL,
	CONSTRAINT `asistencias_id_sesion_id_matricula_pk` PRIMARY KEY(`id_sesion`,`id_matricula`)
);
--> statement-breakpoint
CREATE TABLE `auditoria` (
	`id_auditoria` int unsigned AUTO_INCREMENT NOT NULL,
	`id_usuario` int unsigned,
	`accion` varchar(60) NOT NULL,
	`entidad` varchar(40) NOT NULL,
	`id_entidad` int unsigned,
	`detalle` text,
	`fecha` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `auditoria_id_auditoria` PRIMARY KEY(`id_auditoria`)
);
--> statement-breakpoint
CREATE TABLE `certificados` (
	`id_certificado` int unsigned AUTO_INCREMENT NOT NULL,
	`id_matricula` int unsigned NOT NULL,
	`codigo_validacion` varchar(40) NOT NULL,
	`nombre_estudiante` varchar(200) NOT NULL,
	`tipo_documento` varchar(10) NOT NULL,
	`numero_documento` varchar(20) NOT NULL,
	`fecha_emision` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`estado` enum('EMITIDO','ANULADO') NOT NULL DEFAULT 'EMITIDO',
	`url_pdf` varchar(500),
	CONSTRAINT `certificados_id_certificado` PRIMARY KEY(`id_certificado`),
	CONSTRAINT `certificados_codigo_validacion_unique` UNIQUE(`codigo_validacion`)
);
--> statement-breakpoint
CREATE TABLE `codigos_verificacion` (
	`id_codigo` int unsigned AUTO_INCREMENT NOT NULL,
	`id_usuario` int unsigned NOT NULL,
	`codigo_hash` varchar(64) NOT NULL,
	`accion` varchar(50) NOT NULL,
	`expira` datetime(3) NOT NULL,
	`usado` boolean NOT NULL DEFAULT false,
	`intentos_fallidos` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `codigos_verificacion_id_codigo` PRIMARY KEY(`id_codigo`)
);
--> statement-breakpoint
CREATE TABLE `curso_docentes` (
	`id_curso` int unsigned NOT NULL,
	`id_docente` int unsigned NOT NULL,
	`es_responsable` boolean NOT NULL DEFAULT false,
	CONSTRAINT `curso_docentes_id_curso_id_docente_pk` PRIMARY KEY(`id_curso`,`id_docente`)
);
--> statement-breakpoint
CREATE TABLE `curso_prerrequisitos` (
	`id_curso` int unsigned NOT NULL,
	`id_curso_requisito` int unsigned NOT NULL,
	CONSTRAINT `curso_prerrequisitos_id_curso_id_curso_requisito_pk` PRIMARY KEY(`id_curso`,`id_curso_requisito`)
);
--> statement-breakpoint
CREATE TABLE `cursos` (
	`id_curso` int unsigned AUTO_INCREMENT NOT NULL,
	`codigo` varchar(20) NOT NULL,
	`nombre` varchar(150) NOT NULL,
	`descripcion` text,
	`nivel` enum('BASICO','INTERMEDIO','AVANZADO') NOT NULL,
	`modalidad` enum('SINCRONO','ASINCRONO','MIXTO') NOT NULL,
	`duracion_horas` smallint unsigned NOT NULL,
	`capacidad_maxima` smallint unsigned NOT NULL,
	`nota_aprobatoria` decimal(5,2) NOT NULL,
	`fecha_inicio` date NOT NULL,
	`fecha_fin` date NOT NULL,
	`estado` enum('BORRADOR','PUBLICADO','EN_CURSO','FINALIZADO','CANCELADO') NOT NULL DEFAULT 'BORRADOR',
	`imagen_url` varchar(500),
	`id_programa` int unsigned,
	CONSTRAINT `cursos_id_curso` PRIMARY KEY(`id_curso`),
	CONSTRAINT `cursos_codigo_unique` UNIQUE(`codigo`),
	CONSTRAINT `chk_curso_fechas` CHECK(`cursos`.`fecha_fin` >= `cursos`.`fecha_inicio`),
	CONSTRAINT `chk_curso_capacidad` CHECK(`cursos`.`capacidad_maxima` > 0),
	CONSTRAINT `chk_curso_nota` CHECK(`cursos`.`nota_aprobatoria` BETWEEN 0 AND 20)
);
--> statement-breakpoint
CREATE TABLE `docentes` (
	`id_docente` int unsigned AUTO_INCREMENT NOT NULL,
	`id_usuario` int unsigned NOT NULL,
	`especialidad` varchar(150),
	CONSTRAINT `docentes_id_docente` PRIMARY KEY(`id_docente`),
	CONSTRAINT `docentes_id_usuario_unique` UNIQUE(`id_usuario`)
);
--> statement-breakpoint
CREATE TABLE `estudiantes` (
	`id_estudiante` int unsigned AUTO_INCREMENT NOT NULL,
	`id_usuario` int unsigned NOT NULL,
	CONSTRAINT `estudiantes_id_estudiante` PRIMARY KEY(`id_estudiante`),
	CONSTRAINT `estudiantes_id_usuario_unique` UNIQUE(`id_usuario`)
);
--> statement-breakpoint
CREATE TABLE `evaluaciones` (
	`id_evaluacion` int unsigned AUTO_INCREMENT NOT NULL,
	`id_curso` int unsigned NOT NULL,
	`titulo` varchar(150) NOT NULL,
	`descripcion` text,
	`tipo` enum('EXAMEN','PRACTICA','CUESTIONARIO','TAREA') NOT NULL,
	`fecha_inicio` datetime(3) NOT NULL,
	`fecha_fin` datetime(3) NOT NULL,
	`duracion_minutos` smallint unsigned,
	`puntaje_maximo` decimal(5,2) NOT NULL,
	`nota_minima` decimal(5,2) NOT NULL,
	`intentos_permitidos` smallint unsigned NOT NULL DEFAULT 1,
	`estado` enum('BORRADOR','PUBLICADA','CERRADA') NOT NULL DEFAULT 'BORRADOR',
	CONSTRAINT `evaluaciones_id_evaluacion` PRIMARY KEY(`id_evaluacion`),
	CONSTRAINT `chk_evaluacion_fechas` CHECK(`evaluaciones`.`fecha_fin` > `evaluaciones`.`fecha_inicio`),
	CONSTRAINT `chk_evaluacion_nota` CHECK(`evaluaciones`.`nota_minima` <= `evaluaciones`.`puntaje_maximo`)
);
--> statement-breakpoint
CREATE TABLE `intentos` (
	`id_intento` int unsigned AUTO_INCREMENT NOT NULL,
	`id_evaluacion` int unsigned NOT NULL,
	`id_matricula` int unsigned NOT NULL,
	`numero_intento` smallint unsigned NOT NULL,
	`fecha_inicio` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`fecha_entrega` datetime(3),
	`puntaje_obtenido` decimal(5,2),
	`estado` enum('EN_CURSO','ENTREGADO','CALIFICADO','ANULADO') NOT NULL DEFAULT 'EN_CURSO',
	`calificado_por` int unsigned,
	`fecha_calificacion` datetime(3),
	CONSTRAINT `intentos_id_intento` PRIMARY KEY(`id_intento`),
	CONSTRAINT `uq_intento` UNIQUE(`id_evaluacion`,`id_matricula`,`numero_intento`)
);
--> statement-breakpoint
CREATE TABLE `lecciones` (
	`id_leccion` int unsigned AUTO_INCREMENT NOT NULL,
	`id_modulo` int unsigned NOT NULL,
	`titulo` varchar(150) NOT NULL,
	`tipo` enum('VIDEO','DOCUMENTO','ENLACE','TEXTO') NOT NULL,
	`contenido` text,
	`url_contenido` varchar(500),
	`duracion_minutos` smallint unsigned,
	`orden` smallint unsigned NOT NULL,
	CONSTRAINT `lecciones_id_leccion` PRIMARY KEY(`id_leccion`)
);
--> statement-breakpoint
CREATE TABLE `materiales` (
	`id_material` int unsigned AUTO_INCREMENT NOT NULL,
	`id_curso` int unsigned NOT NULL,
	`id_leccion` int unsigned,
	`id_sesion` int unsigned,
	`titulo` varchar(150) NOT NULL,
	`url` varchar(500) NOT NULL,
	`tipo_archivo` varchar(10),
	CONSTRAINT `materiales_id_material` PRIMARY KEY(`id_material`)
);
--> statement-breakpoint
CREATE TABLE `matriculas` (
	`id_matricula` int unsigned AUTO_INCREMENT NOT NULL,
	`id_curso` int unsigned NOT NULL,
	`id_estudiante` int unsigned NOT NULL,
	`fecha_matricula` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`estado` enum('ACTIVA','RETIRADA','SUSPENDIDA','FINALIZADA') NOT NULL DEFAULT 'ACTIVA',
	`nota_final` decimal(5,2),
	`resultado` enum('PENDIENTE','APROBADO','DESAPROBADO') NOT NULL DEFAULT 'PENDIENTE',
	`fecha_finalizacion` datetime(3),
	CONSTRAINT `matriculas_id_matricula` PRIMARY KEY(`id_matricula`),
	CONSTRAINT `uq_matricula` UNIQUE(`id_estudiante`,`id_curso`),
	CONSTRAINT `chk_matricula_nota` CHECK(`matriculas`.`nota_final` IS NULL OR `matriculas`.`nota_final` BETWEEN 0 AND 20)
);
--> statement-breakpoint
CREATE TABLE `modulos` (
	`id_modulo` int unsigned AUTO_INCREMENT NOT NULL,
	`id_curso` int unsigned NOT NULL,
	`titulo` varchar(150) NOT NULL,
	`descripcion` varchar(1000),
	`orden` smallint unsigned NOT NULL,
	CONSTRAINT `modulos_id_modulo` PRIMARY KEY(`id_modulo`)
);
--> statement-breakpoint
CREATE TABLE `preguntas` (
	`id_pregunta` int unsigned AUTO_INCREMENT NOT NULL,
	`id_evaluacion` int unsigned NOT NULL,
	`enunciado` text NOT NULL,
	`tipo` enum('OPCION_UNICA','OPCION_MULTIPLE','ABIERTA') NOT NULL,
	`puntaje` decimal(5,2) NOT NULL,
	`orden` smallint unsigned NOT NULL,
	CONSTRAINT `preguntas_id_pregunta` PRIMARY KEY(`id_pregunta`)
);
--> statement-breakpoint
CREATE TABLE `programas` (
	`id_programa` int unsigned AUTO_INCREMENT NOT NULL,
	`nombre` varchar(150) NOT NULL,
	`descripcion` varchar(1000),
	`orden` smallint unsigned NOT NULL,
	CONSTRAINT `programas_id_programa` PRIMARY KEY(`id_programa`),
	CONSTRAINT `programas_nombre_unique` UNIQUE(`nombre`)
);
--> statement-breakpoint
CREATE TABLE `progreso_lecciones` (
	`id_matricula` int unsigned NOT NULL,
	`id_leccion` int unsigned NOT NULL,
	`completada` boolean NOT NULL DEFAULT false,
	`fecha_completado` datetime(3),
	CONSTRAINT `progreso_lecciones_id_matricula_id_leccion_pk` PRIMARY KEY(`id_matricula`,`id_leccion`)
);
--> statement-breakpoint
CREATE TABLE `respuesta_alternativas` (
	`id_respuesta` int unsigned NOT NULL,
	`id_alternativa` int unsigned NOT NULL,
	CONSTRAINT `respuesta_alternativas_id_respuesta_id_alternativa_pk` PRIMARY KEY(`id_respuesta`,`id_alternativa`)
);
--> statement-breakpoint
CREATE TABLE `respuestas` (
	`id_respuesta` int unsigned AUTO_INCREMENT NOT NULL,
	`id_intento` int unsigned NOT NULL,
	`id_pregunta` int unsigned NOT NULL,
	`texto_respuesta` text,
	`puntaje` decimal(5,2),
	`observacion` varchar(1000),
	CONSTRAINT `respuestas_id_respuesta` PRIMARY KEY(`id_respuesta`),
	CONSTRAINT `uq_respuesta` UNIQUE(`id_intento`,`id_pregunta`)
);
--> statement-breakpoint
CREATE TABLE `sesiones` (
	`id_sesion` int unsigned AUTO_INCREMENT NOT NULL,
	`id_curso` int unsigned NOT NULL,
	`id_docente` int unsigned NOT NULL,
	`titulo` varchar(150) NOT NULL,
	`plataforma` enum('ZOOM','MEET','TEAMS','JITSI') NOT NULL,
	`enlace` varchar(500) NOT NULL,
	`fecha_inicio` datetime(3) NOT NULL,
	`fecha_fin` datetime(3) NOT NULL,
	`estado` enum('PROGRAMADA','EN_CURSO','FINALIZADA','CANCELADA') NOT NULL DEFAULT 'PROGRAMADA',
	`url_grabacion` varchar(500),
	`grabacion_visible` boolean NOT NULL DEFAULT false,
	CONSTRAINT `sesiones_id_sesion` PRIMARY KEY(`id_sesion`),
	CONSTRAINT `chk_sesion_fechas` CHECK(`sesiones`.`fecha_fin` > `sesiones`.`fecha_inicio`),
	CONSTRAINT `chk_sesion_grabacion` CHECK(`sesiones`.`grabacion_visible` = FALSE OR `sesiones`.`url_grabacion` IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE `tipos_documento` (
	`id_tipo_documento` int unsigned AUTO_INCREMENT NOT NULL,
	`codigo` varchar(10) NOT NULL,
	`nombre` varchar(100) NOT NULL,
	`longitud_maxima` smallint unsigned NOT NULL,
	`activo` boolean NOT NULL DEFAULT true,
	CONSTRAINT `tipos_documento_id_tipo_documento` PRIMARY KEY(`id_tipo_documento`),
	CONSTRAINT `tipos_documento_codigo_unique` UNIQUE(`codigo`)
);
--> statement-breakpoint
CREATE TABLE `tokens_recuperacion` (
	`id_token` int unsigned AUTO_INCREMENT NOT NULL,
	`id_usuario` int unsigned NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`expira` datetime(3) NOT NULL,
	`usado` boolean NOT NULL DEFAULT false,
	CONSTRAINT `tokens_recuperacion_id_token` PRIMARY KEY(`id_token`),
	CONSTRAINT `tokens_recuperacion_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `tokens_refresco` (
	`id_token` int unsigned AUTO_INCREMENT NOT NULL,
	`id_usuario` int unsigned NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`expira` datetime(3) NOT NULL,
	`revocado` boolean NOT NULL DEFAULT false,
	`fecha_creacion` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `tokens_refresco_id_token` PRIMARY KEY(`id_token`),
	CONSTRAINT `tokens_refresco_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `usuario_roles` (
	`id_usuario` int unsigned NOT NULL,
	`rol` enum('ADMIN','DOCENTE','ESTUDIANTE') NOT NULL,
	CONSTRAINT `usuario_roles_id_usuario_rol_pk` PRIMARY KEY(`id_usuario`,`rol`)
);
--> statement-breakpoint
CREATE TABLE `usuarios` (
	`id_usuario` int unsigned AUTO_INCREMENT NOT NULL,
	`nombres` varchar(100) NOT NULL,
	`apellidos` varchar(100) NOT NULL,
	`correo` varchar(150) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`telefono` varchar(20),
	`id_tipo_documento` int unsigned,
	`numero_documento` varchar(20),
	`razon_social` varchar(200),
	`foto_url` varchar(500),
	`estado` enum('ACTIVO','INACTIVO','BLOQUEADO') NOT NULL DEFAULT 'ACTIVO',
	`ultimo_acceso` datetime(3),
	`fecha_creacion` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `usuarios_id_usuario` PRIMARY KEY(`id_usuario`),
	CONSTRAINT `uq_usuario_correo` UNIQUE(`correo`),
	CONSTRAINT `uq_usuario_documento` UNIQUE(`id_tipo_documento`,`numero_documento`),
	CONSTRAINT `chk_usuario_documento` CHECK((`usuarios`.`id_tipo_documento` IS NULL) = (`usuarios`.`numero_documento` IS NULL))
);
--> statement-breakpoint
ALTER TABLE `alternativas` ADD CONSTRAINT `alternativas_id_pregunta_preguntas_id_pregunta_fk` FOREIGN KEY (`id_pregunta`) REFERENCES `preguntas`(`id_pregunta`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `anuncios` ADD CONSTRAINT `anuncios_id_curso_cursos_id_curso_fk` FOREIGN KEY (`id_curso`) REFERENCES `cursos`(`id_curso`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `anuncios` ADD CONSTRAINT `anuncios_id_usuario_usuarios_id_usuario_fk` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios`(`id_usuario`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `asistencias` ADD CONSTRAINT `asistencias_id_sesion_sesiones_id_sesion_fk` FOREIGN KEY (`id_sesion`) REFERENCES `sesiones`(`id_sesion`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `asistencias` ADD CONSTRAINT `asistencias_id_matricula_matriculas_id_matricula_fk` FOREIGN KEY (`id_matricula`) REFERENCES `matriculas`(`id_matricula`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `auditoria` ADD CONSTRAINT `auditoria_id_usuario_usuarios_id_usuario_fk` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios`(`id_usuario`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `certificados` ADD CONSTRAINT `certificados_id_matricula_matriculas_id_matricula_fk` FOREIGN KEY (`id_matricula`) REFERENCES `matriculas`(`id_matricula`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `codigos_verificacion` ADD CONSTRAINT `codigos_verificacion_id_usuario_usuarios_id_usuario_fk` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios`(`id_usuario`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `curso_docentes` ADD CONSTRAINT `curso_docentes_id_curso_cursos_id_curso_fk` FOREIGN KEY (`id_curso`) REFERENCES `cursos`(`id_curso`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `curso_docentes` ADD CONSTRAINT `curso_docentes_id_docente_docentes_id_docente_fk` FOREIGN KEY (`id_docente`) REFERENCES `docentes`(`id_docente`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `curso_prerrequisitos` ADD CONSTRAINT `curso_prerrequisitos_id_curso_cursos_id_curso_fk` FOREIGN KEY (`id_curso`) REFERENCES `cursos`(`id_curso`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `curso_prerrequisitos` ADD CONSTRAINT `curso_prerrequisitos_id_curso_requisito_cursos_id_curso_fk` FOREIGN KEY (`id_curso_requisito`) REFERENCES `cursos`(`id_curso`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `cursos` ADD CONSTRAINT `cursos_id_programa_programas_id_programa_fk` FOREIGN KEY (`id_programa`) REFERENCES `programas`(`id_programa`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `docentes` ADD CONSTRAINT `docentes_id_usuario_usuarios_id_usuario_fk` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios`(`id_usuario`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `estudiantes` ADD CONSTRAINT `estudiantes_id_usuario_usuarios_id_usuario_fk` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios`(`id_usuario`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `evaluaciones` ADD CONSTRAINT `evaluaciones_id_curso_cursos_id_curso_fk` FOREIGN KEY (`id_curso`) REFERENCES `cursos`(`id_curso`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `intentos` ADD CONSTRAINT `intentos_id_evaluacion_evaluaciones_id_evaluacion_fk` FOREIGN KEY (`id_evaluacion`) REFERENCES `evaluaciones`(`id_evaluacion`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `intentos` ADD CONSTRAINT `intentos_id_matricula_matriculas_id_matricula_fk` FOREIGN KEY (`id_matricula`) REFERENCES `matriculas`(`id_matricula`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `intentos` ADD CONSTRAINT `intentos_calificado_por_usuarios_id_usuario_fk` FOREIGN KEY (`calificado_por`) REFERENCES `usuarios`(`id_usuario`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lecciones` ADD CONSTRAINT `lecciones_id_modulo_modulos_id_modulo_fk` FOREIGN KEY (`id_modulo`) REFERENCES `modulos`(`id_modulo`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `materiales` ADD CONSTRAINT `materiales_id_curso_cursos_id_curso_fk` FOREIGN KEY (`id_curso`) REFERENCES `cursos`(`id_curso`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `materiales` ADD CONSTRAINT `materiales_id_leccion_lecciones_id_leccion_fk` FOREIGN KEY (`id_leccion`) REFERENCES `lecciones`(`id_leccion`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `materiales` ADD CONSTRAINT `materiales_id_sesion_sesiones_id_sesion_fk` FOREIGN KEY (`id_sesion`) REFERENCES `sesiones`(`id_sesion`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `matriculas` ADD CONSTRAINT `matriculas_id_curso_cursos_id_curso_fk` FOREIGN KEY (`id_curso`) REFERENCES `cursos`(`id_curso`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `matriculas` ADD CONSTRAINT `matriculas_id_estudiante_estudiantes_id_estudiante_fk` FOREIGN KEY (`id_estudiante`) REFERENCES `estudiantes`(`id_estudiante`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `modulos` ADD CONSTRAINT `modulos_id_curso_cursos_id_curso_fk` FOREIGN KEY (`id_curso`) REFERENCES `cursos`(`id_curso`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `preguntas` ADD CONSTRAINT `preguntas_id_evaluacion_evaluaciones_id_evaluacion_fk` FOREIGN KEY (`id_evaluacion`) REFERENCES `evaluaciones`(`id_evaluacion`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `progreso_lecciones` ADD CONSTRAINT `progreso_lecciones_id_matricula_matriculas_id_matricula_fk` FOREIGN KEY (`id_matricula`) REFERENCES `matriculas`(`id_matricula`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `progreso_lecciones` ADD CONSTRAINT `progreso_lecciones_id_leccion_lecciones_id_leccion_fk` FOREIGN KEY (`id_leccion`) REFERENCES `lecciones`(`id_leccion`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `respuesta_alternativas` ADD CONSTRAINT `respuesta_alternativas_id_respuesta_respuestas_id_respuesta_fk` FOREIGN KEY (`id_respuesta`) REFERENCES `respuestas`(`id_respuesta`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `respuesta_alternativas` ADD CONSTRAINT `fk_resp_alt_alternativa` FOREIGN KEY (`id_alternativa`) REFERENCES `alternativas`(`id_alternativa`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `respuestas` ADD CONSTRAINT `respuestas_id_intento_intentos_id_intento_fk` FOREIGN KEY (`id_intento`) REFERENCES `intentos`(`id_intento`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `respuestas` ADD CONSTRAINT `respuestas_id_pregunta_preguntas_id_pregunta_fk` FOREIGN KEY (`id_pregunta`) REFERENCES `preguntas`(`id_pregunta`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sesiones` ADD CONSTRAINT `sesiones_id_curso_cursos_id_curso_fk` FOREIGN KEY (`id_curso`) REFERENCES `cursos`(`id_curso`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sesiones` ADD CONSTRAINT `sesiones_id_docente_docentes_id_docente_fk` FOREIGN KEY (`id_docente`) REFERENCES `docentes`(`id_docente`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tokens_recuperacion` ADD CONSTRAINT `tokens_recuperacion_id_usuario_usuarios_id_usuario_fk` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios`(`id_usuario`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tokens_refresco` ADD CONSTRAINT `tokens_refresco_id_usuario_usuarios_id_usuario_fk` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios`(`id_usuario`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `usuario_roles` ADD CONSTRAINT `usuario_roles_id_usuario_usuarios_id_usuario_fk` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios`(`id_usuario`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `usuarios` ADD CONSTRAINT `usuarios_id_tipo_documento_tipos_documento_id_tipo_documento_fk` FOREIGN KEY (`id_tipo_documento`) REFERENCES `tipos_documento`(`id_tipo_documento`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `ix_anuncio_curso_fecha` ON `anuncios` (`id_curso`,`fecha_publicacion`);--> statement-breakpoint
CREATE INDEX `ix_auditoria_entidad` ON `auditoria` (`entidad`,`id_entidad`);--> statement-breakpoint
CREATE INDEX `ix_certificado_matricula` ON `certificados` (`id_matricula`);--> statement-breakpoint
CREATE INDEX `ix_codigo_usuario` ON `codigos_verificacion` (`id_usuario`);--> statement-breakpoint
CREATE INDEX `ix_evaluacion_curso` ON `evaluaciones` (`id_curso`);--> statement-breakpoint
CREATE INDEX `ix_leccion_modulo` ON `lecciones` (`id_modulo`,`orden`);--> statement-breakpoint
CREATE INDEX `ix_matricula_curso_estado` ON `matriculas` (`id_curso`,`estado`);--> statement-breakpoint
CREATE INDEX `ix_modulo_curso` ON `modulos` (`id_curso`,`orden`);--> statement-breakpoint
CREATE INDEX `ix_sesion_curso_fecha` ON `sesiones` (`id_curso`,`fecha_inicio`);--> statement-breakpoint
CREATE INDEX `ix_refresco_usuario` ON `tokens_refresco` (`id_usuario`);