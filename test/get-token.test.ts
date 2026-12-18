import { once } from "node:events";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { URL } from "node:url";
import { promisify } from "node:util";

import { got } from "got";
import { describe, it, beforeEach, afterEach, expect } from "vitest";

import anyBody = require("body/any");

import { TypeIs } from "type-is";

import { getToken } from "../src";

const urlencoded = new TypeIs(["urlencoded"]);

const parseBody = promisify<IncomingMessage, ServerResponse, unknown>(anyBody);

const start = async (server: Server) => {
  server.listen(0);
  await once(server, "listening");

  // SAFETY: a server listening on a TCP port reports an AddressInfo.
  const { port } = server.address() as AddressInfo;

  return `http://localhost:${port}`;
};

const handler = async (req: IncomingMessage, res: ServerResponse) => {
  const query = Object.fromEntries(
    new URL(req.url ?? "/", "http://localhost").searchParams
  );

  // body/any rejects requests without a Content-Type; treat those as bodiless.
  const parsed = await parseBody(req, res).catch(() => {});
  // SAFETY: body/any parses form and JSON payloads into plain objects.
  const body = parsed as Record<string, string> | undefined;

  try {
    res.end(
      getToken(req.headers, query, body, urlencoded.request(req) !== undefined)
    );
  } catch (error) {
    res.statusCode = error.statusCode;
    res.statusMessage = error.message;
    res.end();
  }
};

describe("get-token", () => {
  let server: Server;
  let url: string;

  beforeEach(async () => {
    server = createServer(handler);
    url = await start(server);
  });

  afterEach(() => {
    server.close();
  });

  it("should fail when there are no tokens", async () => {
    await expect(got(url)).rejects.toMatchObject({
      response: { statusCode: 401 },
    });
  });

  it("should get the token from the header", async () => {
    await expect(
      got(url, {
        resolveBodyOnly: true,
        headers: {
          authorization: "Bearer token",
        },
      })
    ).resolves.toBe("token");
  });

  it("should do case insensitive check for header", async () => {
    await expect(
      got(url, {
        resolveBodyOnly: true,
        headers: {
          authorization: "bearer token",
        },
      })
    ).resolves.toBe("token");
  });

  it("should fail for malformed header", async () => {
    await expect(
      got(url, {
        headers: {
          authorization: "foo token",
        },
      })
    ).rejects.toMatchObject({ response: { statusCode: 401 } });
  });

  it("should fail for empty header", async () => {
    await expect(
      got(url, {
        headers: {
          authorization: "Bearer ",
        },
      })
    ).rejects.toMatchObject({ response: { statusCode: 401 } });
  });

  it("should get the token from the query string", async () => {
    await expect(
      got(url, {
        resolveBodyOnly: true,
        searchParams: { access_token: "token" },
      })
    ).resolves.toBe("token");
  });

  it("should succeed to get the token from the query string for POST requests", async () => {
    await expect(
      got(url, {
        resolveBodyOnly: true,
        method: "POST",
        searchParams: { access_token: "token" },
      })
    ).resolves.toBe("token");
  });

  it("should get the token from the request payload", async () => {
    await expect(
      got(url, {
        resolveBodyOnly: true,
        method: "POST",
        form: { access_token: "token" },
      })
    ).resolves.toBe("token");
  });

  it("should fail to get the token from JSON request payload", async () => {
    await expect(
      got(url, {
        method: "POST",
        json: { access_token: "token" },
      })
    ).rejects.toMatchObject({ response: { statusCode: 401 } });
  });

  it("should succeed to get the token from request payload for GETs", async () => {
    await expect(
      got(url, {
        resolveBodyOnly: true,
        allowGetBody: true,
        method: "GET",
        form: { access_token: "token" },
      })
    ).resolves.toBe("token");
  });

  it("should fail if more than one method is used", async () => {
    await expect(
      got(url, {
        searchParams: { access_token: "token" },
        headers: {
          authorization: "Bearer token",
        },
      })
    ).rejects.toMatchObject({
      response: {
        statusCode: 400,
        statusMessage: "More than one method used for authentication",
      },
    });
  });
});
