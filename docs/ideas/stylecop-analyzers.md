# StyleCop.Analyzers за бекенда: идея

Статус: **идея** (2026-12-18), за по-късно. Това не е решение и не е задача.

Източник: https://code-maze.com/dotnet-stylecop-analyzers-implementation/

## Какво

Пакетът `StyleCop.Analyzers` в `Directory.Build.props`, с правила в `.editorconfig` и `stylecop.json`. Нарушенията стават грешки при build, защото `TreatWarningsAsErrors` вече е включено.

## Какво вече има

- `EnforceCodeStyleInBuild` и `TreatWarningsAsErrors` в [Directory.Build.props](../../Directory.Build.props).
- `dotnet format --verify-no-changes` в CI.

## Преди да стане задача

- Нов пакет: нужно е одобрение (правило 13) и решение в `docs/decisions`.
- Кои правила да се изключат още в началото (например документация на всеки публичен член, ред на `using`, заглавие на файла), за да не се разминават с [csharp-golden-rules.md](../handbook/csharp-golden-rules.md) и с книгата ([0008](../decisions/0008-code-style-reference-book.md)).
- Колко предупреждения дава върху сегашния код: пробно включване в отделен клон, без да се поправя нищо.
- Поправките са механични, но засягат много файлове. Затова се правят на части, по проект, всяка в отделен PR.
