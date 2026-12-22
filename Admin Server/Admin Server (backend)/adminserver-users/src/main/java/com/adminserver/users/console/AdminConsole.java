package com.adminserver.users.console;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.stereotype.Component;

import java.io.Console;
import java.util.Scanner;

@Component
@ConditionalOnProperty(name = "adminserver.console.enabled", havingValue = "true")
public class AdminConsole implements ApplicationRunner {
    private final CommandExecutor executor;
    private final ConfigurableApplicationContext application;

    public AdminConsole(CommandExecutor executor, ConfigurableApplicationContext application) {
        this.executor = executor;
        this.application = application;
    }

    @Override
    public void run(ApplicationArguments arguments) {
        Console console = System.console();
        Scanner input = console == null ? new Scanner(System.in) : null;
        try {
            while (true) {
                String command;
                if (console != null) {
                    char[] characters = console.readPassword("admin> ");
                    if (characters == null) { break; }
                    command = new String(characters);
                    java.util.Arrays.fill(characters, '\0');
                } else {
                    if (!input.hasNextLine()) { break; }
                    command = input.nextLine();
                }
                if (command.isBlank()) { continue; }
                System.out.println(executor.execute(command));
                if (command.trim().equals("exit") || command.trim().equals("exit;")) { break; }
            }
        } finally {
            executor.resetSession();
            application.close();
        }
    }
}