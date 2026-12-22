package com.qgls.Querygrid_License_Services_271.license.service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import com.qgls.Querygrid_License_Services_271.license.domain.LicensePartition;

/** Read model of a partition (never exposes secrets). */
public record PartitionView(String id, String name, String description, int totalCounters, int allocatedCounters,
		int availableCounters, int validityDays, LocalDate startDate, LocalDate expiryDate, String status,
		Instant createdAt, Instant updatedAt, List<ClientLicenseView> clients) {

	public static PartitionView of(LicensePartition partition, LocalDate today) {
		String status = partition.isExpiredOn(today) ? "EXPIRED" : partition.isActiveOn(today) ? "ACTIVE" : "PENDING";
		return new PartitionView(partition.getId(), partition.getName(), partition.getDescription(),
				partition.getTotalCounters(), partition.getAllocatedCounters(), partition.getAvailableCounters(),
				partition.getValidityDays(), partition.getStartDate(), partition.getExpiryDate(), status,
				partition.getCreatedAt(), partition.getUpdatedAt(),
				partition.getClients().stream().map(ClientLicenseView::of).toList());
	}

}
