@author: SakthiBala
Feature : Installer launch and splash screen
  The QueryGrid Server Installer opens with a branded splash screen showing the product name,
  version and a progress bar. When it finishes, the Installer shows the License Agreement on a
  computer without QueryGrid Server, or goes straight to "Choose the Services" when QueryGrid
  Server 27.1 is already installed.

  Scenario: Splash screen shows the product branding and progress
    Given Launch Application
    Then the splash screen should show the title "QueryGrid Server" and version "v27.1"
    And the splash progress bar should advance
    Then Close Application

  Scenario: Installer window is fixed size, titled and has no menu bar
    Given Launch Application
    Then the window title should be "QueryGrid Server Installer"
    And the application window should be 1000 by 700 and not resizable
    And the application window should not have a menu bar
    Then Close Application

  Scenario: Splash screen leads to the License Agreement when QueryGrid Server is not installed
    Given Launch Application
    When the splash screen completes
    Then the screen title should be "License Agreement"
    And the sidebar should show "QueryGrid", "Server Installer" and "v27.1"
    Then Close Application

  @installed
  Scenario: Splash screen skips the License Agreement when QueryGrid Server is installed
    Given Launch Application
    When the splash screen completes
    Then the screen title should be "Choose the Services"
    And the screen intro should be "QueryGrid Server v27.1 is detected on this computer."
    Then Close Application
