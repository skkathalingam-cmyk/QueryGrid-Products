package com.querygrid.client.config;

public record DatabaseConfig(
		String url,
		String username,
		String password,
		String driverClassName,
		String hibernateDdlAuto,
		String hibernateDialect,
		String systemUsername,
		String systemUserpassword,
		String systemRepository,
		String port,
		String clientPort) {
}