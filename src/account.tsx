import { useState } from "react";
import type { FormEvent } from "react";
import {
  Alert,
  Badge,
  Button,
  Form,
  Panel,
  PanelBody,
  PanelHeading,
  PasswordField,
  Stack,
  Text,
  TextField,
} from "@silsilalabs/ui";
import { signIn, signInMessage, signOut } from "./api";
import type { SessionUser } from "./api";

export function SignInPanel({
  onSignedIn,
}: {
  onSignedIn: (user: SessionUser) => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await signIn(username, password);
    setBusy(false);
    if ("user" in result) {
      onSignedIn(result.user);
    } else {
      setPassword("");
      setError(signInMessage(result.error));
    }
  }

  return (
    <Panel aria-labelledby="sign-in-title">
      <PanelHeading
        title={<span id="sign-in-title">Sign in with Jellyfin</span>}
      />
      <PanelBody>
        <Stack gap="4">
          <Text tone="muted">
            Use the same username and password as on the Ghar media server.
          </Text>
          {error && <Alert tone="danger">{error}</Alert>}
          <Form onSubmit={submit}>
            <TextField
              label="Username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
            <PasswordField
              label="Password"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <Button type="submit" variant="primary" fullWidth loading={busy}>
              Sign in
            </Button>
          </Form>
        </Stack>
      </PanelBody>
    </Panel>
  );
}

export function AccountPanel({
  user,
  onSignedOut,
}: {
  user: SessionUser;
  onSignedOut: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function leave() {
    setBusy(true);
    setFailed(false);
    const done = await signOut();
    setBusy(false);
    if (done) onSignedOut();
    else setFailed(true);
  }

  return (
    <Panel aria-labelledby="account-title">
      <PanelHeading
        title={<span id="account-title">{user.name}</span>}
        actions={user.isAdmin && <Badge tone="info">Admin</Badge>}
      />
      <PanelBody>
        <Stack gap="4">
          <Text tone="muted">You're signed in with your Jellyfin account.</Text>
          {failed && (
            <Alert tone="danger">
              Khabar's server isn't answering, so you're still signed in. Try
              again in a few minutes.
            </Alert>
          )}
          <Button variant="secondary" loading={busy} onClick={leave}>
            Sign out
          </Button>
        </Stack>
      </PanelBody>
    </Panel>
  );
}
