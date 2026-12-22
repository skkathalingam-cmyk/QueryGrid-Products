package com.adminserver.users.repository;

import com.adminserver.users.domain.UserGroups;
import com.adminserver.users.domain.enums.GroupRoles;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserGroupRepository extends JpaRepository<UserGroups, String> {
	@EntityGraph(attributePaths = {"createdBy", "userSet"})
	java.util.List<UserGroups> findAllByOrderByGroupNameAsc();

		@Query("""
						select count(groupInfo) from UserGroups groupInfo join groupInfo.userSet member
						where member.objectId = :userId and groupInfo.groupRoles = :role
						""")
		long countMemberships(@Param("userId") String userId, @Param("role") GroupRoles role);
}