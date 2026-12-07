import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ExternalEmbed } from '@metovia/article-renderer';
import { resolveEmbed } from '@metovia/renderer-contracts/content';
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('does not retain a failed player when the editorial resource changes', async () => {
  vi.useFakeTimers();
  const first = resolveEmbed('https://youtu.be/dQw4w9WgXcQ')!;
  const next = resolveEmbed('https://vimeo.com/123456')!;
  const view = render(<ExternalEmbed value={first} />);
  fireEvent.click(
    screen.getByRole('button', { name: 'Inhalt von youtube laden' }),
  );
  const { act } = await import('@testing-library/react');
  await act(() => vi.advanceTimersByTime(15001));
  expect(screen.getByText(/Inhalt konnte nicht geladen werden/)).toBeVisible();
  view.rerender(<ExternalEmbed value={next} />);
  expect(screen.queryByText(/Inhalt konnte nicht geladen werden/)).toBeNull();
  fireEvent.click(
    screen.getByRole('button', { name: 'Inhalt von vimeo laden' }),
  );
  expect(view.container.querySelector('iframe')?.src).toContain(
    'player.vimeo.com/video/123456',
  );
});

it('requires fresh consent and a fresh loading deadline for a replacement resource', async () => {
  vi.useFakeTimers();
  const first = resolveEmbed('https://youtu.be/dQw4w9WgXcQ')!;
  const next = resolveEmbed('https://vimeo.com/123456')!;
  const view = render(<ExternalEmbed value={first} />);
  fireEvent.click(
    screen.getByRole('button', { name: 'Inhalt von youtube laden' }),
  );
  fireEvent.load(view.container.querySelector('iframe')!);
  view.rerender(<ExternalEmbed value={next} />);
  expect(view.container.querySelector('iframe')).toBeNull();
  fireEvent.click(
    screen.getByRole('button', { name: 'Inhalt von vimeo laden' }),
  );
  const { act } = await import('@testing-library/react');
  await act(() => vi.advanceTimersByTime(15001));
  expect(view.container.querySelector('iframe')).toBeNull();
  expect(screen.getByText(/Inhalt konnte nicht geladen werden/)).toBeVisible();
  expect(
    screen.getByRole('link', { name: /Original bei vimeo/ }),
  ).toBeVisible();
});
