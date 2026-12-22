package com.adminserver.users.configuration;

import com.adminserver.users.service.AuthService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.core.Authentication;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;

@Configuration
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
public class WebSecurityConfiguration {
    @Bean
    public AuthenticationManager authenticationManager(AuthService authService) {
        return authentication -> {
            if (!(authentication.getDetails() instanceof String repository)
                    || !(authentication.getCredentials() instanceof String password)) {
                throw new BadCredentialsException("Authentication failed");
            }
                Authentication authenticated = authService.authenticateConsoleUser(
                    repository, authentication.getName(), password);
                if (authenticated == null) { throw new BadCredentialsException("Authentication failed"); }
            return authenticated;
        };
    }

    @Bean
    public SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    public CsrfTokenRepository csrfTokenRepository() { return new HttpSessionCsrfTokenRepository(); }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, SecurityContextRepository contexts,
                                                   CsrfTokenRepository csrfTokens) throws Exception {
        http.securityContext(context -> context.securityContextRepository(contexts))
                .csrf(csrf -> csrf.csrfTokenRepository(csrfTokens))
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers("/csrf", "/login", "/error").permitAll()
                    .anyRequest().access((authentication, context) -> {
                        boolean administrator = authentication.get().getAuthorities().stream()
                            .anyMatch(authority -> authority.getAuthority().equals("ROLE_ADMINISTRATOR"));
                        boolean executor = authentication.get().getAuthorities().stream()
                            .anyMatch(authority -> authority.getAuthority().equals("GROUP_EXECUTOR"));
                        return new AuthorizationDecision(administrator || executor);
                    }))
                .requestCache(cache -> cache.disable())
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, exception) -> {
                            response.setStatus(HttpStatus.UNAUTHORIZED.value());
                            response.setContentType("text/plain;charset=UTF-8");
                            response.getWriter().write("No repository owner is connected");
                        })
                        .accessDeniedHandler((request, response, exception) -> {
                            response.setStatus(HttpStatus.FORBIDDEN.value());
                            response.setContentType("text/plain;charset=UTF-8");
                            response.getWriter().write("Access denied or CSRF token missing/invalid");
                        }))
                .logout(logout -> logout.logoutUrl("/logout")
                        .invalidateHttpSession(true).clearAuthentication(true).deleteCookies("JSESSIONID")
                        .logoutSuccessHandler((request, response, authentication) -> {
                            response.setContentType("text/plain;charset=UTF-8");
                            response.getWriter().write("Logged out");
                        }));
        return http.build();
    }
}