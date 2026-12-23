package com.qgls.Querygrid_License_Services_271.license.web;

import com.qgls.Querygrid_License_Services_271.license.service.LicenseService;
import com.qgls.Querygrid_License_Services_271.license.service.LicenseVerification;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

/**
 * Client-facing license endpoints. SIMPLE and CRYPTO verification use client id and license
 * key; FLOATING operations also require a client secret.
 */
@RestController
@RequestMapping("/licenses/{partitionId}")
public class LicenseClientController {

	private final LicenseService licenseService;

	public LicenseClientController(LicenseService licenseService) {
		this.licenseService = licenseService;
	}

	/**
	 * Floating-license authorization URL:
	 * {@code GET /qg-ls/licenses/{partitionId}/getcertificate?client_id=..&client_secret=..}.
	 * Returns the certificate in {@code .lic} format; 401 for invalid (or missing) client
	 * credentials, 403 when the partition is expired or not yet active.
	 */
	@GetMapping("/getcertificate")
	public ResponseEntity<String> getCertificate(@PathVariable String partitionId,
			@RequestParam(name = "client_id", required = false) String clientId,
			@RequestParam(name = "client_secret", required = false) String clientSecret) {
		String serviceBaseUrl = ServletUriComponentsBuilder.fromCurrentContextPath().build().toUriString();
		return LicenseResponses.json(
				this.licenseService.authorizeCertificate(partitionId, clientId, clientSecret, serviceBaseUrl));
	}

	/** Server-side key verification used by CRYPTO (and FLOATING) clients to utilize a license. */
	@PostMapping("/verify")
	public ResponseEntity<LicenseVerification> verify(@PathVariable String partitionId,
			@Valid @RequestBody VerifyRequest request) {
		LicenseVerification result = this.licenseService.verify(partitionId, request.clientId(),
				request.clientSecret(), request.licenseKey());
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
	}

	public record VerifyRequest(@NotBlank String clientId, String clientSecret,
			@NotBlank String licenseKey) {
	}

}
