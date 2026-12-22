ALTER TABLE qg_users ADD COLUMN license_id VARCHAR(255) NULL;

ALTER TABLE qg_users
    ADD CONSTRAINT fk_qg_users_license
    FOREIGN KEY (license_id) REFERENCES qg_license_records (object_id);

CREATE TABLE group_license (
    group_id VARCHAR(30) NOT NULL,
    license_id VARCHAR(255) NOT NULL,
    CONSTRAINT pk_group_license PRIMARY KEY (group_id, license_id),
    CONSTRAINT fk_group_license_group FOREIGN KEY (group_id) REFERENCES qg_user_groups (object_id),
    CONSTRAINT fk_group_license_license FOREIGN KEY (license_id) REFERENCES qg_license_records (object_id)
);