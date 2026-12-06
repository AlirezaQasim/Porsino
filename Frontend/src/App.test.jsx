import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import './i18n';
import App from './App';

beforeEach(() => {
  window.history.pushState({}, '', '/');
  global.fetch = vi.fn().mockResolvedValue({
    ok: false,
    status: 401,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ success: false }),
  });
});

test('renders bilingual language selection page and toggles theme cleanly', async () => {
  render(<App />);

  expect(await screen.findByText(/فارسی/i)).toBeInTheDocument();
  expect(screen.getByText(/english/i)).toBeInTheDocument();

  await waitFor(() => {
    expect(document.documentElement.dir).toBe('rtl');
  });

  const themeToggle = screen.getByRole('button', { name: /تغییر تم|switch theme/i });
  const beforeTheme = document.documentElement.dataset.theme;
  fireEvent.click(themeToggle);
  expect(document.documentElement.dataset.theme).not.toBe(beforeTheme);
});
