export function bootstrap(root = document.querySelector('#app')) {
  if (!root) {
    throw new Error('StoryForge root element "#app" was not found.');
  }

  root.dataset.appStatus = 'ready';
  const message = root.querySelector('#startup-message');

  if (message) {
    message.textContent = 'Foundation ready. StoryForge modules will be added incrementally.';
  }

  return { status: 'ready' };
}
