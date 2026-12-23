package com.adminserver.users.service;

import com.adminserver.users.configuration.RepositoryContext;
import com.adminserver.users.domain.LicenseRecords;
import com.adminserver.users.repository.LicenseRepository;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class LicenseSyncServiceTest {
    private static final LocalDate TODAY = LocalDate.of(2027, 1, 15);

    private HttpServer server;
    private final AtomicInteger requests = new AtomicInteger();
    private volatile int status = 200;
    private volatile String body = "";
    private volatile String location;
    private LicenseRepository repository;
    private CrudService crud;
    private LicenseSyncService service;

    @BeforeEach
    void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", exchange -> {
            requests.incrementAndGet();
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            if (location != null) { exchange.getResponseHeaders().add("Location", location); }
            exchange.sendResponseHeaders(status, bytes.length == 0 ? -1 : bytes.length);
            try (OutputStream out = exchange.getResponseBody()) { out.write(bytes); }
        });
        server.start();
        repository = mock(LicenseRepository.class);
        crud = mock(CrudService.class);
        service = new LicenseSyncService(repository, crud, new RepositoryContext("repo", ""),
                new TransactionTemplate(mock(PlatformTransactionManager.class)),
                HttpClient.newBuilder().connectTimeout(LicenseSyncService.TIMEOUT)
                        .followRedirects(HttpClient.Redirect.NEVER).build(),
                Clock.fixed(TODAY.atStartOfDay().toInstant(ZoneOffset.UTC), ZoneOffset.UTC));
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
    }

    private String url() {
        return "http://127.0.0.1:" + server.getAddress().getPort()
                + "/qg-ls/licenses/p1/getcertificate?client_id=cid&client_secret=s3cret";
    }

    private static String certificate(String licenseId, String expiryDate) {
        return "{\"format\":\"querygrid-license\",\"version\":27.1,\"licenseId\":\"" + licenseId
                + "\",\"licenseKey\":\"KEY-NEW\",\"maxCounters\":7,\"partitionId\":\"p1\""
                + (expiryDate == null ? "" : ",\"expiryDate\":\"" + expiryDate + "\"") + "}";
    }

    private static LicenseRecords existing() {
        return LicenseRecords.builder().objectId("lic1").licenseName("L").licenseKey("KEY-OLD")
                .externalLicenseId("cid").maxCounters(2).licenseExpiration("01-01-2030").licenseDuration(100)
                .createdAt("now").build();
    }

    @Test
    void validCertificateUpdatesLicenseFields() {
        body = certificate("cid", "2027-01-31");
        LicenseSyncService.Outcome outcome = service.fetch(url(), "cid");
        assertEquals(LicenseSyncService.Status.VALID, outcome.status());

        LicenseRecords license = existing();
        license.setExpired(true);
        LicenseSyncService.apply(license, outcome, TODAY);
        assertEquals("KEY-NEW", license.getLicenseKey());
        assertEquals("cid", license.getExternalLicenseId());
        assertEquals(7, license.getMaxCounters());
        assertEquals("31-01-2027", license.getLicenseExpiration());
        assertEquals(16, license.getLicenseDuration());
        assertFalse(license.isExpired());
    }

    @Test
    void certificateExpiringTodayIsExpiredBecauseExpiryIsExclusive() {
        body = certificate("cid", TODAY.toString());
        LicenseSyncService.Outcome outcome = service.fetch(url(), "cid");
        assertEquals(LicenseSyncService.Status.EXPIRED, outcome.status());

        LicenseRecords license = existing();
        LicenseSyncService.apply(license, outcome, TODAY);
        assertTrue(license.isExpired());
        assertEquals("15-01-2027", license.getLicenseExpiration());
        assertEquals("KEY-OLD", license.getLicenseKey());
    }

    @Test
    void forbiddenMeansExpiredAndKeepsExpirationDate() {
        status = 403;
        LicenseSyncService.Outcome outcome = service.fetch(url(), "cid");
        assertEquals(LicenseSyncService.Status.EXPIRED, outcome.status());
        LicenseRecords license = existing();
        LicenseSyncService.apply(license, outcome, TODAY);
        assertTrue(license.isExpired());
        assertEquals("01-01-2030", license.getLicenseExpiration());
    }

    @Test
    void unauthorizedMeansRevoked() {
        status = 401;
        LicenseSyncService.Outcome outcome = service.fetch(url(), "cid");
        assertEquals(LicenseSyncService.Status.REVOKED, outcome.status());
        LicenseRecords license = existing();
        LicenseSyncService.apply(license, outcome, TODAY);
        assertTrue(license.isExpired());
    }

    @Test
    void placeholderAndDisallowedUrlsAreSkippedWithoutRequest() {
        String base = "http://127.0.0.1:" + server.getAddress().getPort() + "/x?client_id=cid&client_secret=";
        assertEquals(LicenseSyncService.Status.SKIPPED, service.fetch(base + "<client_secret>", null).status());
        assertEquals(LicenseSyncService.Status.SKIPPED, service.fetch(base + "%3Cclient_secret%3E", null).status());
        assertEquals(LicenseSyncService.Status.SKIPPED, service.fetch(base + "%3cCLIENT_SECRET%3e", null).status());
        assertEquals(LicenseSyncService.Status.SKIPPED, service.fetch(null, null).status());
        assertEquals(LicenseSyncService.Status.SKIPPED,
                service.fetch("http://example.com/x?client_secret=s", null).status());
        assertEquals(0, requests.get());
    }

    @Test
    void urlPolicyAllowsHttpsAndLoopbackHttpOnly() {
        assertTrue(LicenseSyncService.isAllowed(URI.create("https://ls.example.com/x")));
        assertTrue(LicenseSyncService.isAllowed(URI.create("http://localhost:8443/x")));
        assertTrue(LicenseSyncService.isAllowed(URI.create("http://[::1]:8443/x")));
        assertFalse(LicenseSyncService.isAllowed(URI.create("http://10.0.0.5/x")));
        assertFalse(LicenseSyncService.isAllowed(URI.create("ftp://localhost/x")));
    }

    @Test
    void networkErrorsAndOtherStatusesAreUnreachableAndChangeNothing() throws IOException {
        status = 500;
        LicenseSyncService.Outcome outcome = service.fetch(url(), "cid");
        assertEquals(LicenseSyncService.Status.UNREACHABLE, outcome.status());
        LicenseRecords license = existing();
        LicenseSyncService.apply(license, outcome, TODAY);
        assertFalse(license.isExpired());
        assertEquals("KEY-OLD", license.getLicenseKey());

        status = 302;
        location = "https://elsewhere.example.com/";
        assertEquals(LicenseSyncService.Status.UNREACHABLE, service.fetch(url(), "cid").status());

        int closedPort;
        try (ServerSocket socket = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) {
            closedPort = socket.getLocalPort();
        }
        assertEquals(LicenseSyncService.Status.UNREACHABLE,
                service.fetch("http://127.0.0.1:" + closedPort + "/x", "cid").status());
    }

    @Test
    void invalidCertificateResponsesAreUnreachable() {
        body = certificate("other-client", "2027-01-31");
        assertEquals(LicenseSyncService.Status.UNREACHABLE, service.fetch(url(), "cid").status());
        assertEquals(LicenseSyncService.Status.VALID, service.fetch(url(), null).status());

        body = "{\"format\":\"something-else\",\"licenseId\":\"cid\"}";
        assertEquals(LicenseSyncService.Status.UNREACHABLE, service.fetch(url(), "cid").status());

        body = "not json";
        assertEquals(LicenseSyncService.Status.UNREACHABLE, service.fetch(url(), "cid").status());

        body = "{\"format\":\"querygrid-license\",\"licenseId\":\"cid\",\"pad\":\""
                + "x".repeat(LicenseSyncService.MAX_RESPONSE_BYTES) + "\"}";
        assertEquals(LicenseSyncService.Status.UNREACHABLE, service.fetch(url(), "cid").status());
    }

    @Test
    void olderCertificateWithoutExpiryDateIsValidAndKeepsExpiration() {
        body = certificate("cid", null);
        LicenseSyncService.Outcome outcome = service.fetch(url(), "cid");
        assertEquals(LicenseSyncService.Status.VALID, outcome.status());
        assertNull(outcome.expiryDate());
        LicenseRecords license = existing();
        LicenseSyncService.apply(license, outcome, TODAY);
        assertEquals("01-01-2030", license.getLicenseExpiration());
    }

    @Test
    void syncPersistsAndReturnsLicenseView() {
        body = certificate("cid", "2027-01-31");
        LicenseRecords license = existing();
        license.setLicenseAuthURL(url());
        when(repository.findById("lic1")).thenReturn(Optional.of(license));
        Map<String, Object> view = Map.of("objectId", "lic1");
        when(crud.show(eq(EntityModel.LICENSES), eq("repo"), eq("lic1"))).thenReturn(view);

        LicenseSyncService.SyncResult result = service.sync("lic1");
        assertEquals(LicenseSyncService.Status.VALID, result.status());
        assertSame(view, result.license());
        verify(repository).save(license);
        assertEquals("31-01-2027", license.getLicenseExpiration());
    }

    @Test
    void skippedSyncDoesNotWrite() {
        LicenseRecords license = existing();
        license.setLicenseAuthURL("http://127.0.0.1/x?client_secret=<client_secret>");
        when(repository.findById("lic1")).thenReturn(Optional.of(license));
        assertEquals(LicenseSyncService.Status.SKIPPED, service.sync("lic1").status());
        verify(repository, never()).save(any());
    }

    @Test
    void redactsClientSecretInLoggedUrls() {
        assertEquals("http://h/x?client_id=a&client_secret=***&y=1",
                LicenseSyncService.redact("http://h/x?client_id=a&client_secret=topsecret&y=1"));
    }

    @Test
    void loginTreatsLicenseExpirationAsExclusive() {
        DateTimeFormatter format = DateTimeFormatter.ofPattern("dd-MM-yyyy");
        LicenseRecords license = existing();
        license.setLicenseExpiration(LocalDate.now().format(format));
        assertTrue(AuthService.isLicenseExpired(license));
        license.setLicenseExpiration(LocalDate.now().plusDays(1).format(format));
        assertFalse(AuthService.isLicenseExpired(license));
    }
}
