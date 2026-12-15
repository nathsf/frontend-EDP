CREATE TABLE `consultas_identidad` (
	`tipo` varchar(10) NOT NULL,
	`numero` varchar(11) NOT NULL,
	`proveedor` varchar(20) NOT NULL,
	`respuesta` json NOT NULL,
	`fecha_consulta` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `consultas_identidad_tipo_numero_pk` PRIMARY KEY(`tipo`,`numero`)
);
