@author: SakthiBala
Feature : Installer license agreement
  On a computer without QueryGrid Server, the Installer asks the user to read and accept the
  License Agreement. Next is only enabled after "I accept" is selected; Cancel asks for
  confirmation before leaving setup.

  Scenario: License Agreement shows the welcome text and the license
    Given Launch Application
    When the splash screen completes
    Then the screen title should be "License Agreement"
    And I should see the text "Welcome to the QueryGrid Server Installer. QueryGrid Server version 27.1 and its required components will be installed."
    And I should see the text "Please read and accept the License Agreement to continue."
    And the license agreement should show the "QueryGrid Server" license text
    And neither license option should be selected
    And the "Next" button should be disabled
    And the "Cancel" button should be enabled
    Then Close Application

  Scenario: Next is enabled only when the license is accepted
    Given Launch Application
    When the splash screen completes
    And I select the "I disagree the terms of the license agreement." option
    Then the "Next" button should be disabled
    When I select the "I accept the terms of the license agreement." option
    Then the "Next" button should be enabled
    When I select the "I disagree the terms of the license agreement." option
    Then the "Next" button should be disabled
    And the "I accept the terms of the license agreement." option should not be selected
    Then Close Application

  Scenario: Accepting the license continues to Choose the Services
    Given Launch Application
    When the splash screen completes
    And I select the "I accept the terms of the license agreement." option
    And I click the "Next" button
    Then the screen title should be "Choose the Services"
    Then Close Application

  Scenario: Cancelling on the License Agreement and answering No keeps the Installer open
    Given Launch Application
    When the splash screen completes
    And I select the "I accept the terms of the license agreement." option
    And I click the "Cancel" button
    Then the Exit Setup confirmation should be displayed
    When I answer "No" to the Exit Setup confirmation
    Then the Exit Setup confirmation should not be displayed
    And the screen title should be "License Agreement"
    And the "I accept the terms of the license agreement." option should be selected
    Then Close Application
