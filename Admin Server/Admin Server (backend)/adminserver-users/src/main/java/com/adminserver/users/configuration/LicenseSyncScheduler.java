package com.adminserver.users.configuration;

import com.adminserver.users.service.LicenseSyncService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/** Periodically re-validates licenses against the license server (bridge contract C5). */
@Configuration
@EnableScheduling
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@ConditionalOnProperty(name = "adminserver.license-sync.enabled", havingValue = "true", matchIfMissing = true)
public class LicenseSyncScheduler {
    private static final Logger log = LoggerFactory.getLogger(LicenseSyncScheduler.class);
    private final LicenseSyncService sync;

    public LicenseSyncScheduler(LicenseSyncService sync) {
        this.sync = sync;
    }

    @Scheduled(initialDelayString = "${adminserver.license-sync.initial-delay:PT30S}",
            fixedDelayString = "${adminserver.license-sync.interval:PT1H}")
    public void syncLicenses() {
        try {
            sync.syncAll();
        } catch (RuntimeException exception) {
            log.warn("Scheduled license sync failed: {}", exception.getClass().getSimpleName());
        }
    }
}
