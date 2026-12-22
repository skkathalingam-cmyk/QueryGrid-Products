package com.adminserver.users.repository;

import com.adminserver.users.domain.LicenseRecords;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LicenseRepository extends JpaRepository<LicenseRecords, String> {
	java.util.List<LicenseRecords> findAllByOrderByLicenseNameAsc();
}