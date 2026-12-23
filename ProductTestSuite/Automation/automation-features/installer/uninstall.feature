@author: SakthiBala
@installed
Feature : Installer uninstall
  Uninstall loads the existing configuration, warns that every docbase and the whole server
  directory will be deleted, and only starts after the database server superuser connection test
  succeeds. It drops all docbases and the metadata database, removes the server directory and
  returns the Installer to the "not installed" state.

  Scenario: Uninstaller loading screen and database server connection
    Given Launch Application
    And I have opened the "Uninstall" service
    Then the loading screen should show the title "QueryGrid Server Uninstaller" and the text "Fetching Database Server Configurations..."
    When the server configuration has been fetched
    And I click the "Continue" button
    Then the screen title should be "Database Server Connection"
    And I should see the text "Warning: Uninstalling QueryGrid Server will permanently delete all configured docbases and remove the entire server directory from this computer. This action cannot be undone."
    And the "Host name" field should contain "${mysql.host}"
    And the "Port" field should contain "${mysql.port}"
    And the "Also uninstall the Admin Server, Configurator, and QueryGrid Server applications" checkbox should not be checked
    And the "Uninstall" button should be disabled
    When I test the database connection
    Then the connection status should be "Enter the superuser name and password before testing the connection."
    And the "Uninstall" button should be disabled
    When I click the "Previous" button
    Then the screen title should be "Choose the Services"
    Then Close Application

  @mysql
  Scenario: A wrong superuser password keeps Uninstall disabled
    Given Launch Application
    And I have opened the "Uninstall" service
    When the server configuration has been fetched
    And I click the "Continue" button
    And I enter "${mysql.user}" in the "Superuser name" field
    And I enter "wrong-password" in the "Superuser password" field
    And I test the database connection
    Then the connection status should start with "Connection failed:"
    And the "Uninstall" button should be disabled
    Then Close Application

  @mysql @slow
  Scenario: Uninstalling removes QueryGrid Server and returns to a fresh install choice
    Given Launch Application
    And I have opened the "Uninstall" service
    When the server configuration has been fetched
    And I click the "Continue" button
    And I enter "${mysql.user}" in the "Superuser name" field
    And I enter "${mysql.password}" in the "Superuser password" field
    And I test the database connection
    Then the connection status should be "Successfully connected to the database server."
    And the "Uninstall" button should be enabled
    When I click the "Uninstall" button
    Then the screen title should be "Uninstalling QueryGrid Server"
    When I wait for the operation to finish
    Then the progress should show "100%"
    And the progress log should contain "QueryGrid Server has been removed from this computer."
    And the QueryGrid Server folder should have been removed from the sandbox
    And the database server should not have the database "docbase_meta_info"
    When I click the "Back to Home" button
    Then the screen title should be "Choose the Services"
    And the available services should be "Install"
    Then Close Application
