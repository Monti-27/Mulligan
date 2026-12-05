import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./api-client";
import { ApiError } from "./api-error";

const WALLET = "So11111111111111111111111111111111111111112";
const POOL = {
  address: WALLET,
  totalAssets: "1000",
  reserved: "0",
  escrow: "0",
  collateralLocked: "0",
  protocolFees: "0",
  feesEarned: "0",
  premiumsEarned: "0",
  refundsPaid: "0",
  lpSupply: "1000",
  maxUtilizationBps: 8000,
  utilizationBps: 0,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function setup(response: Response | Error, token: string | null = "tok") {
  const fetchMock = vi.fn<typeof fetch>(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  const getAccessToken = vi.fn(async () => token);
  const api = createApiClient({ baseUrl: "https://api.test/", getAccessToken, fetch: fetchMock });
  const request = () => {
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    return { url: String(url), init: init ?? {} };
  };
  return { api, fetchMock, getAccessToken, request };
}

describe("api client", () => {
  it("parses a public GET and sends no auth header", async () => {
    const { api, request, getAccessToken } = setup(jsonResponse(POOL));
    await expect(api.call("pool")).resolves.toEqual(POOL);
    expect(request().url).toBe("https://api.test/pool");
    expect(request().init.headers).toEqual({ accept: "application/json" });
    expect(getAccessToken).not.toHaveBeenCalled();
  });

  it("fills path params and query strings", async () => {
    const { api, request } = setup(jsonResponse({ symbol: "SOL", candles: [] }));
    await api.call("priceHistory", { params: { symbol: "SOL" }, query: { resolution: "5m", from: 10 } });
    expect(request().url).toBe("https://api.test/price/SOL/history?resolution=5m&from=10");
  });

  it("attaches the Privy bearer token and JSON body on auth routes", async () => {
    const signature = "5".repeat(88);
    const { api, request } = setup(jsonResponse({ signature, status: "submitted" }));
    const body = { txId: "3f0c3d5e-8c55-4c55-9a43-0d8a2a3b6b1e", signature: "4".repeat(88) };
    await expect(api.call("txSubmit", { body })).resolves.toEqual({ signature, status: "submitted" });
    expect(request().init.method).toBe("POST");
    expect(request().init.headers).toMatchObject({ authorization: "Bearer tok", "content-type": "application/json" });
    expect(JSON.parse(String(request().init.body))).toEqual(body);
  });

  it("refuses auth routes without a token", async () => {
    const { api, fetchMock } = setup(jsonResponse({}), null);
    await expect(api.call("faucet", { body: { wallet: WALLET } })).rejects.toMatchObject({
      code: "unauthenticated",
      status: 401,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps ApiError bodies to ApiError with code, status and details", async () => {
    const { api } = setup(jsonResponse({ code: "CollateralTooSmall", message: "too small", details: { min: "1000000" } }, 400));
    const error = await api.call("pool").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: "CollateralTooSmall", message: "too small", status: 400, details: { min: "1000000" } });
  });

  it("falls back to an http_<status> code for other error bodies", async () => {
    const { api } = setup(jsonResponse({ statusCode: 502, message: "upstream down" }, 502));
    await expect(api.call("pool")).rejects.toMatchObject({ code: "http_502", message: "upstream down", status: 502 });
  });

  it("rejects responses that do not match the route schema", async () => {
    const { api } = setup(jsonResponse({ ...POOL, totalAssets: 12 }));
    await expect(api.call("pool")).rejects.toMatchObject({ code: "invalid_response", status: 200 });
  });

  it("maps fetch failures to network_error", async () => {
    const { api } = setup(new TypeError("Failed to fetch"));
    await expect(api.call("pool")).rejects.toMatchObject({ code: "network_error", status: 0, details: "Failed to fetch" });
  });

  it("validates request bodies before sending", async () => {
    const { api, fetchMock } = setup(jsonResponse({}));
    await expect(api.call("lpDeposit", { body: { wallet: WALLET, amount: "-5" } })).rejects.toMatchObject({
      code: "invalid_request",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
