import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiFetch, onServerWaking, refreshSession } from "./api";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe("requests while the API server wakes up", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", fetchMock.mockReset());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps retrying reads through the host's 429 and 502, and says so once", async () => {
    const seen: boolean[] = [];
    const stop = onServerWaking((w) => seen.push(w));
    fetchMock
      .mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockResolvedValueOnce(new Response("Bad gateway", { status: 502 }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    const result = apiFetch("/api/auth/providers", { auth: false });
    await vi.runAllTimersAsync();
    expect(await result).toEqual({ ok: true });
    expect(seen).toEqual([true, false]);
    stop();
  });

  it("restores the session instead of treating a sleeping server as signed out", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 502 })).mockResolvedValueOnce(json(200, { access_token: "t" }));
    const session = refreshSession();
    await vi.runAllTimersAsync();
    expect((await session)?.access_token).toBe("t");
  });

  it("does not retry our own rate limit, or writes", async () => {
    fetchMock.mockResolvedValueOnce(json(429, { error: "Rate limit exceeded" }));
    await expect(apiFetch("/api/listings")).rejects.toMatchObject({ status: 429 });
    fetchMock.mockResolvedValueOnce(new Response("", { status: 502 }));
    await expect(apiFetch("/api/listings", { method: "POST", body: {} })).rejects.toMatchObject({ status: 502 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("gives up in the end", async () => {
    fetchMock.mockImplementation(async () => new Response("", { status: 502 }));
    const failed = expect(apiFetch("/api/stats")).rejects.toMatchObject({ status: 502 });
    await vi.runAllTimersAsync();
    await failed;
  });
});
