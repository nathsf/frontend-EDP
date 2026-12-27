-- Procedimientos almacenados de matrícula, cupo, estados e intentos.
-- Guía de uso: db/procedimientos.md
--
-- Convenciones:
--  * No abren ni confirman transacciones: las controla quien llama (el API o Workbench).
--  * Las reglas se rechazan con SIGNAL. El SQLSTATE dice qué regla falló:
--      45000 regla de negocio      45404 no encontrado     45409 duplicado
--      45001 cupo lleno            45002 prerrequisitos    45003 intentos agotados
--  * Las fechas se guardan en UTC, como el resto del sistema.

DROP PROCEDURE IF EXISTS sp_validar_prerrequisitos;
--> statement-breakpoint
CREATE PROCEDURE sp_validar_prerrequisitos(
  IN p_id_estudiante INT UNSIGNED,
  IN p_id_curso INT UNSIGNED
)
SQL SECURITY INVOKER
READS SQL DATA
COMMENT 'Rechaza si el estudiante no aprobó todos los cursos prerrequisito'
BEGIN
  DECLARE v_faltan TEXT;
  DECLARE v_mensaje VARCHAR(128);

  SELECT GROUP_CONCAT(c.codigo ORDER BY c.id_curso SEPARATOR ', ')
    INTO v_faltan
    FROM curso_prerrequisitos p
    JOIN cursos c ON c.id_curso = p.id_curso_requisito
   WHERE p.id_curso = p_id_curso
     AND NOT EXISTS (
       SELECT 1
         FROM matriculas m
        WHERE m.id_estudiante = p_id_estudiante
          AND m.id_curso = p.id_curso_requisito
          AND m.resultado = 'APROBADO'
     );

  IF v_faltan IS NOT NULL THEN
    -- MESSAGE_TEXT admite 128 caracteres.
    SET v_mensaje = LEFT(
      CONCAT('El estudiante no ha aprobado los cursos prerrequisito (', v_faltan, ')'), 128);
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = v_mensaje;
  END IF;
END;
--> statement-breakpoint
DROP PROCEDURE IF EXISTS sp_validar_cupo;
--> statement-breakpoint
CREATE PROCEDURE sp_validar_cupo(IN p_id_curso INT UNSIGNED)
SQL SECURITY INVOKER
READS SQL DATA
COMMENT 'Bloquea el curso y rechaza si ya no quedan vacantes'
BEGIN
  DECLARE v_capacidad SMALLINT UNSIGNED;
  DECLARE v_activas INT UNSIGNED;

  -- Con el curso bloqueado, dos matrículas simultáneas se atienden una después de la otra.
  SELECT capacidad_maxima INTO v_capacidad
    FROM cursos WHERE id_curso = p_id_curso FOR UPDATE;
  IF v_capacidad IS NULL THEN
    SIGNAL SQLSTATE '45404' SET MESSAGE_TEXT = 'Curso no encontrado';
  END IF;

  SELECT COUNT(*) INTO v_activas
    FROM matriculas WHERE id_curso = p_id_curso AND estado = 'ACTIVA';
  IF v_activas >= v_capacidad THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'El curso alcanzó su capacidad máxima';
  END IF;
END;
--> statement-breakpoint
DROP PROCEDURE IF EXISTS sp_matricular_estudiante;
--> statement-breakpoint
CREATE PROCEDURE sp_matricular_estudiante(
  IN p_id_estudiante INT UNSIGNED,
  IN p_id_curso INT UNSIGNED,
  IN p_por_admin BOOLEAN,
  OUT p_id_matricula INT UNSIGNED
)
SQL SECURITY INVOKER
MODIFIES SQL DATA
COMMENT 'Matricula o reactiva a un estudiante validando estado, prerrequisitos y cupo'
BEGIN
  DECLARE v_estado_curso VARCHAR(20);
  DECLARE v_id_previa INT UNSIGNED;
  DECLARE v_estado_previa VARCHAR(20);

  SELECT estado INTO v_estado_curso
    FROM cursos WHERE id_curso = p_id_curso FOR UPDATE;
  IF v_estado_curso IS NULL THEN
    SIGNAL SQLSTATE '45404' SET MESSAGE_TEXT = 'Curso no encontrado';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM estudiantes WHERE id_estudiante = p_id_estudiante) THEN
    SIGNAL SQLSTATE '45404' SET MESSAGE_TEXT = 'Estudiante no encontrado';
  END IF;

  -- El administrador puede matricular antes de publicar; el estudiante, solo en cursos abiertos.
  IF p_por_admin THEN
    IF v_estado_curso IN ('FINALIZADO', 'CANCELADO') THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El curso ya terminó o fue cancelado';
    END IF;
  ELSEIF v_estado_curso NOT IN ('PUBLICADO', 'EN_CURSO') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El curso no está abierto a matrícula';
  END IF;

  SELECT id_matricula, estado INTO v_id_previa, v_estado_previa
    FROM matriculas
   WHERE id_estudiante = p_id_estudiante AND id_curso = p_id_curso;
  IF v_estado_previa IN ('ACTIVA', 'FINALIZADA') THEN
    IF p_por_admin THEN
      SIGNAL SQLSTATE '45409' SET MESSAGE_TEXT = 'Ya está matriculado en este curso';
    ELSEIF v_estado_previa = 'ACTIVA' THEN
      SIGNAL SQLSTATE '45409' SET MESSAGE_TEXT = 'Ya estás matriculado en este curso';
    ELSE
      SIGNAL SQLSTATE '45409' SET MESSAGE_TEXT = 'Ya llevaste este curso';
    END IF;
  END IF;

  CALL sp_validar_prerrequisitos(p_id_estudiante, p_id_curso);
  CALL sp_validar_cupo(p_id_curso);

  IF v_id_previa IS NOT NULL THEN
    UPDATE matriculas SET estado = 'ACTIVA' WHERE id_matricula = v_id_previa;
    SET p_id_matricula = v_id_previa;
  ELSE
    INSERT INTO matriculas (id_curso, id_estudiante, fecha_matricula)
    VALUES (p_id_curso, p_id_estudiante, UTC_TIMESTAMP(3));
    SET p_id_matricula = LAST_INSERT_ID();
  END IF;
END;
--> statement-breakpoint
DROP PROCEDURE IF EXISTS sp_cambiar_estado_matricula;
--> statement-breakpoint
CREATE PROCEDURE sp_cambiar_estado_matricula(
  IN p_id_matricula INT UNSIGNED,
  IN p_nuevo_estado VARCHAR(20)
)
SQL SECURITY INVOKER
MODIFIES SQL DATA
COMMENT 'Suspende, retira o reactiva una matrícula según las transiciones permitidas'
BEGIN
  DECLARE v_estado VARCHAR(20);
  DECLARE v_id_curso INT UNSIGNED;
  DECLARE v_mensaje VARCHAR(128);

  SELECT estado, id_curso INTO v_estado, v_id_curso
    FROM matriculas WHERE id_matricula = p_id_matricula FOR UPDATE;
  IF v_estado IS NULL THEN
    SIGNAL SQLSTATE '45404' SET MESSAGE_TEXT = 'Matrícula no encontrada';
  END IF;

  -- FINALIZADA exige nota: solo se llega con sp_finalizar_matricula.
  IF ((v_estado = 'ACTIVA' AND p_nuevo_estado IN ('SUSPENDIDA', 'RETIRADA'))
      OR (v_estado IN ('SUSPENDIDA', 'RETIRADA') AND p_nuevo_estado = 'ACTIVA')) IS NOT TRUE THEN
    SET v_mensaje = CONCAT(
      'No se puede pasar de ', v_estado, ' a ', COALESCE(p_nuevo_estado, 'un estado vacío'));
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_mensaje;
  END IF;

  -- Reactivar ocupa una vacante, así que vuelve a validar el cupo.
  IF p_nuevo_estado = 'ACTIVA' THEN
    CALL sp_validar_cupo(v_id_curso);
  END IF;

  UPDATE matriculas SET estado = p_nuevo_estado WHERE id_matricula = p_id_matricula;
END;
--> statement-breakpoint
DROP PROCEDURE IF EXISTS sp_finalizar_matricula;
--> statement-breakpoint
CREATE PROCEDURE sp_finalizar_matricula(
  IN p_id_matricula INT UNSIGNED,
  IN p_nota_final DECIMAL(5,2),
  OUT p_resultado VARCHAR(20)
)
SQL SECURITY INVOKER
MODIFIES SQL DATA
COMMENT 'Cierra la matrícula con su nota y calcula APROBADO o DESAPROBADO'
BEGIN
  DECLARE v_estado VARCHAR(20);
  DECLARE v_id_curso INT UNSIGNED;
  DECLARE v_nota_aprobatoria DECIMAL(5,2);

  SELECT estado, id_curso INTO v_estado, v_id_curso
    FROM matriculas WHERE id_matricula = p_id_matricula FOR UPDATE;
  IF v_estado IS NULL THEN
    SIGNAL SQLSTATE '45404' SET MESSAGE_TEXT = 'Matrícula no encontrada';
  END IF;
  -- Se acepta FINALIZADA para poder corregir la nota.
  IF v_estado NOT IN ('ACTIVA', 'FINALIZADA') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Solo se finalizan matrículas activas';
  END IF;
  IF (p_nota_final BETWEEN 0 AND 20) IS NOT TRUE THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La nota final va de 0 a 20';
  END IF;

  SELECT nota_aprobatoria INTO v_nota_aprobatoria
    FROM cursos WHERE id_curso = v_id_curso;
  SET p_resultado = IF(p_nota_final >= v_nota_aprobatoria, 'APROBADO', 'DESAPROBADO');

  UPDATE matriculas
     SET estado = 'FINALIZADA',
         nota_final = p_nota_final,
         resultado = p_resultado,
         fecha_finalizacion = UTC_TIMESTAMP(3)
   WHERE id_matricula = p_id_matricula;
END;
--> statement-breakpoint
DROP PROCEDURE IF EXISTS sp_publicar_curso;
--> statement-breakpoint
CREATE PROCEDURE sp_publicar_curso(IN p_id_curso INT UNSIGNED)
SQL SECURITY INVOKER
MODIFIES SQL DATA
COMMENT 'Publica un curso en borrador si tiene docente responsable, módulos y lecciones'
BEGIN
  DECLARE v_estado VARCHAR(20);
  DECLARE v_faltas VARCHAR(100);
  DECLARE v_mensaje VARCHAR(128);

  SELECT estado INTO v_estado FROM cursos WHERE id_curso = p_id_curso FOR UPDATE;
  IF v_estado IS NULL THEN
    SIGNAL SQLSTATE '45404' SET MESSAGE_TEXT = 'Curso no encontrado';
  END IF;
  IF v_estado <> 'BORRADOR' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Solo se publica un curso en borrador';
  END IF;

  -- CONCAT_WS omite los NULL: quedan solo los requisitos que faltan.
  SET v_faltas = CONCAT_WS(', ',
    IF(EXISTS (SELECT 1 FROM curso_docentes
                WHERE id_curso = p_id_curso AND es_responsable), NULL, 'un docente responsable'),
    IF(EXISTS (SELECT 1 FROM modulos
                WHERE id_curso = p_id_curso), NULL, 'al menos un módulo'),
    IF(EXISTS (SELECT 1 FROM lecciones l JOIN modulos m ON m.id_modulo = l.id_modulo
                WHERE m.id_curso = p_id_curso), NULL, 'al menos una lección'));
  IF v_faltas <> '' THEN
    SET v_mensaje = CONCAT('Para publicar falta: ', v_faltas);
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_mensaje;
  END IF;

  UPDATE cursos SET estado = 'PUBLICADO' WHERE id_curso = p_id_curso;
END;
--> statement-breakpoint
DROP PROCEDURE IF EXISTS sp_cancelar_curso;
--> statement-breakpoint
CREATE PROCEDURE sp_cancelar_curso(IN p_id_curso INT UNSIGNED)
SQL SECURITY INVOKER
MODIFIES SQL DATA
COMMENT 'Cancela un curso que todavía no terminó'
BEGIN
  DECLARE v_estado VARCHAR(20);

  SELECT estado INTO v_estado FROM cursos WHERE id_curso = p_id_curso FOR UPDATE;
  IF v_estado IS NULL THEN
    SIGNAL SQLSTATE '45404' SET MESSAGE_TEXT = 'Curso no encontrado';
  END IF;
  IF v_estado IN ('FINALIZADO', 'CANCELADO') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El curso ya terminó';
  END IF;

  UPDATE cursos SET estado = 'CANCELADO' WHERE id_curso = p_id_curso;
END;
--> statement-breakpoint
DROP PROCEDURE IF EXISTS sp_registrar_intento;
--> statement-breakpoint
CREATE PROCEDURE sp_registrar_intento(
  IN p_id_evaluacion INT UNSIGNED,
  IN p_id_matricula INT UNSIGNED,
  OUT p_id_intento INT UNSIGNED
)
SQL SECURITY INVOKER
MODIFIES SQL DATA
COMMENT 'Abre un intento, o devuelve el que sigue en curso, si la evaluación lo permite'
BEGIN
  DECLARE v_estado_matricula VARCHAR(20);
  DECLARE v_curso_matricula INT UNSIGNED;
  DECLARE v_estado_evaluacion VARCHAR(20);
  DECLARE v_curso_evaluacion INT UNSIGNED;
  DECLARE v_inicio DATETIME(3);
  DECLARE v_fin DATETIME(3);
  DECLARE v_permitidos SMALLINT UNSIGNED;
  DECLARE v_total INT UNSIGNED;
  DECLARE v_usados INT UNSIGNED;
  DECLARE v_ahora DATETIME(3) DEFAULT UTC_TIMESTAMP(3);

  -- Con la matrícula bloqueada, dos pestañas no pueden abrir dos intentos a la vez.
  SELECT estado, id_curso INTO v_estado_matricula, v_curso_matricula
    FROM matriculas WHERE id_matricula = p_id_matricula FOR UPDATE;
  IF v_estado_matricula IS NULL THEN
    SIGNAL SQLSTATE '45404' SET MESSAGE_TEXT = 'Matrícula no encontrada';
  END IF;

  SELECT estado, id_curso, fecha_inicio, fecha_fin, intentos_permitidos
    INTO v_estado_evaluacion, v_curso_evaluacion, v_inicio, v_fin, v_permitidos
    FROM evaluaciones WHERE id_evaluacion = p_id_evaluacion;
  IF v_estado_evaluacion IS NULL THEN
    SIGNAL SQLSTATE '45404' SET MESSAGE_TEXT = 'Evaluación no encontrada';
  END IF;
  IF v_curso_evaluacion <> v_curso_matricula THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La evaluación no es del curso de la matrícula';
  END IF;
  IF v_estado_matricula <> 'ACTIVA' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La matrícula no está activa';
  END IF;
  IF v_estado_evaluacion <> 'PUBLICADA' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La evaluación no está publicada';
  END IF;
  IF v_ahora NOT BETWEEN v_inicio AND v_fin THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La evaluación está fuera de horario';
  END IF;

  SET p_id_intento = NULL;
  SELECT MAX(IF(estado = 'EN_CURSO', id_intento, NULL)),
         COUNT(*),
         COUNT(IF(estado <> 'ANULADO', 1, NULL))
    INTO p_id_intento, v_total, v_usados
    FROM intentos
   WHERE id_evaluacion = p_id_evaluacion AND id_matricula = p_id_matricula;

  IF p_id_intento IS NULL THEN
    IF v_usados >= v_permitidos THEN
      SIGNAL SQLSTATE '45003' SET MESSAGE_TEXT = 'Ya usaste todos tus intentos';
    END IF;
    INSERT INTO intentos (id_evaluacion, id_matricula, numero_intento, fecha_inicio)
    VALUES (p_id_evaluacion, p_id_matricula, v_total + 1, v_ahora);
    SET p_id_intento = LAST_INSERT_ID();
  END IF;
END;
