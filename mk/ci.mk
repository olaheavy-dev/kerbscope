# The parts that CI runs at the same time (.github/workflows/ci.yml), auto-included by Makefile.
# Together they are `make check`, which still runs everything in turn on a computer.

CHECKS += check-browser-parts

.PHONY: check-browser-parts check-without-browsers e2e-part

check-browser-parts: ## Fail if CI leaves out a part of the browser tests
	@tools/check_browser_parts.py

check-without-browsers: ## CI: every check except the browser tests, which run in their own jobs
	@$(MAKE) check E2E_DOCKER= E2E='@echo "browser tests: run in their own CI jobs (make e2e-part)"'

# SUITE is chrome or safari. PART is one part of the suite, such as 1/3.
e2e-part: ## CI: one part of the browser tests, e.g. make e2e-part SUITE=chrome PART=1/3
	@case "$(SUITE)" in chrome | safari) ;; *) echo "Set SUITE to chrome or safari." >&2; exit 1 ;; esac
	@[[ "$(PART)" =~ ^[1-9]/[1-9]$$ ]] || { echo "Set PART, such as 1/3." >&2; exit 1; }
	$(FRONTEND) build
	$(FRONTEND) e2e:docker $(if $(filter safari,$(SUITE)),--config playwright.safari.config.ts) --shard=$(PART)
