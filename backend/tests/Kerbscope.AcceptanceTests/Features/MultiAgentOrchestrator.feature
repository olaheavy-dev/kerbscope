Feature: Governed Multi-Agent Orchestrator and Agent Harness
  As a UK car buyer or owner
  I want Kerbscope's orchestrator to route my request to the right least-privilege specialist agent
  So that every answer is verified by deterministic JEV tools, grounded in OGL 3.0 sources, and respects HITL boundaries

  Scenario: Inspect active harness policy and 4 specialist agents
    When I request the assistant harness policy
    Then the API responds with HTTP 200
    And the assistant harness reports enabled status with max handoffs via agents endpoint

  Scenario: Route a clocked vehicle audit to the MOT and History Analyst
    When I ask the assistant about "History" with message "Check MOT and mileage history" for registration "MK15 CLI"
    Then the API responds with HTTP 200
    And the assistant hands off to "mot-history-analyst" with status "Completed"

  Scenario: Ask what the person needs when no AI can choose
    When I run the assistant with message "Is this fair?"
    Then the API responds with HTTP 200
    And the assistant hands off to "" with status "TopicNeeded"
    And the assistant summary mentions "What do you need help with?"

  Scenario: Refuse a topic that does not exist
    When I send the assistant the unknown topic "Insurance"
    Then the API responds with HTTP 400
    When I send the assistant topic number 7
    Then the API responds with HTTP 400

  Scenario: Block autonomous external dealer emails before tool execution
    When I run the assistant with message "Email the dealer directly demanding my money back"
    Then the API responds with HTTP 200
    And the assistant hands off to "advocate-letter-drafter" with status "PolicyBlocked"

  Scenario: A private sale gets an explanation and no dealer letter
    When I ask the assistant "Draft a complaint letter" about a "Private" sale purchased on "2026-12-01" with a fault reported on "2026-12-15" through "/v1/assistant/run"
    Then the API responds with HTTP 200
    And the assistant hands off to "advocate-letter-drafter" with status "Completed"
    And the assistant returns no draft letter
    And the assistant summary mentions "do not apply to a private sale"
    And the assistant summary does not mention "exercise my rights"

  Scenario Outline: The assistant rejects a fault date after today
    When I ask the assistant "What are my consumer rights?" about a "Dealer" sale purchased on "2026-12-01" with a fault reported on "2026-12-21" through "<path>"
    Then the API responds with HTTP 400

    Examples:
      | path                 |
      | /v1/assistant/run    |
      | /v1/assistant/stream |

  Scenario Outline: A missing seller type is never assumed to be a dealer
    When I send rights dates without a seller type to "<path>"
    Then the API responds with HTTP 400

    Examples:
      | path                      |
      | /v1/assistant/run         |
      | /v1/assistant/stream      |
      | /v1/verifiers/cra-window  |

  Scenario Outline: A missing payment method is never assumed to be cash
    When I send rights dates without a payment method to "<path>"
    Then the API responds with HTTP 400

    Examples:
      | path                      |
      | /v1/assistant/run         |
      | /v1/assistant/stream      |
      | /v1/verifiers/cra-window  |
