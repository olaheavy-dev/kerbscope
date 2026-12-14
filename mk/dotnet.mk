# Kerbside .NET 11 backend targets, auto-included by Makefile.
# Runs when a .NET 11 SDK is available locally (CI runs .NET 11 in backend-dotnet.yml).

CHECKS += check-dotnet
FAST_CHECKS += check-fast-dotnet

.PHONY: check-dotnet check-fast-dotnet build-backend test-backend dev-aspire

dev-aspire: ## Run the .NET 11 Aspire AppHost (Postgres + pgvector + Kerbside.Api + Dashboard)
	dotnet run --project backend/src/Kerbside.AppHost/Kerbside.AppHost.csproj

build-backend: ## Build the .NET 11 backend solution
	@if [ -f backend/Kerbside.slnx ] && command -v dotnet >/dev/null 2>&1 && dotnet --list-sdks 2>/dev/null | grep -q '^11\.'; then \
		dotnet build backend/Kerbside.slnx --configuration Release; \
	else \
		echo "build-backend: skipped (.NET 11 SDK runs in backend-dotnet.yml on CI)"; \
	fi

test-backend: ## Run .NET 11 backend tests
	@if [ -f backend/Kerbside.slnx ] && command -v dotnet >/dev/null 2>&1 && dotnet --list-sdks 2>/dev/null | grep -q '^11\.'; then \
		dotnet test backend/Kerbside.slnx --configuration Release --no-build; \
	else \
		echo "test-backend: skipped (.NET 11 SDK runs in backend-dotnet.yml on CI)"; \
	fi

check-dotnet: build-backend test-backend ## Run full .NET 11 backend checks

check-fast-dotnet: ## Quick .NET 11 check for pre-push and stop hooks
	@if [ -f backend/Kerbside.slnx ] && command -v dotnet >/dev/null 2>&1 && dotnet --list-sdks 2>/dev/null | grep -q '^11\.'; then \
		dotnet build backend/Kerbside.slnx --no-restore; \
	else \
		echo "check-fast-dotnet: ok"; \
	fi
