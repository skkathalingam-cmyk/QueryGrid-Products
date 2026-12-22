package com.qgls.Querygrid_License_Services_271.license.service;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.time.Clock;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;

import com.qgls.Querygrid_License_Services_271.license.domain.ClientLicense;
import com.qgls.Querygrid_License_Services_271.license.domain.KeyStandard;
import com.qgls.Querygrid_License_Services_271.license.domain.ServerSigningKey;
import com.qgls.Querygrid_License_Services_271.license.domain.ServerSigningKeyRepository;

import org.springframework.beans.factory.InitializingBean;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Builds license keys formatted as dash-separated groups of four uppercase hex characters
 * (e.g. {@code 4A9C-8E2F-1B7D-6A0F-93E5} for key size 20).
 * <ul>
 * <li>{@link KeyStandard#SIMPLE}: SHA-256 of the license claims (incl. a per-license salt).</li>
 * <li>{@link KeyStandard#CRYPTO} / {@link KeyStandard#FLOATING}: SHA-256 of the
 * {@code SHA256withRSA} signature of the claims, made with the server's private key, so only
 * this server can issue or verify them.</li>
 * </ul>
 */
@Component
public class LicenseKeyGenerator implements InitializingBean {

	static final String KEY_ALGORITHM = "RSA";

	static final String SIGNATURE_ALGORITHM = "SHA256withRSA";

	private static final int RSA_KEY_SIZE = 2048;

	private final ServerSigningKeyRepository signingKeyRepository;

	private final TransactionTemplate transactionTemplate;

	private final Clock clock;

	private volatile PrivateKey privateKey;

	public LicenseKeyGenerator(ServerSigningKeyRepository signingKeyRepository,
			TransactionTemplate transactionTemplate, Clock clock) {
		this.signingKeyRepository = signingKeyRepository;
		this.transactionTemplate = transactionTemplate;
		this.clock = clock;
	}

	@Override
	public void afterPropertiesSet() {
		ServerSigningKey stored = this.transactionTemplate.execute((status) -> this.signingKeyRepository
			.findById(ServerSigningKey.DEFAULT_ID)
			.orElseGet(() -> this.signingKeyRepository.save(newSigningKey())));
		this.privateKey = decodePrivateKey(stored);
	}

	public String generate(ClientLicense license) {
		byte[] claims = claims(license).getBytes(StandardCharsets.UTF_8);
		byte[] material = (license.getKeyStandard() == KeyStandard.SIMPLE) ? claims : sign(claims);
		return format(sha256(material), license.getKeySize());
	}

	/** Constant-time comparison of a presented key against the key derived for {@code license}. */
	public boolean matches(ClientLicense license, String presentedKey) {
		if (presentedKey == null) {
			return false;
		}
		String expected = generate(license);
		return MessageDigest.isEqual(normalize(expected).getBytes(StandardCharsets.US_ASCII),
				normalize(presentedKey).getBytes(StandardCharsets.US_ASCII))
				&& expected.equals(license.getLicenseKey());
	}

	static String format(byte[] digest, int keySize) {
		String hex = HexFormat.of().withUpperCase().formatHex(digest).substring(0, keySize);
		StringBuilder key = new StringBuilder(keySize + keySize / 4);
		for (int i = 0; i < hex.length(); i += 4) {
			if (i > 0) {
				key.append('-');
			}
			key.append(hex, i, Math.min(i + 4, hex.length()));
		}
		return key.toString();
	}

	private static String normalize(String key) {
		return key.replace("-", "").strip().toUpperCase(Locale.ROOT);
	}

	private static String claims(ClientLicense license) {
		return String.join("|", "QGLS", "v1", license.getKeyStandard().name(), license.getId(),
				license.getPartition().getId(), Integer.toString(license.getAllocatedCounters()),
				Integer.toString(license.getKeySize()), Long.toString(license.getIssuedAt().toEpochMilli()),
				license.getKeySalt());
	}

	private byte[] sign(byte[] claims) {
		try {
			Signature signature = Signature.getInstance(SIGNATURE_ALGORITHM);
			signature.initSign(this.privateKey);
			signature.update(claims);
			return signature.sign();
		}
		catch (GeneralSecurityException ex) {
			throw new IllegalStateException("Unable to sign license claims", ex);
		}
	}

	private static byte[] sha256(byte[] data) {
		try {
			return MessageDigest.getInstance("SHA-256").digest(data);
		}
		catch (GeneralSecurityException ex) {
			throw new IllegalStateException(ex);
		}
	}

	private ServerSigningKey newSigningKey() {
		try {
			KeyPairGenerator generator = KeyPairGenerator.getInstance(KEY_ALGORITHM);
			generator.initialize(RSA_KEY_SIZE);
			KeyPair pair = generator.generateKeyPair();
			Base64.Encoder encoder = Base64.getEncoder();
			return new ServerSigningKey(ServerSigningKey.DEFAULT_ID, KEY_ALGORITHM,
					encoder.encodeToString(pair.getPublic().getEncoded()),
					encoder.encodeToString(pair.getPrivate().getEncoded()), this.clock.instant());
		}
		catch (GeneralSecurityException ex) {
			throw new IllegalStateException("Unable to generate license signing key", ex);
		}
	}

	private static PrivateKey decodePrivateKey(ServerSigningKey stored) {
		try {
			KeyFactory factory = KeyFactory.getInstance(stored.getAlgorithm());
			// Validate the public key too, so a corrupted row fails fast at startup.
			factory.generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(stored.getPublicKey())));
			return factory.generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(stored.getPrivateKey())));
		}
		catch (GeneralSecurityException | IllegalArgumentException ex) {
			throw new IllegalStateException("Stored license signing key is invalid", ex);
		}
	}

}
