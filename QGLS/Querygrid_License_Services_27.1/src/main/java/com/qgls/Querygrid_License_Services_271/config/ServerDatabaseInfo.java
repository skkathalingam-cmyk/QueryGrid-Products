package com.qgls.Querygrid_License_Services_271.config;

import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * JSON model of the external {@code serverDatabaseInfo.json} file. Numeric JSON values
 * (e.g. {@code "LSPort": 8443}) are coerced to strings.
 */
public class ServerDatabaseInfo {

	@JsonProperty("url")
	private String url;

	@JsonProperty("username")
	private String username;

	@JsonProperty("password")
	private String password;

	@JsonProperty("driverClassName")
	private String driverClassName;

	@JsonProperty("hibernateDdlAuto")
	private String hibernateDdlAuto;

	@JsonProperty("hibernateDialect")
	private String hibernateDialect;

	@JsonProperty("systemUsername")
	private String systemUsername;

	@JsonProperty("systemUserpassword")
	private String systemUserPassword;

	@JsonProperty("port")
	private String port;

	@JsonProperty("LSPort")
	private String lsPort;

	private final Set<String> unknownFields = new LinkedHashSet<>();

	@JsonAnySetter
	void recordUnknownField(String name, Object ignoredValue) {
		this.unknownFields.add(name);
	}

	public String getUrl() {
		return this.url;
	}

	public String getUsername() {
		return this.username;
	}

	public String getPassword() {
		return this.password;
	}

	public String getDriverClassName() {
		return this.driverClassName;
	}

	public String getHibernateDdlAuto() {
		return this.hibernateDdlAuto;
	}

	public String getHibernateDialect() {
		return this.hibernateDialect;
	}

	public String getSystemUsername() {
		return this.systemUsername;
	}

	public String getSystemUserPassword() {
		return this.systemUserPassword;
	}

	public String getPort() {
		return this.port;
	}

	public String getLsPort() {
		return this.lsPort;
	}

	public Set<String> getUnknownFields() {
		return Collections.unmodifiableSet(this.unknownFields);
	}

}
