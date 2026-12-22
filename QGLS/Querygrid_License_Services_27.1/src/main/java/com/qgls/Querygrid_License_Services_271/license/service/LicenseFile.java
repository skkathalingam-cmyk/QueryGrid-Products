package com.qgls.Querygrid_License_Services_271.license.service;

import java.nio.charset.StandardCharsets;

import tools.jackson.databind.json.JsonMapper;

/**
 * Content of a {@code .lic} file, also returned by the floating-license authorization URL.
 * {@link #toJson()} reproduces the exact {@code querygrid-license.lic} layout.
 */
public record LicenseFile(String format, double version, String licenseId, String licenseKey, int maxCounters,
		String authorizationUrl) {

	public static final String FORMAT = "querygrid-license";

	public static final double CURRENT_VERSION = 27.1;

	public static final String FILE_NAME = "querygrid-license.lic";

	private static final JsonMapper JSON = JsonMapper.builder().build();

	public static LicenseFile of(String licenseId, String licenseKey, int maxCounters, String authorizationUrl) {
		return new LicenseFile(FORMAT, CURRENT_VERSION, licenseId, licenseKey, maxCounters, authorizationUrl);
	}

	public String toJson() {
		return "{\n" + "  \"format\": " + quote(this.format) + ",\n" + "  \"version\": " + this.version + ",\n"
				+ "  \"licenseId\": " + quote(this.licenseId) + ",\n" + "  \"licenseKey\": " + quote(this.licenseKey)
				+ ",\n" + "  \"maxCounters\": " + this.maxCounters
				+ (this.authorizationUrl == null ? "" : ",\n  \"authorizationUrl\": " + quote(this.authorizationUrl))
				+ "\n" + "}\n";
	}

	public byte[] toBytes() {
		return toJson().getBytes(StandardCharsets.UTF_8);
	}

	private static String quote(String value) {
		return JSON.writeValueAsString(value);
	}

}
