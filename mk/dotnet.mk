# Kerbside .NET 11 backend targets, auto-included by Makefile.
# Safely skips build/test until backend/ contains a .NET solution (Issue #2).

CHECKS += check-dotnet
FAST_CHECKS += check-fast-dotnet

.PHONY: check-dotnet check-fast-dotnet build-backend test-backend

build-backend: ## Build the .NET 11 backend solution (when present)
	@if ls backend/*.sln backend/*.slnx >/dev/null 2>&1; then \
		dotnet build backend/ --configuration Release; \
	else \
		echo "build-backend: no backend solution yet (tracked in Issue #2)"; \
	fi

test-backend: ## Run .NET 11 backend tests (when present)
	@if ls backend/*.sln backend/*.slnx >/dev/null 2>&1; then \
		dotnet test backend/ --configuration Release --no-build; \
	else \
		echo "test-backend: no backend solution yet (tracked in Issue #2)"; \
	fi

check-dotnet: build-backend test-backend ## Run full .NET 11 backend checks

check-fast-dotnet: ## Quick .NET 11 check for pre-push and stop hooks
	@if ls backend/*.sln backend/*.slnx >/dev/null 2>&1; then \
		dotnet build backend/ --no-restore; \
	else \
		echo "check-fast-dotnet: ok (no backend solution yet)"; \
	fi
