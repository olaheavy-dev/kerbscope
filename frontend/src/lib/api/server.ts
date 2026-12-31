import "server-only";

import createClient from "openapi-fetch";

import { backendCredentials } from "@/lib/auth";

import type { paths } from "./schema";

/**
 * The typed API client for Server Components, Server Actions and Route Handlers. It calls
 * `API_BASE_URL` directly, as the signed-in user:
 *
 *     const api = await serverApi();
 *     const { data, error } = await api.GET("/v1/me");
 *
 * Only a call about saved cars or the account says who is signed in (src/lib/auth.ts). Then
 * reading the request makes the caller dynamic: under Cache Components, render it inside
 * `<Suspense>`.
 */
export async function serverApi() {
  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) throw new Error("API_BASE_URL is not set: see frontend/.env.example.");
  const client = createClient<paths>({ baseUrl });
  client.use({
    async onRequest({ request, schemaPath }) {
      const person = await backendCredentials(`/api${schemaPath}`);
      for (const [name, value] of Object.entries(person)) request.headers.set(name, value);
    },
  });
  return client;
}
