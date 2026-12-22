package com.qgls.Querygrid_License_Services_271.config;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

import org.apache.commons.logging.Log;

import org.springframework.boot.EnvironmentPostProcessor;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor;
import org.springframework.boot.logging.DeferredLogFactory;
import org.springframework.boot.system.ApplicationHome;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.util.StringUtils;

import tools.jackson.core.JacksonException;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.core.TokenStreamLocation;
import tools.jackson.databind.DatabindException;
import tools.jackson.databind.json.JsonMapper;

/**
 * Loads database, system-user and server settings from the external
 * {@code conf/serverDatabaseInfo.json} file before the application context is created.
 * <p>
 * Lookup order:
 * <ol>
 * <li>{@value #LOCATION_PROPERTY}, when set, is used as the exact file path.</li>
 * <li>Packaged JAR: {@code <jar-dir>/conf/serverDatabaseInfo.json}, then
 * {@code <jar-dir-parent>/conf/serverDatabaseInfo.json} (e.g. Tomcat's {@code conf}
 * directory when the JAR is in {@code serverapps}).</li>
 * <li>Development (exploded classes, e.g. {@code target/classes}):
 * {@code target/conf/serverDatabaseInfo.json}, then
 * {@code <project-dir>/conf/serverDatabaseInfo.json}.</li>
 * </ol>
 * Non-blank values are added as the highest-priority property source; omitted or blank
 * values leave existing configuration untouched. A missing file only logs a warning, while
 * an unreadable or malformed file fails startup. Secret values are never logged.
 */
public class ExternalConfigEnvironmentPostProcessor implements EnvironmentPostProcessor, Ordered {

	public static final String CONFIG_FILE_NAME = "serverDatabaseInfo.json";

	public static final String CONFIG_DIR_NAME = "conf";

	public static final String PROPERTY_SOURCE_NAME = "qglsExternalServerDatabaseInfo";

	public static final String ENABLED_PROPERTY = "qgls.external-config.enabled";

	public static final String LOCATION_PROPERTY = "qgls.external-config.location";

	/** Runs after application.properties/yaml are loaded so the toggles above can be set there. */
	public static final int ORDER = ConfigDataEnvironmentPostProcessor.ORDER + 1;

	/** Explicit JSON field to Spring property mappings. */
	static final List<PropertyMapping> MAPPINGS = List.of(
			PropertyMapping.plain("url", "spring.datasource.url", ServerDatabaseInfo::getUrl),
			PropertyMapping.plain("username", "spring.datasource.username", ServerDatabaseInfo::getUsername),
			PropertyMapping.secret("password", "spring.datasource.password", ServerDatabaseInfo::getPassword),
			PropertyMapping.plain("driverClassName", "spring.datasource.driver-class-name",
					ServerDatabaseInfo::getDriverClassName),
			PropertyMapping.plain("hibernateDdlAuto", "spring.jpa.hibernate.ddl-auto",
					ServerDatabaseInfo::getHibernateDdlAuto),
			PropertyMapping.plain("hibernateDialect", "spring.jpa.properties.hibernate.dialect",
					ServerDatabaseInfo::getHibernateDialect),
			PropertyMapping.plain("systemUsername", "qgls.system-user.username",
					ServerDatabaseInfo::getSystemUsername),
			PropertyMapping.secret("systemUserpassword", "qgls.system-user.password",
					ServerDatabaseInfo::getSystemUserPassword),
			PropertyMapping.plain("port", "qgls.backend-server.port", ServerDatabaseInfo::getPort),
			PropertyMapping.plain("LSPort", "server.port", ServerDatabaseInfo::getLsPort));

	private static final JsonMapper JSON_MAPPER = JsonMapper.builder()
		.disable(StreamReadFeature.INCLUDE_SOURCE_IN_LOCATION)
		.build();

	private final Log logger;

	public ExternalConfigEnvironmentPostProcessor(DeferredLogFactory logFactory) {
		this.logger = logFactory.getLog(ExternalConfigEnvironmentPostProcessor.class);
	}

	@Override
	public int getOrder() {
		return ORDER;
	}

	@Override
	public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
		if (!environment.getProperty(ENABLED_PROPERTY, Boolean.class, true)) {
			this.logger.debug("External configuration loading is disabled (" + ENABLED_PROPERTY + "=false)");
			return;
		}
		String explicitLocation = environment.getProperty(LOCATION_PROPERTY);
		List<Path> candidates = StringUtils.hasText(explicitLocation) ? List.of(Path.of(explicitLocation.strip()))
				: candidateLocations(applicationSource(application));
		Path configFile = candidates.stream().filter(Files::exists).findFirst().orElse(null);
		if (configFile == null) {
			this.logger.warn("External configuration file '" + CONFIG_FILE_NAME + "' not found (searched: "
					+ candidates + "); using default application configuration");
			return;
		}
		load(environment, configFile);
	}

	/**
	 * Reads {@code configFile} and registers its non-blank values as the highest-priority
	 * property source.
	 */
	void load(ConfigurableEnvironment environment, Path configFile) {
		ServerDatabaseInfo info = read(configFile);
		Map<String, Object> properties = toProperties(info);
		if (!info.getUnknownFields().isEmpty()) {
			this.logger.warn("Ignoring unsupported fields in " + configFile + ": " + info.getUnknownFields());
		}
		environment.getPropertySources().remove(PROPERTY_SOURCE_NAME);
		if (properties.isEmpty()) {
			this.logger.warn("External configuration file " + configFile + " contains no values; using defaults");
			return;
		}
		environment.getPropertySources().addFirst(new MapPropertySource(PROPERTY_SOURCE_NAME, properties));
		this.logger.info("Loaded external configuration from " + configFile + " (properties: "
				+ properties.keySet() + ")");
	}

	static Map<String, Object> toProperties(ServerDatabaseInfo info) {
		Map<String, Object> properties = new LinkedHashMap<>();
		for (PropertyMapping mapping : MAPPINGS) {
			String value = mapping.accessor().apply(info);
			if (StringUtils.hasText(value)) {
				properties.put(mapping.springProperty(), mapping.secret() ? value : value.strip());
			}
		}
		return properties;
	}

	static ServerDatabaseInfo read(Path configFile) {
		if (!Files.isRegularFile(configFile) || !Files.isReadable(configFile)) {
			throw new IllegalStateException(
					"External configuration file " + configFile + " is not a readable regular file");
		}
		byte[] content;
		try {
			content = Files.readAllBytes(configFile);
		}
		catch (IOException ex) {
			throw new IllegalStateException("Failed to read external configuration file " + configFile, ex);
		}
		ServerDatabaseInfo info;
		try {
			info = JSON_MAPPER.readValue(content, ServerDatabaseInfo.class);
		}
		catch (JacksonException ex) {
			// The Jackson cause is deliberately not chained: its message may echo file content (secrets).
			throw new IllegalStateException(
					"External configuration file " + configFile + " is not valid JSON" + describe(ex));
		}
		if (info == null) {
			throw new IllegalStateException("External configuration file " + configFile + " is empty");
		}
		return info;
	}

	private static String describe(JacksonException ex) {
		StringBuilder detail = new StringBuilder();
		TokenStreamLocation location = ex.getLocation();
		if (location != null && location.getLineNr() > 0) {
			detail.append(" at line ").append(location.getLineNr()).append(", column ").append(location.getColumnNr());
		}
		if (ex instanceof DatabindException databindException && !databindException.getPath().isEmpty()) {
			detail.append(" (field: ").append(databindException.getPathReference()).append(")");
		}
		return detail.toString();
	}

	/**
	 * Returns the ordered candidate locations for the config file given the application
	 * source (packaged JAR file or exploded classes directory).
	 */
	static List<Path> candidateLocations(Path applicationSource) {
		List<Path> candidates = new ArrayList<>();
		if (applicationSource == null) {
			candidates.add(Path.of("").toAbsolutePath().resolve(CONFIG_DIR_NAME).resolve(CONFIG_FILE_NAME));
			return candidates;
		}
		Path source = applicationSource.toAbsolutePath().normalize();
		Path baseDir = Files.isDirectory(source) ? source : source.getParent();
		if (Files.isDirectory(source)) {
			// Development: target/classes -> target/conf, then <project>/conf
			Path parent = baseDir.getParent();
			if (parent != null) {
				candidates.add(parent.resolve(CONFIG_DIR_NAME).resolve(CONFIG_FILE_NAME));
				if (parent.getParent() != null) {
					candidates.add(parent.getParent().resolve(CONFIG_DIR_NAME).resolve(CONFIG_FILE_NAME));
				}
			}
			else {
				candidates.add(baseDir.resolve(CONFIG_DIR_NAME).resolve(CONFIG_FILE_NAME));
			}
		}
		else if (baseDir != null) {
			candidates.add(baseDir.resolve(CONFIG_DIR_NAME).resolve(CONFIG_FILE_NAME));
			if (baseDir.getParent() != null) {
				candidates.add(baseDir.getParent().resolve(CONFIG_DIR_NAME).resolve(CONFIG_FILE_NAME));
			}
		}
		return candidates;
	}

	private static Path applicationSource(SpringApplication application) {
		Class<?> mainClass = (application != null) ? application.getMainApplicationClass() : null;
		File source = new ApplicationHome(mainClass).getSource();
		return (source != null) ? source.toPath() : null;
	}

	record PropertyMapping(String jsonField, String springProperty, Function<ServerDatabaseInfo, String> accessor,
			boolean secret) {

		static PropertyMapping plain(String jsonField, String springProperty,
				Function<ServerDatabaseInfo, String> accessor) {
			return new PropertyMapping(jsonField, springProperty, accessor, false);
		}

		static PropertyMapping secret(String jsonField, String springProperty,
				Function<ServerDatabaseInfo, String> accessor) {
			return new PropertyMapping(jsonField, springProperty, accessor, true);
		}

	}

}
