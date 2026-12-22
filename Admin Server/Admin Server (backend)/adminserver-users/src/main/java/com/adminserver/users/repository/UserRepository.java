package com.adminserver.users.repository;

import com.adminserver.users.domain.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface UserRepository extends JpaRepository<User, String> {
    @EntityGraph(attributePaths = "userGroupsSet")
    List<User> findAllByOrderByUsernameAsc();

    @Query("select user from User user where user.login_name = :login")
    List<User> findForLogin(@Param("login") String login);
}