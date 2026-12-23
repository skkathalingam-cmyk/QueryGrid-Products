package com.adminserver.users.service;

import com.adminserver.users.domain.User;
import com.adminserver.users.configuration.RepositoryContext;
import com.adminserver.users.domain.enums.Role;
import com.adminserver.users.domain.enums.GroupRoles;
import com.adminserver.users.domain.LicenseRecords;
import com.adminserver.users.domain.UserGroups;
import com.adminserver.users.repository.UserRepository;
import com.adminserver.users.repository.UserGroupRepository;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class AuthService {
    private static final DateTimeFormatter LICENSE_EXPIRATION_FORMAT = DateTimeFormatter.ofPattern("dd-MM-yyyy");
    private final UserRepository users;
    private final UserGroupRepository groups;
    private final RepositoryContext repositoryContext;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public AuthService(UserRepository users, UserGroupRepository groups, RepositoryContext repositoryContext) {
        this.users = users;
        this.groups = groups;
        this.repositoryContext = repositoryContext;
    }

    @Transactional(readOnly = true)
    public boolean connectRepository(String repository, String login, String password) {
        return authenticateConsoleUser(repository, login, password) != null;
    }

    @Transactional(readOnly = true)
    public Authentication authenticateConsoleUser(String repository, String login, String password) {
        if (!repositoryContext.matches(repository)
                || login == null || login.isBlank() || password == null || password.isBlank()) {
            return null;
        }
        User user = authenticatedUser(repository, login, password);
        if (user == null) { return null; }
        boolean administrator = user.getRole() == Role.ADMINISTRATOR;
        boolean executor = groups.countMemberships(user.getObjectId(), GroupRoles.EXECUTOR) > 0;
        if (!administrator && !executor) { return null; }
        List<GrantedAuthority> authorities = new ArrayList<>(user.getAuthorities());
        if (executor) { authorities.add(new SimpleGrantedAuthority("GROUP_EXECUTOR")); }
        UsernamePasswordAuthenticationToken authentication = UsernamePasswordAuthenticationToken.authenticated(
                user.getLogin_name(), null, authorities);
        authentication.setDetails(repository);
        return authentication;
    }

    @Transactional(readOnly = true)
    public String validateUser(String repository, String login, String password) {
        User user = authenticatedUser(repository, login, password);
        if (user == null) {
            return validationFailure("Invalid username or password.");
        }

        Map<String, LicenseRecords> licenses = new LinkedHashMap<>();
        addLicense(licenses, user.getLicense());
        if (user.getUserGroupsSet() != null) {
            for (UserGroups group : user.getUserGroupsSet()) {
                if (group.getLicenseSet() != null) {
                    for (LicenseRecords license : group.getLicenseSet()) {
                        addLicense(licenses, license);
                    }
                }
            }
        }
        if (licenses.isEmpty()) {
            return validationFailure("User is not allocated to any License");
        }

        boolean hasUnexpiredLicense = false;
        for (LicenseRecords license : licenses.values()) {
            if (isLicenseExpired(license)) { continue; }
            hasUnexpiredLicense = true;
            if (!hasReachedMaxCounters(license)) { return "Valid user"; }
        }
        if (hasUnexpiredLicense) {
            return validationFailure("License Max Counters Limit is Reached. Contact Administrator for further assistance");
        }
        return validationFailure("User license expired. Contact Administrator for further assistance");
    }

    private static void addLicense(Map<String, LicenseRecords> licenses, LicenseRecords license) {
        if (license != null) { licenses.putIfAbsent(license.getObjectId(), license); }
    }

    static boolean isLicenseExpired(LicenseRecords license) {
        if (license.isExpired()) { return true; }
        String expiration = license.getLicenseExpiration();
        if (expiration == null || expiration.isBlank()) { return true; }
        try {
            // licenseExpiration is exclusive: the license is no longer valid on that date.
            return !LocalDate.now().isBefore(LocalDate.parse(expiration, LICENSE_EXPIRATION_FORMAT));
        } catch (DateTimeParseException exception) {
            return true;
        }
    }

    private static boolean hasReachedMaxCounters(LicenseRecords license) {
        Integer maxCounters = license.getMaxCounters();
        if (maxCounters == null) { return false; }

        Set<String> allocatedUserIds = new HashSet<>();
        if (license.getAllocatedUsers() != null) {
            license.getAllocatedUsers().stream().map(User::getObjectId).forEach(allocatedUserIds::add);
        }
        if (license.getAllocatedGroups() != null) {
            for (UserGroups group : license.getAllocatedGroups()) {
                if (group.getUserSet() != null) {
                    group.getUserSet().stream().map(User::getObjectId).forEach(allocatedUserIds::add);
                }
            }
        }
        return allocatedUserIds.size() >= maxCounters;
    }

    private static String validationFailure(String reason) {
        return "User Validation failed." + System.lineSeparator() + reason;
    }

    public String encodePassword(String password) {
        if (password == null || password.isBlank() || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("Password must contain 1 to 72 UTF-8 bytes");
        }
        return encoder.encode(password);
    }

    private User authenticatedUser(String repository, String login, String password) {
        if (!repositoryContext.matches(repository) || password == null || password.isBlank()
            || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            return null;
        }
        List<User> matches = users.findForLogin(login);
        if (matches.size() != 1) {
            return null;
        }
        User user = matches.getFirst();
        if (!user.isEnabled() || user.getPassword() == null) {
            return null;
        }
        return encoder.matches(password, user.getPassword()) ? user : null;
    }
}