import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const BASE = "https://artifacts.example.com";
const ID = "01HZZZZZZZZZZZZZZZZZZZZZZZ";

describe("artifact responses are never indexable", () => {
  it.each([
    `/a/${ID}/`,
    `/a/${ID}/file.txt`,
    `/s/${ID}/`,
    `/api/artifact/${ID}`,
    `/api/artifact/${ID}/download`,
    "/api/health",
  ])("sets X-Robots-Tag and Referrer-Policy on %s", async (path) => {
    const response = await exports.default.fetch(`${BASE}${path}`);
    expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(response.headers.get("X-Robots-Tag")).toContain("nofollow");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  });
});
