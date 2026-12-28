import { createServer } from "node:http";
import { once } from "node:events";

// A small stand-in for the parts of Jellyfin's API that sign-in uses. It speaks
// real HTTP and, like Jellyfin, keeps one token per device. All data is made up.
export async function startFakeJellyfin() {
  const users = new Map([
    ["amina", { id: "user-amina", name: "Amina", password: "pass-amina" }],
    [
      "admin",
      { id: "user-admin", name: "Admin", password: "pass-admin", admin: true },
    ],
  ]);
  const tokens = new Map();
  const state = { users, tokens, status: null, attempts: 0, nextToken: 1 };

  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const send = (status, value) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(value === undefined ? undefined : JSON.stringify(value));
    };
    if (state.status) return send(state.status);

    const auth = Object.fromEntries(
      [...(req.headers.authorization ?? "").matchAll(/(\w+)="([^"]*)"/g)].map(
        ([, key, value]) => [key, value],
      ),
    );
    const userDto = (user) => ({
      Id: user.id,
      Name: user.name,
      Policy: { IsAdministrator: Boolean(user.admin) },
    });

    if (req.method === "POST" && req.url === "/Users/AuthenticateByName") {
      state.attempts += 1;
      if (!auth.Client || !auth.Device || !auth.DeviceId || !auth.Version) {
        return send(400);
      }
      const { Username, Pw } = JSON.parse(body);
      const user = users.get(Username.toLowerCase());
      if (!user || user.password !== Pw) return send(401);
      if (user.disabled) return send(403);
      for (const [token, held] of tokens) {
        if (held.deviceId === auth.DeviceId) tokens.delete(token);
      }
      const token = `synthetic-token-${state.nextToken++}`;
      tokens.set(token, { user, deviceId: auth.DeviceId });
      return send(200, { User: userDto(user), AccessToken: token });
    }

    const held = tokens.get(auth.Token);
    if (!held) return send(401);
    if (req.method === "GET" && req.url === "/Users/Me") {
      return send(200, userDto(held.user));
    }
    if (req.method === "POST" && req.url === "/Sessions/Logout") {
      tokens.delete(auth.Token);
      return send(204);
    }
    return send(404);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  return Object.assign(state, {
    url: `http://127.0.0.1:${server.address().port}`,
    async close() {
      if (!server.listening) return;
      server.closeAllConnections();
      server.close();
      await once(server, "close");
    },
  });
}
