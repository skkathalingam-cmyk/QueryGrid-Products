package com.qgls.Querygrid_License_Services_271.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * The single system administrator allowed to log in, supplied by {@code systemUsername} /
 * {@code systemUserpassword} in the external {@code serverDatabaseInfo.json}.
 */
@ConfigurationProperties("qgls.system-user")
public record SystemUserProperties(String username, String password) {

	@Override
	public String toString() {
		return "SystemUserProperties[username=" + this.username + ", password=******]";
	}

}
