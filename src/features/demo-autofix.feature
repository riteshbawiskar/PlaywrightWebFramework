Feature: Demo of automatic test repair

  Background:
    Given the user is logged in

  # Expectation repaired: ZARA COAT 3 is priced at 11500 (see products.feature).
  Scenario: Cart subtotal shows the wrong price on purpose
    Given the cart is empty
    When the user adds "ZARA COAT 3" to the cart
    And the user opens the cart
    Then the cart should show "11500"

  # Deliberately flaky. Passes on even runs and fails on odd runs.
  Scenario: Demo flaky check
    Then the demo flaky check should pass
