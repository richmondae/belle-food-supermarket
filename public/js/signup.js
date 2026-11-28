/* Customer sign-up */
boot(async () => {
  const app = $('#app');
  if (STATIC_PREVIEW) {
    app.innerHTML = `<div class="card auth-message"><h1>Create your Belle account</h1><p>This browser preview cannot create accounts. Start the store server with <code>npm start</code>, then use the running app at <a href="http://localhost:3000/signup">localhost:3000/signup</a>.</p><a class="btn" href="${pageLink('index')}">Back to the shop</a></div>`;
    return;
  }
  if (CUSTOMER) { location.href = pageLink('account'); return; }
  app.innerHTML = `
    <section class="auth-wrap">
      <div class="auth-intro"><span class="eyebrow eyebrow-red">A smoother way to shop</span><h1>Create your account</h1><p>Save your details for checkout and keep your orders together in one place.</p></div>
      <form class="card form auth-form" id="signupForm" novalidate>
        <label>Full name<input id="sName" required minlength="2" maxlength="80" autocomplete="name"></label>
        <label>Email address<input id="sEmail" type="email" required maxlength="120" autocomplete="email"></label>
        <label>Password<input id="sPassword" type="password" required minlength="10" maxlength="72" autocomplete="new-password"><small class="muted">Use at least 10 characters.</small></label>
        <label>Confirm password<input id="sConfirm" type="password" required minlength="10" maxlength="72" autocomplete="new-password"></label>
        <p class="notice-inline bad" id="sErr" role="alert" hidden></p>
        <button class="btn big full" id="sSubmit">Create account</button>
        <p class="auth-switch">Already have an account? <a class="link" href="${pageLink('login')}">Sign in</a></p>
      </form>
    </section>`;
  bindPasswordVisibility(app);

  $('#signupForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const error = $('#sErr');
    error.hidden = true;
    const password = $('#sPassword').value;
    if (password !== $('#sConfirm').value) {
      error.textContent = 'The passwords do not match.';
      error.hidden = false;
      return;
    }
    const button = $('#sSubmit');
    button.disabled = true;
    try {
      const result = await api('/api/auth/register', { method: 'POST', body: {
        name: $('#sName').value, email: $('#sEmail').value, password,
      } });
      CUSTOMER = result.customer;
      location.href = pageLink('account');
    } catch (ex) {
      error.textContent = ex.message || 'Could not create your account.';
      error.hidden = false;
      button.disabled = false;
    }
  });
});
