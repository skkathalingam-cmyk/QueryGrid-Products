@author: SakthiBala
Feature : Installer service selection
  "Choose the Services" offers only the operations that make sense for the computer: Install when
  QueryGrid Server is not installed, Uninstall and Configure when version 27.1 is detected.

  Scenario: Only Install is offered when QueryGrid Server is not installed
    Given Launch Application
    And I have accepted the license agreement
    Then the available services should be "Install"
    And the "Install" service should be selected
    And the "Install" service should be described as "I don't have the application installed on my computer and I want to install it"
    And I should not see the text "QueryGrid Server v27.1 is detected on this computer."
    And the "Previous" button should be enabled
    Then Close Application

  Scenario: Previous returns to the License Agreement
    Given Launch Application
    And I have accepted the license agreement
    When I click the "Previous" button
    Then the screen title should be "License Agreement"
    Then Close Application

  Scenario: Next with Install selected opens the Install wizard
    Given Launch Application
    And I have accepted the license agreement
    When I click the "Next" button
    Then the screen title should be "Install QueryGrid Server"
    Then Close Application

  @installed
  Scenario: Uninstall and Configure are offered when QueryGrid Server is installed
    Given Launch Application
    And the Choose the Services screen is displayed
    Then the available services should be "Uninstall, Configure"
    And the "Uninstall" service should be selected
    And the "Uninstall" service should be described as "I want to delete the app completely"
    And the "Configure" service should be described as "I want to change the configuration of my existing installation"
    And the "Previous" button should not be displayed
    When I choose the "Configure" service
    Then the "Configure" service should be selected
    Then Close Application
