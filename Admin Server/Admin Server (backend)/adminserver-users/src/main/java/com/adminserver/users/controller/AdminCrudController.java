package com.adminserver.users.controller;

import com.adminserver.users.configuration.RepositoryContext;
import com.adminserver.users.exception.MaximumLicenseAllocationReachedException;
import com.adminserver.users.service.CrudService;
import com.adminserver.users.service.EntityModel;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
public class AdminCrudController {
    private final CrudService crud;
    private final RepositoryContext repository;

    public AdminCrudController(CrudService crud, RepositoryContext repository) {
        this.crud = crud;
        this.repository = repository;
    }

    @GetMapping("/{resource:users|groups|licenses}")
    public List<Map<String, Object>> list(@PathVariable String resource) {
        return crud.list(model(resource), repository.getRepository());
    }

    @GetMapping("/{resource:users|groups|licenses}/{objectId}")
    public Map<String, Object> get(@PathVariable String resource, @PathVariable String objectId) {
        return crud.show(model(resource), repository.getRepository(), objectId);
    }

    @PostMapping("/{resource:users|groups|licenses}")
    public ResponseEntity<Map<String, Object>> create(@PathVariable String resource,
                                                       @RequestBody Map<String, Object> request) {
        EntityModel model = model(resource);
        String objectId = crud.newObjectId();
        Map<String, String> attributes = attributes(model, request);
        attributes.put("objectId", objectId);
        crud.create(model, repository.getRepository(), attributes);
        return ResponseEntity.created(URI.create("/api/" + resource + "/" + objectId))
                .body(crud.show(model, repository.getRepository(), objectId));
    }

    @PutMapping("/{resource:users|groups|licenses}/{objectId}")
    public Map<String, Object> update(@PathVariable String resource, @PathVariable String objectId,
                                      @RequestBody Map<String, Object> request) {
        EntityModel model = model(resource);
        crud.update(model, repository.getRepository(), objectId, attributes(model, request));
        return crud.show(model, repository.getRepository(), objectId);
    }

    @DeleteMapping("/{resource:users|groups|licenses}/{objectId}")
    public ResponseEntity<Void> delete(@PathVariable String resource, @PathVariable String objectId) {
        crud.delete(model(resource), repository.getRepository(), objectId);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(MaximumLicenseAllocationReachedException.class)
    public ResponseEntity<Map<String, String>> handleMaximumLicenseAllocationReached(
            MaximumLicenseAllocationReachedException exception) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", exception.getMessage()));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleInvalidRequest(IllegalArgumentException exception) {
        return ResponseEntity.badRequest().body(Map.of("error", String.valueOf(exception.getMessage())));
    }

    private static EntityModel model(String resource) {
        return switch (resource) {
            case "users" -> EntityModel.USERS;
            case "groups" -> EntityModel.GROUPS;
            case "licenses" -> EntityModel.LICENSES;
            default -> throw new IllegalArgumentException("Unsupported resource");
        };
    }

    private static Map<String, String> attributes(EntityModel model, Map<String, Object> request) {
        if (request == null) { throw new IllegalArgumentException("Request body is required"); }
        Map<String, String> attributes = new LinkedHashMap<>();
        request.forEach((name, value) -> {
            String field = model.field(name);
            if (field.equals("objectId")) { throw new IllegalArgumentException("objectId is generated and immutable"); }
            if (value == null) {
                boolean nullableField = model == EntityModel.GROUPS && field.equals("groupRoles")
                        || model == EntityModel.LICENSES && (field.equals("licenseAuthURL")
                        || field.equals("licenseKey") || field.equals("licenseType")
                        || field.equals("externalLicenseId") || field.equals("maxCounters"));
                if (!nullableField) { throw new IllegalArgumentException(field + " must not be null"); }
                attributes.put(field, null);
                return;
            }
            if (value instanceof List<?> values) {
                if (!(field.equals("userSet") || field.equals("licenseSet"))
                        || values.stream().anyMatch(member -> !(member instanceof String))) {
                    throw new IllegalArgumentException(field + " does not accept an array value");
                }
                attributes.put(field, String.join(",", values.stream().map(String.class::cast).toList()));
            } else if (value instanceof String || value instanceof Number || value instanceof Boolean) {
                attributes.put(field, String.valueOf(value));
            } else {
                throw new IllegalArgumentException("Unsupported value for " + field);
            }
        });
        return attributes;
    }
}