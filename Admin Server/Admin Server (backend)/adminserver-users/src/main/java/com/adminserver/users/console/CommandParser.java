package com.adminserver.users.console;

import java.util.Arrays;

public final class CommandParser {
    private CommandParser() {
    }

    public static String[] extractCommand(String command) {
        if (command == null || command.isBlank()) {
            throw new IllegalArgumentException("Command must not be empty");
        }
        return Arrays.stream(command.split(";"))
                .map(String::trim).filter(value -> !value.isEmpty()).toArray(String[]::new);
    }

    public static String[] extractInput(String input) {
        String[] tokens = input.split(",", 4);
        for (int index = 0; index < tokens.length; index++) {
            tokens[index] = tokens[index].trim();
        }
        return tokens;
    }
}