package com.adminserver.config;

import org.apache.commons.logging.Log;
import org.springframework.boot.EnvironmentPostProcessor;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor;
import org.springframework.boot.logging.DeferredLogFactory;
import org.springframework.boot.system.ApplicationHome;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import tools.jackson.databind.json.JsonMapper;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;

public class DbConfigEnvironmentPostProcessor implements EnvironmentPostProcessor, Ordered {

    private static final String PROPERTY_SOURCE_NAME = "externalJsonDbConfig";
    private static final String COMMAND_LINE_SOURCE_NAME =
        org.springframework.core.env.CommandLinePropertySource.COMMAND_LINE_PROPERTY_SOURCE_NAME;
    private final Log logger;
    private final JsonMapper mapper = JsonMapper.builder().build();

    public DbConfigEnvironmentPostProcessor(DeferredLogFactory logFactory) {
        this.logger = logFactory.getLog(DbConfigEnvironmentPostProcessor.class);
    }

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment,
                                       SpringApplication application) {
        Class<?> mainApplicationClass = application.getMainApplicationClass();
        if (mainApplicationClass == null) {
            throw new IllegalStateException("Cannot determine the main application class for database configuration");
        }
        File source = new ApplicationHome(mainApplicationClass).getSource();
        if (source == null) {
            throw new IllegalStateException("Cannot determine the application location for database configuration");
        }
        loadConfiguration(resolveConfigPath(source.toPath()), environment);
    }

    static Path resolveConfigPath(Path applicationSource) {
        Path source = applicationSource.toAbsolutePath().normalize();
        Path applicationDirectory = Files.isDirectory(source) ? source : source.getParent();
        return applicationDirectory.resolveSibling("conf").resolve("serverDatabaseInfo.json");
    }

    void loadConfiguration(Path path, ConfigurableEnvironment environment) {
        if (!Files.exists(path)) {
            logger.warn("Database config not found at " + path + "; falling back to application properties");
            return;
        }

        try {
            DatabaseConfig config = mapper.readValue(path.toFile(), DatabaseConfig.class);
            Map<String, Object> properties = new HashMap<>();
            putIfPresent(properties, "spring.datasource.url", config.url());
            putIfPresent(properties, "spring.datasource.username", config.username());
            putIfPresent(properties, "spring.datasource.password", config.password());
            putIfPresent(properties, "spring.datasource.driver-class-name", config.driverClassName());
            putIfPresent(properties, "spring.jpa.hibernate.ddl-auto", config.hibernateDdlAuto());
            putIfPresent(properties, "spring.jpa.properties.hibernate.dialect", config.hibernateDialect());
            putIfPresent(properties, "system.user.name", config.systemUsername());
            putIfPresent(properties, "system.user.password", config.systemUserpassword());
            putIfPresent(properties, "system.user.repository", config.systemRepository());
            putIfPresent(properties, "server.port", config.port());

            if (properties.isEmpty()) {
                logger.warn("Database config at " + path
                    + " contains no usable settings; falling back to application properties");
                return;
            }

            MapPropertySource propertySource = new MapPropertySource(PROPERTY_SOURCE_NAME, properties);
            // Keep command-line arguments authoritative (e.g. a one-off --spring.jpa.hibernate.ddl-auto=drop
            // during uninstall) while still overriding application.properties and other defaults.
            if (environment.getPropertySources().contains(COMMAND_LINE_SOURCE_NAME)) {
                environment.getPropertySources().addAfter(COMMAND_LINE_SOURCE_NAME, propertySource);
            } else {
                environment.getPropertySources().addFirst(propertySource);
            }
            logger.info("Database configuration loaded from " + path);
        } catch (Exception exception) {
            throw new IllegalStateException("Failed to load DB config from " + path, exception);
        }
    }

    private static void putIfPresent(Map<String, Object> properties, String key, String value) {
        if (value != null && !value.isBlank()) {
            properties.put(key, value);
        }
    }

    @Override
    public int getOrder() {
        return ConfigDataEnvironmentPostProcessor.ORDER + 1;
    }

    public record DatabaseConfig(String url, String username, String password,
                                 String driverClassName, String hibernateDdlAuto,
                                 String hibernateDialect, String systemUsername,
                                 String systemUserpassword, String port, String systemRepository) {
    }
}