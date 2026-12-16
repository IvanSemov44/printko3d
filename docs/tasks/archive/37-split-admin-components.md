## Задача

Шестте компонента на админ панела над 250 реда са разделени по секции и hooks, всеки файл е под 250 реда, а поведението, текстовете и видът не се променят (D21).

## Контекст

- Дълг: [D21](../../tech-debt.md) (раздел „Задача 16“). Тази задача поема 34c-5 и 34c-6 от [34c](34c-admin-forms.md) и останалите четири компонента от D21. Решено от човека на 2026-12-16, след като задача 35 намали двата най-големи само с около 35 реда.
- Правила: [frontend.md](../../handbook/frontend.md) F5 (до 250 реда), F6 (компонентът прави едно нещо), F4 (общото при второто ползване); [refactoring.md](../../handbook/refactoring.md) R6–R8 (тестовете минават преди и не се сменят), R13 (не по пътя извън файловете на задачата).
- Образци: [34c-3](34c-admin-forms.md) и [30f](30f-account-forms-and-hooks.md) (общ код, преместен на части, по един pull request); `ProductStatusSection.tsx`, `VariantsSection.tsx` и `ImagesSection.tsx` (секции, които вече са извън `ProductFormPage`).
- Размер на 2026-12-16 (`wc -l`):

  | Компонент | Редове | Какво има в него |
  | --- | --- | --- |
  | [ProductFormPage.tsx](../../../src/web/admin/src/features/products/ProductFormPage.tsx) | 526 | `ProductForm` (ред 94 до 457): `useForm`, слъгът от името, грешките на сървъра, конфликтът на версията и полетата на основните данни, на вида на изпълнение с наличността на вариантите и на SEO; страницата, която зарежда и подрежда секциите |
  | [SettingsPage.tsx](../../../src/web/admin/src/features/settings/SettingsPage.tsx) | 437 | `SettingsForm` (ред 65 до 397): `useForm`, полетата, контрастът на цвета, два `ConfirmDialog` (валута и демо режим) и записът |
  | [CategoryFormPage.tsx](../../../src/web/admin/src/features/categories/CategoryFormPage.tsx) | 306 | `CategoryForm` и страницата |
  | [ImagesSection.tsx](../../../src/web/admin/src/features/products/ImagesSection.tsx) | 297 | `ImageThumb`, `ImageRow` и секцията с действията |
  | [ProductListPage.tsx](../../../src/web/admin/src/features/products/ProductListPage.tsx) | 283 | филтрите в адреса (`readFilters`, `writeFilters`), `ProductRow` и страницата |
  | [VariantForm.tsx](../../../src/web/admin/src/features/products/VariantForm.tsx) | 264 | формата на вариант |

- Едно и също в шест файла: `function message(error)` превежда грешката на поле (`read` от `formMessages` и `t`). Копията са в `CategoryFormPage`, `ProductFormPage`, `SettingsPage`, `VariantForm`, `ImageUploadForm` и `TariffStepFields`. `formMessages` и `t` са в [admin/src/i18n.ts](../../../src/web/admin/src/i18n.ts).
- Тестовете на тези екрани: `productForm.test.tsx`, `variants.test.tsx`, `productList.test.tsx`, `productStatus.test.tsx`, `images.test.tsx` (816 реда), `settings.test.tsx` (438), `categories.test.tsx` (573), `accessibility.test.tsx`.

## Критерии за приемане

**37a: един преводач на грешката на поле**

- `message(error)` е на едно място в `admin/src/i18n.ts` (до `formMessages`), с unit тест. Шестте копия са махнати и файловете го внасят оттам.
- Това е единственото излизане извън шестте компонента: `ImageUploadForm` и `TariffStepFields` се пипат само в `import` реда и в махнатото копие.

**37b: `ProductFormPage` (526)**

- Полетата са в секции в свои файлове, например основни данни (категория, име, слъг, описания), вид на изпълнение (вид, срок, наличност по варианти) и SEO. Логиката на записа (грешки на сървъра, конфликт на версията, навигация след запис) е в hook.
- `ProductFormPage.tsx` и всеки нов файл са под 250 реда.

**37c: `SettingsPage` (437)**

- Полетата и двата диалога за потвърждение (валута, демо режим) са в свои компоненти или hook; записът и конфликтът са в hook.
- Всеки файл е под 250 реда. Ако липсва тест за част, която се мести, той се пише първо, върху стария код (R6).

**37d: `CategoryFormPage` (306)**

- `CategoryForm` е в свой файл или полетата му са в секция; всеки файл е под 250 реда.
- `categories.test.tsx` (573) е разделен по поведение на `categoryList.test.tsx` и `categoryForm.test.tsx`, а общото (`fakeApi`, `renderAt`, данните) е в `admin/src/testing/categoriesApi.tsx`, както в 34c-4. Тестовете са същите (имена, проверки, брой); деленето е отделен commit с тип `test:`. Решено от човека на 2026-12-16, за да има къде да влязат тестовете на записа преди преместването (R6).

**37e: `ImagesSection` (297)**

- `ImageThumb` и `ImageRow` са в свой файл; `ImagesSection.tsx` е под 250 реда.
- `images.test.tsx` (816) е разделен по поведение по същия начин като `categories.test.tsx` в 37d. Решено от човека на 2026-12-16.

**37f: `ProductListPage` (283)**

- Филтрите (`readFilters`, `writeFilters` и формата им) и `ProductRow` са в свои файлове; всеки е под 250 реда.

**37g: `VariantForm` (264)**

- Полетата или логиката на записа са изнесени така, че всеки файл е под 250 реда.

**За всички части**

- Цялата задача е един pull request, а всяка част е един или повече commit-а с тип `refactor:` (R7). Решено от човека на 2026-12-16. Изключение от правилото за 15 минути преглед: прегледът е commit по commit, всеки commit е една част. След всяка част се пускат всички проверки и ръчната проверка, както при отделен pull request, и резултатът е в описанието на pull request-а по части. Тестовете минават преди и след и не се променят: същите имена, същите проверки, същият брой (R8). Броят се дава в описанието на pull request-а.
- Новите файлове следват подредбата във [frontend.md](../../handbook/frontend.md) (секция или поле в собствен компонент, логиката в hook).
- Ръчната проверка на засегнатия екран е в описанието на pull request-а.
- След последната част: D21 е в „Платени“, а колоните „Днес“ на F5 и F6 във `frontend.md` са „Да“ след проверка с `wc -l` (капан 26). Ако някоя част остане, редът остава с нея.

## Граници

- Не се пипат API, backend, `shared` и магазинът.
- Не се сменят поведение, текстове (`locales/bg.json`) и вид (CSS).
- Тестовите файлове над 500 реда `categories.test.tsx` и `images.test.tsx` (D24) се делят в 37d и 37e (решено от човека на 2026-12-16). Деленето само мести тестове, без да ги променя (R8), в отделен commit с тип `test:`. `ProductPage.test.tsx` на магазина остава в D24.
- Нови пакети: не.
- Дълг: плаща D21. Ако при деленето се намери нещо друго, записва се в `tech-debt.md`, не се поправя по пътя (R13).
- Размер: един pull request за цялата задача (виж „За всички части“). Всяка част е до пет файла; 37a пипа седем (шест копия и `i18n.ts` с теста му), но само с махане на копие и смяна на `import`. Ако 37b или 37c трябва повече от пет файла, стават два commit-а.

## Как се проверява

- Frontend (от `C:\...\src\web`, с главна буква на устройството): `npm run format:check`, `npm run lint`, `npm test`, `npm run build`; `wc -l` на засегнатите файлове.
- Backend не се пипа. Ако се сменя `architecture.md` или `tech-debt.md`: `dotnet test tests/Storefront.IntegrationTests --filter "FullyQualifiedName~Storefront.IntegrationTests.Architecture"` (`ArchitectureMapTests` и `FileSizeTests` четат тези файлове).
- Ръчно в `docker compose up --build admin`, без да се записват реални данни:
  - 37b, 37g: нов продукт (слъг от кирилица, грешка под празно поле, фокус на първото невалидно), редакция и вариант;
  - 37c: настройки с грешен цвят, смяна на валутата с потвърждение;
  - 37d: нова категория и редакция;
  - 37e: снимките на продукт (изисква хранилището в Supabase да е пуснато);
  - 37f: филтрите на списъка с продукти, страниране и връщане назад в браузъра.

## Преди да пишеш код

Дай кратък план за частта, която започваш: кои файлове се създават и какво остава. Предположения, които да потвърдиш:

- редът е 37a (по-малко повторения във всички) → 37b → 37c → 37d → 37e → 37f → 37g, в един pull request;
- 37a слага `message` в `i18n.ts`, а не в `components/`, защото е част от превода на формите и стои до `formMessages`;
- `images.test.tsx` и `categories.test.tsx` не се делят тук, а в отделна задача за D24. (Сменено на 2026-12-16: делят се в 37d и 37e, виж критериите им.)
