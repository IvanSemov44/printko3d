import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { formMessages, type MessageKey } from '../../i18n';
import { imageEditSchema, imageUploadSchema, validateImageFile } from './imageValidation';

type ImageErrors = Partial<Record<'file' | 'altText', MessageKey>>;

/** The errors of a schema as the form shows them: the text key of the first failed check of each field. */
function errorsOf(schema: z.ZodType, values: unknown): ImageErrors {
  const errors: ImageErrors = {};
  for (const issue of schema.safeParse(values).error?.issues ?? []) {
    const field = issue.path[0] as keyof ImageErrors;
    errors[field] ??= formMessages.read(issue);
  }
  return errors;
}

function validateAltText(altText: string): MessageKey | undefined {
  return errorsOf(imageEditSchema, { altText, variantId: '' }).altText;
}

function validateImageUpload(chosen: File | null, altText: string): ImageErrors {
  return errorsOf(imageUploadSchema, { file: chosen ?? undefined, altText, variantId: '' });
}

const MAX = 5 * 1024 * 1024;

function file(size: number, type: string, name = 'photo.jpg'): File {
  return new File([new Uint8Array(size)], name, { type });
}

describe('validateImageFile', () => {
  it('wants a file', () => {
    expect(validateImageFile(null)).toBe('images.error.fileRequired');
    expect(validateImageFile(undefined)).toBe('images.error.fileRequired');
  });

  it('refuses an empty file', () => {
    expect(validateImageFile(file(0, 'image/jpeg'))).toBe('images.error.fileEmpty');
  });

  it('accepts a file of exactly the maximum size and refuses one byte more', () => {
    expect(validateImageFile(file(MAX, 'image/jpeg'))).toBeUndefined();
    expect(validateImageFile(file(MAX + 1, 'image/jpeg'))).toBe('images.error.fileTooLarge');
  });

  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', (type) => {
    expect(validateImageFile(file(10, type))).toBeUndefined();
  });

  it.each(['image/svg+xml', 'image/gif', 'text/plain', 'application/pdf', ''])(
    'refuses the type "%s", even for a file that is named .jpg',
    (type) => {
      expect(validateImageFile(file(10, type, 'photo.jpg'))).toBe('images.error.fileType');
    },
  );

  it('judges the size before the type', () => {
    expect(validateImageFile(file(MAX + 1, 'image/gif'))).toBe('images.error.fileTooLarge');
  });
});

describe('imageEditSchema: the alt text', () => {
  it('wants text that is not only spaces', () => {
    expect(validateAltText('')).toBe('images.error.altRequired');
    expect(validateAltText('   ')).toBe('images.error.altRequired');
  });

  it('accepts 300 characters after trimming and refuses 301', () => {
    expect(validateAltText(` ${'а'.repeat(300)} `)).toBeUndefined();
    expect(validateAltText('а'.repeat(301))).toBe('images.error.altTooLong');
  });
});

describe('imageUploadSchema', () => {
  it('reports both fields at once', () => {
    expect(validateImageUpload(null, '')).toEqual({
      file: 'images.error.fileRequired',
      altText: 'images.error.altRequired',
    });
  });

  it('is empty for a good file and text', () => {
    expect(validateImageUpload(file(10, 'image/png'), 'Дракон')).toEqual({});
  });
});

describe('what the image schemas send', () => {
  it('sends the file, the alt text without the outer spaces and no variant for the whole product', () => {
    const chosen = file(10, 'image/png');

    expect(imageUploadSchema.parse({ file: chosen, altText: ' Дракон ', variantId: '' })).toEqual({
      file: chosen,
      altText: 'Дракон',
      variantId: null,
    });
  });

  it('sends the chosen variant', () => {
    expect(imageEditSchema.parse({ altText: 'Дракон', variantId: 'v1' })).toEqual({
      altText: 'Дракон',
      variantId: 'v1',
    });
  });
});
