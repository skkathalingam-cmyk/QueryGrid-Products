package com.qgls.Querygrid_License_Services_271.license.service;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

import org.springframework.stereotype.Component;

/** Cryptographically secure identifiers, salts and client secrets. */
@Component
public class SecureTokenGenerator {

	private final SecureRandom random = new SecureRandom();

	/** 24 lowercase hex characters, e.g. {@code a9c48fb01db6487f99ce99d0}. */
	public String newId() {
		return HexFormat.of().formatHex(randomBytes(12));
	}

	public String newSalt() {
		return HexFormat.of().formatHex(randomBytes(16));
	}

	/** 43-character URL-safe client secret (256 bits). */
	public String newClientSecret() {
		return Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes(32));
	}

	private byte[] randomBytes(int length) {
		byte[] bytes = new byte[length];
		this.random.nextBytes(bytes);
		return bytes;
	}

}
