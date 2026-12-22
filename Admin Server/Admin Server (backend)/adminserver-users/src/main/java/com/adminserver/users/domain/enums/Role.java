package com.adminserver.users.domain.enums;

import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

@Getter
@RequiredArgsConstructor
public enum Role {
    ADMINISTRATOR(Set.of(Permissions.ADMIN_READ, Permissions.ADMIN_CREATE,
            Permissions.ADMIN_UPDATE, Permissions.ADMIN_DELETE)),
    USER(Set.of(Permissions.USER_READ));

    private final Set<Permissions> permissions;

    public List<SimpleGrantedAuthority> getAuthorities() {
        List<SimpleGrantedAuthority> authorities = new ArrayList<>();
        permissions.forEach(permission -> authorities.add(new SimpleGrantedAuthority(permission.getPermission())));
        authorities.add(new SimpleGrantedAuthority("ROLE_" + name()));
        return authorities;
    }
}