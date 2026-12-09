// SPDX-License-Identifier: GPL-3.0-or-later
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // DOMPurify needs a DOM; the renderer page runs in WebView2 (Chromium), jsdom stands in for it.
    environment: 'jsdom',
    include: ['test/**/*.test.js'],
  },
});
