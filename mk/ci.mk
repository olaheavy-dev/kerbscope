# The parts that CI runs at the same time (.github/workflows/ci.yml), auto-included by Makefile.
# Together they are `make check`, which still runs everything in turn on a computer.

CHECKS += check-ci-workflows

.PHONY: check-ci-workflows check-without-browsers e2e-part

check-ci-workflows: ## Fail if CI leaves out a browser part or the limit for a stuck download, or if another job can publish
	@if [ -n "$(CI)" ] || docker compose version >/dev/null 2>&1; then python3 -B -m unittest discover -q -s tools -p 'test_check_ci.py'; fi
	@tools/check_ci.py

check-without-browsers: ## CI: every check except the browser tests, which run in their own jobs
	@$(MAKE) check E2E_DOCKER= E2E='@echo "browser tests: run in their own CI jobs (make e2e-part)"'

# How many tests each of six groups gets, so that the groups take about the same time (#646). Without it each group
# gets about the same number of tests, in whole files, and the slow ones come together. Playwright reads it as PWTEST_SHARD_WEIGHTS. That
# name is in Playwright's code and not in its documentation: if a new version drops it, the groups are equal again
# and every test still runs once. The numbers are worked out from the time of each test in run 53148228145 of
# 1 January 2027, so that the slowest group is as quick as the order of the files allows. The plan says how to work them out again:
# docs/superpowers/plans/2027-01-01-even-browser-groups.md. tools/check_ci.py fails if a list has the wrong length,
# and a test fails if this recipe no longer hands the list to Playwright.
WEIGHTS_chrome_6 := 348:271:390:248:232:317
WEIGHTS_safari_6 := 195:181:131:106:147:148

# SUITE is chrome or safari. PART is one part of the suite, such as 1/3.
e2e-part: ## CI: one part of the browser tests, e.g. make e2e-part SUITE=chrome PART=1/3
	@case "$(SUITE)" in chrome | safari) ;; *) echo "Set SUITE to chrome or safari." >&2; exit 1 ;; esac
	@[[ "$(PART)" =~ ^[1-9]/[1-9]$$ ]] || { echo "Set PART, such as 1/3." >&2; exit 1; }
	$(FRONTEND) build
	PWTEST_SHARD_WEIGHTS=$(WEIGHTS_$(SUITE)_$(lastword $(subst /, ,$(PART)))) $(FRONTEND) e2e:docker $(if $(filter safari,$(SUITE)),--config playwright.safari.config.ts) --shard=$(PART)
