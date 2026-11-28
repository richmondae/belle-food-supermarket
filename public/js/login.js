/* Customer sign-in */
boot(async () => {
  const app = $('#app');
  if (STATIC_PREVIEW) {
    app.innerHTML = `<div class="card auth-message"><h1>Sign in to your Belle account</h1><p>This browser preview cannot sign you in. Start the store server with <code>npm start</code>, then use the running app at <a href="http://localhost:3000/login">localhost:3000/login</a>.</p><a class="btn" href="${pageLink('index')}">Back to the shop</a></div>`;
    return;
  }
  if (CUSTOMER) { location.href = pageLink('account'); return; }
  app.innerHTML = `
    <section class="auth-wrap auth-wrap-login">
      <div class="auth-intro"><span class="eyebrow eyebrow-red">Welcome back</span><h1>Sign in</h1><p>Pick up where you left off and check on your orders.</p></div>
      <form class="card form auth-form" id="loginForm" novalidate>
        <label>Email address<input id="lEmail" type="email" required maxlength="120" autocomplete="email"></label>
        <label>Password<input id="lPassword" type="password" required maxlength="72" autocomplete="current-password"></label>
        <p class="notice-inline bad" id="lErr" role="alert" hidden></p>
        <button class="btn big full" id="lSubmit">Sign in</button>
        <p class="auth-switch">New to Belle? <a class="link" href="${pageLink('signup')}">Create an account</a></p>
      </form>
    </section>`;
  bindPasswordVisibility(app);

  $('#loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const error = $('#lErr');
    error.hidden = true;
    const button = $('#lSubmit');
    button.disabled = true;
    try {
      const result = await api('/api/auth/login', { method: 'POST', body: {
        email: $('#lEmail').value, password: $('#lPassword').value,
      } });
      CUSTOMER = result.customer;
      location.href = pageLink('account');
    } catch (ex) {
      error.textContent = ex.message || 'Could not sign in.';
      error.hidden = false;
      button.disabled = false;
    }
  });
});
