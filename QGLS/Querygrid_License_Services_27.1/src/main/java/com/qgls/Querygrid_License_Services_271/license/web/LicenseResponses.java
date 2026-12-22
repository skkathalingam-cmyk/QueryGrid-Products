package com.qgls.Querygrid_License_Services_271.license.web;

import com.qgls.Querygrid_License_Services_271.license.service.LicenseFile;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

final class LicenseResponses {

	private LicenseResponses() {
	}

	/** {@code .lic} file download (attachment). */
	static ResponseEntity<byte[]> download(LicenseFile licenseFile) {
		return ResponseEntity.ok()
			.header(HttpHeaders.CONTENT_DISPOSITION,
					ContentDisposition.attachment().filename(LicenseFile.FILE_NAME).build().toString())
			.cacheControl(CacheControl.noStore())
			.contentType(MediaType.APPLICATION_OCTET_STREAM)
			.body(licenseFile.toBytes());
	}

	/** The same {@code .lic} content returned inline as JSON. */
	static ResponseEntity<String> json(LicenseFile licenseFile) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.contentType(MediaType.APPLICATION_JSON)
			.body(licenseFile.toJson());
	}

}
