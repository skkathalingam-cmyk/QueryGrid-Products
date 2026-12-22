SET @license_key_unique_indexes = (
    SELECT GROUP_CONCAT(CONCAT('DROP INDEX `', REPLACE(index_name, '`', '``'), '`') SEPARATOR ', ')
    FROM (
        SELECT index_name
        FROM information_schema.statistics
        WHERE table_schema = DATABASE()
          AND table_name = 'qg_license_records'
          AND column_name = 'license_key'
          AND non_unique = 0
        GROUP BY index_name
        HAVING COUNT(*) = 1
    ) AS unique_license_key_indexes
);

SET @license_key_migration = IF(
    @license_key_unique_indexes IS NULL,
    'SELECT 1',
    CONCAT('ALTER TABLE `qg_license_records` ', @license_key_unique_indexes)
);

PREPARE remove_license_key_uniqueness FROM @license_key_migration;
EXECUTE remove_license_key_uniqueness;
DEALLOCATE PREPARE remove_license_key_uniqueness;