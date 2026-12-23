package com.adminserver.users.service;

import com.adminserver.users.console.FetchQuery;
import com.adminserver.users.configuration.RepositoryContext;
import com.adminserver.users.domain.LicenseRecords;
import com.adminserver.users.domain.User;
import com.adminserver.users.domain.UserGroups;
import com.adminserver.users.domain.enums.Role;
import com.adminserver.users.exception.MaximumLicenseAllocationReachedException;
import com.adminserver.users.repository.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import org.springframework.beans.BeanWrapper;
import org.springframework.beans.BeanWrapperImpl;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional
public class CrudService {
    private static final DateTimeFormatter LICENSE_EXPIRATION_FORMAT = DateTimeFormatter.ofPattern("dd-MM-uuuu");
    private final EntityManager entityManager;
    private final UserRepository users;
    private final AuthService auth;
    private final RepositoryContext repositoryContext;

    public CrudService(EntityManager entityManager, UserRepository users, AuthService auth,
                       RepositoryContext repositoryContext) {
        this.entityManager = entityManager;
        this.users = users;
        this.auth = auth;
        this.repositoryContext = repositoryContext;
    }

    public String newObjectId() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 24);
    }

    static final String ADMINISTRATOR_ONLY = "Only administrators can grant the ADMINISTRATOR role or change administrator accounts";

    private static boolean callerIsAdministrator() {
        Authentication caller = SecurityContextHolder.getContext().getAuthentication();
        return caller != null && caller.isAuthenticated() && caller.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMINISTRATOR".equals(authority.getAuthority()));
    }

    // EXECUTOR group members may manage ordinary users but must not be able to escalate to, or take over, an administrator.
    private static void guardAdministratorAccounts(EntityModel model, Object entity, Map<String, String> attributes) {
        if (model != EntityModel.USERS || callerIsAdministrator()) { return; }
        if (entity instanceof User user && user.getRole() == Role.ADMINISTRATOR) {
            throw new AccessDeniedException(ADMINISTRATOR_ONLY);
        }
        if (attributes != null) {
            for (Map.Entry<String, String> attribute : attributes.entrySet()) {
                if (model.field(attribute.getKey()).equals("role") && attribute.getValue() != null
                        && Role.ADMINISTRATOR.name().equalsIgnoreCase(attribute.getValue().trim())) {
                    throw new AccessDeniedException(ADMINISTRATOR_ONLY);
                }
            }
        }
    }

    private User currentUser() {
        Authentication caller = SecurityContextHolder.getContext().getAuthentication();
        if (caller == null || !caller.isAuthenticated() || caller.getName() == null) { return null; }
        List<User> matches = users.findForLogin(caller.getName());
        return matches.size() == 1 ? matches.getFirst() : null;
    }

    public String create(EntityModel model, String repository, Map<String, String> attributes) {
        checkScope(repository);
        guardAdministratorAccounts(model, null, attributes);
        Object entity = switch (model) {
            case USERS -> User.builder().isActive(true).role(Role.USER).build();
            case GROUPS -> new UserGroups();
            case LICENSES -> LicenseRecords.builder()
                    .createdAt(Instant.now().toString()).build();
        };
        String objectId = attributes.get("objectId");
        if (objectId == null || objectId.isBlank()) { throw new IllegalArgumentException("Run create before save"); }
        new BeanWrapperImpl(entity).setPropertyValue("objectId", objectId);
        applyAttributes(model, entity, repository, attributes);
        if (entity instanceof UserGroups group && group.getCreatedBy() == null) {
            group.setCreatedBy(currentUser());
        }
        if (entity instanceof LicenseRecords license) {
            synchronizeLicenseDates(license, null, null, attributes, true);
        }
        validateRequired(model, entity);
        entityManager.persist(entity);
        entityManager.flush();
        if (entity instanceof User user && user.getLicense() != null) {
            enforceLicenseAllocationLimits(List.of(user.getLicense()));
        }
        if (entity instanceof UserGroups group && group.getLicenseSet() != null && !group.getLicenseSet().isEmpty()) {
            applyGroupLicenseToMembers(group, List.of(), true);
            entityManager.flush();
            enforceLicenseAllocationLimits(group.getLicenseSet());
        }
        return "Created " + model.table() + " " + objectId;
    }

    public String update(EntityModel model, String repository, String objectId, Map<String, String> attributes) {
        if (attributes.isEmpty()) { throw new IllegalArgumentException("No attributes staged; use set before update"); }
        Object entity = findScoped(model, repository, objectId);
        guardAdministratorAccounts(model, entity, attributes);
        String previousUserLicenseId = entity instanceof User user && user.getLicense() != null
            ? user.getLicense().getObjectId() : null;
        Integer previousLicenseDuration = entity instanceof LicenseRecords license ? license.getLicenseDuration() : null;
        String previousLicenseExpiration = entity instanceof LicenseRecords license ? license.getLicenseExpiration() : null;
        List<String> previousMemberIds = entity instanceof UserGroups group && group.getUserSet() != null
                ? group.getUserSet().stream().map(User::getObjectId).toList() : List.of();
        List<String> previousLicenseIds = entity instanceof UserGroups group && group.getLicenseSet() != null
                ? group.getLicenseSet().stream().map(LicenseRecords::getObjectId).toList() : List.of();
        applyAttributes(model, entity, repository, attributes);
        if (entity instanceof LicenseRecords license) {
            synchronizeLicenseDates(license, previousLicenseDuration, previousLicenseExpiration, attributes, false);
        }
        validateRequired(model, entity);
        if (entity instanceof UserGroups group) {
            List<String> currentLicenseIds = group.getLicenseSet() == null ? List.of()
                    : group.getLicenseSet().stream().map(LicenseRecords::getObjectId).toList();
            boolean licenseAllocationChanged = attributes.containsKey("licenseSet")
                    && !previousLicenseIds.equals(currentLicenseIds);
            boolean membershipChanged = attributes.containsKey("userSet");
            if (licenseAllocationChanged || membershipChanged) {
                clearOrphanedGroupLicenseAssignments(group, previousMemberIds, previousLicenseIds);
            }
            if (licenseAllocationChanged && !currentLicenseIds.isEmpty()) {
                applyGroupLicenseToMembers(group, previousMemberIds, true);
            } else if (membershipChanged) {
                applyGroupLicenseToMembers(group, previousMemberIds, false);
            }
            if (licenseAllocationChanged || membershipChanged) {
                enforceLicenseAllocationLimits(group.getLicenseSet());
            }
        } else if (entity instanceof User user && attributes.containsKey("licenseId")) {
            String currentUserLicenseId = user.getLicense() == null ? null : user.getLicense().getObjectId();
            if (!Objects.equals(previousUserLicenseId, currentUserLicenseId) && user.getLicense() != null) {
                enforceLicenseAllocationLimits(List.of(user.getLicense()));
            }
        }
        entityManager.flush();
        return "Updated " + model.table() + " " + objectId;
    }

    private static void applyGroupLicenseToMembers(UserGroups group, List<String> previousMemberIds,
                                                   boolean replaceExistingLicenses) {
        if (group.getUserSet() == null || group.getLicenseSet() == null || group.getLicenseSet().isEmpty()) return;
        LicenseRecords primaryLicense = group.getLicenseSet().get(0);
        for (User member : group.getUserSet()) {
            boolean newlyAdded = !previousMemberIds.contains(member.getObjectId());
            if (replaceExistingLicenses || newlyAdded && member.getLicense() == null) {
                member.setLicense(primaryLicense);
            }
        }
    }

        private void clearOrphanedGroupLicenseAssignments(UserGroups group, List<String> previousMemberIds,
                                   List<String> previousLicenseIds) {
        if (previousMemberIds.isEmpty() || previousLicenseIds.isEmpty()) { return; }
        String previousPrimaryLicenseId = previousLicenseIds.getFirst();
        String currentPrimaryLicenseId = group.getLicenseSet() == null || group.getLicenseSet().isEmpty()
            ? null : group.getLicenseSet().getFirst().getObjectId();
        Set<String> currentMemberIds = group.getUserSet() == null ? Set.of()
            : group.getUserSet().stream().map(User::getObjectId).collect(java.util.stream.Collectors.toSet());
        boolean primaryLicenseChanged = !Objects.equals(previousPrimaryLicenseId, currentPrimaryLicenseId);

        for (String userId : previousMemberIds) {
            if (!primaryLicenseChanged && currentMemberIds.contains(userId)) { continue; }
            User member = users.findById(userId).orElse(null);
            if (member == null || member.getLicense() == null
                || !previousPrimaryLicenseId.equals(member.getLicense().getObjectId())) { continue; }
            Long otherGroupAllocations = entityManager.createQuery(
                "select count(distinct allocatedGroup.objectId) from UserGroups allocatedGroup "
                    + "join allocatedGroup.licenseSet allocatedLicense "
                    + "join allocatedGroup.userSet allocatedMember "
                    + "where allocatedGroup.objectId <> :groupId "
                    + "and allocatedLicense.objectId = :licenseId "
                    + "and allocatedMember.objectId = :userId", Long.class)
                .setParameter("groupId", group.getObjectId())
                .setParameter("licenseId", previousPrimaryLicenseId)
                .setParameter("userId", userId).getSingleResult();
            if (otherGroupAllocations == 0) { member.setLicense(null); }
        }
        }

        private void enforceLicenseAllocationLimits(List<LicenseRecords> licenses) {
        List<String> licenseIds = licenses.stream().map(LicenseRecords::getObjectId)
            .distinct().sorted().toList();
        for (String licenseId : licenseIds) {
            LicenseRecords license = entityManager.find(LicenseRecords.class, licenseId, LockModeType.PESSIMISTIC_WRITE);
            if (license == null || license.getMaxCounters() == null) { continue; }

            Set<String> allocatedUserIds = new HashSet<>(entityManager.createQuery(
                "select distinct allocatedUser.objectId from User allocatedUser "
                    + "where allocatedUser.license.objectId = :licenseId", String.class)
                .setParameter("licenseId", licenseId).getResultList());
            allocatedUserIds.addAll(entityManager.createQuery(
                "select distinct groupMember.objectId from UserGroups allocatedGroup "
                    + "join allocatedGroup.licenseSet allocatedLicense "
                    + "join allocatedGroup.userSet groupMember "
                    + "where allocatedLicense.objectId = :licenseId", String.class)
                .setParameter("licenseId", licenseId).getResultList());

            if (allocatedUserIds.size() > license.getMaxCounters()) {
                throw new MaximumLicenseAllocationReachedException(allocatedUserIds.size(), license.getMaxCounters());
            }
        }
        }

    public String delete(EntityModel model, String repository, String objectId) {
        Object entity = findScoped(model, repository, objectId);
        guardAdministratorAccounts(model, entity, null);
        if (entity instanceof User user) {
            Long ownedGroups = entityManager.createQuery(
                    "select count(groupInfo) from UserGroups groupInfo where groupInfo.createdBy = :user", Long.class)
                    .setParameter("user", user).getSingleResult();
            if (ownedGroups > 0) {
                throw new IllegalArgumentException("Reassign or delete the user's owned groups before deleting the user");
            }
            for (UserGroups group : new ArrayList<>(user.getUserGroupsSet())) {
                group.getUserSet().removeIf(member -> member.getObjectId().equals(objectId));
            }
        } else if (entity instanceof UserGroups group) {
            List<String> previousMemberIds = group.getUserSet() == null ? List.of()
                : group.getUserSet().stream().map(User::getObjectId).toList();
            List<String> previousLicenseIds = group.getLicenseSet() == null ? List.of()
                : group.getLicenseSet().stream().map(LicenseRecords::getObjectId).toList();
            if (group.getUserSet() != null) { group.getUserSet().clear(); }
            if (group.getLicenseSet() != null) { group.getLicenseSet().clear(); }
            clearOrphanedGroupLicenseAssignments(group, previousMemberIds, previousLicenseIds);
        } else if (entity instanceof LicenseRecords license) {
            if (license.getAllocatedUsers() != null) {
                for (User user : license.getAllocatedUsers()) { user.setLicense(null); }
            }
            if (license.getAllocatedGroups() != null) {
                for (UserGroups group : new ArrayList<>(license.getAllocatedGroups())) {
                    if (group.getLicenseSet() != null) { group.getLicenseSet().remove(license); }
                }
            }
        }
        entityManager.remove(entity);
        entityManager.flush();
        return "Deleted " + model.table() + " " + objectId;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> show(EntityModel model, String repository, String objectId) {
        Object entity = findScoped(model, repository, objectId);
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("objectId", objectId);
        if (entity instanceof User user) {
            values.put("email", user.getEmail());
            values.put("username", user.getActualUsername());
            values.put("login_name", user.getLogin_name());
            values.put("isActive", user.getIsActive());
            values.put("role", user.getRole());
                values.put("userGroupsSet", user.getUserGroupsSet() == null ? List.of()
                    : user.getUserGroupsSet().stream().map(UserGroups::getObjectId).sorted().toList());
                values.put("licenseId", user.getLicense() == null ? null : user.getLicense().getObjectId());
        } else if (entity instanceof UserGroups group) {
            values.put("groupName", group.getGroupName());
                values.put("createdBy", group.getCreatedBy() == null ? null : group.getCreatedBy().getObjectId());
            values.put("isLocked", group.isLocked());
            values.put("groupRoles", group.getGroupRoles());
                values.put("userSet", group.getUserSet() == null ? List.of()
                    : group.getUserSet().stream().map(User::getObjectId).toList());
                values.put("licenseSet", group.getLicenseSet() == null ? List.of()
                        : group.getLicenseSet().stream().map(LicenseRecords::getObjectId).toList());
        } else if (entity instanceof LicenseRecords license) {
            values.put("licenseName", license.getLicenseName());
            values.put("licenseAuthURL", license.getLicenseAuthURL());
            values.put("licenseKey", license.getLicenseKey() == null ? null : "[redacted]");
            values.put("externalLicenseId", license.getExternalLicenseId());
            values.put("maxCounters", license.getMaxCounters());
            values.put("isExpired", license.isExpired());
            values.put("createdAt", license.getCreatedAt());
            values.put("licenseDuration", license.getLicenseDuration());
            values.put("licenseExpiration", license.getLicenseExpiration());
            values.put("licenseType", license.getLicenseType());
                values.put("allocatedUserIds", license.getAllocatedUsers() == null ? List.of()
                    : license.getAllocatedUsers().stream().map(User::getObjectId).sorted().toList());
                values.put("allocatedGroupIds", license.getAllocatedGroups() == null ? List.of()
                    : license.getAllocatedGroups().stream().map(UserGroups::getObjectId).sorted().toList());
        }
        return values;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> showForConsole(EntityModel model, String repository, String objectId) {
        Object entity = findScoped(model, repository, objectId);
        Map<String, Object> values = show(model, repository, objectId);
        if (entity instanceof User user) {
            values.put("userGroupsSet", user.getUserGroupsSet() == null ? List.of()
                : user.getUserGroupsSet().stream().map(UserGroups::getGroupName)
                    .sorted(String.CASE_INSENSITIVE_ORDER).toList());
            values.put("licenseId", user.getLicense() == null ? null : user.getLicense().getLicenseName());
        } else if (entity instanceof UserGroups group) {
            values.put("createdBy", group.getCreatedBy() == null ? null : group.getCreatedBy().getActualUsername());
            values.put("userSet", group.getUserSet() == null ? List.of()
                    : group.getUserSet().stream().map(User::getActualUsername).toList());
            values.put("licenseSet", group.getLicenseSet() == null ? List.of()
                    : group.getLicenseSet().stream().map(LicenseRecords::getLicenseName).toList());
        } else if (entity instanceof LicenseRecords license) {
            values.put("allocatedUserIds", license.getAllocatedUsers() == null ? List.of()
                : license.getAllocatedUsers().stream().map(User::getActualUsername)
                    .sorted(String.CASE_INSENSITIVE_ORDER).toList());
            values.put("allocatedGroupIds", license.getAllocatedGroups() == null ? List.of()
                : license.getAllocatedGroups().stream().map(UserGroups::getGroupName)
                    .sorted(String.CASE_INSENSITIVE_ORDER).toList());
        }
        return values;
    }

    @Transactional(readOnly = true)
    public List<String> fetch(String repository, FetchQuery filter) {
        checkScope(repository);
        CriteriaBuilder builder = entityManager.getCriteriaBuilder();
        CriteriaQuery<String> query = builder.createQuery(String.class);
        Root<?> root = query.from(filter.model().type());
        List<Predicate> conditions = new ArrayList<>();
        for (FetchQuery.Condition condition : filter.conditions()) {
            String field = persistentField(filter.model(), condition.field());
            jakarta.persistence.criteria.Path<?> path = root.get(field);
            Object value;
            if (field.equals("createdBy")) {
                value = scopedUser(repository, condition.value());
            } else {
                value = convert(condition.value(), path.getJavaType());
            }
            conditions.add(condition.operator().equals("=")
                    ? builder.equal(path, value) : builder.notEqual(path, value));
        }
        query.select(root.get("objectId")).where(conditions.toArray(Predicate[]::new))
                .orderBy(builder.asc(root.get("objectId")));
        return entityManager.createQuery(query).setMaxResults(filter.limit()).getResultList();
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> list(EntityModel model, String repository) {
        checkScope(repository);
        CriteriaBuilder builder = entityManager.getCriteriaBuilder();
        CriteriaQuery<String> query = builder.createQuery(String.class);
        Root<?> root = query.from(model.type());
        query.select(root.get("objectId")).orderBy(builder.asc(root.get("objectId")));
        return entityManager.createQuery(query).getResultList().stream()
                .map(objectId -> show(model, repository, objectId)).toList();
    }

    private void applyAttributes(EntityModel model, Object entity, String repository, Map<String, String> attributes) {
        BeanWrapper wrapper = new BeanWrapperImpl(entity);
        for (Map.Entry<String, String> attribute : attributes.entrySet()) {
            String field = model.field(attribute.getKey());
            String value = attribute.getValue();
            if (field.equals("objectId")) {
                if (!value.equals(wrapper.getPropertyValue("objectId"))) {
                    throw new IllegalArgumentException("objectId cannot be changed");
                }
                continue;
            }
            if (value == null) {
                wrapper.setPropertyValue(field, null);
            } else if ((field.equals("licenseType") || field.equals("groupRoles")) && value.isBlank()) {
                wrapper.setPropertyValue(field, null);
            } else if (field.equals("password")) {
                wrapper.setPropertyValue(field, auth.encodePassword(value));
            } else if (field.equals("createdBy")) {
                wrapper.setPropertyValue(field, scopedUser(repository, value));
            } else if (field.equals("licenseId")) {
                wrapper.setPropertyValue("license", value.isBlank() ? null : scopedLicense(repository, value));
            } else if (field.equals("userSet")) {
                List<User> members = new ArrayList<>();
                if (!value.isBlank()) {
                    for (String objectId : value.split(",")) {
                        User member = scopedUser(repository, objectId.trim());
                        if (members.contains(member)) { throw new IllegalArgumentException("A user can only be added once to a group"); }
                        members.add(member);
                    }
                }
                wrapper.setPropertyValue(field, members);
            } else if (field.equals("licenseSet")) {
                List<LicenseRecords> allocations = new ArrayList<>();
                if (!value.isBlank()) {
                    for (String objectId : value.split(",")) {
                        LicenseRecords license = scopedLicense(repository, objectId.trim());
                        if (allocations.contains(license)) { throw new IllegalArgumentException("A license can only be allocated once per group"); }
                        allocations.add(license);
                    }
                }
                wrapper.setPropertyValue(field, allocations);
            } else {
                wrapper.setPropertyValue(field, convert(value, wrapper.getPropertyType(field)));
            }
        }
        if (entity instanceof UserGroups group && group.getUserSet() == null) {
            group.setUserSet(new ArrayList<>());
        }
        if (entity instanceof UserGroups group && group.getLicenseSet() == null) {
            group.setLicenseSet(new ArrayList<>());
        }
    }

    private static String persistentField(EntityModel model, String field) {
        if (model == EntityModel.GROUPS && field.equals("locked")) { return "isLocked"; }
        if (model == EntityModel.LICENSES && field.equals("expired")) { return "isExpired"; }
        return field;
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private static Object convert(String value, Class<?> type) {
        if (type == String.class) { return value; }
        if (type == int.class || type == Integer.class) { return Integer.valueOf(value); }
        if (type == boolean.class || type == Boolean.class) {
            if (!value.equalsIgnoreCase("true") && !value.equalsIgnoreCase("false")) {
                throw new IllegalArgumentException("Boolean fields require true or false");
            }
            return Boolean.valueOf(value);
        }
        if (type != null && type.isEnum()) {
            return Enum.valueOf((Class<? extends Enum>) type, value);
        }
        throw new IllegalArgumentException("Unsupported attribute value type");
    }

    /**
     * A license-file import / certificate save sends a non-blank {@code externalLicenseId} together with
     * {@code licenseExpiration}. That expiration comes from the issuing server, so it is stored as-is even when it is
     * in the past or less than one day ahead; {@code isExpired} defaults to {@code today >= licenseExpiration}
     * (exclusive expiry) unless the request sets it explicitly. Manual edits keep the one-day-in-the-future rule.
     */
    static boolean isLicenseImport(Map<String, String> attributes) {
        String externalId = attributeValue(attributes, "externalLicenseId");
        return externalId != null && !externalId.isBlank() && hasAttribute(attributes, "licenseExpiration");
    }

    private static boolean hasAttribute(Map<String, String> attributes, String field) {
        return attributes.keySet().stream().anyMatch(name -> field.equals(EntityModel.LICENSES.field(name)));
    }

    private static String attributeValue(Map<String, String> attributes, String field) {
        for (Map.Entry<String, String> attribute : attributes.entrySet()) {
            if (field.equals(EntityModel.LICENSES.field(attribute.getKey()))) { return attribute.getValue(); }
        }
        return null;
    }

    private static void synchronizeLicenseDates(LicenseRecords license, Integer previousDuration,
                                                String previousExpiration, Map<String, String> attributes,
                                                boolean creating) {
        if (isLicenseImport(attributes)) {
            LocalDate today = LocalDate.now();
            LocalDate expiration = parseLicenseExpiration(license.getLicenseExpiration());
            license.setLicenseExpiration(expiration.format(LICENSE_EXPIRATION_FORMAT));
            license.setLicenseDuration(Math.toIntExact(Math.max(1, ChronoUnit.DAYS.between(today, expiration))));
            if (!hasAttribute(attributes, "expired")) { license.setExpired(!today.isBefore(expiration)); }
            return;
        }
        boolean durationChanged = attributes.containsKey("licenseDuration")
                && (creating || !Objects.equals(previousDuration, license.getLicenseDuration()));
        boolean expirationChanged = attributes.containsKey("licenseExpiration")
                && (creating || !Objects.equals(previousExpiration, license.getLicenseExpiration()));
        if (!durationChanged && !expirationChanged) { return; }

        LocalDate today = LocalDate.now();
        Integer duration = license.getLicenseDuration();
        if (durationChanged && (duration == null || duration < 1)) {
            throw new IllegalArgumentException("licenseDuration must be a positive whole number of days");
        }

        if (expirationChanged) {
            LocalDate expiration = parseLicenseExpiration(license.getLicenseExpiration());
            if (!durationChanged) {
                long days = ChronoUnit.DAYS.between(today, expiration);
                if (days < 1) {
                    throw new IllegalArgumentException("licenseExpiration must be at least one day in the future");
                }
                license.setLicenseDuration(Math.toIntExact(days));
                license.setLicenseExpiration(expiration.format(LICENSE_EXPIRATION_FORMAT));
                return;
            }
            if (duration != null && !today.plusDays(duration).equals(expiration)) {
                expiration = today.plusDays(duration);
            }
            license.setLicenseExpiration(expiration.format(LICENSE_EXPIRATION_FORMAT));
            return;
        }

        license.setLicenseExpiration(today.plusDays(duration).format(LICENSE_EXPIRATION_FORMAT));
    }

    private static LocalDate parseLicenseExpiration(String value) {
        if (value == null) { throw new IllegalArgumentException("licenseExpiration must use dd-MM-yyyy"); }
        try {
            return LocalDate.parse(value, LICENSE_EXPIRATION_FORMAT);
        } catch (DateTimeParseException exception) {
            throw new IllegalArgumentException("licenseExpiration must use dd-MM-yyyy");
        }
    }

    private User scopedUser(String repository, String objectId) {
        checkScope(repository);
        User user = users.findById(objectId).orElseThrow(() -> new IllegalArgumentException("User not found"));
        return user;
    }

    private LicenseRecords scopedLicense(String repository, String objectId) {
        checkScope(repository);
        LicenseRecords license = entityManager.find(LicenseRecords.class, objectId);
        if (license == null) { throw new IllegalArgumentException("License not found"); }
        return license;
    }

    private Object findScoped(EntityModel model, String repository, String objectId) {
        checkScope(repository);
        Object entity = entityManager.find(model.type(), objectId);
        if (entity == null) { throw new IllegalArgumentException("Object not found in connected repository"); }
        return entity;
    }

    private void checkScope(String repository) {
        repositoryContext.require(repository);
    }

    private void validateRequired(EntityModel model, Object entity) {
        if (entity instanceof User user) {
            required(user.getEmail(), "email");
            required(user.getActualUsername(), "username");
            required(user.getLogin_name(), "login_name");
            required(user.getPassword(), "password");
            if (user.getRole() == null) { throw new IllegalArgumentException("role is required"); }
            for (User match : users.findForLogin(user.getLogin_name())) {
                if (!match.getObjectId().equals(user.getObjectId())) {
                    throw new IllegalArgumentException("login_name already exists in this repository");
                }
            }
        } else if (entity instanceof UserGroups group) {
            required(group.getGroupName(), "groupName");
            if (group.getCreatedBy() == null) { throw new IllegalArgumentException("createdBy must be a user objectId"); }
        } else if (entity instanceof LicenseRecords license) {
            required(license.getLicenseName(), "licenseName");
            required(license.getCreatedAt(), "createdAt");
            if (license.getLicenseDuration() == null || license.getLicenseDuration() < 1) {
                throw new IllegalArgumentException("licenseDuration must be a positive whole number of days");
            }
            required(license.getLicenseExpiration(), "licenseExpiration");
            if (license.getMaxCounters() != null && license.getMaxCounters() < 0) {
                throw new IllegalArgumentException("maxCounters must be a non-negative integer");
            }
        }
    }

    private static void required(String value, String field) {
        if (value == null || value.isBlank()) { throw new IllegalArgumentException(field + " is required"); }
    }
}