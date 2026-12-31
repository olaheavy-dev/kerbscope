Feature: UK Consumer Rights Act 2015 Eligibility
  As a UK car buyer dealing with a post-purchase fault
  I want Kerbscope to verify my exact statutory window deterministically
  So that I never receive inaccurate legal guidance

  Scenario: Dealer purchase on PCP within 30 days grants short-term right to reject
    When I check CRA eligibility for a "Dealer" sale paid via "PcpFinance" purchased on "2026-11-26" with a fault reported on "2026-12-14"
    Then the API responds with HTTP 200
    And the CRA tier is "ShortTermRightToReject"
    And credit card liability is "NotCreditCard"

  Scenario: Dealer purchase 182 days ago remains inside six calendar months
    When I check CRA eligibility for a "Dealer" sale paid via "Cash" purchased on "2026-05-01" with a fault reported on "2026-10-30"
    Then the API responds with HTTP 200
    And the CRA tier is "SixMonthRepairOrReplace"
    And credit card liability is "NotCreditCard"

  Scenario: Private sale is excluded from dealer remedies
    When I check CRA eligibility for a "Private" sale paid via "Cash" purchased on "2026-12-01" with a fault reported on "2026-12-10"
    Then the API responds with HTTP 200
    And the CRA tier is "PrivateSaleExcluded"
    And no credit card liability is assessed

  Scenario: Fault reported before purchase date returns HTTP 400
    When I check CRA eligibility for a "Dealer" sale paid via "Cash" purchased on "2026-12-14" with a fault reported on "2026-12-01"
    Then the API responds with HTTP 400

  Scenario: Old dealer purchase reports expired 30-day window while retaining six-month presumption
    When I check CRA eligibility for a "Dealer" sale paid via "Cash" purchased on "2026-01-01" with a fault reported on "2026-01-10"
    Then the API responds with HTTP 200
    And the CRA tier is "SixMonthRepairOrReplace"
    And the CRA summary mentions "window ended on 2026-01-31"
    And the CRA summary mentions "presumed present on the day of delivery"

  Scenario: Fault date after today returns HTTP 400
    When I check CRA eligibility for a "Dealer" sale paid via "Cash" purchased on "2026-12-01" with a fault reported on "2026-12-21"
    Then the API responds with HTTP 400

  Scenario: An unknown seller type is never treated as a dealer
    When I check CRA eligibility with the seller type sent as the number 99
    Then the API responds with HTTP 400

  Scenario Outline: Credit card liability follows the Section 75 cash price limits
    When I check CRA eligibility for a credit card purchase with a cash price of "<price>"
    Then the API responds with HTTP 200
    And credit card liability is "<liability>"

    Examples:
      | price    | liability     |
      | 100.00   | OutsideLimits |
      | 100.01   | Applies       |
      | 30000.00 | Applies       |
      | 30000.01 | OutsideLimits |

  Scenario: A cash price that is not positive is rejected
    When I check CRA eligibility for a credit card purchase with a cash price of "0"
    Then the API responds with HTTP 400
