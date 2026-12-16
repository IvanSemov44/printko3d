# Архитектура: какво къде стои

Карта за човек и за ИИ: къде слагаш ново нещо и какво не се прави на всяко място. Общата структура на репото е в [project-start.md](project-start.md), правилата за код са в [CLAUDE.md](../CLAUDE.md), а защо са избрани слоевете са в решения [0006](decisions/0006-book-style-layers-and-controllers.md) и [0008](decisions/0008-code-style-reference-book.md). Този файл казва само **къде стои кой код**. Правилата за `Api` са в [0017](decisions/0017-api-structure-and-style.md), правилата за останалото и редът на работа са в [наръчника](handbook/README.md), а известните отклонения са в [tech-debt.md](tech-debt.md).

**Как се чете.** Описано е това, което е в репото. Когато файлът и кодът се разминават, поправя се файлът или се записва дълг в [tech-debt.md](tech-debt.md).

## Backend: четири проекта

Зависимостите вървят навътре: `Api` и `Infrastructure` зависят от `Application`, а `Application` от `Domain`. `Domain` не зависи от нищо.

| Проект                      | Какво е тук                                                                                                               | Какво не се прави тук                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `Storefront.Domain`         | Прости класове на обектите (`Category`, `Product`, `Cart`…), общият `Entity` с `Id`, `CreatedAt`, `UpdatedAt`, и enum-ите | Бизнес правила, EF, зависимости                             |
| `Storefront.Application`    | Услуги с правилата на модела, интерфейси на repository-та, входни модели, DTO, изключения                                 | Достъп до база (само през интерфейси от `Contracts/`), HTTP |
| `Storefront.Infrastructure` | EF Core (`DbContext`, конфигурации, миграции), repository-та, заявки за четене, Identity, проверка на базата              | Бизнес правила                                              |
| `Storefront.Api`            | Контролери, request модели, обработка на грешки, настройка на вход и конвейера, команди                                   | Бизнес правила, директен достъп до `DbContext`              |

### `Storefront.Application`

| Папка                 | Съдържание                                                                                                                                                                                                                                                                                                           |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Catalog/Services/`   | Услуги (`CategoryService`, `ProductService` с `ProductVariantService` и `ProductImageService` зад него, `StoreSettingsService`, `CatalogReadService`), техните интерфейси, `IServiceManager` и `ServiceManager`, статичните правила без база (`ProductRules`, `VariantRules`, `SlugRules`…), `Guard` и `FieldErrors` |
| `Catalog/Inputs/`     | Входните модели на услугите: `New…` и `Update…` (`NewCategory`, `UpdateCategory`…)                                                                                                                                                                                                                                   |
| `Catalog/Queries/`    | DTO и параметри за четене: това, което излиза от API (`CategoryDto`, `CategoryAdminDto`, `PagedResult<T>`, `ProductListQuery`)                                                                                                                                                                                       |
| `Catalog/Images/`     | Правила и граници за снимките на продукти (`ImageRules`, `ImageLimits`)                                                                                                                                                                                                                                              |
| `Carts/`              | Количката (решение 0027): `ICartService`/`CartService`, `CartToken` (бисквитката и нейният хеш), `CartDto`/`CartLineDto`, правилото за състоянието на ред (`CartLineRules`) и `CartCleanupService` (ежедневно чистене на стари колички)                                                                              |
| `Orders/`             | Поръчка като гост (решение 0032): `IOrderService`/`OrderService` (`PlaceAsync`), `PlaceOrderInput`, `OrderDto`/`OrderItemDto`, `IOrderNumberGenerator` със случаен номер, `OrderOptions`; решение 0036: `IOrderStatusService` (преходи по `OrderTransitions`, `CancelAsync` с връщане на наличността), `IOrderLookupService` (номер и имейл или токен) с `OrderLookupThrottle`, `OrderAccessToken`; решение 0037: `IOrderAdminService` (списък, брой по статус, детайл, стъпка, отказ), `OrderAdminListQuery`, `OrderAdminDto`, `OrderCancelledDto`, `OrderAdminListItemDto`                                                                                                                             |
| `Payments/`           | Плащане (решение 0035): `IPaymentService`/`PaymentService` (сесия, състояние, съобщение на доставчика, оживяване на късно плащане), `IPaymentProvider` и `IPaymentSimulator` (договорът на доставчика), `PaymentOptions`, `PaymentTestEnvironments` (предпазител за средата) |
| `Emails/`             | Опашка за изходящи писма (решение 0036): `IEmailOutboxService`/`EmailOutboxService` (праща, повтаря с нарастваща пауза, чисти изпратените), `EmailOutboxOptions` |
| `Contracts/`          | Интерфейсите на repository-та и `IRepositoryManager`, `ICatalogQueries` (четене за магазина и за админа)                                                                                                                                                                                                             |
| `Exceptions/`         | `NotFoundException`, `ValidationFailedException`, `ConflictException`, `RuleViolationException` (граница на правило, 422 с код). `ApiExceptionHandler` ги превежда в `ProblemDetails`                                                                                                                                |
| `Auth/`               | Интерфейси и модели за вход на администратор                                                                                                                                                                                                                                                                         |
| `Health/`, `Seeding/` | Проверка на базата и демо данните                                                                                                                                                                                                                                                                                    |

**Къде слагам ново бизнес правило?** В метод на услугата в `Application` (например `CategoryService`), с unit тест на правилото. Ако правилото може да се наложи и от базата (уникалност, външен ключ), налага се и там.

### `Storefront.Infrastructure`

| Папка           | Съдържание                                                                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Persistence/`  | `StorefrontDbContext`, `Configurations/` (по един клас на обект), `Migrations/`                                                                                                 |
| `Repositories/` | `*Repository`, `CatalogQueries` (четене към DTO със `Select`; админ продуктите и категориите са в `AdminProductQueries` и `AdminCategoryQueries` зад него), `RepositoryManager` |
| `Identity/`     | ASP.NET Identity: `AdminUser`, услуги за вход и създаване на администратор; `CustomerUser` и услугите за акаунта и за външен вход на купувача ([0039](decisions/0039-customer-accounts-password-and-social-login.md))                                                                                                      |
| `Storage/`      | Хранилище за снимки, съвместимо със S3 (`S3ImageStorage`, решение 0018)                                                                                                         |
| `Health/`       | Проверка на връзката с базата                                                                                                                                                   |

**Къде слагам нова колона?** В обекта на `Domain`, в конфигурацията му, нова миграция с ясно име, и се обновява `docs/database-schema.md` (генерира се, решение 0007).

### `Storefront.Api`

Правилата са в [0017](decisions/0017-api-structure-and-style.md).

| Папка          | Съдържание                                                                                                                                                                                                                                                                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Controllers/` | Публични: `CategoriesController`, `ProductsController`, `StoreSettingsController`, `CartController`, `OrdersController`, `ShippingController`, `PaymentsController`, `SitemapController`, `HealthController`. Затворени: `AuthController` (вход), `AdminCategoriesController`, `AdminProductsController`, `AdminProductImagesController`, `AdminStoreSettingsController`, `AdminShippingTariffController`, `AdminOrdersController`. Акаунт на купувача ([0039](decisions/0039-customer-accounts-password-and-social-login.md), със собствена бисквитка): `AccountController` (регистрация, вход, профил, поръчки; част от адресите са отворени) и `ExternalLoginController` (вход през Google и Facebook). Образец: `AdminCategoriesController` |
| `Requests/`    | Request моделите, един тип на файл, с атрибути за валидация и `ToModel()`. Образец: `UpdateCategoryRequest`                                                                                                                                                                                                                                                        |
| `Commands/`    | `MigrateCommand`, `SeedCommand`, `CreateAdminCommand` и `ApiCommands` (диспечерът). Образец: `MigrateCommand`                                                                                                                                                                                                                                                      |
| `Auth/`        | `AdminAuthSetup` (вход, бисквитка, затворено по подразбиране, лимит), `AdminLoginOptions`, `CsrfHeaderMiddleware`                                                                                                                                                                                                                                                  |
| `Errors/`      | `ApiExceptionHandler` (изключение към `ProblemDetails`) и `ApiProblems` (единственото място, което решава как изглежда грешка)                                                                                                                                                                                                                                     |
| `Background/`  | `CartCleanupWorker`: фонов процес, който пуска чистенето на колички веднъж на ден (настройки `CartCleanup:*` в `Setup/CartCleanupOptions`)                                                                                                                                                                                                                         |
| `Cart/`        | `CartCookie`: името, атрибутите и срока на бисквитката на количката (решение 0027)                                                                                                                                                                                                                                                                                 |
| `Setup/`       | `ApiSetup`: `AddApiServices` и `UseApiPipeline`. `Program.cs` само ги вика                                                                                                                                                                                                                                                                                         |

**Къде слагам нов адрес?** В контролер, под `/api/v1`. Нов админ адрес е затворен сам (политика „затворено по подразбиране“); не се слага `[AllowAnonymous]`, освен ако е публичен и е добавен нарочно в `ClosedByDefaultTests`.

## Тестове

| Проект                              | Какво е                                                                                 | Къде                                                                                                                    |
| ----------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `tests/Storefront.UnitTests`        | Правила на услугите, без база и мрежа. `FakeRepositoryManager` замества repository-тата | един плосък списък, файл на област (`CategoryManagementTests`)                                                          |
| `tests/Storefront.IntegrationTests` | API срещу истинска PostgreSQL в контейнер (Testcontainers)                              | `Auth/` (админ адреси), `Persistence/`, `ReadApi/`, `Storage/`; помощни класове `*ApiHost`, `ApiFactory`, `CatalogData` |
| `tests/e2e/`                        | Playwright. Още празно (D15)                                                            |                                                                                                                         |
| Frontend                            | Vitest и Testing Library, до файла, който тестват (`*.test.ts(x)`)                      |                                                                                                                         |

**Къде слагам тест?** До най-близкия по вид: правило на услуга означава unit тест, договор на адрес или ограничение на базата означава интеграционен тест, поведение на екран означава компонентен тест до компонента.

## Frontend (`src/web`, npm workspaces)

| Пакет         | Съдържание                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storefront/` | Публичният магазин. `src/features/` по функционалност: `account` (акаунт на купувача: вход, регистрация, профил, поръчки), `cart`, `catalog`, `checkout` (поръчка, плащане и страница „Тестово плащане“), `product`, `layout`, `orders` (страница „Поръчката ми“: по номер и имейл или по връзка с токен), `home`, `seo`, `store-settings`. Общи части в `src/components/` (`ImagePlaceholder`, `LoadingStatus`, `CatalogError`, `NotFoundPage`, `ProductCard`, `availability`, `leadTime`, `variantSelection`, `useCategoriesQuery`, `useCartQuery` с `cartKeys`, `lineStateNote`, решение 0028). Тестови помощници в `src/testing/` |
| `admin/`      | Админ панелът. `src/features/`: `auth`, `categories`, `orders`, `products`, `settings`, `shipping`. Влиза в `SignedIn` (меню и маршрути). Общи компоненти в `src/components/` (`AdminLayout`, `DataTable`, `StatusBadge`, `useStoreMoney`, `ConfirmDialog`, `PageLoadBoundary`)                                                                                                                                                                                                           |
| `shared/`     | Общ код: API слой в `src/api/` (публичен `client.ts`; общ `http.ts` (заявките и заглавието `X-Requested-With`), `cart.ts` (количката); админ: `adminCategories.ts`, `adminProducts.ts`, `adminSettings.ts`, `auth.ts`; проверка на отговорите `decode.ts`), генерираните типове (`src/api/schema.d.ts`, **не се пише на ръка**) и `openapi.json`, преводач (`i18n.ts`), пари (`money.ts`), цветове, снимки, форми (`forms.ts`: `createFormMessages` за съобщенията на zod схемите, решение 0040; `FormField`: етикет, поле, подсказка и грешка за двете приложения) |

Подредбата на файловете във всяка функционалност и границите за размер са във [frontend.md](handbook/frontend.md).

**Къде слагам нов текст за потребителя?** Във файла `locales/bg.json` на съответното приложение, никога в компонента.
**Откъде идват типовете за отговор?** От `openapi.json`: след промяна на API се обновява документът и се пуска `npm run api:types --workspace @storefront/shared`.
**Къде слагам заявка към API?** В `shared/src/api` и се ползва през TanStack Query (решение 0010), не директно от компонента.

## Бърза справка: „Искам да…“

| Искам да…                    | Правя                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Добавя правило за категория  | Метод в `CategoryService` и тест в `CategoryManagementTests`                                                                                |
| Добавя админ адрес           | Метод в контролер, DTO в `Application/Catalog/Queries`, `ProducesResponseType`, тест за `401` и `403`, обновен `openapi.json` и типове      |
| Променя схемата              | Обект в `Domain`, конфигурация, миграция, обновен `docs/database-schema.md` и интеграционен тест на ограничението                           |
| Добавя екран в панела        | Папка в `admin/src/features/<име>`, текстове в `locales/bg.json`, маршрут в `SignedIn`, тест на поведението                                 |
| Правя форма                  | `useForm` със zod схема в `*Validation.ts` и `FormField` за всяко поле (F16–F19, [0040](decisions/0040-forms-react-hook-form-zod.md)); образец `CategoryFormPage.tsx` |
| Записвам отклонение или дълг | Ред в [tech-debt.md](tech-debt.md); ако променя правило, решение в `docs/decisions`                                                         |
| Правя цяла функционалност    | Ред на работа в [new-feature.md](handbook/new-feature.md)                                                                                   |
| Чистя или деля голям файл    | [refactoring.md](handbook/refactoring.md) и границите за размер във [frontend.md](handbook/frontend.md) и [backend.md](handbook/backend.md) |
| Пиша на непознато място      | Капаните в [pitfalls.md](handbook/pitfalls.md)                                                                                              |
