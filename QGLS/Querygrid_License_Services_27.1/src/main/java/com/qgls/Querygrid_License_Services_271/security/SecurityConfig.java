package com.qgls.Querygrid_License_Services_271.security;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.util.StringUtils;

/**
 * Security rules:
 * <ul>
 * <li>{@code /licenses/**}: client-facing endpoints (authorization URL, key verification),
 * authenticated by client id / secret in the service layer.</li>
 * <li>{@code /api/**}: admin REST API, HTTP Basic with the system admin user.</li>
 * <li>Everything else: denied until a backend endpoint is explicitly configured.</li>
 * </ul>
 */
@Configuration
@EnableConfigurationProperties(SystemUserProperties.class)
public class SecurityConfig {

	public static final String ADMIN_ROLE = "ADMIN";

	@Bean
	PasswordEncoder passwordEncoder() {
		return PasswordEncoderFactories.createDelegatingPasswordEncoder();
	}

	@Bean
	UserDetailsService userDetailsService(SystemUserProperties systemUser, PasswordEncoder passwordEncoder) {
		if (!StringUtils.hasText(systemUser.username()) || !StringUtils.hasText(systemUser.password())) {
			throw new IllegalStateException("System admin user is not configured: set 'systemUsername' and "
					+ "'systemUserpassword' in conf/serverDatabaseInfo.json "
					+ "(or qgls.system-user.username / qgls.system-user.password)");
		}
		return new InMemoryUserDetailsManager(User.withUsername(systemUser.username().strip())
			.password(passwordEncoder.encode(systemUser.password()))
			.roles(ADMIN_ROLE)
			.build());
	}

	@Bean
	@Order(1)
	SecurityFilterChain licenseClientSecurityFilterChain(HttpSecurity http) throws Exception {
		return http.securityMatcher("/licenses/**")
			.authorizeHttpRequests((authorize) -> authorize.anyRequest().permitAll())
			.csrf((csrf) -> csrf.disable())
			.sessionManagement((session) -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
			.requestCache((cache) -> cache.disable())
			.build();
	}

	@Bean
	@Order(2)
	SecurityFilterChain adminApiSecurityFilterChain(HttpSecurity http) throws Exception {
		return http.securityMatcher("/api/**")
			.authorizeHttpRequests((authorize) -> authorize.anyRequest().hasRole(ADMIN_ROLE))
			.httpBasic(Customizer.withDefaults())
			.csrf((csrf) -> csrf.disable())
			.sessionManagement((session) -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
			.requestCache((cache) -> cache.disable())
			.build();
	}

	@Bean
	@Order(3)
	SecurityFilterChain denyUnmatchedRequestsSecurityFilterChain(HttpSecurity http) throws Exception {
		return http
			.authorizeHttpRequests((authorize) -> authorize.anyRequest().denyAll())
			.build();
	}

}
