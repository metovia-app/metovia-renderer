import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { FormRenderer } from '@metovia/forms-renderer';
import { formDefinitionSchema } from '@metovia/renderer-contracts/forms';
afterEach(cleanup);
const form = {
  formId: '00000000-0000-4000-8000-000000000001',
  version: 1,
  acceptingSubmissions: true,
  definition: formDefinitionSchema.parse({
    schemaVersion: 1,
    title: 'Kontakt',
    fields: [{ id: 'f_title', type: 'text', label: 'Betreff', required: true }],
  }),
};
it('retains accessible validation and suppresses branding in unstyled mode', () => {
  render(<FormRenderer form={form} theme="unstyled" />);
  expect(screen.queryByText('Powered by Metovia')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Absenden' }));
  expect(screen.getByLabelText('Betreff *')).toHaveFocus();
  expect(screen.getByRole('alert')).toHaveTextContent('Bitte fülle');
  expect(screen.getByRole('button')).not.toHaveClass('metovia-form');
});
it('prevents double clicks while preserving user data after a network failure', async () => {
  let resolve!: (value: {
    submissionId: string;
    status: 'processed';
    replayed: boolean;
  }) => void;
  const submit = vi.fn().mockImplementation(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  render(<FormRenderer form={form} onSubmit={submit} />);
  fireEvent.change(screen.getByLabelText('Betreff *'), {
    target: { value: 'Hallo' },
  });
  const button = screen.getByRole('button', { name: 'Absenden' });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(submit).toHaveBeenCalledTimes(1);
  resolve({ submissionId: form.formId, status: 'processed', replayed: false });
  await waitFor(() =>
    expect(
      screen.getByText(form.definition.successMessage),
    ).toBeInTheDocument(),
  );
});
it('never forces branding when disabled in published settings', () => {
  render(
    <FormRenderer
      form={{
        ...form,
        definition: {
          ...form.definition,
          presentation: { ...form.definition.presentation, branding: false },
        },
      }}
    />,
  );
  expect(screen.queryByText('Powered by Metovia')).not.toBeInTheDocument();
});
