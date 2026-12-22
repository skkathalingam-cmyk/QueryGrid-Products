package com.adminserver.users.configuration;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;

@Component
public class RepositoryContext {
    private final String repository;

    public RepositoryContext(@Value("${adminserver.repository:${system.user.repository:}}") String configuredRepository,
                             @Value("${spring.datasource.url:}") String databaseUrl) {
        String name = configuredRepository;
        if (name.isBlank() && (databaseUrl.startsWith("jdbc:mysql:") || databaseUrl.startsWith("jdbc:postgresql:"))) {
            try {
                String path = URI.create(databaseUrl.substring("jdbc:".length())).getPath();
                if (path != null && path.startsWith("/") && path.length() > 1) { name = path.substring(1); }
            } catch (IllegalArgumentException exception) {
                throw new IllegalStateException("Cannot resolve repository; set adminserver.repository for local execution");
            }
        }
        if (name.isBlank() || name.length() > 255 || name.contains("/") || name.contains("\\")) {
            throw new IllegalStateException("Repository must be a docbase name of 1 to 255 characters; set adminserver.repository");
        }
        this.repository = name;
    }

    public String getRepository() { return repository; }
    public boolean matches(String requestedRepository) { return repository.equals(requestedRepository); }

    public void require(String requestedRepository) {
        if (!matches(requestedRepository)) {
            throw new IllegalArgumentException("Requested repository does not match this server's docbase");
        }
    }
}