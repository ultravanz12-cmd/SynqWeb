const form = document.getElementById('loginForm');
const message = document.getElementById('message');
const button = document.getElementById('submit');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  message.textContent = '';
  button.disabled = true;
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    const data = await res.json();
    if (res.ok) return window.location.assign('/dashboard');
    message.textContent = data.message;
  } catch {
    message.textContent = 'Cannot reach the server. Check that it is running.';
  }
  button.disabled = false;
});