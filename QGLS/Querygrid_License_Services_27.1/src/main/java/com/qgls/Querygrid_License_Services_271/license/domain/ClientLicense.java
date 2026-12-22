package com.qgls.Querygrid_License_Services_271.license.domain;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PostLoad;
import jakarta.persistence.PostPersist;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import jakarta.persistence.UniqueConstraint;

import org.springframework.data.domain.Persistable;

/**
 * A client license: counters allocated from a partition plus the issued license key and
 * the (hashed) client secret.
 */
@Entity
@Table(name = "qgls_client_license",
		uniqueConstraints = @UniqueConstraint(name = "uk_client_license_partition_name",
				columnNames = { "partition_id", "name" }))
public class ClientLicense implements Persistable<String> {

	@Id
	@Column(length = 24, nullable = false, updatable = false)
	private String id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "partition_id", nullable = false, updatable = false)
	private LicensePartition partition;

	@Column(nullable = false, length = 100)
	private String name;

	@Column(nullable = false)
	private int allocatedCounters;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 16, updatable = false)
	private KeyStandard keyStandard;

	@Column(nullable = false, updatable = false)
	private int keySize;

	@Column(nullable = false, length = 32, updatable = false)
	private String keySalt;

	@Column(nullable = false, length = 40, updatable = false)
	private String licenseKey;

	/** Hash of the client secret; the plain secret is only returned once when (re)generated. */
	@Column(length = 120)
	private String secretHash;

	@Column(nullable = false, updatable = false)
	private Instant issuedAt;

	private Instant lastAccessedAt;

	@Column(nullable = false)
	private long accessCount;

	@Transient
	private boolean isNew;

	protected ClientLicense() {
	}

	public ClientLicense(String id, LicensePartition partition, String name, int allocatedCounters,
			KeyStandard keyStandard, int keySize, String keySalt, Instant issuedAt) {
		this.id = id;
		this.partition = partition;
		this.name = name;
		this.allocatedCounters = allocatedCounters;
		this.keyStandard = keyStandard;
		this.keySize = keySize;
		this.keySalt = keySalt;
		this.issuedAt = issuedAt;
		this.isNew = true;
	}

	@Override
	public boolean isNew() {
		return this.isNew;
	}

	@PostPersist
	@PostLoad
	void markNotNew() {
		this.isNew = false;
	}

	public void assignLicenseKey(String licenseKey) {
		this.licenseKey = licenseKey;
	}

	public void changeSecretHash(String secretHash) {
		this.secretHash = secretHash;
	}

	public void recordAccess(Instant now) {
		this.lastAccessedAt = now;
		this.accessCount++;
	}

	public String getId() {
		return this.id;
	}

	public LicensePartition getPartition() {
		return this.partition;
	}

	public String getName() {
		return this.name;
	}

	public int getAllocatedCounters() {
		return this.allocatedCounters;
	}

	public KeyStandard getKeyStandard() {
		return this.keyStandard;
	}

	public int getKeySize() {
		return this.keySize;
	}

	public String getKeySalt() {
		return this.keySalt;
	}

	public String getLicenseKey() {
		return this.licenseKey;
	}

	public String getSecretHash() {
		return this.secretHash;
	}

	public Instant getIssuedAt() {
		return this.issuedAt;
	}

	public Instant getLastAccessedAt() {
		return this.lastAccessedAt;
	}

	public long getAccessCount() {
		return this.accessCount;
	}

}
