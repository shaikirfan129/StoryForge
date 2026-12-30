import { mountApplicationShell } from './shell.js';

export function bootstrap(root = document.querySelector('#app')) {
  if (!root) {
    throw new Error('StoryForge root element "#app" was not found.');
  }

  return mountApplicationShell(root);
}
