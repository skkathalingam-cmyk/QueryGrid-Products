package com.qgls.Querygrid_License_Services_271.license.service;

import java.time.Instant;

import com.qgls.Querygrid_License_Services_271.license.domain.ClientLicense;
import com.qgls.Querygrid_License_Services_271.license.domain.KeyStandard;

/** Read model of a client license (the client secret is never included). */
public record ClientLicenseView(String id, String partitionId, String name, int allocatedCounters,
		KeyStandard keyStandard, int keySize, String licenseKey, Instant issuedAt, Instant lastAccessedAt,
		long accessCount) {

	public static ClientLicenseView of(ClientLicense client) {
		return new ClientLicenseView(client.getId(), client.getPartition().getId(), client.getName(),
				client.getAllocatedCounters(), client.getKeyStandard(), client.getKeySize(), client.getLicenseKey(),
				client.getIssuedAt(), client.getLastAccessedAt(), client.getAccessCount());
	}

}
