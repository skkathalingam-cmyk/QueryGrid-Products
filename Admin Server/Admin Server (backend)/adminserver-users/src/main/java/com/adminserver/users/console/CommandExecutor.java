package com.adminserver.users.console;

import com.adminserver.users.service.AuthService;
import com.adminserver.users.service.CrudService;
import com.adminserver.users.service.EntityModel;
import com.adminserver.users.session.SessionContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.config.ConfigurableBeanFactory;
import org.springframework.context.annotation.Scope;
import org.springframework.dao.DataAccessException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Component
@Scope(ConfigurableBeanFactory.SCOPE_PROTOTYPE)
public class CommandExecutor {
    private static final Logger LOGGER = LoggerFactory.getLogger(CommandExecutor.class);
    private final CrudService service;
    private final AuthService auth;
    private final CommandContext context = new CommandContext();
    private final SessionContext sessionContext = new SessionContext();

    public CommandExecutor(CrudService service, AuthService auth) {
        this.service = service;
        this.auth = auth;
    }

    public synchronized void connectAuthenticated(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || !(authentication.getDetails() instanceof String repository)) {
            throw new IllegalArgumentException("Authenticated administrator or EXECUTOR group member required");
        }
        Set<String> authorities = authentication.getAuthorities().stream()
                .map(authority -> authority.getAuthority()).collect(Collectors.toUnmodifiableSet());
        if (!authorities.contains("ROLE_ADMINISTRATOR") && !authorities.contains("GROUP_EXECUTOR")) {
            throw new IllegalArgumentException("Authenticated administrator or EXECUTOR group member required");
        }
        sessionContext.connect(repository, authentication.getName(), authorities);
        context.clear();
    }

    public synchronized boolean isConnected() { return sessionContext.isAuthenticated(); }
    public synchronized String getRepository() { return sessionContext.getRepo(); }
    public synchronized String getOwner() { return sessionContext.getOwner(); }
    public synchronized Set<String> getAuthorities() { return sessionContext.getAuthorities(); }
    public synchronized SessionContext.SessionInfo getSessionInfo() { return sessionContext.snapshot(); }
    public synchronized void resetSession() {
        sessionContext.exit();
        context.clear();
    }

    public synchronized String executeConnect(String command) {
        try {
            String[] commands = CommandParser.extractCommand(command);
            if (commands.length != 1 || !CommandParser.extractInput(commands[0])[0].equals("connect")) {
                return "Only connect command allowed.";
            }
            return execute(command);
        } catch (IllegalArgumentException exception) {
            return exception.getMessage();
        }
    }

    public synchronized String execute(String command) {
        List<String> results = new ArrayList<>();
        SecurityContext previousContext = SecurityContextHolder.getContext();
        boolean ownContext = previousContext.getAuthentication() == null && sessionContext.isAuthenticated();
        if (ownContext) { SecurityContextHolder.setContext(sessionSecurityContext()); }
        try {
            String[] commands = CommandParser.extractCommand(command);
            if (commands.length == 0) { throw new IllegalArgumentException("Command must not be empty"); }
            for (String input : commands) {
                String[] tokens = CommandParser.extractInput(input);
                String result = executeTokens(tokens);
                results.add(result);
                LOGGER.info("Admin command {} completed", tokens[0]);
                if (tokens[0].equals("exit")) { break; }
            }
        } catch (IllegalArgumentException | AccessDeniedException exception) {
            results.add("Error: " + exception.getMessage());
            LOGGER.warn("Admin command rejected");
        } catch (DataAccessException exception) {
            context.clearAttributes();
            results.add("Database operation failed. Check field lengths, uniqueness, and schema constraints.");
            LOGGER.warn("Admin database operation failed: {}", exception.getClass().getSimpleName());
        } finally {
            if (ownContext) { SecurityContextHolder.setContext(previousContext); }
        }
        return String.join(System.lineSeparator(), results);
    }

    // The local console has no HTTP security context; expose the connected session's authorities to the services.
    private SecurityContext sessionSecurityContext() {
        List<SimpleGrantedAuthority> authorities = sessionContext.getAuthorities().stream()
                .map(SimpleGrantedAuthority::new).toList();
        SecurityContext securityContext = SecurityContextHolder.createEmptyContext();
        securityContext.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                sessionContext.getOwner(), null, authorities));
        return securityContext;
    }

    private String executeTokens(String[] tokens) {
        String action = tokens[0];
        if (action.equals("connect")) {
            requireLength(tokens, 4);
            Authentication authentication = auth.authenticateConsoleUser(tokens[1], tokens[2], tokens[3]);
            if (authentication == null) {
                throw new IllegalArgumentException("Authentication failed");
            }
            connectAuthenticated(authentication);
            return "Connected to repository " + tokens[1];
        }
        if (action.equals("disconnect") || action.equals("exit")) {
            requireLength(tokens, 1);
            if (action.equals("exit")) {
                resetSession();
            } else {
                sessionContext.disconnect();
                context.clear();
            }
            return action.equals("exit") ? "Bye..." : "Disconnected";
        }
        if (!sessionContext.isAuthenticated()) {
            throw new IllegalArgumentException("Connect to a repository first");
        }
        if (action.equals("validate")) {
            requireLength(tokens, 4);
            return validate(tokens[1], tokens[2], tokens[3]);
        }
        requireLength(tokens, action.equals("set") ? 4 : 3);
        if (!tokens[1].equals("c")) { throw new IllegalArgumentException("Expected command context marker c"); }
        return switch (action) {
            case "create" -> {
                EntityModel model = EntityModel.from(tokens[2]);
                context.setEntityModel(model.table());
                String objectId = service.newObjectId();
                context.setModelAttributes("objectId", objectId);
                yield objectId;
            }
            case "fetch" -> {
                FetchQuery query = FetchQuery.parse(tokens[2]);
                List<String> objectIds = service.fetch(sessionContext.getRepo(), query);
                context.setEntityModel(query.model().table());
                yield objectIds.isEmpty() ? "No Results Obtained" : String.join(System.lineSeparator(), objectIds);
            }
            case "set" -> {
                EntityModel model = currentModel();
                String field = model.field(tokens[2]);
                if (field.equals("objectId")) { throw new IllegalArgumentException("objectId is generated and immutable"); }
                context.setModelAttributes(field, tokens[3]);
                yield "Ok";
            }
            case "save" -> {
                EntityModel model = currentModel();
                if (model != EntityModel.from(tokens[2])) { throw new IllegalArgumentException("Entity does not match context"); }
                try {
                    yield service.create(model, sessionContext.getRepo(), context.getModelAttributes());
                } finally {
                    context.clear();
                }
            }
            case "show" -> formatAttributes(currentModel(), service.showForConsole(currentModel(), sessionContext.getRepo(), tokens[2]));
            case "update" -> {
                try {
                    yield service.update(currentModel(), sessionContext.getRepo(), tokens[2], context.getModelAttributes());
                } finally {
                    context.clearAttributes();
                }
            }
            case "delete" -> {
                String result = service.delete(currentModel(), sessionContext.getRepo(), tokens[2]);
                context.clearAttributes();
                yield result;
            }
            default -> throw new IllegalArgumentException("Unknown command: " + action);
        };
    }

    public synchronized String validate(String repository, String username, String password) {
        if (!sessionContext.isAuthenticated() || !sessionContext.getRepo().equals(repository)) {
            throw new IllegalArgumentException("Validation is limited to the connected repository");
        }
        return auth.validateUser(repository, username, password);
    }

    private EntityModel currentModel() {
        if (context.getEntityModel() == null) { throw new IllegalArgumentException("Select an entity with create or fetch first"); }
        return EntityModel.from(context.getEntityModel());
    }

    private static String formatAttributes(EntityModel model, Map<String, Object> attributes) {
        String heading = switch (model) {
            case USERS -> "USER ATTRIBUTES";
            case GROUPS -> "GROUP ATTRIBUTES";
            case LICENSES -> "LICENSE ATTRIBUTES";
        };
        int labelWidth = attributes.keySet().stream().mapToInt(String::length).max().orElse(0);
        String values = attributes.entrySet().stream()
                .map(entry -> String.format("  %-" + labelWidth + "s : %s", entry.getKey(), entry.getValue()))
                .collect(Collectors.joining(System.lineSeparator()));
        return heading + System.lineSeparator() + System.lineSeparator() + values;
    }

    private static void requireLength(String[] tokens, int length) {
        if (tokens.length != length) { throw new IllegalArgumentException("Invalid command argument count"); }
        for (int index = 0; index < length - 1; index++) {
            if (tokens[index].isBlank()) { throw new IllegalArgumentException("Command arguments must not be blank"); }
        }
    }
}