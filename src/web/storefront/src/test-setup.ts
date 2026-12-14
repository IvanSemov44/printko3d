import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// The pages are loaded lazily, and the first test of a file loads the page and the form libraries it uses. Under a
// full parallel run that can take longer than the default second, so the waits get three.
configure({ asyncUtilTimeout: 3000 });

// jsdom does not implement scrolling.
Element.prototype.scrollIntoView = vi.fn();

afterEach(() => {
  cleanup();
});

// jsdom has no modal dialogs yet. This stand-in opens and closes them the way the browser does, without the focus handling.
if (typeof HTMLDialogElement.prototype.showModal !== 'function') {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}
