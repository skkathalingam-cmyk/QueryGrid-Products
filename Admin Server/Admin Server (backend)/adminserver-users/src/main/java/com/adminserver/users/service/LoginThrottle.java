package com.adminserver.users.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Limits password guessing per repository and login name. The server only listens on localhost, so
 * every attempt arrives from the same address and an IP-based limit would not help.
 */
@Component
public class LoginThrottle {
    static final int MAX_FAILURES = 5;
    static final Duration FAILURE_WINDOW = Duration.ofMinutes(15);
    static final Duration LOCK_DURATION = Duration.ofMinutes(15);
    private static final int MAX_TRACKED_ACCOUNTS = 10_000;

    private final Clock clock;
    private final Map<String, Attempts> attempts = new ConcurrentHashMap<>();

    @Autowired
    public LoginThrottle() {
        this(Clock.systemUTC());
    }

    LoginThrottle(Clock clock) {
        this.clock = clock;
    }

    /** Remaining lock time, or {@link Duration#ZERO} when the account may attempt to log in. */
    public Duration lockRemaining(String repository, String username) {
        Attempts current = attempts.get(key(repository, username));
        if (current == null || current.lockedUntil == null) {
            return Duration.ZERO;
        }
        Duration remaining = Duration.between(clock.instant(), current.lockedUntil);
        return remaining.isNegative() ? Duration.ZERO : remaining;
    }

    public void recordFailure(String repository, String username) {
        Instant now = clock.instant();
        if (attempts.size() >= MAX_TRACKED_ACCOUNTS) {
            attempts.values().removeIf(entry -> entry.isExpired(now));
        }
        attempts.compute(key(repository, username), (ignored, current) -> {
            Attempts next = current == null || current.isExpired(now) ? new Attempts(now) : current;
            next.failures++;
            if (next.failures >= MAX_FAILURES) {
                next.lockedUntil = now.plus(LOCK_DURATION);
            }
            return next;
        });
    }

    public void recordSuccess(String repository, String username) {
        attempts.remove(key(repository, username));
    }

    private static String key(String repository, String username) {
        return String.valueOf(repository).trim().toLowerCase(Locale.ROOT) + '\u0000'
                + String.valueOf(username).trim().toLowerCase(Locale.ROOT);
    }

    private static final class Attempts {
        private final Instant windowStart;
        private int failures;
        private Instant lockedUntil;

        private Attempts(Instant windowStart) {
            this.windowStart = windowStart;
        }

        private boolean isExpired(Instant now) {
            if (lockedUntil != null) {
                return !now.isBefore(lockedUntil);
            }
            return !now.isBefore(windowStart.plus(FAILURE_WINDOW));
        }
    }
}
