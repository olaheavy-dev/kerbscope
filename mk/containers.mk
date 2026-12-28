# The whole app in containers (#167), auto-included by Makefile. Not part of `make check`: it builds the
# images and needs Docker. The test uses its own Compose project and removes it when it ends.

.PHONY: e2e-containers

e2e-containers: ## The pages, the API and Postgres in containers, with a browser test against them
	docker compose build web api
	$(FRONTEND) e2e:docker --config playwright.containers.config.ts
