Feature: Grounded UK Knowledge Search (RAG)
  As a UK car buyer or owner
  I want Kerbscope to retrieve authoritative UK motoring law and DVSA guidance with verifiable citations
  So that every recommendation links back to an official source

  Scenario: Searching for 30-day rejection rights returns CRA 2015 Section 22 with OGL 3.0 citation
    When I search the knowledge base for "return faulty car within 30 days full refund"
    Then the API responds with HTTP 200
    And the search results include section "CRA 2015 s.22" with licence "OGL-3.0"

  Scenario: Filtering knowledge search to the DVSA MOT Manual returns MOT inspection clauses only
    When I search the "MotManual" collection for "1.1.14 brake disc fractured insecure"
    Then the API responds with HTTP 200
    And the search results include section "MOT 1.1.14" with licence "OGL-3.0"
    And all search results belong to collection "MotManual"

  Scenario: Blank search query is rejected with HTTP 400
    When I search the knowledge base for "   "
    Then the API responds with HTTP 400

  Scenario: Out-of-range TopK is rejected with HTTP 400
    When I search the knowledge base for "Section 99" with topK 50
    Then the API responds with HTTP 400
