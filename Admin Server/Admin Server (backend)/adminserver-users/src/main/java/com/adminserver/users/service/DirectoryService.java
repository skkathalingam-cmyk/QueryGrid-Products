package com.adminserver.users.service;

import com.adminserver.users.domain.User;
import com.adminserver.users.domain.UserGroups;
import com.adminserver.users.domain.LicenseRecords;
import com.adminserver.users.domain.enums.GroupRoles;
import com.adminserver.users.domain.enums.LicenseTypes;
import com.adminserver.users.domain.enums.Role;
import com.adminserver.users.repository.UserGroupRepository;
import com.adminserver.users.repository.LicenseRepository;
import com.adminserver.users.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Arrays;

@Service
public class DirectoryService {
    private final UserRepository users;
    private final UserGroupRepository groups;
    private final LicenseRepository licenses;

    public DirectoryService(UserRepository users, UserGroupRepository groups, LicenseRepository licenses) {
        this.users = users;
        this.groups = groups;
        this.licenses = licenses;
    }

    public record UserEntry(String objectId, String username, String loginName, String email,
                            String role, boolean active, List<String> groups, LicenseSummary license) {
    }

    public record MemberEntry(String objectId, String username, String loginName,
                              String role, boolean active) {
    }

    public record GroupEntry(String objectId, String name, String role, boolean locked,
                             String owner, List<MemberEntry> members, List<LicenseSummary> licenses) {
    }

    public record LicenseSummary(String objectId, String name, boolean expired) {
    }

        public record LicenseEntry(String objectId, String name, String authorizationUrl,
                                                           String externalLicenseId, Integer maxCounters,
                               boolean keyStored, boolean expired, String createdAt,
                               Integer duration, String expiration, String type,
                               List<String> allocatedUsers, List<String> allocatedGroups) {
    }

        public record TypeOptions(List<String> userRoles, List<String> groupRoles, List<String> licenseTypes) {
        }

        public record Directory(List<UserEntry> users, List<GroupEntry> groups, List<LicenseEntry> licenses,
                                                        TypeOptions types) {
    }

    @Transactional(readOnly = true)
    public Directory getDirectory() {
        List<UserEntry> userEntries = users.findAllByOrderByUsernameAsc().stream()
                .map(user -> new UserEntry(user.getObjectId(), user.getActualUsername(), user.getLogin_name(),
                        user.getEmail(), roleName(user), user.isEnabled(),
                        user.getUserGroupsSet() == null ? List.of() : user.getUserGroupsSet().stream()
                                .map(UserGroups::getGroupName).sorted().toList(), toLicenseSummary(user.getLicense())))
                .toList();

        List<GroupEntry> groupEntries = groups.findAllByOrderByGroupNameAsc().stream()
                .map(group -> new GroupEntry(group.getObjectId(), group.getGroupName(),
                        group.getGroupRoles() == null ? "" : group.getGroupRoles().name(), group.isLocked(),
                        group.getCreatedBy() == null ? "" : group.getCreatedBy().getActualUsername(),
                        group.getUserSet() == null ? List.of() : group.getUserSet().stream()
                                .map(this::toMember).toList(), group.getLicenseSet() == null ? List.of() : group.getLicenseSet().stream()
                                        .map(this::toLicenseSummary).toList()))
                .toList();

        List<LicenseEntry> licenseEntries = licenses.findAllByOrderByLicenseNameAsc().stream()
                .map(this::toLicenseEntry)
                .toList();

        TypeOptions typeOptions = new TypeOptions(
                Arrays.stream(Role.values()).map(Enum::name).toList(),
                Arrays.stream(GroupRoles.values()).map(Enum::name).toList(),
                Arrays.stream(LicenseTypes.values()).map(Enum::name).toList());
        return new Directory(userEntries, groupEntries, licenseEntries, typeOptions);
    }

    private LicenseEntry toLicenseEntry(LicenseRecords license) {
        return new LicenseEntry(license.getObjectId(), license.getLicenseName(), license.getLicenseAuthURL(),
                license.getExternalLicenseId(), license.getMaxCounters(),
                license.getLicenseKey() != null && !license.getLicenseKey().isBlank(), license.isExpired(),
                license.getCreatedAt(), license.getLicenseDuration(), license.getLicenseExpiration(),
                license.getLicenseType() == null ? "" : license.getLicenseType().name(),
                license.getAllocatedUsers() == null ? List.of() : license.getAllocatedUsers().stream()
                        .map(User::getActualUsername).sorted(String.CASE_INSENSITIVE_ORDER).toList(),
                license.getAllocatedGroups() == null ? List.of() : license.getAllocatedGroups().stream()
                        .map(UserGroups::getGroupName).sorted(String.CASE_INSENSITIVE_ORDER).toList());
    }

    private LicenseSummary toLicenseSummary(LicenseRecords license) {
        return license == null ? null : new LicenseSummary(license.getObjectId(), license.getLicenseName(), license.isExpired());
    }

    private MemberEntry toMember(User user) {
        return new MemberEntry(user.getObjectId(), user.getActualUsername(), user.getLogin_name(),
                roleName(user), user.isEnabled());
    }

    private static String roleName(User user) {
        return user.getRole() == null ? "" : user.getRole().name();
    }
}