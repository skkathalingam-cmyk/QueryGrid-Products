@author: SakthiBala
@installed
Feature : Installer configure server
  Configure loads the existing QueryGrid Server configuration, shows it, and asks for the database
  server superuser credentials (host and port come from the configuration) before offering the
  configuration options: add a docbase, remove a docbase or configure the Licensing Service.

  Scenario: Configurator loading screen and server configuration information
    Given Launch Application
    And I have opened the "Configure" service
    Then the loading screen should show the title "QueryGrid Server Configurator" and the text "Fetching Database Server Configurations..."
    When the server configuration has been fetched
    Then the server details should include "Server Version: 27.1"
    And the server details should include "Java Path: ${java.home}"
    And the server details should include "Database Type: mysql"
    And the server details should include "Database Host: ${mysql.host}"
    And the server details should include "Database Port: ${mysql.port}"
    And I should see the text "No docbases have been configured yet."
    And the "Continue" button should be enabled
    Then Close Application

  Scenario: Database server connection is prefilled from the configuration
    Given Launch Application
    And I have opened the "Configure" service
    When the server configuration has been fetched
    And I click the "Continue" button
    Then the screen title should be "Database Server Connection"
    And the screen intro should be "Enter the Superuser credentials for the Database Server loaded from your existing configuration."
    And the "Host name" field should contain "${mysql.host}"
    And the "Host name" field should be read-only
    And the "Port" field should contain "${mysql.port}"
    And the "Port" field should be read-only
    And the "Superuser name" field should be editable
    And the "Next" button should be disabled
    When I test the database connection
    Then the connection status should be "Enter the superuser name and password before testing the connection."
    And the "Next" button should be disabled
    When I click the "Previous" button
    Then the screen title should be "Choose the Services"
    Then Close Application

  @mysql
  Scenario: A wrong superuser password fails the connection test
    Given Launch Application
    And I have opened the "Configure" service
    When the server configuration has been fetched
    And I click the "Continue" button
    And I enter "${mysql.user}" in the "Superuser name" field
    And I enter "wrong-password" in the "Superuser password" field
    And I test the database connection
    Then the connection status should start with "Connection failed:"
    And the "Next" button should be disabled
    Then Close Application

  @mysql
  Scenario: Configuration options without any docbase
    Given Launch Application
    And I have opened the "Configure" service
    And I have connected to the configured database server as "${mysql.user}" with password "${mysql.password}"
    Then the screen intro should be "Select a configuration option for your QueryGrid Server."
    And the "Add a docbase to the repository." configuration option should be selected
    And the "Remove a docbase from the repository." configuration option should be unavailable
    And the "Configure Licensing Service." configuration option should be unavailable
    When I click the "Previous" button
    Then the screen title should be "Database Server Connection"
    Then Close Application
