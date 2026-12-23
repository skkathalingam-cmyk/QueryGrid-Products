@author: SakthiBala
Feature : Installer exit confirmation
  Leaving setup (window close button, Alt+F4 or any Cancel button) always shows the in-app
  "Exit Setup?" confirmation. No returns to the same screen with the entered values kept; Yes
  closes the Installer.

  Scenario: Closing the window and answering No keeps the Installer open
    Given Launch Application
    When the splash screen completes
    And I request to close the application window
    Then the Exit Setup confirmation should be displayed
    When I answer "No" to the Exit Setup confirmation
    Then the Exit Setup confirmation should not be displayed
    And the screen title should be "License Agreement"
    Then Close Application

  Scenario: Closing the window and answering Yes exits the Installer
    Given Launch Application
    When the splash screen completes
    And I request to close the application window
    Then the Exit Setup confirmation should be displayed
    When I answer "Yes" to the Exit Setup confirmation
    Then the application should exit
    Then Close Application

  Scenario: Closing the window during the splash screen and answering No continues setup
    Given Launch Application
    When I request to close the application window
    Then the Exit Setup confirmation should be displayed
    When I answer "No" to the Exit Setup confirmation
    And the splash screen completes
    Then the screen title should be "License Agreement"
    Then Close Application

  Scenario: Cancel on Choose the Services and answering Yes exits the Installer
    Given Launch Application
    And I have accepted the license agreement
    When I click the "Cancel" button
    Then the Exit Setup confirmation should be displayed
    When I answer "Yes" to the Exit Setup confirmation
    Then the application should exit
    Then Close Application

  Scenario: Cancel in the Install wizard and answering No keeps the entered values
    Given Launch Application
    And I have opened the Install wizard
    When I enter "D:\Products" in the "Server Directory" field
    And I click the "Cancel" button
    Then the Exit Setup confirmation should be displayed
    When I answer "No" to the Exit Setup confirmation
    Then the screen title should be "Install QueryGrid Server"
    And the "Server Directory" field should contain "D:\Products"
    Then Close Application

  @installed
  Scenario: Cancel on the Server Configuration Information screen asks for confirmation
    Given Launch Application
    And I have opened the "Configure" service
    When the server configuration has been fetched
    And I click the "Cancel" button
    Then the Exit Setup confirmation should be displayed
    When I answer "Yes" to the Exit Setup confirmation
    Then the application should exit
    Then Close Application
