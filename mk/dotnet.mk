# Kerbscope .NET 11 backend targets, auto-included by Makefile.
# Locally runs .NET 11 build & tests; on GitHub Actions CI, backend-dotnet.yml runs with setup-dotnet.

INSTALLS += install-dotnet
CHECKS += check-dotnet
FAST_CHECKS += check-fast-dotnet

.PHONY: install-dotnet check-dotnet check-fast-dotnet build-backend test-backend inspect-backend evals evals-paid evals-facts-paid evals-conversations-paid evals-rewrites-paid evals-lookup-paid evals-danger-paid evals-off-topic-paid evals-practice-paid evals-embeddings-paid dev-aspire ratings

install-dotnet: ## Restore the backend's packages, which check-fast needs in a new worktree
	@if [ "$${GITHUB_ACTIONS:-}" = "true" ]; then \
		echo "install-dotnet: runs in dedicated Backend (.NET 11) workflow on CI"; \
	elif [ -f backend/Kerbscope.slnx ] && command -v dotnet >/dev/null 2>&1 && dotnet --list-sdks 2>/dev/null | grep -q '^11\.'; then \
		dotnet restore backend/Kerbscope.slnx; \
	else \
		echo "install-dotnet: skipped (.NET 11 SDK not found)"; \
	fi

dev-aspire: ## Run the .NET 11 Aspire AppHost (Postgres + pgvector + Kerbscope.Api + the pages on http://localhost:3000 + Dashboard)
	dotnet run --project backend/src/Kerbscope.AppHost/Kerbscope.AppHost.csproj

build-backend: ## Build the .NET 11 backend solution
	@if [ "$${GITHUB_ACTIONS:-}" = "true" ]; then \
		echo "build-backend: runs in dedicated Backend (.NET 11) workflow on CI"; \
	elif [ -f backend/Kerbscope.slnx ] && command -v dotnet >/dev/null 2>&1 && dotnet --list-sdks 2>/dev/null | grep -q '^11\.'; then \
		dotnet build backend/Kerbscope.slnx --configuration Release; \
	else \
		echo "build-backend: skipped (.NET 11 SDK not found)"; \
	fi

test-backend: build-backend ## Run .NET 11 backend tests, on a fresh build also with make -j
	@if [ "$${GITHUB_ACTIONS:-}" = "true" ]; then \
		echo "test-backend: runs in dedicated Backend (.NET 11) workflow on CI"; \
	elif [ -f backend/Kerbscope.slnx ] && command -v dotnet >/dev/null 2>&1 && dotnet --list-sdks 2>/dev/null | grep -q '^11\.'; then \
		dotnet test backend/Kerbscope.slnx --configuration Release --no-build; \
	else \
		echo "test-backend: skipped (.NET 11 SDK not found)"; \
	fi

ratings: ## Print what people said about answers. Needs ConnectionStrings__kerbscope
	dotnet run tools/ratings.cs

EVAL_RESULTS := $(CURDIR)/.artifacts/evals

evals-paid: ## PAID: score the AI that chooses a specialist, 225 questions (SETS=tuning: 125), each asked at most twice, stopping at 15p. Needs Llm__ApiKey and the owner's approval
	KERBSCOPE_PAID_EVALS=$@ KERBSCOPE_EVAL_SETS="$(SETS)" dotnet test backend/tests/Kerbscope.Evals --configuration Release --filter "FullyQualifiedName~PaidEvals" --logger "console;verbosity=detailed"

evals-facts-paid: ## PAID: compare two models at choosing facts (#329), 120 calls, stopping at 45p. Needs Llm__ApiKey and the owner's approval
	KERBSCOPE_PAID_EVALS=$@ dotnet test backend/tests/Kerbscope.Evals --configuration Release --filter "FullyQualifiedName~PaidFactEvals" --logger "console;verbosity=detailed"

evals-conversations-paid: ## PAID: score whole conversations (#283), 59 messages, each asked at most twice, stopping at 10p. Needs Llm__ApiKey and the owner's approval
	KERBSCOPE_PAID_EVALS=$@ dotnet test backend/tests/Kerbscope.Evals --configuration Release --filter "FullyQualifiedName~PaidConversationEvals" --logger "console;verbosity=detailed"

evals-rewrites-paid: ## PAID: the same conversations with follow-ups written out again (#673), stopping at 10p. Needs Llm__ApiKey and the owner's approval
	KERBSCOPE_PAID_EVALS=$@ dotnet test backend/tests/Kerbscope.Evals --configuration Release --filter "FullyQualifiedName~PaidConversationEvals" --logger "console;verbosity=detailed"

evals-lookup-paid: ## PAID: the search by meaning, then one call with GPT-6 Luna (#674), on 100 messages, stopping at 12p. Needs Llm__ApiKey, OPENAI_API_KEY and the owner's approval
	KERBSCOPE_PAID_EVALS=$@ dotnet test backend/tests/Kerbscope.Evals --configuration Release --filter "FullyQualifiedName~PaidLookupEvals" --logger "console;verbosity=detailed"

evals-danger-paid: ## PAID: 76 new messages, most about a danger, with GPT-6 Luna (#675), stopping at 15p. Needs Llm__ApiKey, OPENAI_API_KEY and the owner's approval
	KERBSCOPE_PAID_EVALS=$@ dotnet test backend/tests/Kerbscope.Evals --configuration Release --filter "FullyQualifiedName~PaidLookupEvals" --logger "console;verbosity=detailed"

evals-off-topic-paid: ## PAID: 48 follow-ups that the first step calls off topic (#715), twice each with GPT-6 Luna, stopping at 8p before VAT. Needs Llm__ApiKey, OPENAI_API_KEY and the owner's approval
	KERBSCOPE_PAID_EVALS=$@ dotnet test backend/tests/Kerbscope.Evals --configuration Release --filter "FullyQualifiedName~PaidLookupEvals" --logger "console;verbosity=detailed"

evals-practice-paid: ## PAID: the practice questions (#674), with every reply that went wrong, for tuning, stopping at 12p. Needs Llm__ApiKey, OPENAI_API_KEY and the owner's approval
	KERBSCOPE_PAID_EVALS=$@ dotnet test backend/tests/Kerbscope.Evals --configuration Release --filter "FullyQualifiedName~PaidLookupEvals" --logger "console;verbosity=detailed"

evals-embeddings-paid: ## PAID: save the vectors of the search questions (#668), stopping at £1. Needs OPENAI_API_KEY and the owner's approval
	KERBSCOPE_PAID_EVALS=$@ KERBSCOPE_VECTORS="$(CURDIR)/backend/tests/Kerbscope.Evals/Data/rag/vectors" dotnet test backend/tests/Kerbscope.Evals --configuration Release --filter "FullyQualifiedName~PaidEmbeddingEvals" --logger "console;verbosity=detailed"

evals: ## Score search (free, no AI calls) and write .artifacts/evals/report.html
	dotnet tool restore
	dotnet build backend/tests/Kerbscope.Evals --configuration Release
	@status=0; KERBSCOPE_EVAL_RESULTS="$(EVAL_RESULTS)" dotnet test backend/tests/Kerbscope.Evals --configuration Release --no-build --logger "console;verbosity=detailed" || status=$$?; \
		DOTNET_AIEVAL_TELEMETRY_OPTOUT=1 dotnet tool run aieval report --path "$(EVAL_RESULTS)" --output "$(EVAL_RESULTS)/report.html" && exit $$status

inspect-backend: build-backend ## Run ReSharper's checks on the C# code; any warning fails
	@if [ "$${GITHUB_ACTIONS:-}" = "true" ]; then \
		echo "inspect-backend: runs in dedicated Backend (.NET 11) workflow on CI"; \
	elif [ -f backend/Kerbscope.slnx ] && command -v dotnet >/dev/null 2>&1 && dotnet --list-sdks 2>/dev/null | grep -q '^11\.'; then \
		tools/inspect-backend.sh; \
	else \
		echo "inspect-backend: skipped (.NET 11 SDK not found)"; \
	fi

check-dotnet: build-backend test-backend inspect-backend ## Run full .NET 11 backend checks
	@python3 -B -m unittest discover -q -s tools -p test_check_release_build.py

check-fast-dotnet: ## Quick .NET 11 check for pre-push and stop hooks
	@python3 -B -m unittest discover -q -s tools -p test_check_release_build.py
	@if [ -f backend/Kerbscope.slnx ] && command -v dotnet >/dev/null 2>&1 && dotnet --list-sdks 2>/dev/null | grep -q '^11\.'; then \
		dotnet build backend/Kerbscope.slnx --no-restore; \
	else \
		echo "check-fast-dotnet: ok"; \
	fi
