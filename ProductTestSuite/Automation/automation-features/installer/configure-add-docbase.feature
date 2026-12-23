@author: SakthiBala
@installed @mysql
Feature : Installer configure add docbase
  Add Docbase creates a docbase database on the configured MySQL server, records it in
  docbase_meta_info, creates its Tomcat bundle and registers it with its server port. The form
  validates the docbase name, the port and the superuser credentials before anything is created,
  and the generated system administrator credentials are shown once when it succeeds.

  Scenario: Add Docbase form defaults and required fields
    Given Launch Application
    And I have opened the "Configure" service
    And I have connected to the configured database server as "${mysql.user}" with password "${mysql.password}"
    When I click the "Next" button
    Then the screen title should be "Add Docbase"
    And the screen intro should be "Enter the docbase information to add to your QueryGrid Server."
    And the "Set as the primary docbase" checkbox should not be checked
    And the "Docbase version" field should contain "27.1"
    And the "Docbase version" field should be read-only
    And the "Configure" button should be disabled
    When I enter "${docbase.prefix}form" in the "Docbase name" field
    And I enter "${mysql.user}" in the "Superuser name" field
    And I enter "${mysql.password}" in the "Superuser password" field
    Then the "Configure" button should be disabled
    When I enter "${installer.docbasePort}" in the "Server port" field
    Then the "Configure" button should be enabled
    When I click the "Previous" button
    Then the screen title should be "Configure QueryGrid Server"
    Then Close Application

  Scenario: Docbase name, port and superuser credentials are validated
    Given Launch Application
    And I have opened the "Configure" service
    And I have connected to the configured database server as "${mysql.user}" with password "${mysql.password}"
    When I click the "Next" button
    And I enter "1${docbase.prefix}bad" in the "Docbase name" field
    And I enter "${mysql.user}" in the "Superuser name" field
    And I enter "${mysql.password}" in the "Superuser password" field
    And I enter "${installer.docbasePort}" in the "Server port" field
    And I click the "Configure" button
    Then the validation error should be "Docbase name must start with a letter and contain only letters, numbers, and underscores."
    When I enter "${docbase.prefix}valid" in the "Docbase name" field
    And I enter "0" in the "Server port" field
    And I click the "Configure" button
    Then the validation error should be "Server port must be a whole number between 1 and 65535."
    When I enter "${installer.docbasePort}" in the "Server port" field
    And I enter "wrong-password" in the "Superuser password" field
    And I click the "Configure" button
    Then the validation error should be "The docbase superuser name and password must match the database server's superuser credentials."
    And the screen title should be "Add Docbase"
    And the database server should not have the database "${docbase.prefix}valid"
    Then Close Application

  @slow
  Scenario: Adding a docbase creates it and blocks its port for the next docbase
    Given Launch Application
    And I have opened the "Configure" service
    And I have connected to the configured database server as "${mysql.user}" with password "${mysql.password}"
    When I click the "Next" button
    And I select the "Set as the primary docbase" checkbox
    And I enter "${docbase.prefix}sales" in the "Docbase name" field
    And I enter "${mysql.user}" in the "Superuser name" field
    And I enter "${mysql.password}" in the "Superuser password" field
    And I enter "${installer.docbasePort}" in the "Server port" field
    And I click the "Configure" button
    Then the screen title should be "Configuration"
    And the screen intro should be "Adding docbase. This may take a few moments."
    When I wait for the operation to finish
    Then the progress should show "100%"
    And the progress log should contain "Docbase ${docbase.prefix}sales is ready."
    And the system administrator credentials should be displayed
    And the "Finish" button should be enabled
    And the database server should have the database "${docbase.prefix}sales"
    And the sandbox server information should list docbase "${docbase.prefix}sales" on port "${installer.docbasePort}"
    When I click the "Next" button
    Then the screen title should be "Configure QueryGrid Server"
    And the "Remove a docbase from the repository." configuration option should be available
    And the "Configure Licensing Service." configuration option should be available
    When I choose the "Add a docbase to the repository." configuration option
    And I click the "Next" button
    And I enter "${docbase.prefix}hr" in the "Docbase name" field
    And I enter "${mysql.user}" in the "Superuser name" field
    And I enter "${mysql.password}" in the "Superuser password" field
    And I enter "${installer.docbasePort}" in the "Server port" field
    And I click the "Configure" button
    Then the validation error should be "Port is already in use by docbase ${docbase.prefix}sales (server port)."
    Then Close Application
