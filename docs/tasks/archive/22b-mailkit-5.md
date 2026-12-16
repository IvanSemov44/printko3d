## Задача

Магазинът праща писма с MailKit 5 вместо 4.18.2, без промяна на поведението.

## Контекст

- Решение [0031](../../decisions/0031-email-behind-iemailsender-with-mailkit.md): MailKit е зад `IEmailSender`; 5.0.0 е отложена, защото беше нова главна версия.
- Dependabot PR #97 вдига версията, но build пада в [SmtpEmailSender.cs](../../../src/backend/Storefront.Infrastructure/Email/SmtpEmailSender.cs) на ред 44: `client.SendAsync(message, cancellationToken)` вече не съществува в този вид (компилаторът иска `FormatOptions` и `ISendRequest`).
- Тест: [SmtpEmailSenderTests.cs](../../../tests/Storefront.IntegrationTests/Email/SmtpEmailSenderTests.cs), с истински Mailpit в контейнер.
- Правила: [backend.md](../../handbook/backend.md), [security.md](../../handbook/security.md) (нищо за получателя, съдържанието и сървъра в журнала).

## Критерии за приемане

- `MailKit` е 5.x в `Storefront.Infrastructure.csproj`; #97 е затворен или слят от тази промяна.
- `SmtpEmailSender` се компилира с новото API. Връзката, входът със сървъра, TLS и `CancellationToken` работят както преди.
- Промените в API на MailKit 5, които засягат кода, са прочетени в официалните бележки на изданието и са изброени в pull request-а с връзка. Нищо не се налучква.
- Съществуващите тестове на `SmtpEmailSender` минават без промяна на проверките: писмото стига до Mailpit, грешка при връзка дава `EmailDeliveryException` без вътрешни детайли, отказът (`CancellationToken`) не се превръща в грешка на доставката.
- Ако днес някое от тези поведения няма тест, той се пише първо, върху MailKit 4, в отделен commit.
- В решение 0031 е отбелязано, че 5.x е приета, с дата.

## Граници

- Не се пипат `IEmailSender`, опашката с писма, текстовете и шаблоните на писмата.
- Нови пакети: не. Само смяна на версията на `MailKit` (и на `MimeKit`, ако идва с него).
- Дълг: не добавя и не маха.
- Размер: до пет файла (`csproj`, `SmtpEmailSender.cs`, тестът, решение 0031). Ако MailKit 5 иска повече промени, спри и питай.

## Как се проверява

- Backend (от корена): `dotnet format Storefront.slnx --verify-no-changes`, `dotnet build Storefront.slnx`, `dotnet test Storefront.slnx`.
- Ръчно в `docker compose up --build`: регистрация с измислен адрес; писмото за потвърждение се вижда в Mailpit (http://localhost:8025), а връзката в него потвърждава адреса.

## Преди да пишеш код

Дай кратък план и списък с предположенията си. Клон: `build/mailkit-5`. Предположения, които да потвърдиш:

- взима се последната 5.x, не точно 5.0.0, ако има по-нова поправка;
- `SmtpEmailSender` остава един файл; няма нужда от нов слой около MailKit.
