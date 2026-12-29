# Optional reports only. Neither target is a prerequisite of check.
.PHONY: coverage-frontend coverage-backend

coverage-frontend: ## Website: show untested lines and write frontend/coverage/index.html
	$(FRONTEND) exec vitest run --coverage.enabled --coverage.provider=v8 \
		--coverage.include='src/**/*.{ts,tsx}' --coverage.exclude='**/*.d.ts' \
		--coverage.reporter=text --coverage.reporter=html --coverage.reporter=lcovonly

coverage-backend: ## API: show lines missed by both the unit and acceptance tests
	@python3 -B -m unittest discover -q -s tools -p test_coverage_lines.py
	@set -eu; reports=$$(mktemp -d); trap 'rm -rf "$$reports"' EXIT; \
	for suite in UnitTests AcceptanceTests; do \
		dotnet test "backend/tests/Kerbscope.$$suite" -c Release \
			--collect:"XPlat Code Coverage;Format=lcov;Include=[Kerbscope.*]*" \
			--results-directory "$$reports/$$suite"; \
	done; \
	python3 tools/coverage_lines.py "$$reports"
