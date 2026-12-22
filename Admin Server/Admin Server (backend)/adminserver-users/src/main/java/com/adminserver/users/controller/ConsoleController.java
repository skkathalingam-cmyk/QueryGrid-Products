package com.adminserver.users.controller;

import com.adminserver.users.session.ConsoleSession;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
public class ConsoleController {
    private static final Logger LOGGER = LoggerFactory.getLogger(ConsoleController.class);
    private final ConsoleSession session;
    private final SecurityContextRepository securityContexts;

    public ConsoleController(ConsoleSession session, SecurityContextRepository securityContexts) {
        this.session = session;
        this.securityContexts = securityContexts;
    }

    @PostMapping(value = "/console", consumes = MediaType.TEXT_PLAIN_VALUE, produces = MediaType.TEXT_PLAIN_VALUE)
    public ResponseEntity<String> executeCommand(@RequestBody String command, HttpServletRequest request,
                                                 HttpServletResponse response) {
        synchronized (request.getSession()) {
            if (!session.isAuthenticated()) {
                LOGGER.warn("No repository owner is connected");
                return ResponseEntity.status(401).body("No repository owner is connected");
            }
            if (command.length() > 16384) { return ResponseEntity.badRequest().body("Command exceeds 16384 characters"); }
            String result = session.execute(command);
            if (!session.isAuthenticated()) {
                SecurityContextHolder.clearContext();
                request.getSession().invalidate();
            } else {
                SecurityContext context = SecurityContextHolder.createEmptyContext();
                context.setAuthentication(session.authentication());
                SecurityContextHolder.setContext(context);
                securityContexts.saveContext(context, request, response);
            }
            return ResponseEntity.ok(result);
        }
    }
}