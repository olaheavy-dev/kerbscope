Feature: Durable Vehicle Case File Memory
  As a UK car buyer returning to a vehicle check
  I want Kerbscope to persist my vehicle audit snapshots and specialist agent runs scoped to my account
  So that my Vehicle Case File history survives across sessions without leaking to other users

  Scenario: Reject unauthenticated case file lookup with HTTP 401
    When I look up the persisted case file for registration "YP17 KRI"
    Then the API responds with HTTP 401

  Scenario: Persist owner-scoped vehicle audit and specialist run and isolate from other users
    Given I am signed in as dev user "owner-alice"
    When I audit vehicle registration "YP17 KRI"
    And I ask the assistant about "History" with message "Check MOT and mileage history" for registration "YP17 KRI"
    And I ask an unclear question "Is this fair?" for registration "YP17 KRI" at "/v1/assistant/run"
    And I ask an unclear question "Is this fair?" for registration "YP17 KRI" at "/v1/assistant/stream"
    And I look up the persisted case file for registration "YP17 KRI"
    Then the API responds with HTTP 200
    And the persisted case file for "YP17KRI" contains exactly 1 specialist run
    Given I am signed in as dev user "owner-bob"
    When I look up the persisted case file for registration "YP17 KRI"
    Then the API responds with HTTP 404
