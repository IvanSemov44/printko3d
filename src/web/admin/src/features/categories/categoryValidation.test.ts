import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { formMessages, type MessageKey } from '../../i18n';
import { categorySchema, DESCRIPTION_MAX_LENGTH, NAME_MAX_LENGTH } from './categoryValidation';

/** What the form holds: the input of the schema. */
type CategoryFormValues = z.input<typeof categorySchema>;

type CategoryField = keyof CategoryFormValues;
type TextValues = Pick<CategoryFormValues, 'name' | 'slug' | 'description' | 'sortOrder'>;

/** The errors of the schema as the form shows them: the text key of the first failed check of each field. */
function validateCategory(values: TextValues): Partial<Record<CategoryField, MessageKey>> {
  const result = categorySchema.safeParse({ ...values, parentId: '', isActive: true });
  const errors: Partial<Record<CategoryField, MessageKey>> = {};
  for (const issue of result.error?.issues ?? []) {
    const field = issue.path[0] as CategoryField;
    errors[field] ??= formMessages.read(issue);
  }
  return errors;
}

const VALID: TextValues = {
  name: 'Фигури',
  slug: 'figuri',
  description: '',
  sortOrder: '0',
};

describe('categorySchema', () => {
  it('accepts a valid form', () => {
    expect(validateCategory(VALID)).toEqual({});
  });

  it.each(['', '   '])('requires a name (%j)', (name) => {
    expect(validateCategory({ ...VALID, name }).name).toBe('categories.error.nameRequired');
  });

  it('limits the name length, counting without the outer spaces', () => {
    expect(validateCategory({ ...VALID, name: ` ${'a'.repeat(NAME_MAX_LENGTH)} ` })).toEqual({});
    expect(validateCategory({ ...VALID, name: 'a'.repeat(NAME_MAX_LENGTH + 1) }).name).toBe(
      'categories.error.nameTooLong',
    );
  });

  it('requires a slug', () => {
    expect(validateCategory({ ...VALID, slug: '' }).slug).toBe('categories.error.slugRequired');
  });

  it.each(['Figures', 'two words', '-a', 'a-', 'a--b', 'фигури'])('rejects the slug %j', (slug) => {
    expect(validateCategory({ ...VALID, slug }).slug).toBe('categories.error.slugInvalid');
  });

  it('limits the description length', () => {
    expect(
      validateCategory({ ...VALID, description: 'a'.repeat(DESCRIPTION_MAX_LENGTH + 1) })
        .description,
    ).toBe('categories.error.descriptionTooLong');
  });

  it.each(['', 'abc', '-1', '1.5', '1e3', '99999999999999999999'])(
    'rejects the sort order %j',
    (sortOrder) => {
      expect(validateCategory({ ...VALID, sortOrder }).sortOrder).toBe(
        'categories.error.sortOrderInvalid',
      );
    },
  );

  it('reports every problem at once, each on its own field', () => {
    const errors = validateCategory({ name: '', slug: '', description: '', sortOrder: 'x' });

    expect(Object.keys(errors).sort()).toEqual(['name', 'slug', 'sortOrder']);
  });
});

describe('categorySchema: what is sent', () => {
  it('sends the name without the outer spaces, an empty parent and description as null, and the sort order as a number', () => {
    expect(
      categorySchema.parse({
        name: ' Фигури ',
        slug: 'figuri',
        parentId: '',
        description: '   ',
        sortOrder: ' 7 ',
        isActive: false,
      }),
    ).toEqual({
      name: 'Фигури',
      slug: 'figuri',
      parentId: null,
      description: null,
      sortOrder: 7,
      isActive: false,
    });
  });

  it('sends a description that has text as it was typed', () => {
    expect(
      categorySchema.parse({
        name: 'Фигури',
        slug: 'figuri',
        parentId: 'parent-id',
        description: ' Малки фигури ',
        sortOrder: '0',
        isActive: true,
      }),
    ).toMatchObject({ parentId: 'parent-id', description: ' Малки фигури ' });
  });
});
