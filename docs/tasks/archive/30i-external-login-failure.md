## Задача

Грешка или отказ при доставчика на връщане към `/signin-google` и `/signin-facebook` води купувача до страницата за вход със съобщение, а не до JSON със статус 500 (D76).

## Контекст

- Дълг: [D76](../../tech-debt.md), раздел „Задача 30“. Намерено на 2026-11-16 в демото (`invalid_client` при грешна тайна на Google). Решено в прегледа на дълга след задача 30 (2026-12-02): демото с вход през Google е публично, затова „преди публично внедряване“ вече е дошло.
- Критерият на [задача 30](30-customer-accounts.md) иска грешка от доставчика да води до страницата за вход със съобщение. Решение [0039](../../decisions/0039-customer-accounts-password-and-social-login.md).
- Правила: [security.md](../../handbook/security.md) (грешката не разкрива вътрешни детайли), [backend.md](../../handbook/backend.md), [testing.md](../../handbook/testing.md).
- Код:
  - [CustomerAuthSetup.cs](../../../src/backend/Storefront.Api/Auth/CustomerAuthSetup.cs): `AddGoogle` и `AddFacebook` нямат `Events.OnRemoteFailure`;
  - [ExternalLoginController.cs](../../../src/backend/Storefront.Api/Controllers/ExternalLoginController.cs): `LoginError(code)` и `ShopAddress(path)` са образецът за пренасочване с код; при свързване на доставчик към акаунта грешката отива на `/account?error=…`;
  - [ExternalLoginAddress.cs](../../../src/backend/Storefront.Api/Auth/ExternalLoginAddress.cs): адресът на магазина идва от `OrderOptions.StorefrontUrl`, никога от заявката;
  - магазинът вече познава кода: `external_failed` в [accountErrors.ts](../../../src/web/storefront/src/features/account/accountErrors.ts).
- Тестове: [ExternalLoginApiTests.cs](../../../tests/Storefront.IntegrationTests/Auth/ExternalLoginApiTests.cs). `TheCallbackOfAProvider_WithAnAnswerThatIsNotRight_SignsNobodyIn` праща подправен `state` и проверява само, че никой не е вписан; статусът (днес 500) не се проверява.

## Критерии за приемане

- Първо, в отделен commit, тест, който пада върху днешния код (правило 12): `GET /signin-google?code=forged&state=forged` отговаря с пренасочване към `{StorefrontUrl}/account/login?error=external_failed`. Същото за `/signin-facebook`. Подправеният `state` е начинът да се стигне до грешката без истински доставчик.
- Тест и за отказ на екрана на доставчика (`?error=access_denied` с подправен `state`): същото пренасочване.
- После поправката: `OnRemoteFailure` за двете схеми пренасочва към страницата за вход с код `external_failed` и вика `HandleResponse()`.
- Отговорът не съдържа текста на изключението, името на доставчика в грешка или друго вътрешно (security.md). Има тест, че тялото е празно и в адреса има само `error=external_failed`.
- Грешката е записана в журнала на ниво `Warning` със схемата и вида на изключението, без `code`, `state`, тайни и лични данни.
- Адресът на пренасочването е от `OrderOptions.StorefrontUrl`, както в `ExternalLoginAddress` и в контролера, а не от заявката.
- Съществуващият тест `…SignsNobodyIn` минава без промяна.
- Поправката е счупена нарочно (махнат `OnRemoteFailure`) и новите тестове падат.
- D76 е в „Платени“ в `tech-debt.md`.

## Граници

- Не се пипат магазинът, текстовете и успешният път на входа.
- При неуспешно **свързване** на доставчик към вече влязъл акаунт пренасочването е същото (към страницата за вход). Връщане към `/account?error=…` иска да се знае намерението на ниво схема и е отделен ред, ако се окаже нужно.
- Не се пише Playwright тест (D15, D72).
- Нови пакети: не. Пипа вход, затова планът се одобрява преди кода.
- Дълг: плаща D76. Ако се реши да не се различава вход от свързване, добавя ред за това.
- Размер: три файла: `CustomerAuthSetup.cs`, `ExternalLoginApiTests.cs`, `tech-debt.md`. Ако общото пренасочване отиде в отделен клас в `Auth/`, четири.

## Как се проверява

- Backend (от корена): `dotnet format Storefront.slnx --verify-no-changes`, `dotnet build Storefront.slnx`, `dotnet test Storefront.slnx`.
- Frontend не се пипа.
- Ръчно в `docker compose up --build` с измислени ключове на Google (грешна тайна): „Вход с Google“, съгласие, връщане. Вижда се страницата за вход със съобщението за неуспешен вход, а в журнала на API има един ред `Warning` без тайни. Същото с „Отказ“ на екрана на Google.

## Преди да пишеш код

Дай кратък план и списък с предположенията си. Клон: `fix/external-login-failure`. Предположения, които да потвърдиш:

- един метод (например `ExternalLoginFailure.Redirect` в `Auth/`) се ползва и от двете схеми, за да не се пише пренасочването два пъти;
- подправеният `state` минава през същия `OnRemoteFailure` като грешка от доставчика (`invalid_client`), затова тестът с него проверява и случая от демото.
