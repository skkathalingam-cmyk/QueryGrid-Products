package com.adminserver.users.domain;

import com.adminserver.users.domain.enums.Role;
import jakarta.persistence.*;
import lombok.*;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;
import java.util.Set;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "qg_users")
public class User implements UserDetails {
    @Id
    @Column(length = 30, nullable = false, unique = true)
    private String objectId;
    @Column(length = 30, nullable = false)
    private String email;
    @Column(length = 30, nullable = false)
    private String username;
    @Column(length = 30, nullable = false)
    private String login_name;
    private String password;
    private Boolean isActive;
    @Enumerated(EnumType.STRING)
    private Role role;

    @ManyToMany(mappedBy = "userSet", fetch = FetchType.LAZY)
    private Set<UserGroups> userGroupsSet;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "license_id")
    private LicenseRecords license;

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return role == null ? List.of() : role.getAuthorities();
    }

    @Override
    public boolean isAccountNonExpired() { return true; }
    @Override
    public boolean isAccountNonLocked() { return true; }
    @Override
    public boolean isCredentialsNonExpired() { return true; }
    @Override
    public boolean isEnabled() { return Boolean.TRUE.equals(isActive); }
    @Override
    public String getPassword() { return password; }
    @Override
    public String getUsername() { return objectId; }
    public String getActualUsername() { return username; }
}