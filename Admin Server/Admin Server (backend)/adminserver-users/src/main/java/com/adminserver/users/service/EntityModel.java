package com.adminserver.users.service;

import com.adminserver.users.domain.LicenseRecords;
import com.adminserver.users.domain.User;
import com.adminserver.users.domain.UserGroups;

import java.util.Map;
import java.util.Set;

public enum EntityModel {
        USERS("qg_users", User.class, Set.of("email", "username", "login_name", "password", "isActive", "role", "licenseId"),
            Map.of("object_id", "objectId", "is_active", "isActive", "license_id", "licenseId")),
        GROUPS("qg_user_groups", UserGroups.class, Set.of("groupName", "createdBy", "isLocked", "groupRoles", "userSet", "licenseSet"),
            Map.of("object_id", "objectId", "qg_group_name", "groupName", "qg_group_owner", "createdBy",
                "is_locked", "locked", "isLocked", "locked", "qg_group_role", "groupRoles",
                "license_set", "licenseSet")),
    LICENSES("qg_license_records", LicenseRecords.class,
                Set.of("licenseName", "licenseAuthURL", "licenseKey", "externalLicenseId", "maxCounters", "isExpired", "createdAt",
                    "licenseDuration", "licenseExpiration", "licenseType"),
                Map.ofEntries(Map.entry("object_id", "objectId"), Map.entry("license_name", "licenseName"),
                    Map.entry("license_auth_URL", "licenseAuthURL"), Map.entry("license_key", "licenseKey"),
                    Map.entry("external_license_id", "externalLicenseId"), Map.entry("max_counters", "maxCounters"),
                    Map.entry("is_expired", "expired"), Map.entry("isExpired", "expired"),
                    Map.entry("created_at", "createdAt"), Map.entry("license_duration", "licenseDuration"),
                    Map.entry("license_expiration", "licenseExpiration")));

    private final String table;
    private final Class<?> type;
    private final Set<String> fields;
    private final Map<String, String> aliases;

    EntityModel(String table, Class<?> type, Set<String> fields, Map<String, String> aliases) {
        this.table = table;
        this.type = type;
        this.fields = fields;
        this.aliases = aliases;
    }

    public Class<?> type() { return type; }
    public String table() { return table; }

    public String field(String name) {
        String field = aliases.getOrDefault(name, name);
        if (field.equals("license_type")) { field = "licenseType"; }
        if (!fields.contains(field) && !field.equals("objectId")
                && !(this == GROUPS && field.equals("locked"))
                && !(this == LICENSES && field.equals("expired"))) {
            throw new IllegalArgumentException("Unsupported field for " + table + ": " + name);
        }
        return field;
    }

    public static EntityModel from(String table) {
        for (EntityModel model : values()) {
            if (model.table.equals(table)) { return model; }
        }
        throw new IllegalArgumentException("Supported entities: qg_users, qg_user_groups, qg_license_records");
    }
}