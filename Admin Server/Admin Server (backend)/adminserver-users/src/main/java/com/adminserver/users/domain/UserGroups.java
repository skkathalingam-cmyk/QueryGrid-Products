package com.adminserver.users.domain;

import com.adminserver.users.domain.enums.GroupRoles;
import jakarta.persistence.*;
import lombok.*;

import java.util.List;

@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
@Entity
@Table(name = "qg_user_groups")
public class UserGroups {
    @Id
    @Column(length = 30, nullable = false, unique = true)
    private String objectId;
    @Column(name = "qg_group_name", nullable = false, unique = true)
    private String groupName;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "qg_group_owner")
    private User createdBy;
    @Column(nullable = false)
    private boolean isLocked;
    @Enumerated(EnumType.STRING)
    @Column(name = "qg_group_role")
    private GroupRoles groupRoles;
    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "user_group",
            joinColumns = @JoinColumn(name = "group_id"),
            inverseJoinColumns = @JoinColumn(name = "user_id"))
        @OrderColumn(name = "membership_order")
        private List<User> userSet;

        @ManyToMany(fetch = FetchType.LAZY)
        @JoinTable(name = "group_license",
            joinColumns = @JoinColumn(name = "group_id"),
            inverseJoinColumns = @JoinColumn(name = "license_id"))
        @OrderColumn(name = "allocation_order")
        private List<LicenseRecords> licenseSet;
}