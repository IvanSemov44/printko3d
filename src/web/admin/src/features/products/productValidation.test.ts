import { describe, expect, it } from 'vitest';
import { formMessages, type MessageKey } from '../../i18n';
import { parseWholeNumber, productSchema, type ProductFormValues } from './productValidation';

type TextValues = Omit<ProductFormValues, 'variantStock'>;
type ProductErrors = Partial<Record<keyof ProductFormValues, MessageKey>>;

const VALID: TextValues = {
  categoryId: 'c1',
  name: 'Дракон',
  slug: 'drakon',
  shortDescription: 'Кратко',
  description: 'Дълго',
  fulfilmentType: 'InStock',
  leadTimeDays: '',
  seoTitle: '',
  seoDescription: '',
};

/** The errors of the schema as the form shows them: the text key of the first failed check of each field. */
function validateProduct(values: TextValues): ProductErrors {
  const result = productSchema([]).safeParse({ ...values, variantStock: {} });
  const errors: ProductErrors = {};
  for (const issue of result.error?.issues ?? []) {
    const field = issue.path[0] as keyof ProductFormValues;
    errors[field] ??= formMessages.read(issue);
  }
  return errors;
}

function errorsFor(overrides: Partial<TextValues>) {
  return validateProduct({ ...VALID, ...overrides });
}

describe('parseWholeNumber', () => {
  it.each([
    ['0', 0],
    ['7', 7],
    [' 12 ', 12],
  ])('reads "%s" as %i', (text, expected) => {
    expect(parseWholeNumber(text)).toBe(expected);
  });

  it.each(['', 'abc', '-1', '1.5', '1e3', '1 2', '+3', '9007199254740993'])(
    'rejects "%s"',
    (text) => {
      expect(parseWholeNumber(text)).toBeNull();
    },
  );
});

describe('productSchema', () => {
  it('accepts a valid in-stock product', () => {
    expect(validateProduct(VALID)).toEqual({});
  });

  it('needs a category', () => {
    expect(errorsFor({ categoryId: '' }).categoryId).toBe('products.error.categoryRequired');
  });

  it.each(['', '   '])('needs a name (got "%s")', (name) => {
    expect(errorsFor({ name }).name).toBe('products.error.nameRequired');
  });

  it('accepts a name of 200 characters and rejects 201', () => {
    expect(errorsFor({ name: 'а'.repeat(200) }).name).toBeUndefined();
    expect(errorsFor({ name: 'а'.repeat(201) }).name).toBe('products.error.nameTooLong');
  });

  it('measures the name without the spaces around it', () => {
    expect(errorsFor({ name: ` ${'а'.repeat(200)} ` }).name).toBeUndefined();
  });

  it('needs a slug', () => {
    expect(errorsFor({ slug: '' }).slug).toBe('products.error.slugRequired');
  });

  it.each(['Dragon', 'two words', '-dragon', 'dragon-', 'dra--gon', 'дракон', 'dragon\n'])(
    'rejects the slug "%s"',
    (slug) => {
      expect(errorsFor({ slug }).slug).toBe('products.error.slugInvalid');
    },
  );

  it('accepts a slug of 200 characters and rejects 201', () => {
    expect(errorsFor({ slug: 'a'.repeat(200) }).slug).toBeUndefined();
    expect(errorsFor({ slug: 'a'.repeat(201) }).slug).toBe('products.error.slugInvalid');
  });

  it('accepts a short description of 200 characters and rejects 201', () => {
    expect(errorsFor({ shortDescription: 'а'.repeat(200) }).shortDescription).toBeUndefined();
    expect(errorsFor({ shortDescription: 'а'.repeat(201) }).shortDescription).toBe(
      'products.error.shortDescriptionTooLong',
    );
  });

  it('allows an empty short description and description', () => {
    expect(errorsFor({ shortDescription: '', description: '' })).toEqual({});
  });

  it('needs a lead time of at least one day for a made-to-order product', () => {
    const made = { fulfilmentType: 'MadeToOrder' as const };
    expect(errorsFor({ ...made, leadTimeDays: '' }).leadTimeDays).toBe(
      'products.error.leadTimeInvalid',
    );
    expect(errorsFor({ ...made, leadTimeDays: '0' }).leadTimeDays).toBe(
      'products.error.leadTimeInvalid',
    );
    expect(errorsFor({ ...made, leadTimeDays: '1.5' }).leadTimeDays).toBe(
      'products.error.leadTimeInvalid',
    );
    expect(errorsFor({ ...made, leadTimeDays: '1' }).leadTimeDays).toBeUndefined();
  });

  it('ignores the lead time of an in-stock product', () => {
    expect(errorsFor({ fulfilmentType: 'InStock', leadTimeDays: 'abc' })).toEqual({});
  });

  it('limits the SEO fields', () => {
    expect(errorsFor({ seoTitle: 'а'.repeat(200) }).seoTitle).toBeUndefined();
    expect(errorsFor({ seoTitle: 'а'.repeat(201) }).seoTitle).toBe(
      'products.error.seoTitleTooLong',
    );
    expect(errorsFor({ seoDescription: 'а'.repeat(500) }).seoDescription).toBeUndefined();
    expect(errorsFor({ seoDescription: 'а'.repeat(501) }).seoDescription).toBe(
      'products.error.seoDescriptionTooLong',
    );
  });

  it('reports every wrong field at once', () => {
    const errors = errorsFor({ categoryId: '', name: '', slug: 'Bad slug' });

    expect(Object.keys(errors).sort()).toEqual(['categoryId', 'name', 'slug']);
  });
});

describe('productSchema: the stock of the variants when a made-to-order product becomes in-stock', () => {
  const ids = ['v-small', 'v-large'];

  function stockIssues(
    fulfilmentType: 'InStock' | 'MadeToOrder',
    variantStock: Record<string, string>,
  ) {
    const result = productSchema(ids).safeParse({
      ...VALID,
      fulfilmentType,
      leadTimeDays: '5',
      variantStock,
    });
    return (result.error?.issues ?? []).map((issue) => [issue.path, formMessages.read(issue)]);
  }

  it('needs a whole number for every variant, each error on its own field', () => {
    expect(stockIssues('InStock', { 'v-small': '', 'v-large': '1.5' })).toEqual([
      [['variantStock', 'v-small'], 'products.error.variantStockInvalid'],
      [['variantStock', 'v-large'], 'products.error.variantStockInvalid'],
    ]);
  });

  it('sends the stock by the id of each variant', () => {
    const result = productSchema(ids).parse({
      ...VALID,
      variantStock: { 'v-small': ' 3 ', 'v-large': '0' },
    });

    expect(result.variantStock).toEqual({ 'v-small': 3, 'v-large': 0 });
  });

  it('asks for no stock while the product stays made to order', () => {
    expect(stockIssues('MadeToOrder', { 'v-small': '', 'v-large': '' })).toEqual([]);
    expect(
      productSchema(ids).parse({
        ...VALID,
        fulfilmentType: 'MadeToOrder',
        leadTimeDays: '5',
        variantStock: {},
      }),
    ).not.toHaveProperty('variantStock');
  });

  it('shows the stock errors together with the errors of the other fields', () => {
    const result = productSchema(ids).safeParse({
      ...VALID,
      name: '',
      variantStock: { 'v-small': '', 'v-large': '2' },
    });

    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(['name', 'variantStock']);
  });
});

describe('productSchema: what is sent', () => {
  it('sends the name without the outer spaces, empty SEO fields as null and no lead time for an in-stock product', () => {
    expect(
      productSchema([]).parse({
        ...VALID,
        name: ' Дракон ',
        leadTimeDays: 'abc',
        seoTitle: '  ',
        seoDescription: '',
        variantStock: {},
      }),
    ).toEqual({
      categoryId: 'c1',
      name: 'Дракон',
      slug: 'drakon',
      shortDescription: 'Кратко',
      description: 'Дълго',
      fulfilmentType: 'InStock',
      leadTimeDays: null,
      seoTitle: null,
      seoDescription: null,
    });
  });

  it('sends the lead time of a made-to-order product as a number, and SEO texts as they were typed', () => {
    expect(
      productSchema([]).parse({
        ...VALID,
        fulfilmentType: 'MadeToOrder',
        leadTimeDays: ' 7 ',
        seoTitle: ' Дракон ',
        variantStock: {},
      }),
    ).toMatchObject({ leadTimeDays: 7, seoTitle: ' Дракон ' });
  });
});
