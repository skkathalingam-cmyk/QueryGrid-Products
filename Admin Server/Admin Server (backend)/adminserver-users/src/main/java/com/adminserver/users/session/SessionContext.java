package com.adminserver.users.session;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.Set;

public class SessionContext {
    private static final int MAX_CONNECTIONS = 64;
    private final Deque<Connection> connections = new ArrayDeque<>();
    private long nextSessionInstance;

    private record Connection(String repository, String owner, String authToken,
                              boolean systemUser, Set<String> authorities, long instance) {
    }

    public record SessionInfo(boolean authenticated, String repository, String username,
                              String sessionInstance, int connectionCount, boolean systemUser) {
    }

    public synchronized void connect(String repository, String owner) {
        connect(repository, owner, Set.of());
    }

    public synchronized void connect(String repository, String owner, Set<String> authorities) {
        pushConnection(repository, owner, null, false, authorities);
    }

    public synchronized void connectSystemUser(String owner, String repository, String authToken) {
        if (authToken != null && authToken.isBlank()) {
            throw new IllegalArgumentException("Admin auth token must not be blank when supplied");
        }
        pushConnection(repository, owner, authToken, true, Set.of());
    }

    private void pushConnection(String repository, String owner, String token, boolean systemUser,
                                Set<String> authorities) {
        if (repository == null || repository.isBlank() || repository.length() > 255
                || owner == null || owner.isBlank() || owner.length() > 255) {
            throw new IllegalArgumentException("Valid repository and owner are required");
        }
        if (connections.size() >= MAX_CONNECTIONS) {
            throw new IllegalArgumentException("Maximum connected repository depth is 64; disconnect first");
        }
        connections.addLast(new Connection(repository, owner, token, systemUser, Set.copyOf(authorities), nextSessionInstance++));
    }

    public synchronized void disconnect() { connections.pollLast(); }

    public synchronized void exit() {
        connections.clear();
        nextSessionInstance = 0;
    }

    public synchronized boolean isAuthenticated() { return !connections.isEmpty(); }
    public synchronized boolean isSystemUser() {
        return connections.peekLast() != null && connections.peekLast().systemUser();
    }
    public synchronized String getRepo() {
        return connections.peekLast() == null ? null : connections.peekLast().repository();
    }
    public synchronized String getOwner() {
        return connections.peekLast() == null ? null : connections.peekLast().owner();
    }
    public synchronized String getSessionInstance() {
        return connections.peekLast() == null ? "S-1" : "S" + connections.peekLast().instance();
    }
    public synchronized String getAdminAuthToken() {
        return connections.peekLast() == null ? null : connections.peekLast().authToken();
    }
    public synchronized Set<String> getAuthorities() {
        return connections.peekLast() == null ? Set.of() : connections.peekLast().authorities();
    }
    public synchronized List<String> getConnectedRepositories() {
        return connections.stream().map(Connection::repository).toList();
    }
    public synchronized List<String> getConnectedOwners() {
        return connections.stream().map(Connection::owner).toList();
    }
    public synchronized SessionInfo snapshot() {
        return new SessionInfo(isAuthenticated(), getRepo(), getOwner(), getSessionInstance(),
                connections.size(), isSystemUser());
    }
}