# syntax=docker/dockerfile:1
# Files for tools/measure-memory.sh, written to a folder on this computer and never to an image. The script
# gives the SDK image that backend/Dockerfile uses, and the API image that it measures.
ARG SDK_IMAGE
ARG API_IMAGE
FROM ${API_IMAGE} AS api

FROM ${SDK_IMAGE} AS build
WORKDIR /hook
COPY --from=api /app /app
COPY Hook.csproj StartupHook.cs ./
RUN dotnet build Hook.csproj --configuration Release --output /out
# DVSA's recall file, Langfuse and Neon's key list have https addresses, so the stand-in needs a certificate that the API trusts.
RUN openssl req -x509 -newkey rsa:2048 -nodes -days 2 -keyout /out/standin.key -out /out/standin.crt \
        -subj "/CN=stand-in" -addext "subjectAltName=DNS:www.check-vehicle-recalls.service.gov.uk,DNS:cloud.langfuse.com,DNS:auth.example.com" \
    && openssl genpkey -algorithm ed25519 -out /out/signer.key \
    && chmod 644 /out/standin.key /out/signer.key

FROM scratch
COPY --from=build /out/Hook.dll /out/standin.key /out/standin.crt /out/signer.key /
COPY standin.mjs load.mjs /
