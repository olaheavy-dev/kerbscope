Feature: Model Context Protocol (MCP) Server Discovery
  As an AI agent host or MCP Inspector client
  I want to discover Kerbscope's Streamable HTTP MCP endpoint and allowlisted read-only tools
  So that agents can call deterministic vehicle data and JEV verification tools safely

  Scenario: Query MCP server status and allowlisted tools
    When I request the MCP server status
    Then the API responds with HTTP 200
    And the MCP server advertises transport "Streamable HTTP" at "/mcp" with 7 allowlisted tools
