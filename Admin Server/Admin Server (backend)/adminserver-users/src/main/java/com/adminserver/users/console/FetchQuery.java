package com.adminserver.users.console;

import com.adminserver.users.service.EntityModel;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public record FetchQuery(EntityModel model, List<Condition> conditions, int limit) {
    private static final Pattern LIMIT = Pattern.compile("(?i)\\s+LIMIT\\s+(\\d+)\\s*$");
    private static final Pattern CONDITION = Pattern.compile(
            "([A-Za-z_][A-Za-z0-9_]*)\\s*(=|!=|<>)\\s*('(?:[^']|'')*'|[A-Za-z0-9_@.:/+-]+)");
    private static final Pattern AND = Pattern.compile("(?i)\\s+AND\\s+");

    public record Condition(String field, String operator, String value) {
    }

    public static FetchQuery parse(String input) {
        String[] parts = input.trim().split("\\s+", 2);
        EntityModel model = EntityModel.from(parts[0]);
        String expression = parts.length == 2 ? parts[1].trim() : "";
        int limit = 1;
        Matcher limitMatcher = LIMIT.matcher(" " + expression);
        if (limitMatcher.find()) {
            limit = Integer.parseInt(limitMatcher.group(1));
            expression = (" " + expression).substring(0, limitMatcher.start()).trim();
        }
        if (limit < 1 || limit > 100) {
            throw new IllegalArgumentException("LIMIT must be between 1 and 100");
        }
        if (expression.regionMatches(true, 0, "where ", 0, 6)) {
            expression = expression.substring(6).trim();
            if (expression.isEmpty()) { throw new IllegalArgumentException("WHERE requires a condition"); }
        }
        List<Condition> conditions = new ArrayList<>();
        int position = 0;
        while (position < expression.length()) {
            Matcher matcher = CONDITION.matcher(expression).region(position, expression.length());
            if (!matcher.lookingAt()) {
                throw new IllegalArgumentException("Use field = 'value' or field != 'value', joined with AND");
            }
            String field = model.field(matcher.group(1));
                if (field.equals("password") || field.equals("userSet")
                    || field.equals("licenseId") || field.equals("licenseSet")) {
                throw new IllegalArgumentException("This field cannot be used in fetch conditions");
            }
            String value = matcher.group(3);
            if (value.startsWith("'")) {
                value = value.substring(1, value.length() - 1).replace("''", "'");
            }
            conditions.add(new Condition(field, matcher.group(2), value));
            position = matcher.end();
            if (expression.substring(position).isBlank()) { break; }
            Matcher conjunction = AND.matcher(expression).region(position, expression.length());
            if (!conjunction.lookingAt() || conjunction.end() == expression.length()) {
                throw new IllegalArgumentException("Only AND-separated field conditions are supported");
            }
            position = conjunction.end();
        }
        return new FetchQuery(model, List.copyOf(conditions), limit);
    }
}