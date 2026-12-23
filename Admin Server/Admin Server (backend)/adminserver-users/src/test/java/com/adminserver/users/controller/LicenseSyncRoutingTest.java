package com.adminserver.users.controller;

import com.adminserver.users.configuration.RepositoryContext;
import com.adminserver.users.service.CrudService;
import com.adminserver.users.service.EntityModel;
import com.adminserver.users.service.LicenseSyncService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class LicenseSyncRoutingTest {
    private CrudService crud;
    private LicenseSyncService sync;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        crud = mock(CrudService.class);
        sync = mock(LicenseSyncService.class);
        mvc = MockMvcBuilders.standaloneSetup(new AdminCrudController(crud, new RepositoryContext("repo", "")),
                new LicenseSyncController(sync)).build();
    }

    @Test
    void syncAllRouteDoesNotHitCreate() throws Exception {
        when(sync.syncAll()).thenReturn(List.of(new LicenseSyncService.SyncResult(
                "lic1", LicenseSyncService.Status.SKIPPED, "No authorization URL", Map.of())));
        mvc.perform(post("/api/licenses/sync")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].objectId").value("lic1"))
                .andExpect(jsonPath("$[0].status").value("SKIPPED"));
        verify(crud, never()).create(any(), any(), anyMap());
    }

    @Test
    void syncOneRoute() throws Exception {
        when(sync.sync("lic1")).thenReturn(new LicenseSyncService.SyncResult(
                "lic1", LicenseSyncService.Status.VALID, "License is valid", Map.of("objectId", "lic1")));
        mvc.perform(post("/api/licenses/lic1/sync")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("VALID"))
                .andExpect(jsonPath("$.license.objectId").value("lic1"));
    }

    @Test
    void createRouteStillWorks() throws Exception {
        when(crud.newObjectId()).thenReturn("new1");
        when(crud.show(eq(EntityModel.LICENSES), eq("repo"), eq("new1"))).thenReturn(Map.of("objectId", "new1"));
        mvc.perform(post("/api/licenses").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"licenseName\":\"L\",\"licenseDuration\":30}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.objectId").value("new1"));
        verify(crud).create(eq(EntityModel.LICENSES), eq("repo"), anyMap());
        verify(sync, never()).syncAll();
    }

    @Test
    void createValidationErrorsAreBadRequests() throws Exception {
        when(crud.newObjectId()).thenReturn("new1");
        when(crud.create(eq(EntityModel.GROUPS), eq("repo"), anyMap()))
                .thenThrow(new IllegalArgumentException("groupName is required"));
        mvc.perform(post("/api/groups").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("groupName is required"));
    }

    @Test
    void unknownLicenseSyncIsNotFound() throws Exception {
        when(sync.sync("missing")).thenThrow(new IllegalArgumentException("License not found"));
        mvc.perform(post("/api/licenses/missing/sync")).andExpect(status().isNotFound());
    }
}
