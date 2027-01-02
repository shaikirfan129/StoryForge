function showStartupError(error) {
  const root = document.querySelector('#app');
  if (!root) {
    console.error('StoryForge could not find its application root.', error);
    return;
  }

  root.dataset.appStatus = 'error';
  const screen = document.createElement('section');
  screen.className = 'app-state-screen app-state-screen--error';
  screen.setAttribute('role', 'alert');

  const eyebrow = document.createElement('p');
  eyebrow.className = 'eyebrow';
  eyebrow.textContent = 'STORYFORGE STARTUP';

  const heading = document.createElement('h1');
  heading.textContent = 'StoryForge could not start.';

  const message = document.createElement('p');
  message.textContent = error instanceof Error
    ? error.message
    : String(error || 'An unknown startup error occurred.');

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'button button--primary';
  retry.textContent = 'Try again';
  retry.addEventListener('click', () => window.location.reload());

  screen.append(eyebrow, heading, message, retry);
  root.replaceChildren(screen);
  console.error('StoryForge startup failed.', error);
}

async function startStoryForge() {
  try {
    const { bootstrap } = await import('./app/bootstrap.js?v=20270102-module09-story-bible-maintenance-1');
    const runtime = bootstrap();
    await runtime.initialized;
    window.__storyForgeStartupComplete?.();
  } catch (error) {
    window.__storyForgeStartupComplete?.();
    showStartupError(error);
  }
}

startStoryForge();
