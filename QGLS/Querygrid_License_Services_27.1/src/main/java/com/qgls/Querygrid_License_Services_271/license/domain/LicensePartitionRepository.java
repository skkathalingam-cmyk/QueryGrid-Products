package com.qgls.Querygrid_License_Services_271.license.domain;

import java.util.List;
import java.util.Optional;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface LicensePartitionRepository extends JpaRepository<LicensePartition, String> {

	List<LicensePartition> findAllByOrderByCreatedAtDesc();

	boolean existsByNameIgnoreCase(String name);

	boolean existsByNameIgnoreCaseAndIdNot(String name, String id);

	/** Locks the partition row so concurrent counter allocations cannot over-allocate. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select p from LicensePartition p where p.id = :id")
	Optional<LicensePartition> findByIdForUpdate(String id);

}
