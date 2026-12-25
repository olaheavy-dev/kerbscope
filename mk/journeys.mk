# Whole journeys: a browser, the page and the real API with its sample cars, auto-included by Makefile.
# On CI they run in backend-dotnet.yml, the one job with the .NET SDK.

CHECKS += check-journeys

.PHONY: check-journeys e2e-journeys

check-journeys: check-dotnet check-nextjs ## Whole journeys from the browser to the API (locally with E2E_DOCKER=1)
	$(if $(and $(E2E_DOCKER),$(if $(GITHUB_ACTIONS),,1)),$(FRONTEND) e2e:docker --config playwright.journeys.config.ts,@echo "check-journeys: runs in backend-dotnet.yml on CI, or with E2E_DOCKER=1 (make e2e-journeys runs it alone)")

e2e-journeys: build-backend build-frontend ## Run only the whole journeys, against fresh builds
	$(FRONTEND) e2e:docker --config playwright.journeys.config.ts
