# The whole app in containers (#167), auto-included by Makefile. Not part of `make check`: it builds the
# images and needs Docker. The test has its own Compose project, and removes what it made when it ends.

CONTAINERS_PROJECT := $(or $(KERBSCOPE_CONTAINERS_PROJECT),kerbscope-containers)

.PHONY: e2e-containers check-images

check-images: ## Prove that a key file on this computer cannot get into an image (made-up files, in a copy)
	python3 tools/check_images.py

e2e-containers: check-images ## The pages, the API and Postgres in containers, with a browser test against them
	trap 'docker compose -p $(CONTAINERS_PROJECT) down --volumes; \
		docker image rm --force $(CONTAINERS_PROJECT)-api $(CONTAINERS_PROJECT)-web' EXIT; \
	docker compose -p $(CONTAINERS_PROJECT) build web api; \
	KERBSCOPE_CONTAINERS_PROJECT=$(CONTAINERS_PROJECT) $(FRONTEND) e2e:docker --config playwright.containers.config.ts
