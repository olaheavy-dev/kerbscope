Feature: UK Vehicle Registration Audit
  As a UK used-car buyer
  I want to submit a UK registration plate in a POST request body
  So that Kerbscope verifies ULEZ compliance and odometer clocking deterministically

  Scenario: Clean Euro 6 petrol car passes ULEZ with zero clocking
    When I audit vehicle registration "YP17 KRI"
    Then the API responds with HTTP 200
    And the vehicle is marked ULEZ compliant
    And the ULEZ status is "Compliant"
    And the MOT history was read
    And mileage clocking is not detected

  Scenario: Clocked Euro 5 diesel car flags both clocking and ULEZ
    When I audit vehicle registration "MK15 CLI"
    Then the API responds with HTTP 200
    And the vehicle is marked not ULEZ compliant
    And the ULEZ status is "NotCompliant"
    And mileage clocking is detected

  Scenario: Unknown registration returns HTTP 404
    When I audit vehicle registration "ZZ99 ZZZ"
    Then the API responds with HTTP 404
    And the error says "This copy of Kerbscope has only a few sample cars"

  Scenario: Blank registration is rejected with HTTP 400
    When I audit vehicle registration "   "
    Then the API responds with HTTP 400
