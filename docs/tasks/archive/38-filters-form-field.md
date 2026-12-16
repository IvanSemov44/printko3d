## Задача

Полетата на филтрите в списъка с продукти и полето за търсене в списъка с поръчки минават през `FormField`. Поведението, текстовете и видът не се променят (D26, F16).

## Контекст

- Дълг: [D26](../../tech-debt.md). Текстът на плана му („прави се заедно с D21“) е остарял, защото D21 е платен в задача 37 без него.
- Правило: [frontend.md](../../handbook/frontend.md) F16. Всяко поле за текст, число или избор е във `FormField`. Изключение е кутия за отметка с един етикет. Сега колоната „Днес“ е „**Не**: филтрите на `ProductListPage`“.
- Решение [0040](../../decisions/0040-forms-react-hook-form-zod.md) изключва филтрите от react-hook-form („Извън обхвата“), не от `FormField`. Филтрите остават без `useForm`.
- Компонентът е [FormField.tsx](../../../src/web/shared/src/FormField.tsx). Той рисува `div.field`, `label` и полето, с подсказка и грешка по избор.
- Местата (`grep -rn "<label" --include=*.tsx` в `src/web` на 2026-12-16, извън тестовете и `FormField`):

  | Файл | Поле | В D26 |
  | --- | --- | --- |
  | [ProductFilters.tsx](../../../src/web/admin/src/features/products/ProductFilters.tsx) | статус (`select`), категория (`select`), търсене (`input`) | да |
  | [OrderListPage.tsx](../../../src/web/admin/src/features/orders/OrderListPage.tsx) ред 120 | търсене (`input`) | не: същото нарушение, намерено при подготовката на тази задача |

  Останалите етикети на ръка са на отметки и радио бутони, които F16 позволява: `CategoryForm`, `SettingsForm`, `CheckoutPage`, `ShippingSection` и `VariantPicker`.
- Тестовете намират тези полета по етикет: `productList.test.tsx` по „Състояние“, „Категория“ и „Търсене по име“, а `orders.test.tsx` по `/Търсене/`. Така те проверяват, че етикетът е вързан с полето.
- Зависи от задача 37. `ProductFilters.tsx` е създаден там. Решено от човека на 2026-12-16: задачата се прави в клона на 37 (`refactor/split-admin-components`) и влиза в същия pull request, с отделни commit-и.

## Критерии за приемане

- Статусът, категорията и търсенето в `ProductFilters.tsx` и търсенето в `OrderListPage.tsx` са в `FormField`. Подсказки и грешки няма, както и днес.
- Атрибутите `id` на полетата и текстовете на етикетите са същите. Добавя се само `name` на двата `select`, който идва от `FormField`.
- Търсенето остава обикновена форма с `key={filters.search}` и `defaultValue`, без `useForm`.
- Всички тестове минават без промяна (R8). Броят им е същият преди и след.
- `grep -rn "<label" --include=*.tsx` в `src/web`, извън тестовете и `FormField.tsx`, намира само отметки и радио бутони.
- D26 е в „Платени“ в `tech-debt.md`. Колоната „Днес“ на F16 във `frontend.md` е „Да“ след проверката с `grep` (капан 26).

## Граници

- Не се пипат API, backend, `shared`, магазинът, текстовете (`locales/bg.json`) и CSS.
- Не се пипат `productListFilters.ts`, логиката на филтрите в адреса и бутонът „Изчисти филтрите“.
- Нови пакети: не.
- Дълг: плаща D26. Ако се намери друго, записва се в `tech-debt.md`, не се поправя по пътя (R13).
- Размер: 4 файла (2 компонента, `tech-debt.md`, `frontend.md`), под 15 минути преглед. Commit-и `refactor(products)`, `refactor(orders)` и `docs` в pull request-а на задача 37.

## Как се проверява

- Frontend (от `C:\...\src\web`, с главна буква на устройството): `npm run format:check`, `npm run lint`, `npm test` (броят преди и след), `npm run build`.
- `grep -rn "<label" --include=*.tsx src/web/admin/src src/web/storefront/src | grep -v "\.test\.tsx"`.
- Сменят се `tech-debt.md` и `frontend.md`, затова се пуска `dotnet test tests/Storefront.IntegrationTests --filter "FullyQualifiedName~Storefront.IntegrationTests.Architecture"`.
- Ръчно в `docker compose up --build admin`, без да се записват данни:
  - продукти: статус, категория и търсене филтрират, адресът се сменя, „Изчисти филтрите“ връща всичко, а щракване по етикета дава фокус на полето;
  - поръчки: търсенето филтрира и щракване по етикета дава фокус на полето.

## Преди да пишеш код

Дай кратък план и списък с предположенията си.
