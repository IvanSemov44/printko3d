import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** Fills a field like a person: chooses the option of a list, or clears the field and types the value. */
export async function type(label: string, value: string) {
  const user = userEvent.setup();
  const field = screen.getByLabelText(label);
  if (field instanceof HTMLSelectElement) {
    await user.selectOptions(field, value);
    return;
  }
  await user.clear(field);
  if (value !== '') {
    await user.type(field, value);
  }
}
