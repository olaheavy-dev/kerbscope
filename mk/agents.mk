# The rules for coding agents work for every maker's agent, auto-included by Makefile.

CHECKS += check-agent-rules

.PHONY: check-agent-rules

check-agent-rules: ## Fail if AGENTS.md leaves out a rules file, or a rule asks for one maker's model
	@python3 -B -m unittest discover -q -s tools -p 'test_check_agent_rules.py'
	@tools/check_agent_rules.py
