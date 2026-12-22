package com.adminserver.users.configuration;

import com.adminserver.users.domain.User;
import com.adminserver.users.domain.enums.Role;
import com.adminserver.users.repository.UserRepository;
import com.adminserver.users.service.AuthService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class SystemAdministratorInitializer implements ApplicationRunner {
    private static final Logger LOGGER = LoggerFactory.getLogger(SystemAdministratorInitializer.class);
    private final UserRepository users;
    private final AuthService auth;

    @Value("${system.user.name:}")
    private String systemUser;
    @Value("${system.user.password:}")
    private String systemUserPassword;

    public SystemAdministratorInitializer(UserRepository users, AuthService auth) {
        this.users = users;
        this.auth = auth;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments arguments) {
        if (systemUser.isBlank() && systemUserPassword.isBlank()) {
            LOGGER.info("System administrator initialization skipped: credentials are not configured");
            return;
        }
        if (systemUser.isBlank() || systemUserPassword.isBlank() || systemUser.length() > 30) {
            throw new IllegalStateException("System administrator requires a username of 1 to 30 characters and a password");
        }
        if (!users.findForLogin(systemUser).isEmpty()) {
            LOGGER.info("System administrator initialization skipped: database login already exists");
            return;
        }
        String objectId;
        do {
            objectId = UUID.randomUUID().toString().replace("-", "").substring(0, 24);
        } while (users.existsById(objectId));

        User administrator = User.builder()
                .objectId(objectId)
                .role(Role.ADMINISTRATOR)
                .login_name(systemUser)
                .username(systemUser)
                .password(auth.encodePassword(systemUserPassword))
                .isActive(true)
                .email("sysadmin@qg.com")
                .build();
        users.saveAndFlush(administrator);
        LOGGER.info("Configured system administrator created in the database");
    }

}