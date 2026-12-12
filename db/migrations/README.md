# Migraciones

- `0001_inicial.sql`: copiar aquí `escuela_digital_v2_corregido.sql` (24 tablas, 10 triggers, 1 procedimiento, CHECK y datos iniciales).
- `0002_auth_tokens.sql`: `tokens_refresco` y `tokens_recuperacion`.
- `0003_pesos_y_auditoria.sql`: `evaluaciones.peso`, `intentos.calificado_por`, `intentos.fecha_calificacion`, tabla `auditoria`.
- `0004_indices.sql`: índices de `matriculas`, `sesiones` y `anuncios`.

Desde la `0001`, cada cambio a la base es un archivo nuevo numerado. Workbench queda solo para ver el diagrama.
