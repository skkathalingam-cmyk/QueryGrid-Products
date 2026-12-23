package com.adminserver.users.controller;

import com.adminserver.users.service.LicenseSyncService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/licenses")
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
public class LicenseSyncController {
    private final LicenseSyncService sync;

    public LicenseSyncController(LicenseSyncService sync) {
        this.sync = sync;
    }

    @PostMapping("/sync")
    public List<LicenseSyncService.SyncResult> syncAll() {
        return sync.syncAll();
    }

    @PostMapping("/{objectId}/sync")
    public LicenseSyncService.SyncResult syncOne(@PathVariable String objectId) {
        return sync.sync(objectId);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleNotFound(IllegalArgumentException exception) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", String.valueOf(exception.getMessage())));
    }
}
