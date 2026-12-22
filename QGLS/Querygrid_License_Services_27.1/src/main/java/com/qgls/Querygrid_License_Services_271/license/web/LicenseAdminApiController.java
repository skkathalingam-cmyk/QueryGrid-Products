package com.qgls.Querygrid_License_Services_271.license.web;

import java.net.URI;
import java.util.List;

import com.qgls.Querygrid_License_Services_271.license.service.ClientLicenseRequest;
import com.qgls.Querygrid_License_Services_271.license.service.ClientLicenseView;
import com.qgls.Querygrid_License_Services_271.license.service.IssuedClientSecret;
import com.qgls.Querygrid_License_Services_271.license.service.LicenseService;
import com.qgls.Querygrid_License_Services_271.license.service.PartitionRequest;
import com.qgls.Querygrid_License_Services_271.license.service.PartitionView;
import jakarta.validation.Valid;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

/** Admin REST API (HTTP Basic, system admin only). */
@RestController
@RequestMapping("/api/partitions")
public class LicenseAdminApiController {

	private final LicenseService licenseService;

	public LicenseAdminApiController(LicenseService licenseService) {
		this.licenseService = licenseService;
	}

	@GetMapping
	public List<PartitionView> listPartitions() {
		return this.licenseService.listPartitions();
	}

	@PostMapping
	public ResponseEntity<PartitionView> createPartition(@Valid @RequestBody PartitionRequest request) {
		PartitionView created = this.licenseService.createPartition(request);
		return ResponseEntity.created(childUri(created.id())).body(created);
	}

	@GetMapping("/{partitionId}")
	public PartitionView getPartition(@PathVariable String partitionId) {
		return this.licenseService.getPartition(partitionId);
	}

	@PutMapping("/{partitionId}")
	public PartitionView updatePartition(@PathVariable String partitionId,
			@Valid @RequestBody PartitionRequest request) {
		return this.licenseService.updatePartition(partitionId, request);
	}

	@DeleteMapping("/{partitionId}")
	public ResponseEntity<Void> deletePartition(@PathVariable String partitionId) {
		this.licenseService.deletePartition(partitionId);
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/{partitionId}/clients")
	public List<ClientLicenseView> listClientLicenses(@PathVariable String partitionId) {
		return this.licenseService.getPartition(partitionId).clients();
	}

	@PostMapping("/{partitionId}/clients")
	public ResponseEntity<IssuedClientSecret> createClientLicense(@PathVariable String partitionId,
			@Valid @RequestBody ClientLicenseRequest request) {
		IssuedClientSecret issued = this.licenseService.createClientLicense(partitionId, request);
		return ResponseEntity.created(childUri(issued.client().id()))
			.cacheControl(CacheControl.noStore())
			.body(issued);
	}

	@GetMapping("/{partitionId}/clients/{clientId}")
	public ClientLicenseView getClientLicense(@PathVariable String partitionId, @PathVariable String clientId) {
		return this.licenseService.getClientLicense(partitionId, clientId);
	}

	@DeleteMapping("/{partitionId}/clients/{clientId}")
	public ResponseEntity<Void> deleteClientLicense(@PathVariable String partitionId,
			@PathVariable String clientId) {
		this.licenseService.deleteClientLicense(partitionId, clientId);
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/{partitionId}/clients/{clientId}/secret")
	public ResponseEntity<IssuedClientSecret> regenerateClientSecret(@PathVariable String partitionId,
			@PathVariable String clientId) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(this.licenseService.regenerateClientSecret(partitionId, clientId));
	}

	@GetMapping("/{partitionId}/clients/{clientId}/license")
	public ResponseEntity<byte[]> downloadLicense(@PathVariable String partitionId, @PathVariable String clientId) {
		String serviceBaseUrl = ServletUriComponentsBuilder.fromCurrentContextPath().build().toUriString();
		return LicenseResponses.download(this.licenseService.licenseFile(partitionId, clientId, serviceBaseUrl));
	}

	private static URI childUri(String id) {
		return ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}").buildAndExpand(id).toUri();
	}

}
