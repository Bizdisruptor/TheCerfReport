import {getUser, login, signup, logout, handleAuthCallback, updateUser,
        requestPasswordRecovery, refreshSession, onAuthChange} from '@netlify/identity';
import GoTrue from 'gotrue-js';
import {ensureAccessCookie, persistIdentitySession, sessionFetch} from './identity-session.js';

// The existing news script owns the guest preferences and category rendering.
const el = id => document.getElementById(id);
const message = text => { el('account-message').textContent = text; };
const password = el('reader-password');
const email = el('reader-email');
const form = el('account-form');
const panel = el('preferences');
const accountSettings = el('account-settings');
const callback = /^#(confirmation|recovery|email_change)_token=[^&]+$/.test(location.hash);

function closeAllSettings() {
  closeSettings();
  message('');
}

const identity = new GoTrue({APIUrl: location.origin + '/.netlify/identity'});
function hasSession() {
  return ensureAccessCookie(document, () => identity.currentUser()?.tokenDetails());
}
async function currentReader() {
  return hasSession() ? getUser() : null;
}

// Let a second tab observe the first tab's refreshed session before it
// attempts to rotate the same token. Never recreate a cleared login.
function renewSession() {
  const renew = () => hasSession() ? refreshSession() : null;
  return navigator.locks ? navigator.locks.request('cerf-identity-refresh', renew) : renew();
}

const authenticatedFetch = sessionFetch(async () => {
  await renewSession();
  // A different tab or the SDK timer may already have rotated the cookie.
  return !!await currentReader();
});

async function profile(user) {
  const result = await authenticatedFetch('/.netlify/functions/reader', {cache:'no-store'});
  if (!result.ok) throw Error();
  const data = await result.json();
  if (data.id !== user.id) throw Error();
  return data;
}

// Netlify's browser cookies are session cookies by default. Mobile Safari can
// discard them when it suspends or closes a tab even though the refresh token
// remains in first-party storage. Keep both first-party cookies for 30 days;
// Identity still validates and rotates the tokens normally.
onAuthChange(event => {
  if (event === 'login' || event === 'token_refresh' || event === 'user_updated') {
    persistIdentitySession();
  }
});

async function connect(user) {
  form.reset();
  const [data,names] = await Promise.all([profile(user),
    fetch('/news/api?category=sources').then(r=>r.ok?r.json():[]).catch(()=>[])]);
  el('account-actions').hidden = true;
  el('signed-in').hidden = false;
  el('guest').hidden = true;
  el('member').hidden = false;
  el('reader-name').textContent = 'Signed in as ' + user.email;
  sourceNames=Array.isArray(names)?names:[];
  readerSession = {
    ready:true,
    fetch:authenticatedFetch,
    async save(next,choice,excluded) {
      if ((await currentReader())?.id !== user.id) throw Error();
      await updateUser({data:{cerf_topics:next,cerf_language:choice,cerf_hidden_sources:excluded}});
    }
  };
  applyTopics(data.topics ?? storedTopics(),data.language,data.hiddenSources);
  el('preferences-note').textContent = data.topics === null
    ? 'Choose Save preferences to sync these choices across devices.'
    : 'Your preferences sync across devices when you save.';
}

async function run(action, failure) {
  panel.inert = true;
  message('');
  try { await action(); }
  catch { message(failure); }
  finally { panel.inert = false; }
}

form.onsubmit = event => {
  event.preventDefault();
  const mode = !el('recover').hidden ? 'recover' : el('login').hidden ? 'signup' : event.submitter?.id || 'login';
  run(async () => {
    if (mode === 'signup' || mode === 'recover') {
      if (password.value.length < 10) return message('Choose a password with at least 10 characters.');
      if (mode === 'recover') {
        await updateUser({password:password.value});
        location.reload();
        return;
      }
      const chosen = [...el('topic-options').querySelectorAll('input:checked')].map(input => input.value);
      await signup(email.value.trim(), password.value, {cerf_topics:chosen,cerf_language:el('language').value});
      password.value = '';
      message('Check '+email.value.trim()+' for “Verify your email for thecerfreport.com” from no-reply@netlify.com. Open the link to activate your feed. If you don’t see it, check Spam. Already confirmed? Sign in.');
      return;
    }
    const user = await login(email.value.trim(), password.value);
    persistIdentitySession();
    await connect(user);
    closeAllSettings();
  }, mode==='login' ? 'Unable to sign in. Check your email and password. If you just registered, open the confirmation email first. You can also use Forgot password?' : 'Could not complete that request. Check your details and try again.');
};
el('forgot').onclick = () => {
  if (!email.reportValidity()) return;
  run(async () => {
    await requestPasswordRecovery(email.value.trim());
    message('If your account exists, check your inbox for a reset link.');
  }, 'Could not request a reset. Please try again later.');
};
el('logout').onclick = () => run(async () => {
  await logout();
  readerSession = null;
  sourceNames=[];
  el('signed-in').hidden=true;
  el('account-actions').hidden=false;
  applyTopics(storedTopics(),storedLanguage());
  el('guest').hidden = false;
  el('member').hidden = true;
  el('reader-name').textContent = '';
  el('preferences-note').textContent = 'Register for free or sign in to save your preferences.';
  closeAllSettings();
}, 'Sign out failed. Please try again.');

el('email-change-form').onsubmit = event => {
  event.preventDefault();
  const next = el('new-email').value.trim();
  run(async () => {
    const current = await currentReader();
    if (!current) throw Error();
    if (next.toLowerCase() === current.email.toLowerCase()) return message('That is already your account email.');
    await updateUser({email:next});
    el('new-email').value = '';
    message('Check '+next+' for the verification link. Your current email remains active until you confirm the change.');
  }, 'The email change could not be started. Check the address and try again.');
};

el('password-reset').onclick = () => run(async () => {
  const current = await currentReader();
  if (!current) throw Error();
  await requestPasswordRecovery(current.email);
  message('Password reset sent to '+current.email+'. Check your inbox and Spam.');
}, 'The password reset email could not be sent. Please try again later.');

function showAccount(register){
  if(panel.hidden)el('preferences-toggle').click();
  for (const section of panel.querySelectorAll('details')) section.open = false;
  accountSettings.open = true;
  el('signup').hidden=!register;
  el('login').hidden=el('forgot').hidden=register;
  password.autocomplete=register?'new-password':'current-password';
  message('');
  el('guest').querySelector('strong').textContent=register?'Join The Cerf Report for free':'Welcome back to The Cerf Report';
  el('account-intro').textContent=register
    ? 'Choose your topics and language above. Use at least 10 characters for your password. Confirm your email to save your feed and choose individual sources.'
    : 'Sign in to see your saved topics and sources. New here? Confirm your email first. Look for “Verify your email for thecerfreport.com” from no-reply@netlify.com, including in Spam.';
  el('switch-account').hidden=false;
  el('switch-account').textContent=register?'Already registered? Sign in':'New reader? Register for free';
  el('switch-account').onclick=()=>showAccount(!register);
  email.focus();
}
el('signed-in').onclick=()=>{
  if(panel.hidden)el('preferences-toggle').click();
  accountSettings.open=true;
};
el('register-open').onclick=()=>showAccount(true);
el('login-open').onclick=()=>showAccount(false);
el('reader').hidden = false;
if (callback && panel.hidden) el('preferences-toggle').click();
run(async () => {
  if (callback) {
    let result;
    try { result = await handleAuthCallback(); }
    finally { history.replaceState(null, '', location.pathname); }
    persistIdentitySession();
    if (result.type === 'recovery') {
      el('account-actions').hidden=el('switch-account').hidden=true;
      el('guest').querySelector('strong').textContent='Reset your password';
      el('account-intro').textContent='Choose at least 10 characters.';
      el('email-label').hidden = email.disabled = true;
      for (const id of ['login','signup','forgot']) el(id).hidden = el(id).disabled = true;
      el('recover').hidden = false;
      password.autocomplete = 'new-password';
      accountSettings.open = true;
      message('Choose a new password with at least 10 characters.');
      return;
    }
    await connect(result.user);
    closeAllSettings();
    return;
  }
  // Allow a due refresh before getUser schedules its automatic timer.
  await renewSession();
  const user = await currentReader();
  if (user) {
    await connect(user);
    persistIdentitySession();
  }
}, callback ? 'Unable to finish verification. Try signing in or request a new link.'
            : 'Account sync unavailable. Reload to try again.').finally(() => {
  if (!readerSession?.ready && el('recover').hidden) el('account-actions').hidden = false;
  startNews();
});
