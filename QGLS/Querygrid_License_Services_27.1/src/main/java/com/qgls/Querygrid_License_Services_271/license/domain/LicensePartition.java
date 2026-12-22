package com.qgls.Querygrid_License_Services_271.license.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PostLoad;
import jakarta.persistence.PostPersist;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import jakarta.persistence.Version;

import org.springframework.data.domain.Persistable;

/**
 * A license partition: a pool of counters, valid for a period, shared by client licenses.
 */
@Entity
@Table(name = "qgls_license_partition")
public class LicensePartition implements Persistable<String> {

	public static final int MIN_VALIDITY_DAYS = 30;

	@Id
	@Column(length = 24, nullable = false, updatable = false)
	private String id;

	@Column(nullable = false, unique = true, length = 100)
	private String name;

	@Column(length = 500)
	private String description;

	@Column(nullable = false)
	private int totalCounters;

	@Column(nullable = false)
	private int validityDays;

	@Column(nullable = false)
	private LocalDate startDate;

	@Column(nullable = false)
	private LocalDate expiryDate;

	@Column(nullable = false, updatable = false)
	private Instant createdAt;

	@Column(nullable = false)
	private Instant updatedAt;

	@Version
	private long version;

	@OneToMany(mappedBy = "partition", cascade = CascadeType.ALL, orphanRemoval = true)
	@OrderBy("issuedAt ASC")
	private List<ClientLicense> clients = new ArrayList<>();

	@Transient
	private boolean isNew;

	protected LicensePartition() {
	}

	public LicensePartition(String id, Instant now) {
		this.id = id;
		this.createdAt = now;
		this.updatedAt = now;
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

	public void update(String name, String description, int totalCounters, LocalDate startDate, int validityDays,
			Instant now) {
		this.name = name;
		this.description = description;
		this.totalCounters = totalCounters;
		this.startDate = startDate;
		this.validityDays = validityDays;
		this.expiryDate = startDate.plusDays(validityDays);
		this.updatedAt = now;
	}

	public int getAllocatedCounters() {
		return this.clients.stream().mapToInt(ClientLicense::getAllocatedCounters).sum();
	}

	public int getAvailableCounters() {
		return this.totalCounters - getAllocatedCounters();
	}

	/** A partition is valid from its start date up to (but excluding) its expiry date. */
	public boolean isActiveOn(LocalDate date) {
		return !date.isBefore(this.startDate) && date.isBefore(this.expiryDate);
	}

	public boolean isExpiredOn(LocalDate date) {
		return !date.isBefore(this.expiryDate);
	}

	public void addClient(ClientLicense client) {
		this.clients.add(client);
	}

	public void removeClient(ClientLicense client) {
		this.clients.remove(client);
	}

	public String getId() {
		return this.id;
	}

	public String getName() {
		return this.name;
	}

	public String getDescription() {
		return this.description;
	}

	public int getTotalCounters() {
		return this.totalCounters;
	}

	public int getValidityDays() {
		return this.validityDays;
	}

	public LocalDate getStartDate() {
		return this.startDate;
	}

	public LocalDate getExpiryDate() {
		return this.expiryDate;
	}

	public Instant getCreatedAt() {
		return this.createdAt;
	}

	public Instant getUpdatedAt() {
		return this.updatedAt;
	}

	public List<ClientLicense> getClients() {
		return this.clients;
	}

}
