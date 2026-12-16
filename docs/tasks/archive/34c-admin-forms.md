## Задача

Формите на админ панела стават по-малки и по образеца: `FormField` е на едно място за двете приложения (D66), всяко поле в панела минава през него (D26), `products` не внася от `categories` (D25), а `ProductFormPage` и `SettingsPage` са под 250 реда (D21) с тестове под 500 (D24). Поведението не се променя.

## Контекст

- Дълг: [D21, D24, D25, D26](../../tech-debt.md) (раздел „Задача 16“) и [D66](../../tech-debt.md) (раздел „Задача 23“). Датата им („преди задача 28“) е минала два пъти. Решено в прегледа на дълга след задача 30 (2026-12-02).
- Правила: [frontend.md](../../handbook/frontend.md) (F2, F4, F5, F6, F7, F16), [refactoring.md](../../handbook/refactoring.md) (R6–R8, R13), решение [0028](../../decisions/0028-storefront-shared-components-and-exceptions.md) (къде стои общото в приложение).
- Образци: [30f](30f-account-forms-and-hooks.md) (общ код, преместен в `shared` с `git mv`, на части по един pull request), [21d](21d-storefront-shared-components.md) (общото в `src/components/`).
- Код:
  - `FormField`: [admin/src/components/FormField.tsx](../../src/web/admin/src/components/FormField.tsx) (с `FormField.test.tsx`, внася се от 7 файла) и [storefront/src/components/FormField.tsx](../../src/web/storefront/src/components/FormField.tsx) (копие с коментар за D66, внася се от 7 файла). Разликата е в коментарите и в `export` на `FormFieldProps`;
  - D26: [LoginForm.tsx](../../../src/web/admin/src/features/auth/LoginForm.tsx) и филтрите на [ProductListPage.tsx](../../../src/web/admin/src/features/products/ProductListPage.tsx) правят етикета и грешката на ръка;
  - D25: `ProductFormPage.tsx` внася `categoryTree`, `slug` и `useAdminCategories`; `ProductListPage.tsx` внася `useAdminCategories`; `productValidation.ts` внася `slug`;
  - D21: [ProductFormPage.tsx](../../../src/web/admin/src/features/products/ProductFormPage.tsx) е 561 реда, от които `ProductForm` е над 400; [SettingsPage.tsx](../../../src/web/admin/src/features/settings/SettingsPage.tsx) е 474, от които `SettingsForm` е над 370;
  - D24: [products.test.tsx](../../src/web/admin/src/features/products/products.test.tsx) е 1112 реда в четири `describe` (списък, форма, статус, варианти).

## Ред спрямо задача 35

Формите минават на react-hook-form и zod ([задача 35](35-forms-react-hook-form-zod.md), решение [0040](../../decisions/0040-forms-react-hook-form-zod.md)). Решено от човека на 2026-12-02:

- 34c-1, 34c-3 и 34c-4 са независими от 35 и вървят преди 35d;
- 34c-2 (`LoginForm`) се слива с част 4 на 35d: формата минава на новия образец и полетата ѝ през `FormField` в един pull request. Филтрите на `ProductListPage` не са в 35 и остават в 34c-2;
- 34c-5 и 34c-6 (делене на `ProductFormPage` и `SettingsPage`) чакат частите 6 и 8 на 35d, за да не делим код, който после ще се свие. След тях се решава дали деленето още трябва (D21).

## Критерии за приемане

**34c-1: `FormField` в `shared` (D66)**

- `admin/src/components/FormField.tsx` е преместен с `git mv` в `shared/src/` и е изнесен от `shared/src/index.ts`, заедно с теста. Копието в магазина е изтрито. Двете приложения го внасят от `@storefront/shared`.
- Тестовете на двете приложения минават без промяна на очакванията. Проверката с `axe` в двете минава.
- `architecture.md` сочи новото място. D66 е в „Платени“.

**34c-2: всяко поле през `FormField` (D26)**

Частта за `LoginForm` е готова в част 4 на 35d (35d-4): формата е на `useForm` и полетата ѝ са през `FormField`. Тук остават филтрите на `ProductListPage`.

- `LoginForm` и филтрите на `ProductListPage` ползват `FormField`. Етикетът, подсказката и грешката са вързани за полето както в другите форми (`aria-describedby`, `aria-invalid`).
- Липсващ тест за връзката „грешка ↔ поле“ на входа се пише първо, върху стария код (R6).
- D26 е в „Платени“.

**34c-3: `products` без внасяне от `categories` (D25)**

- `slug.ts`, `categoryTree.ts` и hook-ът за четене на категориите са в `admin/src/components/` (общо за две функционалности, 0028) с тестовете си. `categories` и `products` ги внасят оттам.
- В `features/products/` няма `from '../categories/`. Има проверка за това (търсене в описанието на pull request-а или lint правило, ако вече има такова за F2).
- D25 е в „Платени“.

**34c-4: `products.test.tsx` по поведение (D24, само тестове)**

- Файлът е разделен по `describe` на файлове под 500 реда (например `productList.test.tsx`, `productForm.test.tsx`, `productStatus.test.tsx`, `variants.test.tsx`). Общите данни за проба (`category()`, `variant()`, `product()`) са в `admin/src/testing/`.
- Броят на тестовете и проверките е същият, без промяна на очакванията. Commit тип `test:`.
- `products.test.tsx` е махнат от D24; редът остава за другите файлове.

**34c-5: `ProductFormPage` на части (D21)**

Преместена в [задача 37](37-split-admin-components.md) (37b), решено на 2026-12-16: след 35d `ProductFormPage` е 526 реда и деленето още трябва.

- `ProductForm` е разделен по секции (например основни данни, категория и вид на изпълнение, SEO) и hooks в свои файлове. Всеки файл е под 250 реда.
- Тестовете от 34c-4 минават без промяна на очакванията.
- `ProductFormPage` е махнат от D21.

**34c-6: `SettingsPage` на части (D21)**

Преместена в [задача 37](37-split-admin-components.md) (37c), решено на 2026-12-16: след 35d `SettingsPage` е 437 реда и деленето още трябва.

- Същото за `SettingsForm`. Липсващите тестове за частите, които се местят, се пишат първо (R6); `settings.test.tsx` е 431 реда и остава под 500.
- `SettingsPage` е махнат от D21. Редът остава за `CategoryFormPage`, `VariantForm`, `ImagesSection` и `ProductListPage`.

**За всички части**

- Всяка част е отделен pull request, в реда от „Ред спрямо задача 35“. Всяка е `refactor:` (или `test:` за 34c-4) и не променя поведение, текстове и вид.
- Ръчната проверка на засегнатите екрани е в описанието на pull request-а.

## Граници

- Не се пипат API, backend и `useFormValues`.
- Не се делят `CategoryFormPage`, `VariantForm`, `ImagesSection` и `ProductListPage` (освен филтрите в 34c-2), `images.test.tsx` и `categories.test.tsx`. Те остават в D21 и D24 за следваща задача за дълг.
- Не се пипат тестовите файлове с C# (D40).
- Нови пакети: не.
- Дълг: плаща D66, D26, D25 и частично D21 и D24. Не добавя нов; ако при деленето се намери проблем, записва се.
- Размер: 34c-1 е над пет файла само заради смяната на внасянията в двете приложения (механично, като 30f-2); планът го казва и иска одобрение. Другите части са до пет файла; ако 34c-5 трябва повече, дели се на две.

## Как се проверява

- Frontend (от `C:\...\src\web`, с главна буква на устройството): `npm run format:check`, `npm run lint`, `npm test`, `npm run build`.
- Backend не се пипа.
- Ръчно в `docker compose up --build`:
  - 34c-1, 34c-2: вход в панела с празна и грешна форма; поръчка в магазина с празно поле; грешката е под полето, а фокусът е на първото невалидно;
  - 34c-3: нов продукт с име на кирилица дава слъг; изборът на категория показва дървото;
  - 34c-5, 34c-6: нов продукт, редакция с конфликт на версията, запис на настройките, смяна на валутата.

## Преди да пишеш код

Дай кратък план за частта, която започваш: кои файлове се местят или създават и какво остава. Предположения, които да потвърдиш:

- `FormField` в `shared` е в `shared/src/FormField.tsx`, до `useFormValues.ts`; CSS класовете му са в стиловете на всяко приложение и не се местят;
- за 34c-3 в `components/` отива само hook-ът за четене на категориите (`useAdminCategories`), а мутациите остават в `features/categories/useCategories.ts`;
- 34c-4 е преди 34c-5, за да се дели формата върху тестове, които вече са по поведение.
