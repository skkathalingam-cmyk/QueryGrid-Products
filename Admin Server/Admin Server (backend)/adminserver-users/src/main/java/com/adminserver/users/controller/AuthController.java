package com.adminserver.users.controller;

import com.adminserver.users.service.LoginThrottle;
import com.adminserver.users.session.SessionContext;
import com.adminserver.users.session.ConsoleSession;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
public class AuthController {
    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContexts;
    private final CsrfTokenRepository csrfTokens;
    private final ConsoleSession session;
    private final LoginThrottle loginThrottle;

    public AuthController(AuthenticationManager authenticationManager, SecurityContextRepository securityContexts,
                          CsrfTokenRepository csrfTokens, ConsoleSession session, LoginThrottle loginThrottle) {
        this.authenticationManager = authenticationManager;
        this.securityContexts = securityContexts;
        this.csrfTokens = csrfTokens;
        this.session = session;
        this.loginThrottle = loginThrottle;
    }

    public record LoginRequest(@NotBlank @Size(max = 255) String repository,
                               @NotBlank @Size(max = 255) String username,
                               @NotBlank @Size(max = 1024) String password) {
    }

    public record CsrfInfo(String headerName, String token) {
    }

    @GetMapping("/csrf")
    public CsrfInfo csrf(CsrfToken token) {
        return new CsrfInfo(token.getHeaderName(), token.getToken());
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest credentials,
                                    HttpServletRequest request, HttpServletResponse response) {
        Duration locked = loginThrottle.lockRemaining(credentials.repository(), credentials.username());
        if (!locked.isZero()) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header(HttpHeaders.RETRY_AFTER, String.valueOf(Math.max(1, locked.toSeconds())))
                    .body("Too many failed login attempts. Try again later.");
        }
        synchronized (request.getSession()) {
            UsernamePasswordAuthenticationToken candidate = UsernamePasswordAuthenticationToken.unauthenticated(
                    credentials.username(), credentials.password());
            candidate.setDetails(credentials.repository());
            try {
                Authentication authentication = authenticationManager.authenticate(candidate);
                loginThrottle.recordSuccess(credentials.repository(), credentials.username());
                request.changeSessionId();
                session.login(authentication);
                SecurityContext context = SecurityContextHolder.createEmptyContext();
                context.setAuthentication(authentication);
                SecurityContextHolder.setContext(context);
                securityContexts.saveContext(context, request, response);
                csrfTokens.saveToken(null, request, response);
                return ResponseEntity.ok(session.snapshot());
            } catch (AuthenticationException exception) {
                loginThrottle.recordFailure(credentials.repository(), credentials.username());
                SecurityContextHolder.clearContext();
                if (request.getSession(false) != null) { request.getSession(false).invalidate(); }
                return ResponseEntity.status(401).body("Authentication failed");
            }
        }
    }

    @GetMapping("/session")
    public SessionContext.SessionInfo session() {
        return session.snapshot();
    }
}