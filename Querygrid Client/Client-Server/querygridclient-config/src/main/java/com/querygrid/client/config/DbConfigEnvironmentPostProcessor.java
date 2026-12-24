package com.querygrid.client.config;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;

import org.apache.commons.logging.Log;
import org.springframework.boot.EnvironmentPostProcessor;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor;
import org.springframework.boot.logging.DeferredLogFactory;
import org.springframework.boot.system.ApplicationHome;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.PropertySource;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.SpringBootConfiguration;

import tools.jackson.databind.ObjectMapper;

public class DbConfigEnvironmentPostProcessor implements EnvironmentPostProcessor, Ordered {

	private static final String CONFIG_DIRECTORY = "conf";
	private static final String CONFIG_FILE_NAME = "clientDatabaseConfig.json";
	private static final String PROPERTY_SOURCE_NAME = "externalJsonDbConfig";

	private final Log logger;
	private final ObjectMapper objectMapper;

	public DbConfigEnvironmentPostProcessor(DeferredLogFactory logFactory) {
		this.logger = logFactory.getLog(getClass());
		this.objectMapper = new ObjectMapper();
	}

	@Override
	public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
		Class<?> mainApplicationClass = findMainApplicationClass(application);
		File source = findApplicationSource(mainApplicationClass);
		if (source == null) {
			throw new IllegalStateException("Could not determine the source location for the main application class "
					+ mainApplicationClass.getName());
		}

		Path configPath = resolveConfigPath(source.toPath());
		if (!Files.exists(configPath)) {
			logger.warn("External database configuration file was not found at " + configPath
					+ "; using existing Spring configuration");
			return;
		}

		DatabaseConfig databaseConfig;
		try {
			String json = Files.readString(configPath);
			if (json.isBlank()) {
				logger.warn("External database configuration file is empty at " + configPath
						+ "; using existing Spring configuration");
				return;
			}
			databaseConfig = objectMapper.readValue(json, DatabaseConfig.class);
		} catch (IOException exception) {
			throw new IllegalStateException("Could not read external database configuration at " + configPath, exception);
		}

		if (databaseConfig == null) {
			logger.warn("External database configuration contains no JSON object at " + configPath
					+ "; using existing Spring configuration");
			return;
		}

		Map<String, Object> properties = toProperties(databaseConfig);
		if (properties.isEmpty()) {
			logger.warn("External database configuration has no non-blank values at " + configPath
					+ "; using existing Spring configuration");
			return;
		}

		PropertySource<?> propertySource = new MapPropertySource(PROPERTY_SOURCE_NAME, properties);
		environment.getPropertySources().addFirst(propertySource);
		logger.info("Loaded external database configuration from " + configPath);
	}

	@Override
	public int getOrder() {
		return ConfigDataEnvironmentPostProcessor.ORDER + 1;
	}

	static Path resolveConfigPath(Path sourcePath) {
		Path normalizedSource = sourcePath.toAbsolutePath().normalize();
		Path applicationDirectory = Files.isDirectory(normalizedSource)
				? normalizedSource
				: normalizedSource.getParent();
		if (applicationDirectory == null) {
			throw new IllegalStateException("Could not determine the application directory from " + sourcePath);
		}
		return applicationDirectory.resolveSibling(CONFIG_DIRECTORY).resolve(CONFIG_FILE_NAME).normalize();
	}

	private Class<?> findMainApplicationClass(SpringApplication application) {
		return application.getAllSources().stream()
				.filter(Class.class::isInstance)
				.map(source -> (Class<?>) source)
				.filter(candidate -> candidate.isAnnotationPresent(SpringBootApplication.class)
						|| candidate.isAnnotationPresent(SpringBootConfiguration.class))
				.findFirst()
				.orElseThrow(() -> new IllegalStateException("Could not determine the main Spring Boot application class"));
	}

	private File findApplicationSource(Class<?> mainApplicationClass) {
		File source = new ApplicationHome(mainApplicationClass).getSource();
		if (source != null) {
			return source;
		}
		try {
			var codeSource = mainApplicationClass.getProtectionDomain().getCodeSource();
			return codeSource == null ? null : Path.of(codeSource.getLocation().toURI()).toFile();
		} catch (Exception exception) {
			throw new IllegalStateException("Could not resolve the source location for the main application class "
					+ mainApplicationClass.getName(), exception);
		}
	}

	private Map<String, Object> toProperties(DatabaseConfig config) {
		Map<String, Object> properties = new LinkedHashMap<>();
		addIfPresent(properties, "spring.datasource.url", config.url());
		addIfPresent(properties, "spring.datasource.username", config.username());
		addIfPresent(properties, "spring.datasource.password", config.password());
		addIfPresent(properties, "spring.datasource.driver-class-name", config.driverClassName());
		addIfPresent(properties, "spring.jpa.hibernate.ddl-auto", config.hibernateDdlAuto());
		addIfPresent(properties, "spring.jpa.properties.hibernate.dialect", config.hibernateDialect());
		addIfPresent(properties, "system.user.name", config.systemUsername());
		addIfPresent(properties, "system.user.password", config.systemUserpassword());
		addIfPresent(properties, "system.user.repository", config.systemRepository());
		addIfPresent(properties, "adminserver.port", config.port());
        addIfPresent(properties, "server.port", config.clientPort());
		return properties;
	}

	private void addIfPresent(Map<String, Object> properties, String key, String value) {
		if (value != null && !value.isBlank()) {
			properties.put(key, value);
		}
	}
}