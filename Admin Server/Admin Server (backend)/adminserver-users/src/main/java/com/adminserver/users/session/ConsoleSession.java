package com.adminserver.users.session;

import com.adminserver.users.console.CommandExecutor;
import jakarta.annotation.PreDestroy;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.stereotype.Component;
import org.springframework.web.context.annotation.SessionScope;

import java.util.List;

@Component
@SessionScope
public class ConsoleSession {
    private final CommandExecutor executor;

    public ConsoleSession(CommandExecutor executor) { this.executor = executor; }

    public synchronized void login(Authentication authentication) {
        executor.resetSession();
        executor.connectAuthenticated(authentication);
    }

    @PreDestroy
    public synchronized void exit() { executor.resetSession(); }
    public synchronized boolean isAuthenticated() { return executor.isConnected(); }
    public synchronized SessionContext.SessionInfo snapshot() { return executor.getSessionInfo(); }

    public synchronized Authentication authentication() {
        SessionContext.SessionInfo info = snapshot();
        if (!info.authenticated()) { throw new IllegalStateException("No repository owner is connected"); }
        List<SimpleGrantedAuthority> authorities = executor.getAuthorities().stream()
            .map(SimpleGrantedAuthority::new).toList();
        UsernamePasswordAuthenticationToken authentication = UsernamePasswordAuthenticationToken.authenticated(
                info.username(), null, authorities);
        authentication.setDetails(info.repository());
        return authentication;
    }

    public synchronized String execute(String command) {
        if (!isAuthenticated()) { throw new IllegalStateException("No repository owner is connected"); }
        return executor.execute(command);
    }
}