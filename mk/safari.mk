# The home page and car window tests in Safari's engine (WebKit), auto-included by Makefile.
# mk/nextjs.mk belongs to the house template, so this project's own check lives here.

CHECKS += check-safari

.PHONY: check-safari e2e-safari

# Like the screenshots, this needs Playwright's Linux image: always on CI, locally with E2E_DOCKER=1.
check-safari: check-nextjs ## Home page and car window tests in Safari's engine (CI, or E2E_DOCKER=1)
	$(if $(E2E_DOCKER),$(FRONTEND) e2e:docker --config playwright.safari.config.ts,@echo "check-safari: runs on CI, or with E2E_DOCKER=1 (make e2e-safari runs it alone)")

e2e-safari: build-frontend ## Run only the Safari tests, against a fresh production build
	$(FRONTEND) e2e:docker --config playwright.safari.config.ts
