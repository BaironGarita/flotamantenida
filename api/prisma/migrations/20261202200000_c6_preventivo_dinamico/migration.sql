ALTER TABLE `categorias_activo`
    ADD COLUMN `porcentaje_aviso` TINYINT UNSIGNED NOT NULL DEFAULT 80;

UPDATE `categorias_activo`
SET `porcentaje_aviso` = CASE
    WHEN `intervalo_km` = 0 THEN 80
    ELSE LEAST(
        100,
        GREATEST(1, ROUND((`intervalo_km` - `margen_alerta_km`) * 100 / `intervalo_km`))
    )
END;

ALTER TABLE `activos`
    ADD COLUMN `kilometraje_base_preventivo` INTEGER UNSIGNED NOT NULL DEFAULT 0;

UPDATE `activos`
SET `kilometraje_base_preventivo` = `kilometraje_actual`;

CREATE TABLE `lecturas_preventivas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `activo_id` INTEGER NOT NULL,
    `usuario_id` INTEGER NOT NULL,
    `kilometraje` INTEGER UNSIGNED NOT NULL,
    `fecha_lectura` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `lecturas_preventivas_activo_id_fecha_lectura_id_idx`(`activo_id`, `fecha_lectura`, `id`),
    INDEX `lecturas_preventivas_usuario_id_idx`(`usuario_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ordenes_preventivas_abiertas` (
    `activo_id` INTEGER NOT NULL,
    `orden_id` INTEGER NOT NULL,

    UNIQUE INDEX `ordenes_preventivas_abiertas_orden_id_key`(`orden_id`),
    PRIMARY KEY (`activo_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `ordenes_preventivas_abiertas` (`activo_id`, `orden_id`)
SELECT `ordenes_mantenimiento`.`activo_id`, MIN(`ordenes_mantenimiento`.`id`)
FROM `ordenes_mantenimiento`
INNER JOIN `tipos_mantenimiento`
    ON `tipos_mantenimiento`.`id` = `ordenes_mantenimiento`.`tipo_mantenimiento_id`
INNER JOIN `clases_mantenimiento`
    ON `clases_mantenimiento`.`id` = `tipos_mantenimiento`.`clase_mantenimiento_id`
WHERE `clases_mantenimiento`.`nombre` = 'Preventivo'
    AND `ordenes_mantenimiento`.`estado_orden_id` NOT IN (4, 7, 8)
GROUP BY `ordenes_mantenimiento`.`activo_id`;

CREATE TABLE `ejecuciones_evaluacion_preventiva` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `usuario_id` INTEGER NOT NULL,
    `ejecutada_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ejecuciones_evaluacion_preventiva_usuario_id_idx`(`usuario_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `resultados_evaluacion_preventiva` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ejecucion_id` INTEGER NOT NULL,
    `activo_id` INTEGER NOT NULL,
    `lectura_id` INTEGER NULL,
    `estado` VARCHAR(20) NOT NULL,
    `kilometraje_actual` INTEGER UNSIGNED NULL,
    `kilometraje_base` INTEGER UNSIGNED NOT NULL,
    `uso_acumulado_km` INTEGER UNSIGNED NULL,
    `umbral_km` INTEGER UNSIGNED NOT NULL,
    `porcentaje_uso` DECIMAL(14, 2) NULL,
    `porcentaje_aviso` TINYINT UNSIGNED NOT NULL,

    UNIQUE INDEX `resultados_evaluacion_preventiva_ejecucion_id_activo_id_key`(`ejecucion_id`, `activo_id`),
    INDEX `resultados_evaluacion_preventiva_activo_id_ejecucion_id_idx`(`activo_id`, `ejecucion_id`),
    INDEX `resultados_evaluacion_preventiva_lectura_id_idx`(`lectura_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `lecturas_preventivas`
    ADD CONSTRAINT `lecturas_preventivas_activo_id_fkey`
    FOREIGN KEY (`activo_id`) REFERENCES `activos`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `lecturas_preventivas_usuario_id_fkey`
    FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `ordenes_preventivas_abiertas`
    ADD CONSTRAINT `ordenes_preventivas_abiertas_activo_id_fkey`
    FOREIGN KEY (`activo_id`) REFERENCES `activos`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `ordenes_preventivas_abiertas_orden_id_fkey`
    FOREIGN KEY (`orden_id`) REFERENCES `ordenes_mantenimiento`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `ejecuciones_evaluacion_preventiva`
    ADD CONSTRAINT `ejecuciones_evaluacion_preventiva_usuario_id_fkey`
    FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `resultados_evaluacion_preventiva`
    ADD CONSTRAINT `resultados_evaluacion_preventiva_ejecucion_id_fkey`
    FOREIGN KEY (`ejecucion_id`) REFERENCES `ejecuciones_evaluacion_preventiva`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `resultados_evaluacion_preventiva_activo_id_fkey`
    FOREIGN KEY (`activo_id`) REFERENCES `activos`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `resultados_evaluacion_preventiva_lectura_id_fkey`
    FOREIGN KEY (`lectura_id`) REFERENCES `lecturas_preventivas`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;
