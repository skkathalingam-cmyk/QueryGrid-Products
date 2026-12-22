package com.qgls.Querygrid_License_Services_271.license.domain;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * The license server's RSA signing key pair (Base64 encoded X.509 / PKCS#8), used to build
 * CRYPTO and FLOATING license keys. Persisted so issued keys stay verifiable across restarts.
 */
@Entity
@Table(name = "qgls_server_signing_key")
public class ServerSigningKey {

	public static final String DEFAULT_ID = "license-signing-key";

	@Id
	@Column(length = 40)
	private String id;

	@Column(nullable = false, length = 16)
	private String algorithm;

	@Column(nullable = false, length = 4000)
	private String publicKey;

	@Column(nullable = false, length = 4000)
	private String privateKey;

	@Column(nullable = false)
	private Instant createdAt;

	protected ServerSigningKey() {
	}

	public ServerSigningKey(String id, String algorithm, String publicKey, String privateKey, Instant createdAt) {
		this.id = id;
		this.algorithm = algorithm;
		this.publicKey = publicKey;
		this.privateKey = privateKey;
		this.createdAt = createdAt;
	}

	public String getId() {
		return this.id;
	}

	public String getAlgorithm() {
		return this.algorithm;
	}

	public String getPublicKey() {
		return this.publicKey;
	}

	public String getPrivateKey() {
		return this.privateKey;
	}

	public Instant getCreatedAt() {
		return this.createdAt;
	}

}
