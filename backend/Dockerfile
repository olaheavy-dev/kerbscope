# syntax=docker/dockerfile:1
# The API's image (#167), after Microsoft's .NET container tutorial:
# https://learn.microsoft.com/dotnet/core/docker/build-container
# The SDK stage restores and publishes. Only the published app reaches the final image, which runs as the
# .NET images' non-root user and listens on 8080 (their default since .NET 8). The base images are pinned by
# digest. Keep the SDK within what global.json allows.
FROM mcr.microsoft.com/dotnet/sdk:11.0.101-resolute@sha256:d50f6bd1a60bcc7a16eb0ea542e5663a7ddba5308a35f106c53e5c4465873831 AS build
ENV DOTNET_CLI_TELEMETRY_OPTOUT=1 \
    DOTNET_NOLOGO=1
WORKDIR /src
# Packages first, in their own layer: it is rebuilt only when a project file changes.
COPY Directory.Build.props ./
COPY src/Kerbscope.Agents/Kerbscope.Agents.csproj src/Kerbscope.Agents/
COPY src/Kerbscope.Api/Kerbscope.Api.csproj src/Kerbscope.Api/
COPY src/Kerbscope.Core/Kerbscope.Core.csproj src/Kerbscope.Core/
COPY src/Kerbscope.Infrastructure/Kerbscope.Infrastructure.csproj src/Kerbscope.Infrastructure/
COPY src/Kerbscope.MCP/Kerbscope.MCP.csproj src/Kerbscope.MCP/
COPY src/Kerbscope.ServiceDefaults/Kerbscope.ServiceDefaults.csproj src/Kerbscope.ServiceDefaults/
RUN dotnet restore src/Kerbscope.Api/Kerbscope.Api.csproj
COPY . .
# The warnings gate is `make check` and CI. The rules it turns off are listed in the root folder's
# .editorconfig, which this build does not see, so warnings here do not stop it.
RUN dotnet publish src/Kerbscope.Api/Kerbscope.Api.csproj --configuration Release --no-restore \
    --output /app -p:UseAppHost=false -p:TreatWarningsAsErrors=false

# Ubuntu, not the chiseled image: the UK date needs the time zone data, and the health check needs a shell.
FROM mcr.microsoft.com/dotnet/aspnet:11.0.1-resolute@sha256:7307feb1b08419ff3d001b9f0280fbc090f5ec31f8de3caddac5b460e9e284a9
WORKDIR /app
COPY --from=build /app .
# The app writes no files of its own. Without the diagnostics pipes it runs on a read-only file system.
ENV DOTNET_EnableDiagnostics=0
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Kerbscope.Api.dll"]
