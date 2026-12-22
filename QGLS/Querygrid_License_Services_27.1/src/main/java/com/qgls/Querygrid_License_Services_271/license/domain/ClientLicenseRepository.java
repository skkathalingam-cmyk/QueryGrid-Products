package com.qgls.Querygrid_License_Services_271.license.domain;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ClientLicenseRepository extends JpaRepository<ClientLicense, String> {

	Optional<ClientLicense> findByIdAndPartitionId(String id, String partitionId);

}
