@author: SakthiBala
Feature : Installer install wizard
  The Install wizard collects the server directory, the JDK location and the MySQL database server
  connection. The server directory always ends in a "QueryGrid" folder, a JDK location is required,
  and Install is only enabled after a successful database connection test.

  Scenario: Install overview lists the components and defaults the server directory
    Given Launch Application
    And I have opened the Install wizard
    Then the screen intro should be "The QueryGrid Server Installer will install the following components on this computer."
    And I should see the text "QueryGrid Admin Server"
    And the components to be installed should be listed
    And the "Server Directory" field should contain "C:\QueryGrid"
    And the "Browse" button should be enabled
    And the "Next" button should be enabled
    Then Close Application

  Scenario: Server directory is completed with a QueryGrid folder
    Given Launch Application
    And I have opened the Install wizard
    When I enter "  D:\Products\  " in the "Server Directory" field
    And I click the "Next" button
    Then the screen title should be "Java Location"
    When I click the "Previous" button
    Then the screen title should be "Install QueryGrid Server"
    And the "Server Directory" field should contain "D:\Products\QueryGrid"
    Then Close Application

  Scenario: Server directory already ending in QueryGrid is kept as entered
    Given Launch Application
    And I have opened the Install wizard
    When I enter "D:\Apps\querygrid" in the "Server Directory" field
    And I click the "Next" button
    And I click the "Previous" button
    Then the "Server Directory" field should contain "D:\Apps\querygrid"
    Then Close Application

  Scenario: Browse sets the server directory from the folder picker
    Given Launch Application
    And I have opened the Install wizard
    When I choose the folder "${installer.sandbox}\Picked" in the Browse dialog
    Then the "Server Directory" field should contain "${installer.sandbox}\Picked"
    Then Close Application

  Scenario: JDK location is required before continuing
    Given Launch Application
    And I have opened the Install wizard
    And I have reached the Java Location step with server directory "${installer.sandbox}"
    Then the screen intro should be "Select the folder where a supported Java Development Kit (JDK) is installed."
    And the "JDK location" field placeholder should be "C:\\Program Files\\Java\\jdk-21"
    And the field hint should be "Choose the JDK home folder, not the bin folder."
    And the "Next" button should be disabled
    When I enter "   " in the "JDK location" field
    Then the "Next" button should be disabled
    When I choose the folder "${java.home}" in the Browse dialog
    Then the "JDK location" field should contain "${java.home}"
    And the "Next" button should be enabled
    Then Close Application

  Scenario: Database Server Connection shows the MySQL defaults
    Given Launch Application
    And I have opened the Install wizard
    And I have reached the Java Location step with server directory "${installer.sandbox}"
    And I have reached the Database Server Connection step with JDK "${java.home}"
    Then the "Database type" field should contain "MySQL"
    And the "Database type" field should be read-only
    And the "Host name" field should contain "localhost"
    And the "Port" field should contain "3306"
    And the "MySQL user name" field should contain ""
    And the "MySQL password" field should contain ""
    And the "Install" button should be disabled
    And the connection status should not be displayed
    Then Close Application

  Scenario: Testing the connection without credentials asks for the missing details
    Given Launch Application
    And I have opened the Install wizard
    And I have reached the Java Location step with server directory "${installer.sandbox}"
    And I have reached the Database Server Connection step with JDK "${java.home}"
    When I test the database connection
    Then the connection status should be "Enter the host, port, user name, and password before testing the connection."
    And the connection status should be shown as an error
    And the "Install" button should be disabled
    Then Close Application

  Scenario: Testing the connection against an unreachable server fails
    Given Launch Application
    And I have opened the Install wizard
    And I have reached the Java Location step with server directory "${installer.sandbox}"
    And I have reached the Database Server Connection step with JDK "${java.home}"
    When I enter "127.0.0.1" in the "Host name" field
    And I enter "${mysql.unreachablePort}" in the "Port" field
    And I enter "root" in the "MySQL user name" field
    And I enter "invalid" in the "MySQL password" field
    And I test the database connection
    Then the connection status should start with "Connection failed:"
    And the connection status should be shown as an error
    And the "Install" button should be disabled
    Then Close Application

  @mysql
  Scenario: A successful connection test enables Install and editing a field resets it
    Given Launch Application
    And I have opened the Install wizard
    And I have reached the Java Location step with server directory "${installer.sandbox}"
    And I have reached the Database Server Connection step with JDK "${java.home}"
    When I enter "${mysql.host}" in the "Host name" field
    And I enter "${mysql.port}" in the "Port" field
    And I enter "${mysql.user}" in the "MySQL user name" field
    And I enter "${mysql.password}" in the "MySQL password" field
    And I test the database connection
    Then the connection status should be "Successfully connected to the MySQL server."
    And the "Install" button should be enabled
    When I enter "wrong-password" in the "MySQL password" field
    Then the connection status should not be displayed
    And the "Install" button should be disabled
    Then Close Application

  @mysql
  Scenario: A wrong MySQL password fails the connection test
    Given Launch Application
    And I have opened the Install wizard
    And I have reached the Java Location step with server directory "${installer.sandbox}"
    And I have reached the Database Server Connection step with JDK "${java.home}"
    When I enter "${mysql.host}" in the "Host name" field
    And I enter "${mysql.port}" in the "Port" field
    And I enter "${mysql.user}" in the "MySQL user name" field
    And I enter "wrong-password" in the "MySQL password" field
    And I test the database connection
    Then the connection status should start with "Connection failed:"
    And the "Install" button should be disabled
    Then Close Application

  Scenario: Previous walks back through the wizard keeping the entered values
    Given Launch Application
    And I have opened the Install wizard
    And I have reached the Java Location step with server directory "${installer.sandbox}"
    And I have reached the Database Server Connection step with JDK "${java.home}"
    When I enter "db.example.local" in the "Host name" field
    And I click the "Previous" button
    Then the screen title should be "Java Location"
    And the "JDK location" field should contain "${java.home}"
    When I click the "Next" button
    Then the "Host name" field should contain "db.example.local"
    When I click the "Previous" button
    And I click the "Previous" button
    Then the screen title should be "Install QueryGrid Server"
    When I click the "Previous" button
    Then the screen title should be "Choose the Services"
    Then Close Application
