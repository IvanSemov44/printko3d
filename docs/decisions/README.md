# Записани решения

Тук се записва всяко решение, което променя правилата, архитектурата или обхвата. Един файл на решение, с номер и кратко име, например `0005-hosting-in-bulgaria.md`.

Формат на файла:

```markdown
# <номер>. <кратко заглавие>

Дата: ГГГГ-ММ-ДД
Статус: прието | заменено от <номер>

## Контекст

Какъв проблем решаваме и какви са ограниченията.

## Решение

Какво избираме.

## Последствия

Какво печелим, какво губим и какво се променя.
```

Решения до момента:

- [0001 – React SPA с Vite за публичния магазин](0001-react-spa-vite.md)
- [0002 – Един магазин на инсталация](0002-single-store-per-installation.md)
- [0003 – Магазин и админ панел като отделни приложения](0003-separate-storefront-and-admin.md)
- [0004 – Публично GitHub репо до включване на GitHub Pro](0004-public-repository.md)
- [0005 – Допускаме находката за minimatch в dev инструментите](0005-tolerate-minimatch-dev-alert.md)
- [0006 – Слоеве по книгата: прости ентита, repository-та, услуги и контролери](0006-book-style-layers-and-controllers.md)
- [0007 – Схемата на базата е в генериран документ, който се проверява](0007-generated-database-schema-document.md)
- [0010 – TanStack Query за слоя с API заявки и генерирани типове от OpenAPI](0010-tanstack-query-for-api-layer.md)
- [0008 – Книгата на Code Maze е справочник за стила на кода](0008-code-style-reference-book.md)
- [0009 – Списъкът с категории е без страниране](0009-categories-list-without-paging.md)
- [0011 – Адресът на снимка се сглобява от основен адрес в `config.json`](0011-image-url-from-base-address-in-config.md)
- [0012 – В демото миграциите и демо данните се пускат ръчно, с команди на API](0012-demo-migrations-and-seed-run-by-hand.md)
- [0013 – Двуфакторната защита на администратора се отлага до преди продукция](0013-defer-two-factor-until-before-production.md)
- [0014 – Сесията на администратора е бисквитка, а панелът препраща заявките към API](0014-admin-session-cookie-through-panel-proxy.md)
- [0015 – Ключовете за защита на данните са в базата](0015-data-protection-keys-in-database.md)
- [0016 – Админ списъкът с категории е без страниране, а редакциите се пазят с версия на реда](0016-admin-categories-list-and-row-version.md)
- [0017 – Структура и стил на `Storefront.Api`](0017-api-structure-and-style.md)
- [0018 – Снимките на продукти са в S3-съвместимо хранилище зад `IImageStorage`](0018-product-images-in-s3-compatible-storage.md)
- [0019 – Настройките на магазина се пазят с версия на реда, а валутата не се сменя, когато това би променило цените](0019-store-settings-row-version-and-currency-lock.md)
- [0020 – Картата на сайта идва от API, а липсващата страница е с `noindex`](0020-sitemap-from-api-and-soft-404.md)
- [0021 – Подредба на правилата: `CLAUDE.md`, наръчник и hooks](0021-claude-md-handbook-and-hooks.md)
- [0022 – Преглед на код при един разработчик](0022-code-review-with-one-developer.md)
- [0023 – Дизайн система: `docs/design.md`](0023-design-system.md)
- [0024 – TypeScript 7 за build на приложенията, 5.9 за linter-а](0024-two-typescript-versions.md)
- [0025 – React Compiler е включен в build на магазина и на админ панела](0025-react-compiler-in-the-build.md)
- [0026 – `@storefront/shared` се чете от изходния код през `resolve.alias`](0026-shared-alias-for-windows-links.md)
- [0027 – Количката е на сървъра, а купувачът се разпознава по бисквитка](0027-server-side-cart-with-anonymous-cookie.md)
- [0028 – Общите части на магазина са в `components/`, а изключенията са записани](0028-storefront-shared-components-and-exceptions.md)
- [0029 – Вариантите, снимките и редовете на количката са без собствена версия на реда](0029-variants-images-and-cart-lines-have-no-row-version.md)
- [0030 – Слетите клонове се трият автоматично](0030-merged-branches-are-deleted-automatically.md)
- [0031 – Имейлът е зад `IEmailSender`, с MailKit и локален прихващач Mailpit](0031-email-behind-iemailsender-with-mailkit.md)
- [0032 – Поръчката пази копия и има случаен номер, а гостът няма `Customer`](0032-guest-order-keeps-copies-and-a-random-number.md)
- [0033 – Наличността се взема при потвърждение на поръчката, в същата транзакция](0033-stock-is-taken-at-checkout-in-one-transaction.md)
- [0034 – Доставката се цени по тегло и е зад `IShippingProvider`](0034-shipping-priced-by-weight-behind-a-provider.md)
- [0035 – Плащането е зад `IPaymentProvider`, с подписани съобщения и срок за неплатена поръчка](0035-payment-behind-a-provider-with-signed-messages.md)
- [0036 – Статуси на поръчката, опашка за изходящи писма и достъп до поръчката по номер и имейл или по токен](0036-order-statuses-outgoing-email-queue-and-order-lookup.md)
- [0037 – Админ: поръчки, отказ от платена поръчка и връщане на пари на ръка](0037-admin-orders-refusal-and-refund-by-hand.md)
- [0038 – Админ панел: рамка, цветове на статусите и брояч по статус](0038-admin-panel-frame-status-colours-and-counts.md)
- [0039 – Клиентски акаунти: парола и социален вход, отделно от администратора](0039-customer-accounts-password-and-social-login.md)
- [0040 – Форми с react-hook-form и схеми от zod](0040-forms-react-hook-form-zod.md)
- [0041 – Четене за екран и DTO след запис](0041-reading-for-screens-and-dto-after-write.md)
- [0042 – AI помощник зад `IChatModel`, изключен по подразбиране, с дневен таван](0042-ai-assistant-behind-a-provider-off-by-default.md)
- [0043 – Помощникът създава празна количка за гост без бисквитка](0043-assistant-creates-an-empty-cart-for-a-guest.md)
