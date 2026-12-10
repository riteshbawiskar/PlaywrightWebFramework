Feature: Demo of automatic test repair

  Background:
    Given the user is logged in

  # Deliberately wrong expected value. CI fails here until the expectation is fixed.
  Scenario: Cart subtotal shows the wrong price on purpose
    Given the cart is empty
    When the user adds "ZARA COAT 3" to the cart
    And the user opens the cart
    Then the cart should show "99999"

  # Deliberately flaky. Passes on even runs and fails on odd runs.
  Scenario: Demo flaky check
    Then the demo flaky check should pass
