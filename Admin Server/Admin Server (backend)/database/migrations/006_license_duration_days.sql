ALTER TABLE qg_license_records
    ALTER COLUMN license_duration TYPE INTEGER
    USING CAST(regexp_replace(license_duration, '[^0-9]', '', 'g') AS INTEGER);