package com.qgls.Querygrid_License_Services_271.license.service;

import java.time.LocalDate;

import com.qgls.Querygrid_License_Services_271.license.domain.KeyStandard;

/** Response of the server-side license key verification (CRYPTO / FLOATING utilization). */
public record LicenseVerification(boolean valid, String licenseId, String partitionId, KeyStandard keyStandard,
		int allocatedCounters, LocalDate expiryDate) {

	public static LicenseVerification invalid() {
		return new LicenseVerification(false, null, null, null, 0, null);
	}

}
