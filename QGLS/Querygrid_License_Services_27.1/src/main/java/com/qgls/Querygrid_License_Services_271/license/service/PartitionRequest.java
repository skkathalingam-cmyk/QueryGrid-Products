package com.qgls.Querygrid_License_Services_271.license.service;

import java.time.LocalDate;

import com.qgls.Querygrid_License_Services_271.license.domain.LicensePartition;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.format.annotation.DateTimeFormat;

/**
 * Create/update request for a license partition. {@code startDate} defaults to today.
 */
public record PartitionRequest(
		@NotBlank(message = "Partition name is required") @Size(max = 100) String name,
		@Size(max = 500) String description,
		@NotNull(message = "Partition counters are required") @Min(value = 1,
				message = "Partition counters must be at least 1") @Max(1_000_000) Integer totalCounters,
		@NotNull(message = "Validity is required") @Min(value = LicensePartition.MIN_VALIDITY_DAYS,
				message = "Validity must be at least " + LicensePartition.MIN_VALIDITY_DAYS
						+ " days") @Max(36_500) Integer validityDays,
		@DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate) {
}
