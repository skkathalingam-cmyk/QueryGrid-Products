package com.adminserver.users.console;

import java.util.LinkedHashMap;
import java.util.Map;

public class CommandContext {
    private String entityModel;
    private final Map<String, String> modelAttributes = new LinkedHashMap<>();

    public void setEntityModel(String entity) {
        clear();
        entityModel = entity;
    }

    public void setModelAttributes(String key, String value) { modelAttributes.put(key, value); }
    public String getEntityModel() { return entityModel; }
    public Map<String, String> getModelAttributes() { return Map.copyOf(modelAttributes); }
    public void clear() {
        entityModel = null;
        modelAttributes.clear();
    }

    public void clearAttributes() { modelAttributes.clear(); }

}