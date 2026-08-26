const retryButton = document.getElementById('retryButton');
const recoveryStatus = document.getElementById('recoveryStatus');
const retryLabel = retryButton.querySelector('span:last-child');

function getReturnTarget() {
  try {
    const stored = sessionStorage.getItem('ado-recovery-return');
    if (stored && new URL(stored, window.location.origin).origin === window.location.origin) {
      return new URL(stored, window.location.origin).pathname;
    }
  } catch {
    // Fall back to a same-origin referrer or the platform root.
  }

  if (document.referrer) {
    try {
      const referrer = new URL(document.referrer);
      if (referrer.origin === window.location.origin && !referrer.pathname.includes('404')) {
        return `${referrer.pathname}${referrer.search}${referrer.hash}`;
      }
    } catch {
      // Ignore malformed referrer values.
    }
  }
  return '/';
}

async function retryConnection() {
  retryButton.disabled = true;
  retryButton.classList.add('is-checking');
  retryLabel.textContent = 'Scanning channel...';
  recoveryStatus.className = 'recovery-status';
  recoveryStatus.textContent = 'Pinging the ADO Agent Platform...';

  try {
    const response = await fetch('/api/health', {
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error('The platform did not confirm readiness.');

    recoveryStatus.classList.add('success');
    recoveryStatus.textContent = 'Connection restored. Returning to safety...';
    try {
      sessionStorage.removeItem('ado-recovery-return');
    } catch {
      // Navigation does not depend on browser storage.
    }
    setTimeout(() => window.location.replace(getReturnTarget()), 650);
  } catch {
    recoveryStatus.classList.add('error');
    recoveryStatus.textContent = 'The recovery channel is still offline. Check the service and try again.';
    retryButton.disabled = false;
    retryButton.classList.remove('is-checking');
    retryLabel.textContent = 'Retry connection';
  }
}

retryButton.addEventListener('click', retryConnection);
