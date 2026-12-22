package com.adminserver.users.domain;

import com.adminserver.users.domain.enums.LicenseTypes;
import jakarta.persistence.*;
import lombok.*;

import java.util.Set;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "qg_license_records")
public class LicenseRecords {
    @Id
    private String objectId;
    @Column(name = "license_name", nullable = false)
    private String licenseName;
    @Column(name = "license_auth_URL", columnDefinition = "TEXT")
    private String licenseAuthURL;
    @Column(name = "license_key", length = 64)
    private String licenseKey;
    @Column(name = "external_license_id", length = 128)
    private String externalLicenseId;
    @Column(name = "max_counters")
    private Integer maxCounters;
    @Column(nullable = false)
    private boolean isExpired;
    @Column(name = "created_at", nullable = false)
    private String createdAt;
    @Column(name = "license_duration", nullable = false)
    private Integer licenseDuration;
    @Column(name = "license_expiration", nullable = false)
    private String licenseExpiration;
    @Enumerated(EnumType.STRING)
    @Column(name = "license_type")
    private LicenseTypes licenseType;

    @OneToMany(mappedBy = "license", fetch = FetchType.LAZY)
    private Set<User> allocatedUsers;

    @ManyToMany(mappedBy = "licenseSet", fetch = FetchType.LAZY)
    private Set<UserGroups> allocatedGroups;
}