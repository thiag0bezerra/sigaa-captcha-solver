const FIXTURE_USERNAME = 'usuario_demo';
const FIXTURE_PASSWORD = 'senha_demo';
const LOGIN_URL = 'https://login.example.invalid/session';
const AUTHENTICATED_STATUS = 200;
const REJECTED_STATUS = 401;

async function handleFixtureLogin(request: Readonly<Pick<Request, 'formData'>>): Promise<Response> {
  const credentials = await request.formData();
  const isAuthenticated =
    credentials.get('username') === FIXTURE_USERNAME &&
    credentials.get('password') === FIXTURE_PASSWORD;
  return Response.json(
    { authenticated: isAuthenticated },
    { status: isAuthenticated ? AUTHENTICATED_STATUS : REJECTED_STATUS },
  );
}

async function login(username: string, password: string): Promise<Response> {
  const request = new Request(LOGIN_URL, {
    body: new URLSearchParams({ password, username }),
    method: 'POST',
  });
  return handleFixtureLogin(request);
}

export { login };
