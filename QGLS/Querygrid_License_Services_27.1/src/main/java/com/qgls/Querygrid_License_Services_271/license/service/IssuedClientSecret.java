package com.qgls.Querygrid_License_Services_271.license.service;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Result of issuing a client license or regenerating its secret. {@code clientSecret} is the
 * only time the plain secret is available; it is stored hashed. Only FLOATING licenses include it.
 */
public record IssuedClientSecret(ClientLicenseView client,
		@JsonInclude(JsonInclude.Include.NON_NULL) String clientSecret) {
}
