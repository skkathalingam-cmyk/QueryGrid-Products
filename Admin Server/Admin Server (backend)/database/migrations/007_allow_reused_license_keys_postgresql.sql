DO $$
DECLARE
    unique_constraint_name TEXT;
BEGIN
    FOR unique_constraint_name IN
        SELECT constraint_item.conname
        FROM pg_constraint constraint_item
        JOIN pg_class table_item ON table_item.oid = constraint_item.conrelid
        JOIN pg_namespace schema_item ON schema_item.oid = table_item.relnamespace
        WHERE schema_item.nspname = current_schema()
          AND table_item.relname = 'qg_license_records'
          AND constraint_item.contype = 'u'
          AND pg_get_constraintdef(constraint_item.oid) = 'UNIQUE (license_key)'
    LOOP
        EXECUTE format('ALTER TABLE qg_license_records DROP CONSTRAINT %I', unique_constraint_name);
    END LOOP;
END $$;