@author: SakthiBala
@installed @mysql @slow
Feature : Installer configure licensing service and remove docbase
  A docbase can be dedicated to the Licensing Service on its own port (its repository records are
  cleared and the port is recorded for it). A docbase can also be removed after authenticating with
  its superuser password, which drops its database and removes it from the configuration.

  Scenario: Configuring the Licensing Service on a docbase
    Given Launch Application
    And I have opened the "Configure" service
    And I have connected to the configured database server as "${mysql.user}" with password "${mysql.password}"
    And I have added the docbase "${docbase.prefix}lic" on server port "${installer.docbasePort}" as "${mysql.user}" with password "${mysql.password}"
    When I choose the "Configure Licensing Service." configuration option
    And I click the "Next" button
    Then the screen title should be "Configure Licensing Service"
    And the screen intro should be "Select the docbase to configure for the Licensing Service. The Licensing Service needs a dedicated docbase."
    And the docbase "${docbase.prefix}lic" should be offered
    And the "Configure Licensing Service" button should be disabled
    When I select the docbase "${docbase.prefix}lic"
    Then the "Licensing Service port" field should contain "8443"
    And the warning "Warning: Configuring the Licensing Services will delete all the existing objects from the repository. This action cannot be reversed." should be displayed
    When I enter "70000" in the "Licensing Service port" field
    And I click the "Configure Licensing Service" button
    Then the validation error should be "Licensing Service port must be a whole number between 1 and 65535."
    When I enter "${installer.docbasePort}" in the "Licensing Service port" field
    And I click the "Configure Licensing Service" button
    Then the validation error should be "Port ${installer.docbasePort} is already in use by docbase ${docbase.prefix}lic (server port)."
    When I enter "${installer.lsPort}" in the "Licensing Service port" field
    And I click the "Configure Licensing Service" button
    Then the screen intro should be "Configuring Licensing Service. This may take a few moments."
    When I wait for the operation to finish
    Then the progress should show "100%"
    And the sandbox server information should mark docbase "${docbase.prefix}lic" as licensing on port "${installer.lsPort}"
    When I click the "Next" button
    And I choose the "Configure Licensing Service." configuration option
    And I click the "Next" button
    Then I should see the text "All available docbases are already configured for the Licensing Service."
    Then Close Application

  Scenario: Removing a docbase requires its superuser password
    Given Launch Application
    And I have opened the "Configure" service
    And I have connected to the configured database server as "${mysql.user}" with password "${mysql.password}"
    And I have added the docbase "${docbase.prefix}old" on server port "${installer.docbasePort}" as "${mysql.user}" with password "${mysql.password}"
    When I choose the "Remove a docbase from the repository." configuration option
    And I click the "Next" button
    Then the screen title should be "Remove Docbase"
    And the screen intro should be "Select the docbase you want to remove from your QueryGrid Server."
    And the docbase "${docbase.prefix}old" should be offered
    And the "Remove" button should be disabled
    When I select the docbase "${docbase.prefix}old"
    Then the warning "Warning: Removing this docbase will permanently delete all objects and data configured in it. This action cannot be reversed." should be displayed
    And the "Docbase superuser name" field should contain "${mysql.user}"
    And the "Docbase superuser name" field should be read-only
    And the "Remove" button should be disabled
    When I enter "wrong-password" in the "Docbase superuser password" field
    And I click the "Remove" button
    And I wait for the operation to finish
    Then the progress should be marked as failed
    And the progress error should start with "Configuration failed: Docbase authentication failed:"
    And the database server should have the database "${docbase.prefix}old"
    When I click the "Back" button
    Then the screen title should be "Configure QueryGrid Server"
    When I choose the "Remove a docbase from the repository." configuration option
    And I click the "Next" button
    And I select the docbase "${docbase.prefix}old"
    And I enter "${mysql.password}" in the "Docbase superuser password" field
    And I click the "Remove" button
    Then the screen intro should be "Removing docbase. This may take a few moments."
    When I wait for the operation to finish
    Then the progress should show "100%"
    And the database server should not have the database "${docbase.prefix}old"
    And the sandbox server information should not list docbase "${docbase.prefix}old"
    When I click the "Next" button
    Then the "Remove a docbase from the repository." configuration option should be unavailable
    Then Close Application
