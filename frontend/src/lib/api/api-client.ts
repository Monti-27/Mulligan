import { ApiError as ApiErrorBody, ApiRoutes, type ApiRouteName } from "@mulligan/schemas";
import type { z } from "zod";
import { ApiError, CLIENT_ERROR_CODES } from "./api-error";

/**
 * Owner: A5. Typed fetch over the `ApiRoutes` table: path params, query and body are typed
 * per route, validated before sending, and every response is Zod-parsed.
 */

type Routes = typeof ApiRoutes;
type Part = "params" | "query" | "body";
type PartInput<R, K extends Part> =
  R extends Record<K, infer S extends z.ZodType> ? { [P in K]: z.output<S> } : { [P in K]?: never };

export type RouteInput<N extends ApiRouteName> = PartInput<Routes[N], "params"> &
  PartInput<Routes[N], "query"> &
  PartInput<Routes[N], "body">;
export type RouteOutput<N extends ApiRouteName> = z.output<Routes[N]["response"]>;
type CallArgs<N extends ApiRouteName> = object extends RouteInput<N> ? [input?: RouteInput<N>] : [input: RouteInput<N>];

interface RuntimeRoute {
  method: "GET" | "POST";
  path: string;
  auth: boolean;
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  response: z.ZodType;
}

export interface ApiClientOptions {
  baseUrl: string;
  /** Privy access token for `auth: true` routes; null when signed out. */
  getAccessToken: () => Promise<string | null>;
  fetch?: typeof fetch;
}

export interface ApiClient {
  call<N extends ApiRouteName>(name: N, ...args: CallArgs<N>): Promise<RouteOutput<N>>;
}

function validatePart(schema: z.ZodType | undefined, value: unknown, part: Part): unknown {
  if (!schema) return undefined;
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError(CLIENT_ERROR_CODES.invalidRequest, "Some of these values are not valid", 0, { part, issues: parsed.error.issues });
  }
  return parsed.data;
}

function buildPath(template: string, params: unknown): string {
  const values = (params ?? {}) as Record<string, unknown>;
  return template.replace(/:([A-Za-z]+)/g, (_, key: string) => encodeURIComponent(String(values[key])));
}

function buildQuery(query: unknown): string {
  if (!query) return "";
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query as Record<string, unknown>)) {
    if (value !== undefined && value !== null) search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function errorFromBody(response: Response, body: unknown): ApiError {
  const parsed = ApiErrorBody.safeParse(body);
  if (parsed.success) return new ApiError(parsed.data.code, parsed.data.message, response.status, parsed.data.details);
  const message =
    typeof body === "object" && body !== null && "message" in body && typeof body.message === "string"
      ? body.message
      : response.statusText || "Request failed";
  return new ApiError(`http_${response.status}`, message, response.status, body);
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const doFetch = options.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));

  async function headersFor(route: RuntimeRoute, hasBody: boolean): Promise<Record<string, string>> {
    const headers: Record<string, string> = { accept: "application/json" };
    if (hasBody) headers["content-type"] = "application/json";
    if (route.auth) {
      const token = await options.getAccessToken();
      if (!token) throw new ApiError(CLIENT_ERROR_CODES.unauthenticated, "Sign in first", 401);
      headers.authorization = `Bearer ${token}`;
    }
    return headers;
  }

  return {
    async call<N extends ApiRouteName>(name: N, ...args: CallArgs<N>): Promise<RouteOutput<N>> {
      const route: RuntimeRoute = ApiRoutes[name];
      const input: { params?: unknown; query?: unknown; body?: unknown } = args[0] ?? {};
      const params = validatePart(route.params, input.params, "params");
      const query = validatePart(route.query, input.query, "query");
      const body = validatePart(route.body, input.body, "body");
      const url = `${baseUrl}${buildPath(route.path, params)}${buildQuery(query)}`;
      const init: RequestInit = { method: route.method, headers: await headersFor(route, body !== undefined) };
      if (body !== undefined) init.body = JSON.stringify(body);

      let response: Response;
      try {
        response = await doFetch(url, init);
      } catch (cause) {
        const detail = cause instanceof Error ? cause.message : String(cause);
        throw new ApiError(CLIENT_ERROR_CODES.network, "Can't reach the Mulligan server. Check your connection.", 0, detail);
      }

      const json = await readJson(response);
      if (!response.ok) throw errorFromBody(response, json);
      const parsed = route.response.safeParse(json);
      if (!parsed.success) {
        throw new ApiError(CLIENT_ERROR_CODES.invalidResponse, "The server sent something unexpected. Try again.", response.status, {
          route: name,
          issues: parsed.error.issues,
        });
      }
      return parsed.data as RouteOutput<N>;
    },
  };
}
