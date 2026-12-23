package com.adminserver.users.service;

import com.adminserver.users.configuration.RepositoryContext;
import com.adminserver.users.domain.LicenseRecords;
import com.adminserver.users.domain.User;
import com.adminserver.users.domain.UserGroups;
import com.adminserver.users.repository.UserRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CrudServiceCreateTest {
    private static final DateTimeFormatter FORMAT = DateTimeFormatter.ofPattern("dd-MM-yyyy");
    private EntityManager entityManager;
    private UserRepository users;
    private CrudService crud;

    @BeforeEach
    void setUp() {
        entityManager = mock(EntityManager.class);
        users = mock(UserRepository.class);
        crud = new CrudService(entityManager, users, mock(AuthService.class), new RepositoryContext("repo", ""));
    }

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    private static Map<String, String> attributes(String... pairs) {
        Map<String, String> values = new LinkedHashMap<>();
        values.put("objectId", "obj1");
        for (int i = 0; i < pairs.length; i += 2) { values.put(pairs[i], pairs[i + 1]); }
        return values;
    }

    private <T> T persisted(Class<T> type) {
        ArgumentCaptor<T> captor = ArgumentCaptor.forClass(type);
        verify(entityManager).persist(captor.capture());
        return captor.getValue();
    }

    @Test
    void groupCreatedByDefaultsToLoggedInUser() {
        User admin = User.builder().objectId("u1").login_name("admin").build();
        when(users.findForLogin("admin")).thenReturn(List.of(admin));
        SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                "admin", null, List.of(new SimpleGrantedAuthority("ROLE_ADMINISTRATOR"))));

        crud.create(EntityModel.GROUPS, "repo", attributes("groupName", "Team"));
        UserGroups group = persisted(UserGroups.class);
        assertSame(admin, group.getCreatedBy());
        assertFalse(group.isLocked());
    }

    @Test
    void groupCreateWithoutCallerOrCreatorIsRejected() {
        assertThrows(IllegalArgumentException.class,
                () -> crud.create(EntityModel.GROUPS, "repo", attributes("groupName", "Team")));
    }

    @Test
    void licenseCreateDefaultsCreatedAtAndExpirationFromDuration() {
        crud.create(EntityModel.LICENSES, "repo", attributes("licenseName", "L", "licenseDuration", "30"));
        LicenseRecords license = persisted(LicenseRecords.class);
        assertNotNull(license.getCreatedAt());
        assertEquals(LocalDate.now().plusDays(30).format(FORMAT), license.getLicenseExpiration());
        assertFalse(license.isExpired());
    }

    @Test
    void manualLicenseExpirationMustBeInTheFuture() {
        String today = LocalDate.now().format(FORMAT);
        assertThrows(IllegalArgumentException.class, () -> crud.create(EntityModel.LICENSES, "repo",
                attributes("licenseName", "L", "licenseExpiration", today)));
    }

    @Test
    void importedPastExpirationIsStoredAndMarkedExpired() {
        String past = LocalDate.now().minusDays(3).format(FORMAT);
        crud.create(EntityModel.LICENSES, "repo", attributes("licenseName", "L", "externalLicenseId", "cid",
                "licenseExpiration", past));
        LicenseRecords license = persisted(LicenseRecords.class);
        assertEquals(past, license.getLicenseExpiration());
        assertEquals(1, license.getLicenseDuration());
        assertTrue(license.isExpired());
    }

    @Test
    void importUpdateAcceptsExpirationTodayAndHonoursExplicitIsExpired() {
        LicenseRecords existing = LicenseRecords.builder().objectId("obj1").licenseName("L").createdAt("c")
                .licenseDuration(10).licenseExpiration(LocalDate.now().plusDays(10).format(FORMAT)).build();
        when(entityManager.find(LicenseRecords.class, "obj1")).thenReturn(existing);
        String today = LocalDate.now().format(FORMAT);

        crud.update(EntityModel.LICENSES, "repo", "obj1",
                attributes("externalLicenseId", "cid", "licenseExpiration", today));
        assertEquals(today, existing.getLicenseExpiration());
        assertTrue(existing.isExpired());

        String future = LocalDate.now().plusDays(20).format(FORMAT);
        crud.update(EntityModel.LICENSES, "repo", "obj1",
                attributes("externalLicenseId", "cid", "licenseExpiration", future, "expired", "false"));
        assertEquals(future, existing.getLicenseExpiration());
        assertEquals(20, existing.getLicenseDuration());
        assertFalse(existing.isExpired());
    }
}
