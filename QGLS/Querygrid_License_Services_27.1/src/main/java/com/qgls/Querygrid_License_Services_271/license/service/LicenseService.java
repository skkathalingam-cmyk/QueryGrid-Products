package com.qgls.Querygrid_License_Services_271.license.service;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;

import com.qgls.Querygrid_License_Services_271.license.domain.ClientLicense;
import com.qgls.Querygrid_License_Services_271.license.domain.ClientLicenseRepository;
import com.qgls.Querygrid_License_Services_271.license.domain.KeyStandard;
import com.qgls.Querygrid_License_Services_271.license.domain.LicensePartition;
import com.qgls.Querygrid_License_Services_271.license.domain.LicensePartitionRepository;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * License partition and client license management, plus the client-facing certificate
 * authorization and key verification operations.
 */
@Service
@Transactional
public class LicenseService {

	private final LicensePartitionRepository partitions;

	private final ClientLicenseRepository clients;

	private final LicenseKeyGenerator keyGenerator;

	private final SecureTokenGenerator tokens;

	private final PasswordEncoder passwordEncoder;

	private final Clock clock;

	/** Used to keep credential checks constant-time when the client id does not exist. */
	private final String dummySecretHash;

	public LicenseService(LicensePartitionRepository partitions, ClientLicenseRepository clients,
			LicenseKeyGenerator keyGenerator, SecureTokenGenerator tokens, PasswordEncoder passwordEncoder,
			Clock clock) {
		this.partitions = partitions;
		this.clients = clients;
		this.keyGenerator = keyGenerator;
		this.tokens = tokens;
		this.passwordEncoder = passwordEncoder;
		this.clock = clock;
		this.dummySecretHash = passwordEncoder.encode(tokens.newClientSecret());
	}

	// ---- Partitions ----

	@Transactional(readOnly = true)
	public List<PartitionView> listPartitions() {
		LocalDate today = today();
		return this.partitions.findAllByOrderByCreatedAtDesc().stream().map((p) -> PartitionView.of(p, today)).toList();
	}

	@Transactional(readOnly = true)
	public PartitionView getPartition(String partitionId) {
		return PartitionView.of(requirePartition(partitionId), today());
	}

	public PartitionView createPartition(PartitionRequest request) {
		String name = request.name().strip();
		if (this.partitions.existsByNameIgnoreCase(name)) {
			throw LicenseServiceException.conflict("A license partition named '" + name + "' already exists");
		}
		LicensePartition partition = new LicensePartition(this.tokens.newId(), this.clock.instant());
		apply(partition, request, name);
		return PartitionView.of(this.partitions.save(partition), today());
	}

	public PartitionView updatePartition(String partitionId, PartitionRequest request) {
		LicensePartition partition = requirePartitionForUpdate(partitionId);
		String name = request.name().strip();
		if (this.partitions.existsByNameIgnoreCaseAndIdNot(name, partitionId)) {
			throw LicenseServiceException.conflict("A license partition named '" + name + "' already exists");
		}
		if (request.totalCounters() < partition.getAllocatedCounters()) {
			throw LicenseServiceException.conflict("Partition counters cannot be lower than the "
					+ partition.getAllocatedCounters() + " counters already allocated to client licenses");
		}
		apply(partition, request, name);
		return PartitionView.of(partition, today());
	}

	public void deletePartition(String partitionId) {
		this.partitions.delete(requirePartition(partitionId));
	}

	// ---- Client licenses ----

	public IssuedClientSecret createClientLicense(String partitionId, ClientLicenseRequest request) {
		LicensePartition partition = requirePartitionForUpdate(partitionId);
		if (partition.isExpiredOn(today())) {
			throw LicenseServiceException.conflict("License partition '" + partition.getName() + "' has expired");
		}
		String name = request.name().strip();
		boolean duplicate = partition.getClients().stream().anyMatch((c) -> c.getName().equalsIgnoreCase(name));
		if (duplicate) {
			throw LicenseServiceException
				.conflict("A client license named '" + name + "' already exists in this partition");
		}
		if (request.allocatedCounters() > partition.getAvailableCounters()) {
			throw LicenseServiceException.conflict("Cannot allocate " + request.allocatedCounters()
					+ " counters; only " + partition.getAvailableCounters() + " available in the partition");
		}
		KeyStandard standard = request.keyStandard();
		int keySize = (request.keySize() != null) ? request.keySize() : KeyStandard.STANDARD_KEY_SIZE;
		if (!standard.supportsKeySize(keySize)) {
			throw LicenseServiceException.badRequest(
					standard + " keys support key sizes " + standard.getAllowedKeySizes() + ", not " + keySize);
		}
		ClientLicense client = new ClientLicense(this.tokens.newId(), partition, name, request.allocatedCounters(),
				standard, keySize, this.tokens.newSalt(), this.clock.instant());
		client.assignLicenseKey(this.keyGenerator.generate(client));
		String secret = null;
		if (standard == KeyStandard.FLOATING) {
			secret = this.tokens.newClientSecret();
			client.changeSecretHash(this.passwordEncoder.encode(secret));
		}
		partition.addClient(client);
		this.clients.save(client);
		return new IssuedClientSecret(ClientLicenseView.of(client), secret);
	}

	@Transactional(readOnly = true)
	public ClientLicenseView getClientLicense(String partitionId, String clientId) {
		return ClientLicenseView.of(requireClient(partitionId, clientId));
	}

	public void deleteClientLicense(String partitionId, String clientId) {
		ClientLicense client = requireClient(partitionId, clientId);
		client.getPartition().removeClient(client);
		this.clients.delete(client);
	}

	public IssuedClientSecret regenerateClientSecret(String partitionId, String clientId) {
		ClientLicense client = requireClient(partitionId, clientId);
		if (client.getKeyStandard() != KeyStandard.FLOATING) {
			throw LicenseServiceException.badRequest(client.getKeyStandard() + " licenses do not use client secrets");
		}
		String secret = this.tokens.newClientSecret();
		client.changeSecretHash(this.passwordEncoder.encode(secret));
		return new IssuedClientSecret(ClientLicenseView.of(client), secret);
	}

	@Transactional(readOnly = true)
	public LicenseFile licenseFile(String partitionId, String clientId, String serviceBaseUrl) {
		ClientLicense client = requireClient(partitionId, clientId);
		return certificateFile(client, serviceBaseUrl, null);
	}

	// ---- Client-facing operations ----

	/**
	 * Floating-license authorization URL: returns the certificate when the client
	 * credentials are valid and the partition is active.
	 */
	public LicenseFile authorizeCertificate(String partitionId, String clientId, String clientSecret,
			String serviceBaseUrl) {
		ClientLicense client = authenticate(partitionId, clientId, clientSecret);
		if (client.getKeyStandard() != KeyStandard.FLOATING) {
			throw new LicenseServiceException(HttpStatus.FORBIDDEN,
					"Certificates are only issued through the authorization URL for FLOATING licenses");
		}
		requireActive(client.getPartition());
		client.recordAccess(this.clock.instant());
		return certificateFile(client, serviceBaseUrl, clientSecret);
	}

	private LicenseFile certificateFile(ClientLicense client, String serviceBaseUrl, String clientSecret) {
		String authorizationUrl = null;
		if (client.getKeyStandard() == KeyStandard.FLOATING) {
			UriComponentsBuilder builder = UriComponentsBuilder.fromUriString(serviceBaseUrl)
				.pathSegment("licenses", client.getPartition().getId(), "getcertificate")
				.queryParam("client_id", client.getId());
			authorizationUrl = clientSecret == null
					? builder.build().encode().toUriString() + "&client_secret=<client_secret>"
					: builder.queryParam("client_secret", "{secret}")
						.encode()
						.buildAndExpand(clientSecret)
						.toUriString();
		}
		LicensePartition partition = client.getPartition();
		return LicenseFile.of(client.getId(), client.getLicenseKey(), client.getAllocatedCounters(), partition.getId(),
				partition.getExpiryDate(), authorizationUrl);
	}

	/** Server-side verification of a license key (required to utilize CRYPTO licenses). */
	public LicenseVerification verify(String partitionId, String clientId, String clientSecret, String licenseKey) {
		ClientLicense client = this.clients.findByIdAndPartitionId(clientId, partitionId)
			.orElseThrow(() -> new LicenseServiceException(HttpStatus.UNAUTHORIZED, "Invalid client credentials"));
		if (client.getKeyStandard() == KeyStandard.FLOATING) {
			client = authenticate(partitionId, clientId, clientSecret);
		}
		LicensePartition partition = client.getPartition();
		if (!partition.isActiveOn(today()) || !this.keyGenerator.matches(client, licenseKey)) {
			return LicenseVerification.invalid();
		}
		client.recordAccess(this.clock.instant());
		return new LicenseVerification(true, client.getId(), partition.getId(), client.getKeyStandard(),
				client.getAllocatedCounters(), partition.getExpiryDate());
	}

	private ClientLicense authenticate(String partitionId, String clientId, String clientSecret) {
		ClientLicense client = (partitionId == null || clientId == null) ? null
				: this.clients.findByIdAndPartitionId(clientId, partitionId).orElse(null);
		String hash = (client != null && client.getSecretHash() != null)
				? client.getSecretHash() : this.dummySecretHash;
		boolean secretMatches = clientSecret != null && this.passwordEncoder.matches(clientSecret, hash);
		if (client == null || !secretMatches) {
			throw new LicenseServiceException(HttpStatus.UNAUTHORIZED, "Invalid client credentials");
		}
		return client;
	}

	private void requireActive(LicensePartition partition) {
		LocalDate today = today();
		if (partition.isExpiredOn(today)) {
			throw new LicenseServiceException(HttpStatus.FORBIDDEN, "License partition has expired");
		}
		if (!partition.isActiveOn(today)) {
			throw new LicenseServiceException(HttpStatus.FORBIDDEN, "License partition is not yet active");
		}
	}

	private void apply(LicensePartition partition, PartitionRequest request, String name) {
		LocalDate startDate = (request.startDate() != null) ? request.startDate() : today();
		if (request.validityDays() < LicensePartition.MIN_VALIDITY_DAYS) {
			throw LicenseServiceException
				.badRequest("Validity must be at least " + LicensePartition.MIN_VALIDITY_DAYS + " days");
		}
		partition.update(name, blankToNull(request.description()), request.totalCounters(), startDate,
				request.validityDays(), this.clock.instant());
	}

	private LicensePartition requirePartition(String partitionId) {
		return this.partitions.findById(partitionId)
			.orElseThrow(() -> LicenseServiceException.notFound("License partition not found: " + partitionId));
	}

	private LicensePartition requirePartitionForUpdate(String partitionId) {
		return this.partitions.findByIdForUpdate(partitionId)
			.orElseThrow(() -> LicenseServiceException.notFound("License partition not found: " + partitionId));
	}

	private ClientLicense requireClient(String partitionId, String clientId) {
		return this.clients.findByIdAndPartitionId(clientId, partitionId)
			.orElseThrow(() -> LicenseServiceException.notFound("Client license not found: " + clientId));
	}

	private LocalDate today() {
		return LocalDate.now(this.clock);
	}

	private static String blankToNull(String value) {
		return (value == null || value.isBlank()) ? null : value.strip();
	}

}
