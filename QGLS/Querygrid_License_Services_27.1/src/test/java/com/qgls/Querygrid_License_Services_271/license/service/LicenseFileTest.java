package com.qgls.Querygrid_License_Services_271.license.service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;

class LicenseFileTest {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	@Test
	void floatingJsonIncludesPartitionAndExpiryBeforeAuthorizationUrl() {
		LicenseFile file = LicenseFile.of("client-1", "4A9C-8E2F", 5, "partition-1", LocalDate.of(2027, 1, 31),
				"http://127.0.0.1:8443/qg-ls/licenses/partition-1/getcertificate?client_id=client-1&client_secret=<client_secret>");

		JsonNode json = JSON.readTree(file.toJson());

		assertThat(fieldNames(json)).containsExactly("format", "version", "licenseId", "licenseKey", "maxCounters",
				"partitionId", "expiryDate", "authorizationUrl");
		assertThat(json.get("format").asString()).isEqualTo("querygrid-license");
		assertThat(json.get("version").asDouble()).isEqualTo(27.1);
		assertThat(json.get("maxCounters").asInt()).isEqualTo(5);
		assertThat(json.get("partitionId").asString()).isEqualTo("partition-1");
		assertThat(json.get("expiryDate").asString()).isEqualTo("2027-01-31");
		assertThat(json.get("authorizationUrl").asString()).endsWith("&client_secret=<client_secret>");
	}

	@Test
	void nonFloatingJsonOmitsAuthorizationUrl() {
		LicenseFile file = LicenseFile.of("client-1", "4A9C-8E2F", 2, "partition-1", LocalDate.of(2026, 12, 1), null);

		JsonNode json = JSON.readTree(file.toJson());

		assertThat(fieldNames(json)).containsExactly("format", "version", "licenseId", "licenseKey", "maxCounters",
				"partitionId", "expiryDate");
		assertThat(json.get("expiryDate").asString()).isEqualTo("2026-12-01");
	}

	private static List<String> fieldNames(JsonNode json) {
		List<String> names = new ArrayList<>();
		json.propertyNames().forEach(names::add);
		return names;
	}

}
