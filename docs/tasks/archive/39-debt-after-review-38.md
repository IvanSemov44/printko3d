## Задача

Дългът, който прегледът след задача 38 реши да се плати, е платен на части: request моделите са по един тип на файл и това се проверява автоматично (D90), магазинът вика API само през hooks (D77), продуктовите услуги са в границите (D67, D38, D39), броят на `fireEvent` и `querySelector` в тестовете не може да расте и е свален, а тестовите файлове са под 500 реда (D24, D28, D40, D42, D84), а `@testing-library/jest-dom` е на 8 (D88).

## Контекст

- Прегледът: [tech-debt-paid.md](../../tech-debt-paid.md), „Преглед на дълга след задача 38“ (2026-12-16). Решено от човека на 2026-12-16: петте предложени задачи (39–43 в отчета) стават една задача с подточки. D15 и D72 (Playwright) остават за задача 33; промяната на `/new-task` не се прави.
- Дълг: [D24, D28, D35, D37, D38, D39, D40, D42, D67, D77, D84, D88, D90](../../tech-debt.md). D35 и D37 не се плащат тук (виж „Граници“).
- Правила: [frontend.md](../../handbook/frontend.md) F10; [backend.md](../../handbook/backend.md) B2; решение [0017](../../decisions/0017-api-structure-and-style.md), правило 4; [test-writing-rules.md](../../handbook/test-writing-rules.md) TW9, TW10, TW21; [refactoring.md](../../handbook/refactoring.md) R6–R9, R13; [CLAUDE.md](../../../CLAUDE.md), правило 12 (тест не се отслабва).
- Образци: `account/useAccountMutations.ts` (hook на функционалност около `useMutation`, F10); `checkout/usePayment.ts` (hook за плащането, който `TestPaymentPage` още не ползва); `FileSizeTests.cs` и `ApiStructureTests.cs` в `tests/Storefront.IntegrationTests/Architecture/` (проверка, която чете файловете на репото); задача [37](37-split-admin-components.md) (делене на тестов файл по поведение, отделен commit с тип `test:`).
- Състояние на 2026-12-16:

  | Дълг | Какво | Колко |
  | --- | --- | --- |
  | D90 | `Requests/CustomerRequests.cs` (6 типа), `Requests/OrderLookupRequests.cs` (2 типа); правило 4 не се проверява от `ApiStructureTests` | 2 файла → 8 |
  | D77 | `useMutation` или `useQuery` направо в компонента: `account/ConfirmEmailPage`, `ExternalConnections`, `ForgotPasswordPage`, `ResetPasswordPage`, `checkout/TestPaymentPage`, `orders/MyOrderPage` (и `useQuery` в него) | 6 файла |
  | D67 | `IProductService` има 17 публични метода (граница 12); 10 от тях (варианти и снимки) само предават към `ProductVariantService` и `ProductImageService`. `AddVariantAsync` се вика от 12 файла | 17 → 7 |
  | D38, D39 | `product.not_found` и `store_settings.not_found` на по две места; `EnsureCategoryExistsAsync` чете цялата категория | 3 услуги |
  | D40 | `ProductManagementTests` 815, `AdminProductsApiTests` 796, `ProductImageManagementTests` 529, `AdminProductImagesApiTests` 520 реда | 4 файла |
  | D28 | `fireEvent.` в тестовете: admin `products` 71, `categories` 22, `settings` 15, `App.test` 8; storefront `cart` 37, `product` 7, `catalog` 5, `layout` 4 | 171 |
  | D42 | `querySelector` в тестовете извън `document.head` и JSON-LD: storefront `cart` 7, `product` 7, `checkout` 2, `catalog` 1, `accessibility` 1; admin `AdminLayout` 1 | 19 |
  | D84 | `stub`, `CUSTOMER`, `bodyOf`, `recordLocations` копирани в 4 теста на `account/` | 4 файла |
  | D88 | `jest-dom` 7; с 8 `npm run lint` дава 8 грешки (7 × `no-unsafe-argument`, 1 × `no-confusing-void-expression`); затворен с `@dependabot ignore` в #125 | 1 пакет |

## Критерии за приемане

**39a: брояч, който спира растежа (D28, D42)**

- Проверка в `tests/Storefront.IntegrationTests/Architecture/` (до `FileSizeTests`, без нов пакет) брои `fireEvent.` и `querySelector`/`querySelectorAll` в `*.test.ts(x)` на `src/web`. Броят се сравнява с таван в теста (171 и 19 на 2026-12-16). Над тавана тестът пада със съобщение кои файлове имат повече.
- Не се броят `document.head.querySelector…` и търсенето на JSON-LD (`script[type="application/ld+json"]`): в `<head>` няма роли.
- Видян да пада (TW19): временно добавен `fireEvent.click` в един тест прави проверката червена; после се маха.
- Всяка следваща подточка, която сваля броя, сваля и тавана в същия commit.

**39b: един request тип на файл (D90)**

- Осемте типа от `CustomerRequests.cs` и `OrderLookupRequests.cs` са в свой файл с името на типа; двата стари файла ги няма. Тестът намери и трети файл: `ReplaceShippingTariffRequest.cs` държеше и `ShippingStepRequest` (задача 25); той също е в свой файл. Имената, атрибутите и коментарите са същите.
- `ApiStructureTests` има `Rule4_ARequestFile_HoldsOneTypeNamedAfterIt`: всеки файл в `Requests/` има точно един публичен тип с името на файла. Видян да пада върху стария код, преди местенето (в commit-а е след него, за да не остава червен commit).
- `openapi.json` и `schema.d.ts` не се променят (R9).

**39c: магазинът вика API през hooks (D77)**

- Шестте компонента не внасят `useMutation` и `useQuery` от `@tanstack/react-query` и не викат функции на API от `@storefront/shared` направо. Заявките са в hooks на функционалността: за `account/` до `useAccountMutations.ts` (или в нов `use…` файл, ако той мине 250 реда); за `TestPaymentPage` в `usePayment.ts`; за `MyOrderPage` в `orders/useOrderLookup.ts` или подобен.
- При плащането се намериха още два компонента със същото нарушение, които D77 не назоваваше: `AccountOrdersPage` и `AccountOrderPage` (`useQuery` направо). Те са в `account/useMyOrders.ts`.
- Тестовете на тези екрани минават без промяна на очакванията (R8).
- Колоната „Днес“ на F10 във `frontend.md` е „Да“ след проверка с `grep` (капан 26); D77 е платен.

**39d: продуктовите услуги (D67, D38, D39)**

- `IServiceManager` дава `ProductVariants` и `ProductImages` със свои интерфейси. Контролерите, семето и тестовете ги викат направо; `IProductService` и `ProductService` нямат методите за варианти и снимки (7 публични метода).
- `product.not_found` и `store_settings.not_found` се създават на едно място всеки (D38).
- `ICategoryRepository.ExistsAsync(id, ct)` с `AnyAsync`; `EnsureCategoryExistsAsync` го ползва. Тест в `CatalogServiceTests` (D39).
- Тестовете минават с еднакъв брой; `FileSizeTests` минава без ред за `ProductService`.

**39e: големите C# тестови файлове (D40)**

- Четирите файла са разделени по поведение (например продукт, статус, варианти; качване, подредба, изтриване) в класове под 500 реда; общите помощници са в споделен файл.
- Само местене: същите имена на тестовете, същите проверки, същият брой (R8). Отделен commit с тип `test:`.

**39f: `userEvent` и роли, по функционалност (D28, D42, D84)**

- На части, всяка е един или няколко commit-а и сваля тавана от 39a:
  - 39f-1: `account/` (D84): четирите файла внасят от `testing/accountStubs.ts`; `stub` с други параметри вика общия;
  - 39f-2: storefront `cart` (37 и 7);
  - 39f-3: storefront `product`, `catalog`, `layout`, `checkout`, `accessibility` (16 и 11). Първо `ProductPage.test.tsx` (523 реда, D24) се дели по поведение под 500 реда, само с местене, в отделен commit с тип `test:` (решено от човека на 2026-12-16);
  - 39f-4: admin `categories`, `settings`, `App.test`, `AdminLayout` (45 и 1);
  - 39f-5: admin `products` (71).
- `fireEvent` става `userEvent` (`const user = userEvent.setup()`), търсенето е по роля и етикет. Където елементът няма роля, а проверката е за съдържание (например че почистеният HTML няма `<b>` или `<img>`), `querySelector` остава с коментар защо; таванът го включва.
- Нито една проверка не е махната или отслабена (правило 12); броят на тестовете е същият.
- След 39f-5: D24, D28, D42 и D84 са платени; таванът на `fireEvent` брои само събития, които `userEvent` не дава (например `fireEvent.error` за файл, който не се зарежда), всяко с коментар защо.

**39g: `jest-dom` 8 (D88)**

- `@testing-library/jest-dom` е на 8 в `src/web/package.json` и в lock файла. `npm run lint` е без грешки, без `any`, без `eslint-disable` и без отслабен тест.
- В pull request-а: бележка, че след сливането човекът пише `@dependabot unignore` в #125 (или казва на ИИ да го направи).

**За всички части**

- Цялата задача е един клон и един pull request, отворен, когато всички подточки са готови (решено от човека на 2026-12-16). Всяка подточка е един или повече commit-а с ясен тип (`test:`, `refactor:`, `chore(deps):`); прегледът е commit по commit, както при задача 37.
- След всяка част се пускат всички проверки от „Как се проверява“; резултатът и броят на тестовете се записват и влизат в описанието на pull request-а по части.
- Платеният ред отива най-отгоре в `tech-debt-paid.md` в commit-а на частта, която го плаща; ако част остане, редът остава с нея и с обновено число.

## Граници

- Не се сменят поведение, адреси на API, договорът (`openapi.json`), текстове (`locales/bg.json`), видът и схемата на базата. Миграции няма.
- D35 (`busy` без `is`) и D37 (`!` без коментар) не се плащат тук: остават „при задача, която пипа файла“. Ако 39c или 39d пипа файл от тях, поправката е в рамките на файла (правило на скаута), не по пътя другаде.
- Нови пакети: не. Вдигането на `jest-dom` от 7 на 8 в 39g е одобрено с тази задача (2026-12-16).
- Размер: един pull request за цялата задача (виж „За всички части“), commit по подточка. Механично местене може да мине пет файла (39b: 8 нови и 2 изтрити; 39d: извикванията в 12 файла; 39e: 4 файла стават около 10); тогава местенето е отделен commit без друга промяна.
- Дълг: плаща D24, D28, D38, D39, D40, D42, D67, D77, D84, D88, D90. Нов дълг, намерен по пътя, се записва в `tech-debt.md`, не се поправя (R13).

## Как се проверява

- Backend (от корена): `dotnet format Storefront.slnx --verify-no-changes`, `dotnet build Storefront.slnx`, `dotnet test Storefront.slnx`; след 39b и 39d `git diff` на `openapi.json` и `schema.d.ts` е празен.
- Frontend (от `C:\...\src\web`, с главна буква на устройството): `npm run format:check`, `npm run lint`, `npm test`, `npm run build`.
- Брояч: `dotnet test tests/Storefront.IntegrationTests --filter "FullyQualifiedName~Storefront.IntegrationTests.Architecture"`.
- Ръчно в `docker compose up --build`:
  - 39c: забравена парола, нова парола по връзка, потвърждение на имейла, свързване с Google в профила, „Тестово плащане“ (успех и отказ), „Поръчката ми“ по номер и имейл и по връзка от писмото;
  - 39d: нов продукт с вариант и снимка в панела, смяна на статус, страница на продукта в магазина;
  - 39b, 39e, 39f, 39g: само автоматичните проверки (няма промяна в поведението).

## Преди да пишеш код

Дай кратък план за подточката, която започваш: кои файлове се пипат и какво остава. Предположения, които да потвърдиш:

- редът е 39a → 39b → 39c → 39d → 39e → 39f-1…5 → 39g: първо броячът, за да не расте броят, докато се плаща; 39g е последна, защото част от осемте грешки може да изчезнат с пренаписаните тестове;
- броячът е C# тест до `FileSizeTests`, а не Vitest тест, защото там вече има четене на файловете на репото (`RepositoryFiles`);
- в 39d извикванията се пренасочват в отделен commit от махането на методите, за да се вижда, че тестовете не се променят по смисъл.
