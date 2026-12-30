Feature: Durable Vehicle Case File Memory
  As a UK car buyer returning to a vehicle check
  I want Kerbscope to save a car only when I ask, scoped to my account
  So that I find it again without it leaking to other users

  Scenario: Reject unauthenticated case file lookup with HTTP 401
    When I look up the persisted case file for registration "YP17 KRI"
    Then the API responds with HTTP 401

  Scenario: Nothing is saved by a check or a question
    Given I am signed in as dev user "owner-alice"
    When I audit vehicle registration "YP17 KRI"
    And I ask the assistant about "History" with message "Check MOT and mileage history" for registration "YP17 KRI"
    And I look up the persisted case file for registration "YP17 KRI"
    Then the API responds with HTTP 404

  Scenario: Save a car when asked, and isolate it from other users
    Given I am signed in as dev user "owner-alice"
    When I save the car with registration "YP17 KRI"
    Then the API responds with HTTP 200
    When I look up the persisted case file for registration "YP17 KRI"
    Then the API responds with HTTP 200
    And the persisted case file for "YP17KRI" contains exactly 0 specialist run
    Given I am signed in as dev user "owner-bob"
    When I look up the persisted case file for registration "YP17 KRI"
    Then the API responds with HTTP 404
