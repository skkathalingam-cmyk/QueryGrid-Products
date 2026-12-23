package com.qgls.Querygrid_License_Services_271.license.service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;

import com.qgls.Querygrid_License_Services_271.license.domain.ClientLicense;
import com.qgls.Querygrid_License_Services_271.license.domain.ClientLicenseRepository;
import com.qgls.Querygrid_License_Services_271.license.domain.KeyStandard;
import com.qgls.Querygrid_License_Services_271.license.domain.LicensePartition;
import com.qgls.Querygrid_License_Services_271.license.domain.LicensePartitionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;

class LicenseServiceCertificateTest {

	private static final String BASE_URL = "http://127.0.0.1:8443/qg-ls";

	private static final String SECRET = "s3cr+t/val=ue";

	private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);

	private final ClientLicenseRepository clients = mock(ClientLicenseRepository.class);

	private ClientLicense client;

	@BeforeEach
	void setUp() {
		LicensePartition partition = new LicensePartition("partition-1", Instant.EPOCH);
		// Valid from 2026-12-01 up to (excluding) 2027-01-31.
		partition.update("Partition", null, 10, LocalDate.of(2026, 12, 1), 61, Instant.EPOCH);
		this.client = new ClientLicense("client-1", partition, "Client", 5, KeyStandard.FLOATING,
				KeyStandard.STANDARD_KEY_SIZE, "salt", Instant.EPOCH);
		this.client.assignLicenseKey("4A9C-8E2F-1B7D-6A0F-93E5");
		this.client.changeSecretHash(this.passwordEncoder.encode(SECRET));
		partition.addClient(this.client);
		given(this.clients.findByIdAndPartitionId(anyString(), anyString())).willReturn(Optional.empty());
		given(this.clients.findByIdAndPartitionId("client-1", "partition-1")).willReturn(Optional.of(this.client));
	}

	@Test
	void certificateIncludesPartitionExpiryAndEncodedSecret() {
		LicenseFile file = service(LocalDate.of(2027, 1, 30)).authorizeCertificate("partition-1", "client-1", SECRET,
				BASE_URL);

		assertThat(file.partitionId()).isEqualTo("partition-1");
		assertThat(file.expiryDate()).isEqualTo(LocalDate.of(2027, 1, 31));
		assertThat(file.toJson()).contains("\"expiryDate\": \"2027-01-31\"");
		assertThat(file.authorizationUrl()).isEqualTo(BASE_URL
				+ "/licenses/partition-1/getcertificate?client_id=client-1&client_secret=s3cr%2Bt%2Fval%3Due");
	}

	@Test
	void adminDownloadIncludesExpiryAndSecretPlaceholder() {
		LicenseFile file = service(LocalDate.of(2027, 1, 30)).licenseFile("partition-1", "client-1", BASE_URL);

		assertThat(file.partitionId()).isEqualTo("partition-1");
		assertThat(file.expiryDate()).isEqualTo(LocalDate.of(2027, 1, 31));
		assertThat(file.authorizationUrl()).endsWith("?client_id=client-1&client_secret=<client_secret>");
	}

	@Test
	void unknownClientIsUnauthorized() {
		assertStatus(LocalDate.of(2027, 1, 15), "unknown", SECRET, HttpStatus.UNAUTHORIZED);
	}

	@Test
	void wrongOrMissingSecretIsUnauthorized() {
		assertStatus(LocalDate.of(2027, 1, 15), "client-1", "rotated", HttpStatus.UNAUTHORIZED);
		assertStatus(LocalDate.of(2027, 1, 15), "client-1", null, HttpStatus.UNAUTHORIZED);
	}

	@Test
	void expiredPartitionIsForbiddenFromExpiryDate() {
		assertStatus(LocalDate.of(2027, 1, 31), "client-1", SECRET, HttpStatus.FORBIDDEN);
	}

	@Test
	void notYetActivePartitionIsForbidden() {
		assertStatus(LocalDate.of(2026, 11, 30), "client-1", SECRET, HttpStatus.FORBIDDEN);
	}

	private void assertStatus(LocalDate today, String clientId, String secret, HttpStatus expected) {
		LicenseService service = service(today);
		assertThatThrownBy(() -> service.authorizeCertificate("partition-1", clientId, secret, BASE_URL))
			.isInstanceOfSatisfying(LicenseServiceException.class,
					(ex) -> assertThat(ex.getStatus()).isEqualTo(expected));
	}

	private LicenseService service(LocalDate today) {
		Clock clock = Clock.fixed(today.atStartOfDay(ZoneOffset.UTC).toInstant(), ZoneOffset.UTC);
		return new LicenseService(mock(LicensePartitionRepository.class), this.clients,
				mock(LicenseKeyGenerator.class), new SecureTokenGenerator(), this.passwordEncoder, clock);
	}

}
