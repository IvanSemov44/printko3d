## Задача

`AssistantService` върти цикъла „модел, инструмент, модел“ зад договора `IChatModel`, с таван на ходовете и с инструменти, избрани по това кой пита, а `TestChatModel` го кара без ключ и без мрежа.

## Контекст

- Решение: [0042](../decisions/0042-ai-assistant-behind-a-provider-off-by-default.md), раздели „Слоеве и договори“ и „Историята от браузъра е само текст“. План: [ai-chat.md](../ideas/ai-chat.md), раздел 6 (цикълът) и етап 0. Етап 0 е задача 40: 40a е решението (готово), 40b е тази.
- Образец за доставчик зад интерфейс: `IPaymentProvider` ([IPaymentProvider.cs](../../src/backend/Storefront.Application/Payments/IPaymentProvider.cs)) и `TestPaymentProvider` ([TestPaymentProvider.cs](../../src/backend/Storefront.Infrastructure/Payments/TestPaymentProvider.cs)), регистрирани в [DependencyInjection.cs](../../src/backend/Storefront.Infrastructure/DependencyInjection.cs). Договорът и неговите `record`-и са в един файл.
- Правила: [backend.md](../handbook/backend.md), [csharp-golden-rules.md](../handbook/csharp-golden-rules.md), [test-writing-rules.md](../handbook/test-writing-rules.md). Граници на размера: `FileSizeTests` (услуга до 300 реда и 12 публични метода).
- Днес в `Storefront.Application` няма папка `Assistant` и няма нищо за AI.

## Критерии за приемане

**40b-1: договорите и цикълът (`Application` и тестове)**

- `IChatModel` в `Application/Assistant` приема история (текстове на купувача и на помощника), описанията на позволените инструменти и резултатите от инструментите в текущото съобщение. Връща или текст, или едно или повече искания за инструмент, заедно с изразходваните токени (вход и изход).
- `IAssistantTool` има име, описание, схема на входа (JSON) и `ExecuteAsync(input, caller, cancellationToken)`. Има и проверка дали е достъпен за дадения `AssistantCaller`.
- `AssistantCaller` казва дали пита гост (с ключа на количката), регистриран купувач (с неговия `Id`) или администратор. Нито едно поле не идва от модела.
- `AssistantService.SendAsync(request, caller, cancellationToken)`:
  - `request` съдържа само текстове, без роля „инструмент“. Типът не позволява на браузъра да подаде резултат от инструмент;
  - подава на модела само инструментите, достъпни за `caller`;
  - изпълнява поисканите инструменти поред и връща резултатите на модела, докато той не отговори с текст;
  - спира след най-много `MaxTurns` викания на модела (по подразбиране 5, от `AssistantOptions` в `Application/Assistant`, като `OrderOptions`, с проверка `IsValid`). Тогава връща резултат „таванът на ходовете е стигнат“ без текст. Текстът за купувача е във фронтенда, по правило 1;
  - при име на инструмент, който не е позволен на `caller` или не съществува, не изпълнява нищо и връща на модела резултат „няма такъв инструмент“;
  - при изключение в инструмента връща на модела общ резултат „грешка“ без съобщението на изключението и продължава цикъла. `OperationCanceledException` не се хваща;
  - връща текста, сбора на токените и списък с какво са променили инструментите (например `cart`). Всеки инструмент казва сам какво променя.
- Unit тестове с тестов модел в тестовия проект, който връща подредени отговори, и тестов инструмент. Тестовете проверяват:
  - отговор без инструмент;
  - един инструмент, после текст;
  - два инструмента в един отговор;
  - таванът на ходовете спира цикъла точно след `MaxTurns` викания;
  - недостъпен инструмент не се изпълнява;
  - грешка в инструмента не стига до модела с подробностите си;
  - `caller` стига до инструмента непроменен;
  - сборът на токените;
  - отказ през `CancellationToken`.

**40b-2: `TestChatModel` (`Infrastructure`)**

- `TestChatModel` в `Infrastructure/Assistant` е детерминиран, без мрежа и без ключ:
  - ако има позволени инструменти и още няма резултат в това съобщение, иска първия от тях с текста на купувача като вход;
  - след резултат отговаря с текст, който съдържа резултата;
  - без инструменти връща текста на купувача;
  - токените са броят на думите във входа и в изхода, за да има какво да сумира 40d.
- `IChatModel` е `TestChatModel` в `DependencyInjection.cs` на `Infrastructure`, като `IPaymentProvider`.
- Тестове на трите поведения на `TestChatModel`.
- [architecture.md](../architecture.md) показва новата папка `Assistant` в `Application` и в `Infrastructure`.

**40b-3: регистрация и път от край до край (`Api` и `ServiceManager`)**

- `AssistantOptions` се чете от раздела `Assistant` в `ApiSetup` и се проверява с `IsValid` при старт, като `PaymentOptions`.
- `IServiceManager.Assistant` дава `AssistantService`. `ServiceManager` го строи от `IChatModel`, `IEnumerable<IAssistantTool>` и `AssistantOptions`, както строи `PaymentService`. `Api` вижда услугата само през `IServiceManager` (CC2).
- Тест, който минава цикъла през `IServiceManager.Assistant` от истинския host, с `TestChatModel` и тестов инструмент, без мрежа.
- Тест, че API-то не стартира с `Assistant:MaxTurns=0`.

## Граници

- Няма контролер, адрес, `Assistant:Enabled`, лимит на заявките и дължина на историята (40c). Няма разход и таван в пари (40d), Claude (40e) и дневник на разговорите (40f).
- Няма истински инструменти (`search_products` и т.н.); те са в етап 1. Не се пипат съществуващите услуги.
- Няма промяна на схемата, на `openapi.json` и на фронтенда.
- Нови пакети: не. JSON е със `System.Text.Json`.
- Дълг: не добавя и не маха редове в [tech-debt.md](../tech-debt.md). Ако `TestChatModel` или тестовият модел станат по-сложни от описаното, това се казва преди merge, не се записва като дълг.
- Размер: 40b-1 е до пет файла (`IChatModel.cs`, `IAssistantTool.cs` с `AssistantCaller`, `IAssistantService.cs` с `AssistantOptions`, `AssistantService.cs`, файлът с тестовете). 40b-2 е четири файла (`TestChatModel.cs`, `DependencyInjection.cs`, тестът, `architecture.md`). 40b-3 е четири файла (`ApiSetup.cs`, `IServiceManager.cs`, `ServiceManager.cs`, тестът). По решение на собственика трите части са един pull request (над пет файла, с одобрение), а всяка е отделен commit, за да се преглежда поотделно.

## Как се проверява

- Backend (от корена): `dotnet format Storefront.slnx --verify-no-changes`, `dotnet build Storefront.slnx`, `dotnet test Storefront.slnx`. `FileSizeTests` и архитектурните тестове минават.
- Ръчно: `docker compose up` стартира API-то, без грешка от регистрацията (в 40b-3). Адрес за ръчна проверка в чата още няма; той идва в 40c.

## Преди да пишеш код

Дай кратък план за 40b-1: имената на типовете, подписите и кои случаи покрива всеки тест. Предположения, които да потвърдиш:

- един „ход“ е едно викане на модела. Няколко инструмента в един отговор са един ход;
- входът на инструмента е `JsonElement`, а резултатът е обект, сериализиран със `System.Text.Json`. Проверката на входа е работа на инструмента;
- при стигнат таван купувачът не получава частичен текст от модела, а само резултата „таванът е стигнат“;
- инструментите се регистрират в DI като `IEnumerable<IAssistantTool>`. В 40b няма регистриран инструмент; тестовият е само в тестовете.
