## Задача

`DELETE` на снимка на продукт отговаря с `204` без тяло, както иска правило 6 на 0017, а панелът чете продукта наново (D60).

## Контекст

- Дълг: [D60](../../tech-debt.md), раздел „Други“. Единственото известно изключение в `ApiStructureTests` (`DeleteReturningTheNewState`). Решено в прегледа на дълга след задача 30 (2026-12-02).
- Решения: [0017](../../decisions/0017-api-structure-and-style.md) (правило 6), [0016](../../decisions/0016-admin-categories-list-and-row-version.md) (версията на реда, която панелът пази).
- Образец: [21h](21h-cart-rest-status-codes.md), където двата `DELETE` на количката минаха на `204`, а магазинът чете количката със `GET`.
- Код:
  - [AdminProductImagesController.cs](../../../src/backend/Storefront.Api/Controllers/AdminProductImagesController.cs), `Delete`: връща `Ok(await services.Product.GetAsync(...))`;
  - [ApiStructureTests.cs](../../../tests/Storefront.IntegrationTests/Architecture/ApiStructureTests.cs): `DeleteReturningTheNewState` и тестът, че изключението още съществува;
  - [adminProducts.ts](../../../src/web/shared/src/api/adminProducts.ts), `deleteProductImage`: чете продукт от отговора;
  - [useProducts.ts](../../../src/web/admin/src/features/products/useProducts.ts), `useDeleteImage`: `onSuccess: remember` записва продукта от отговора.
- Тестове: `AdminProductImagesApiTests` (`Delete_RemovesTheRowAndTheFile_…`, `Delete_OfAnUnknownImage_Is404WithACode`), `images.test.tsx` в панела, `adminProducts.test.ts` в `shared`.

## Критерии за приемане

- Първо, в отделен commit, тестовете са сменени към новия договор и падат върху днешния код:
  - `DELETE /api/v1/admin/products/{id}/images/{imageId}` отговаря `204` без тяло; редът и файлът са махнати, а следващата снимка става основна (проверява се с `GET`);
  - `DeleteReturningTheNewState` и тестът за него са махнати; правило 6 в `ApiStructureTests` е без изключения.
- `Delete` на непозната снимка остава `404` с кода си.
- `deleteProductImage` връща `Promise<void>`. `useDeleteImage` след успех маха или обявява за остарял продукта (`invalidateQueries`), а панелът го чете със `GET`. Версията на продукта в панела е тази от `GET`, затова следваща редакция не дава `version_conflict`. Има тест за това в `images.test.tsx`.
- `ProducesResponseType`, XML коментарът, `openapi.json` и `schema.d.ts` казват `204`.
- Старият код (`200` с продукт) е върнат за проба и новите тестове падат.
- D60 е в „Платени“ в `tech-debt.md`.

## Граници

- Не се пипат другите адреси на снимките (качване, подреждане, основна) и магазинът.
- Промяна на договора на API: планът се одобрява преди кода.
- Нови пакети: не.
- Дълг: плаща D60, не добавя нов.
- Размер: пет файла с код и тестове (`AdminProductImagesController.cs`, `ApiStructureTests.cs`, `AdminProductImagesApiTests.cs`, `adminProducts.ts` с теста му, `useProducts.ts`), плюс `images.test.tsx` и `tech-debt.md`; `openapi.json` и `schema.d.ts` са генерирани и не се броят. Над пет файла е, защото договорът се сменя от двете страни наведнъж; ако планът го раздели (backend и после панел), между двете части панелът трябва да работи, а това не е възможно без временна съвместимост. Затова е една промяна, а планът го казва и иска одобрение.

## Как се проверява

- Backend (от корена): `dotnet format Storefront.slnx --verify-no-changes`, `dotnet build Storefront.slnx`, `dotnet test Storefront.slnx`.
- Frontend (от `C:\...\src\web`): `npm run format:check`, `npm run lint`, `npm test`, `npm run build`.
- Ръчно в `docker compose up --build`: в панела махни основната снимка на продукт; в мрежовия раздел `DELETE` е `204`, следва `GET` на продукта, следващата снимка е основна; после смени името на продукта и запиши без конфликт.

## Преди да пишеш код

Дай кратък план и списък с предположенията си. Клон: `fix/image-delete-204`. Предположения, които да потвърдиш:

- `images.test.tsx` е 747 реда (D24); в него се сменят само отговорът на `DELETE` и се добавя един тест, без да се дели. Ако [34c](34c-admin-forms.md) го е разделил преди това, тестът отива в новия файл за снимки;
- `useDeleteImage` при успех обявява за остарели продукта (`forget(productId)`) и списъка (`LIST_KEY`), защото списъкът показва основната снимка. `useForgetProduct` днес маха само продукта.
