# GOV.UK DVLA VES & DVSA MOT History API Setup

Kerbscope runs against deterministic mock fixtures (`MockVehicleDataProvider`) in the environments Development and Testing only, so local development and CI tests pass with zero secrets. In any other environment the API stops at the start if either the DVLA or DVSA settings are incomplete or blank, or if it uses DVLA's test (UAT) service. It names the setting without showing the value (#314, #404). When you add your live GOV.UK credentials in a git-ignored `backend/.env` file, `Kerbscope.Api` automatically switches to `LiveDvlaVesClient` and `LiveDvsaMotClient`.

## 1. Create Your Local `backend/.env`

```bash
cp backend/.env.example backend/.env
```

Fill in the real credentials in `backend/.env` (never commit this file; it is ignored by `backend/.gitignore`):

```dotenv
# DVLA Vehicle Enquiry Service (VES) v1
# Switch DvlaVes__Environment between "uat" (test key) and "production" (real UK plates)
DvlaVes__Environment=production
DvlaVes__ProductionBaseUrl=https://driver-vehicle-licensing.api.gov.uk
DvlaVes__ProductionApiKey=your-dvla-production-api-key
DvlaVes__UatBaseUrl=https://uat.driver-vehicle-licensing.api.gov.uk
DvlaVes__UatApiKey=your-dvla-uat-test-api-key

# DVSA MOT History API v6 (OAuth 2.0 Client Credentials + x-api-key)
DvsaMot__BaseUrl=https://history.mot.api.gov.uk
DvsaMot__TokenUrl=https://login.microsoftonline.com/<your-tenant-id>/oauth2/v2.0/token
DvsaMot__ScopeUrl=https://tapi.dvsa.gov.uk/.default
DvsaMot__ClientId=your-dvsa-client-id
DvsaMot__ClientSecret=your-dvsa-client-secret
DvsaMot__ApiKey=your-dvsa-api-key
```

## 2. Start `Kerbscope.Api` and Confirm Live Provider Mode

```bash
dotnet run --project backend/src/Kerbscope.Api
```

Check `/health/live` (it reports `"live"` or `"mock"` without exposing any secret):

```bash
curl -s http://localhost:5000/health/live
```

Expected response when both keys are loaded:

```json
{"status":"ok","service":"kerbscope-api","providers":{"dvla":"live","dvsa":"live"}}
```

## 3. Smoke-Test a Real UK Registration Plate

```bash
curl -s -X POST http://localhost:5000/v1/vehicles/audit \
  -H "Content-Type: application/json" \
  -d '{"registrationNumber":"YOUR_UK_REG"}'
```

`Kerbscope.Api` sends the registration in the POST body to DVLA VES, fetches the OAuth 2.0 token and MOT history from DVSA v6, merges the vehicle `model`, and runs `JevVerifiers.VerifyMileageAndUlez` deterministically.
