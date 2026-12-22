package com.qgls.Querygrid_License_Services_271.license.domain;

import java.util.List;

/**
 * Supported license key standards and the key sizes (number of key characters, excluding
 * dashes) each one allows.
 */
public enum KeyStandard {

	/** Basic hashed key; validated offline, no server communication required. */
	SIMPLE("Basic encrypted key, no server communication required", 12),

	/** Derived from a signature by the server's private key; utilization is verified by the server. */
	CRYPTO("Private-key cryptography, server verification required", 12, 16, 20),

	/** Managed by the license server; clients fetch the certificate through the authorization URL. */
	FLOATING("Centrally managed, accessed via authorization URL", 12, 16, 20, 24);

	public static final int STANDARD_KEY_SIZE = 12;

	private final String description;

	private final List<Integer> allowedKeySizes;

	KeyStandard(String description, Integer... allowedKeySizes) {
		this.description = description;
		this.allowedKeySizes = List.of(allowedKeySizes);
	}

	public String getDescription() {
		return this.description;
	}

	public List<Integer> getAllowedKeySizes() {
		return this.allowedKeySizes;
	}

	public boolean supportsKeySize(int keySize) {
		return this.allowedKeySizes.contains(keySize);
	}

}
