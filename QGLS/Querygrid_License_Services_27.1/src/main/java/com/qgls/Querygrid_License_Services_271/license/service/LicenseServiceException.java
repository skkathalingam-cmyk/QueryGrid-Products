package com.qgls.Querygrid_License_Services_271.license.service;

import org.springframework.http.HttpStatus;

/** Business-rule failure carrying the HTTP status to report. */
public class LicenseServiceException extends RuntimeException {

	private final HttpStatus status;

	public LicenseServiceException(HttpStatus status, String message) {
		super(message);
		this.status = status;
	}

	public HttpStatus getStatus() {
		return this.status;
	}

	public static LicenseServiceException notFound(String message) {
		return new LicenseServiceException(HttpStatus.NOT_FOUND, message);
	}

	public static LicenseServiceException badRequest(String message) {
		return new LicenseServiceException(HttpStatus.BAD_REQUEST, message);
	}

	public static LicenseServiceException conflict(String message) {
		return new LicenseServiceException(HttpStatus.CONFLICT, message);
	}

}
