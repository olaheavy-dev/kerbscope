Feature: Durable Vehicle Case File Memory
  As a UK car buyer returning to a vehicle check
  I want Kerbside to persist my vehicle audit snapshots and specialist agent runs
  So that my Vehicle Case File history survives across requests and sessions

  Scenario: Persist vehicle audit and specialist run under one Vehicle Case File
    When I audit vehicle registration "YP17 KRB"
    And I run the assistant with message "Check MOT and mileage history" for registration "YP17 KRB"
    And I look up the persisted case file for registration "YP17 KRB"
    Then the API responds with HTTP 200
    And the persisted case file for "YP17KRB" contains at least 1 specialist run
