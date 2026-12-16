## Задача

`architecture.md` отговаря на `ls` след задачи 22–30, а `pitfalls.md` има трите грешки, които се повториха в тези задачи.

## Контекст

- Прегледът на дълга след задача 30 (2026-12-02), стъпки 5 и 6 на [cadence.md](../../handbook/cadence.md). Разминаването на картата е грешка, не дълг, затова няма ред в `tech-debt.md`.
- Капан 24 в [pitfalls.md](../../handbook/pitfalls.md) („Остаряла карта“), стъпка 10 на [new-feature.md](../../handbook/new-feature.md).
- Описанието е обновено на 2026-12-16 спрямо `ls` след 30h, 30i, 35 и 36. Задача 35 вече махна `useFormValues` от реда на `admin` и добави `forms.ts` в реда на `shared`, затова тази точка е махната оттук.
- Намерено при прегледа (не се преразказва, проверява се с `ls`):
  - **Application:** няма `Customers/`, `Shipping/`, `Migrations/` (`IDatabaseMigrator`);
  - **Infrastructure:** няма `Email/`, `Payments/`, `Shipping/`;
  - **Api:** `Auth/` изброява само админа (няма `CustomerAuthSetup`, `CustomerSession`, `ExternalLink*`, `ExternalLogin*`); `Background/` само `CartCleanupWorker` (няма `EmailOutboxWorker`, `PaymentExpiryWorker`); `Setup/` само `ApiSetup` (няма `CartCleanupOptions`, `OrderRateLimits`, `SiteOptions`);
  - **storefront/components:** няма `FormField` (копието по D66; ако [34c-1](34c-admin-forms.md) е слята преди 34a, файлът вече го няма и не се добавя);
  - **shared/src:** няма `config`, `numbers`, `health`, `ApiStatus`, `useApiHealth`, `index.ts` (входът на пакета);
  - **shared/src/api:** няма `account`, `orders`, `payments`, `shipping`, `adminOrders`, `adminShipping`, `publicReaders`;
  - **тестове:** в интеграционните няма `Architecture/`, `Background/`, `Email/`, `Emails/`, `Payments/`.
- Повтарящи се грешки:
  - `useMutation` направо в компонента на магазина (D77, след 35 остава само частта за F10): задачи 23, 26, 27, 30, шест файла. Капан 18 хваща само заявка в `useEffect`. Образец: [useAccountMutations.ts](../../../src/web/storefront/src/features/account/useAccountMutations.ts);
  - `openapi.json` не е обновен след промяна на API (D69): задачи 24–27. Капан 22 хваща само ръчна редакция на `schema.d.ts`;
  - колоната „Днес“ на правило във `frontend.md` е „Да“, а кодът не го спазва (D77). Няма капан за това.

## Критерии за приемане

- Всяка папка и всеки файл от горния списък е в таблицата на своя проект в `architecture.md`, с едно изречение какво стои в него и решението, ако има.
- Проверка: за `Storefront.Application`, `Storefront.Infrastructure`, `Storefront.Api` (и подпапките `Auth/`, `Background/`, `Setup/`), `admin/src/components`, `storefront/src/components`, `shared/src`, `shared/src/api` и `tests/Storefront.IntegrationTests` всяко име от `ls` е в картата и всяко име в картата е в `ls`. В описанието на pull request-а е изходът на `ls` и резултатът.
- `pitfalls.md` има:
  - капан 18 разширен с „`useMutation` или `useQuery` направо в компонента“ (как се познава, защо, как, образец `useAccountMutations.ts`, откъде: D77);
  - капан 22 разширен (или нов капан след него) с „API е сменен, а `openapi.json` не е“ (как се познава: промяна в `Controllers/` или `Requests/` без промяна в `openapi.json`; как: `npm run api:types`; откъде: D69);
  - нов капан под „Документи и процес“: „Днес: Да“ без проверка (как се познава: колоната „Днес“ не е сверена с кода при задачата, която пише правилото; как: проверката е команда или търсене в описанието; откъде: D77).
- Не се добавят нови правила и не се сменят съществуващи: само карта и капани.
- Таблиците в `architecture.md` не се подравняват наново: diff-ът съдържа само променените и новите редове. `npm run format:check` проверява само `src/web`, не `docs/`, затова не се пуска `prettier --write` върху документите.
- `ArchitectureMapTests` минава (чете редовете на картата).

## Граници

- Само документи: `docs/architecture.md`, `docs/handbook/pitfalls.md`. Кодът не се пипа.
- Ако при `ls` се намери нещо, което изглежда като грешка в кода (например две папки `Email/` и `Emails/` в тестовете), то се записва като ред в `tech-debt.md` или се казва на човека, не се мести тук.
- Нови пакети: не.
- Дълг: не плаща и не добавя ред, освен в горния случай.
- Размер: два файла, до 15 минути преглед.

## Как се проверява

- Backend (от корена): `dotnet test tests/Storefront.IntegrationTests --filter ArchitectureMapTests`.
- Ръчно: `ls` на папките от критериите срещу картата; `git diff --stat` показва само променените редове.

## Преди да пишеш код

Дай кратък план и списък с предположенията си. Клон: `docs/architecture-map-after-30`. Предположения, които да потвърдиш:

- редовете за `Repositories/` изброяват класовете за четене (`*Queries`), а не всяко repository;
- в таблицата на интеграционните тестове се изброяват папките, а не файловете;
- в `shared/src` и в `components/` проверката е по име без разширение, а тестовете (`*.test.ts(x)`) не се изброяват.
