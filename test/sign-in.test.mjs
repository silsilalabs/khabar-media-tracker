import test from "node:test";
import assert from "node:assert/strict";
import { signIn, signInMessage } from "../src/api.ts";

function answerWith(t, answer) {
  const original = globalThis.fetch;
  globalThis.fetch = async () => answer();
  t.after(() => {
    globalThis.fetch = original;
  });
}

test("each refusal gets its own message, and unknown ones a general one", () => {
  assert.match(signInMessage("wrong_credentials"), /username or password/);
  assert.match(signInMessage("too_many_attempts"), /15 minutes/);
  assert.match(signInMessage("not_allowed"), /didn't let this account/);
  assert.match(signInMessage("jellyfin_unavailable"), /Jellyfin/);
  assert.equal(signInMessage("something_new"), signInMessage("unreachable"));
});

test("sign-in returns the user, or the server's reason for refusing", async (t) => {
  const user = { name: "Amina", isAdmin: false };
  answerWith(t, () => Response.json({ user }));
  assert.deepEqual(await signIn("amina", "pass"), { user });

  answerWith(t, () =>
    Response.json({ error: "wrong_credentials" }, { status: 401 }),
  );
  assert.deepEqual(await signIn("amina", "no"), { error: "wrong_credentials" });
});

test("a tunnel error page or a lost connection counts as unreachable", async (t) => {
  answerWith(t, () => new Response("<html>530</html>", { status: 530 }));
  assert.deepEqual(await signIn("amina", "pass"), { error: "unreachable" });
  answerWith(t, () => {
    throw new TypeError("network");
  });
  assert.deepEqual(await signIn("amina", "pass"), { error: "unreachable" });
});
