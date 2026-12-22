package com.qgls.Querygrid_License_Services_271.license.service;

import com.qgls.Querygrid_License_Services_271.license.domain.KeyStandard;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Request to issue a client license. {@code keySize} defaults to the standard size (12).
 */
public record ClientLicenseRequest(
		@NotBlank(message = "Client license name is required") @Size(max = 100) String name,
		@NotNull(message = "Allocated counters are required") @Min(value = 1,
				message = "Allocated counters must be at least 1") Integer allocatedCounters,
		@NotNull(message = "Key standard is required") KeyStandard keyStandard,
		Integer keySize) {
}
