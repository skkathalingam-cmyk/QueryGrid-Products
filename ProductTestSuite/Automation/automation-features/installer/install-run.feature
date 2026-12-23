@author: SakthiBala
Feature : Installer installation run
  Install verifies the bundled Admin Server setup applications against the packaged checksum
  manifest before anything is installed. When the manifest is missing, the installation stops,
  reports the failure, rolls back and offers Back to Home or Close.

  @mysql
  Scenario: Installation fails safely when the checksum manifest is missing
    Given Launch Application
    And the Installer package does not contain the Admin Server checksum manifest
    And I have opened the Install wizard
    And I have reached the Java Location step with server directory "${installer.sandbox}"
    And I have reached the Database Server Connection step with JDK "${java.home}"
    When I enter "${mysql.host}" in the "Host name" field
    And I enter "${mysql.port}" in the "Port" field
    And I enter "${mysql.user}" in the "MySQL user name" field
    And I enter "${mysql.password}" in the "MySQL password" field
    And I test the database connection
    And I click the "Install" button
    Then the screen title should be "Installation"
    When I wait for the operation to finish
    Then the progress should be marked as failed
    And the progress error should start with "Installation failed: The Admin Server checksum manifest could not be read"
    And the "Back to Home" button should be enabled
    And the "Close" button should be enabled
    And the "Previous" button should not be displayed
    When I click the "Back to Home" button
    Then the screen title should be "Choose the Services"
    And the available services should be "Install"
    Then Close Application

  @mysql
  Scenario: Close after a failed installation exits without confirmation
    Given Launch Application
    And the Installer package does not contain the Admin Server checksum manifest
    And I have opened the Install wizard
    And I have reached the Java Location step with server directory "${installer.sandbox}"
    And I have reached the Database Server Connection step with JDK "${java.home}"
    When I enter "${mysql.host}" in the "Host name" field
    And I enter "${mysql.port}" in the "Port" field
    And I enter "${mysql.user}" in the "MySQL user name" field
    And I enter "${mysql.password}" in the "MySQL password" field
    And I test the database connection
    And I click the "Install" button
    And I wait for the operation to finish
    Then the progress should be marked as failed
    When I click the "Close" button to leave the Installer
    Then the application should exit
    Then Close Application
