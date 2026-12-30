# The whole app in containers (#167), auto-included by Makefile. Only check-production is part of `make check`:
# the others build the images and need Docker. The tests have their own Compose projects, and remove what they
# made when they end.

CHECKS += check-production

CONTAINERS_PROJECT := $(or $(KERBSCOPE_CONTAINERS_PROJECT),kerbscope-containers)

.PHONY: check-production check-production-live measure-memory e2e-containers check-images

check-production: ## Fail if compose.production.yaml breaks a rule: no ports, memory limits, keys as files (uses a stand-in for the release)
	@bash tools/test_release.sh
	@if [ -n "$(CI)" ] || docker compose version >/dev/null 2>&1; then tools/check_production.py && python3 -B -m unittest discover -q -s tools -p test_check_production.py; \
	else echo "check-production: skipped (Docker Compose not found)"; fi

# API_IMAGE and WEB_IMAGE are images that exist on this computer.
check-production-live: ## Start the production Compose file with made-up keys: make check-production-live API_IMAGE=... WEB_IMAGE=...
	tools/check_production.py --images "$(API_IMAGE)" "$(WEB_IMAGE)"

measure-memory: ## Measure both servers inside their memory limits, in a few minutes (docs/architecture/PRODUCTION.md)
	tools/measure-memory.sh

check-images: ## Prove that a key file on this computer cannot get into an image (made-up files, in a copy)
	python3 tools/check_images.py

e2e-containers: check-images ## The production file with made-up keys, then the pages, the API and Postgres in containers with a browser test
	trap 'docker compose -p $(CONTAINERS_PROJECT) down --volumes; \
		docker image rm --force $(CONTAINERS_PROJECT)-api $(CONTAINERS_PROJECT)-web' EXIT; \
	docker compose -p $(CONTAINERS_PROJECT) build web api; \
	$(MAKE) check-production-live API_IMAGE=$(CONTAINERS_PROJECT)-api WEB_IMAGE=$(CONTAINERS_PROJECT)-web; \
	KERBSCOPE_CONTAINERS_PROJECT=$(CONTAINERS_PROJECT) $(FRONTEND) e2e:docker --config playwright.containers.config.ts
