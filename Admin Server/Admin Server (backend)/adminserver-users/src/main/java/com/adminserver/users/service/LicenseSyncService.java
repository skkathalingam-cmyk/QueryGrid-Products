package com.adminserver.users.service;

import com.adminserver.users.configuration.RepositoryContext;
import com.adminserver.users.domain.LicenseRecords;
import com.adminserver.users.repository.LicenseRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Re-validates licenses against the QueryGrid License Server {@code getcertificate} endpoint (bridge contracts C1/C2/C5).
 * Writes bypass {@link CrudService}'s manual-edit validation because the issuing server is authoritative.
 */
@Service
public class LicenseSyncService {
    public enum Status { VALID, EXPIRED, REVOKED, UNREACHABLE, SKIPPED }

    public record SyncResult(String objectId, Status status, String message, Map<String, Object> license) { }

    /** Result of contacting the license server, before it is applied to a license record. */
    record Outcome(Status status, String message, String licenseId, String licenseKey, Integer maxCounters,
                   LocalDate expiryDate) {
        static Outcome of(Status status, String message) { return new Outcome(status, message, null, null, null, null); }
    }

    static final Duration TIMEOUT = Duration.ofSeconds(10);
    static final int MAX_RESPONSE_BYTES = 64 * 1024;
    static final String LICENSE_FORMAT = "querygrid-license";
    private static final DateTimeFormatter LICENSE_EXPIRATION_FORMAT = DateTimeFormatter.ofPattern("dd-MM-uuuu");
    private static final Pattern SECRET_PARAMETER = Pattern.compile("(?i)(client_secret=)[^&#]*");
    private static final Logger log = LoggerFactory.getLogger(LicenseSyncService.class);

    private final LicenseRepository licenses;
    private final CrudService crud;
    private final RepositoryContext repositoryContext;
    private final TransactionTemplate transactions;
    private final HttpClient http;
    private final JsonMapper json = JsonMapper.builder().build();
    private final Clock clock;

    @Autowired
    public LicenseSyncService(LicenseRepository licenses, CrudService crud, RepositoryContext repositoryContext,
                              PlatformTransactionManager transactionManager) {
        this(licenses, crud, repositoryContext, new TransactionTemplate(transactionManager),
                HttpClient.newBuilder().connectTimeout(TIMEOUT).followRedirects(HttpClient.Redirect.NEVER).build(),
                Clock.systemDefaultZone());
    }

    LicenseSyncService(LicenseRepository licenses, CrudService crud, RepositoryContext repositoryContext,
                       TransactionTemplate transactions, HttpClient http, Clock clock) {
        this.licenses = licenses;
        this.crud = crud;
        this.repositoryContext = repositoryContext;
        this.transactions = transactions;
        this.http = http;
        this.clock = clock;
    }

    public SyncResult sync(String objectId) {
        LicenseRecords license = licenses.findById(objectId)
                .orElseThrow(() -> new IllegalArgumentException("License not found"));
        Outcome outcome = fetch(license.getLicenseAuthURL(), license.getExternalLicenseId());
        if (outcome.status() != Status.UNREACHABLE && outcome.status() != Status.SKIPPED) {
            transactions.executeWithoutResult(status -> licenses.findById(objectId).ifPresent(current -> {
                apply(current, outcome, today());
                licenses.save(current);
            }));
        }
        log.info("License sync {} ({}): {} - {}", objectId, redact(license.getLicenseAuthURL()),
                outcome.status(), outcome.message());
        return new SyncResult(objectId, outcome.status(), outcome.message(),
                crud.show(EntityModel.LICENSES, repositoryContext.getRepository(), objectId));
    }

    public List<SyncResult> syncAll() {
        List<SyncResult> results = new ArrayList<>();
        for (LicenseRecords license : licenses.findAllByOrderByLicenseNameAsc()) {
            if (license.getLicenseAuthURL() == null || license.getLicenseAuthURL().isBlank()) { continue; }
            try {
                results.add(sync(license.getObjectId()));
            } catch (RuntimeException exception) {
                log.warn("License sync {} failed: {}", license.getObjectId(), exception.getClass().getSimpleName());
                results.add(new SyncResult(license.getObjectId(), Status.UNREACHABLE,
                        "Sync failed: " + exception.getClass().getSimpleName(), null));
            }
        }
        return results;
    }

    Outcome fetch(String authorizationUrl, String expectedLicenseId) {
        if (authorizationUrl == null || authorizationUrl.isBlank()) {
            return Outcome.of(Status.SKIPPED, "No authorization URL");
        }
        if (isIncomplete(authorizationUrl)) {
            return Outcome.of(Status.SKIPPED, "Authorization URL still contains the <client_secret> placeholder");
        }
        URI uri;
        try {
            uri = URI.create(authorizationUrl.trim());
        } catch (IllegalArgumentException exception) {
            return Outcome.of(Status.SKIPPED, "Authorization URL is not a valid URL");
        }
        if (!isAllowed(uri)) {
            return Outcome.of(Status.SKIPPED, "Authorization URL must use https, or http to localhost only");
        }
        HttpResponse<InputStream> response;
        try {
            response = http.send(HttpRequest.newBuilder(uri).timeout(TIMEOUT).GET()
                    .header("Accept", "application/json").build(), HttpResponse.BodyHandlers.ofInputStream());
        } catch (IOException exception) {
            return Outcome.of(Status.UNREACHABLE, "License server unreachable: " + exception.getClass().getSimpleName());
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return Outcome.of(Status.UNREACHABLE, "License sync interrupted");
        } catch (IllegalArgumentException exception) {
            return Outcome.of(Status.SKIPPED, "Authorization URL is not a valid URL");
        }
        int code = response.statusCode();
        if (code != 200) {
            closeQuietly(response.body());
            return switch (code) {
                case 401 -> Outcome.of(Status.REVOKED, "License server rejected the client credentials (401)");
                case 403 -> Outcome.of(Status.EXPIRED, "License server reports the license is expired or not active (403)");
                default -> Outcome.of(Status.UNREACHABLE, "License server returned HTTP " + code);
            };
        }
        byte[] body;
        try (InputStream stream = response.body()) {
            body = stream.readNBytes(MAX_RESPONSE_BYTES + 1);
        } catch (IOException exception) {
            return Outcome.of(Status.UNREACHABLE, "License server response could not be read");
        }
        if (body.length > MAX_RESPONSE_BYTES) {
            return Outcome.of(Status.UNREACHABLE, "License server response exceeds 64 KB");
        }
        return parse(body, expectedLicenseId);
    }

    private Outcome parse(byte[] body, String expectedLicenseId) {
        JsonNode root;
        try {
            root = json.readTree(body);
        } catch (JacksonException exception) {
            return Outcome.of(Status.UNREACHABLE, "License server returned invalid JSON");
        }
        if (root == null || !root.isObject() || !LICENSE_FORMAT.equals(text(root, "format"))) {
            return Outcome.of(Status.UNREACHABLE, "License server response is not a querygrid-license document");
        }
        String licenseId = text(root, "licenseId");
        if (licenseId == null || licenseId.isBlank() || licenseId.length() > 128) {
            return Outcome.of(Status.UNREACHABLE, "License server response has no valid licenseId");
        }
        if (expectedLicenseId != null && !expectedLicenseId.isBlank() && !expectedLicenseId.equals(licenseId)) {
            return Outcome.of(Status.UNREACHABLE, "License server returned a different licenseId");
        }
        String licenseKey = text(root, "licenseKey");
        if (licenseKey != null && licenseKey.length() > 64) {
            return Outcome.of(Status.UNREACHABLE, "License server response has an invalid licenseKey");
        }
        Integer maxCounters = null;
        JsonNode counters = root.get("maxCounters");
        if (counters != null && !counters.isNull()) {
            if (!counters.isIntegralNumber() || !counters.canConvertToInt() || counters.intValue() < 0) {
                return Outcome.of(Status.UNREACHABLE, "License server response has an invalid maxCounters");
            }
            maxCounters = counters.intValue();
        }
        LocalDate expiryDate = null;
        String expiry = text(root, "expiryDate");
        if (expiry != null && !expiry.isBlank()) {
            try {
                expiryDate = LocalDate.parse(expiry);
            } catch (DateTimeParseException exception) {
                return Outcome.of(Status.UNREACHABLE, "License server response has an invalid expiryDate");
            }
        }
        boolean expired = expiryDate != null && !today().isBefore(expiryDate);
        return new Outcome(expired ? Status.EXPIRED : Status.VALID,
                expired ? "License expired on " + expiryDate : "License is valid",
                licenseId, licenseKey, maxCounters, expiryDate);
    }

    /** Applies a VALID/EXPIRED/REVOKED outcome; UNREACHABLE and SKIPPED never change the record. */
    static void apply(LicenseRecords license, Outcome outcome, LocalDate today) {
        switch (outcome.status()) {
            case VALID -> {
                if (outcome.licenseKey() != null) { license.setLicenseKey(outcome.licenseKey()); }
                license.setExternalLicenseId(outcome.licenseId());
                if (outcome.maxCounters() != null) { license.setMaxCounters(outcome.maxCounters()); }
                setExpiration(license, outcome.expiryDate(), today);
                license.setExpired(false);
            }
            case EXPIRED, REVOKED -> {
                setExpiration(license, outcome.expiryDate(), today);
                license.setExpired(true);
            }
            default -> { }
        }
    }

    /** C4: expiryDate (exclusive, yyyy-MM-dd) maps to the same calendar date in dd-MM-yyyy. */
    static void setExpiration(LicenseRecords license, LocalDate expiryDate, LocalDate today) {
        if (expiryDate == null) { return; }
        license.setLicenseExpiration(expiryDate.format(LICENSE_EXPIRATION_FORMAT));
        license.setLicenseDuration(Math.toIntExact(Math.max(1, ChronoUnit.DAYS.between(today, expiryDate))));
    }

    static boolean isIncomplete(String url) {
        return url.contains("<client_secret>") || url.toLowerCase(Locale.ROOT).contains("%3cclient_secret%3e");
    }

    static boolean isAllowed(URI uri) {
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        if (host.isEmpty()) { return false; }
        if (scheme.equals("https")) { return true; }
        return scheme.equals("http")
                && (host.equals("localhost") || host.equals("127.0.0.1") || host.equals("[::1]"));
    }

    static String redact(String url) {
        return url == null ? null : SECRET_PARAMETER.matcher(url).replaceAll("$1***");
    }

    private LocalDate today() { return LocalDate.now(clock); }

    private static String text(JsonNode root, String field) {
        JsonNode node = root.get(field);
        return node != null && node.isString() ? node.asString() : null;
    }

    private static void closeQuietly(InputStream stream) {
        try {
            stream.close();
        } catch (IOException ignored) {
            // nothing to release
        }
    }
}
