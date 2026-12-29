import { afterEach, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { OpenAIChat } from "../src/llm/openai";

let server: Server | undefined;
afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

/** A local stand-in for the OpenAI endpoint that records the request body. */
async function requestSentFor(model?: string): Promise<Record<string, unknown>> {
  let body = "";
  server = createServer((req, res) => {
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content: "ok" } }] }));
    });
  });
  await new Promise<void>((ready) => server!.listen(0, "127.0.0.1", ready));
  const { port } = server.address() as AddressInfo;
  const chat = new OpenAIChat({ apiKey: "test", baseURL: `http://127.0.0.1:${port}/v1`, model });
  expect((await chat.complete("system", "user")).text).toBe("ok");
  return JSON.parse(body);
}

describe("OpenAIChat request", () => {
  it("does not default to a model OpenAI turns off on 14 January 2027", async () => {
    const { model } = await requestSentFor();
    expect(model).not.toMatch(/^gpt-4(o|\.1)/);
  });

  it.each([undefined, "gpt-5.5", "gpt-6-luna", "o3"])("sends no temperature to %s", async (model) => {
    expect(await requestSentFor(model)).not.toHaveProperty("temperature");
  });

  it("keeps temperature 0 for models that accept it", async () => {
    expect(await requestSentFor("llama3.1")).toHaveProperty("temperature", 0);
  });
});
