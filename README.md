# KuroMimi Browser — iOS Port (`.ipa`)

Нативный порт Windows-приложения **KuroMimi Browser** (`Rust + WebView2`) на **iOS / iPadOS** (`Swift + UIKit + WKWebView`, iOS 15.0+, ARM64).

## Что перенесено 1-в-1
- **Весь оригинальный интерфейс и ассеты** из `KuroMimi.exe`:
  - `chrome` (выступающие ушки Неко / Зайка / Кицунэ, бантики, пирсинг, кружевная кайма, вкладки, омнибокс, закладки, история, настройки тем `Kuro Maid` / `Shiro Neko` / `Striped`, RU/EN)
  - `newtab` (интерактивный маскот, часы, поиск, 8 быстрых закладок, ragdoll-котик)
  - `music` (**KuroMimi Music**: чарты Deezer, поиск YouTube / Piped / Audius, YouTube IFrame Player, радио 24/7, локальные MP3/FLAC/WAV через «Файлы» iOS, лайки, плейлисты и фоновое воспроизведение звука `UIBackgroundModes: audio`)
  - `pet` (плавающий интерактивный physics-ragdoll котик поверх страниц — можно таскать пальцем, гладить, кормить рыбкой и кидать клубок)
  - Все 6 оригинальных шрифтов (`Nunito`, `Cormorant Garamond`) и иконка
- **Нативная iOS-логика на Swift**:
  - `LocalAssetServer.swift` — локальный loopback HTTP-сервер (`127.0.0.1`) внутри приложения (нужен для работы YouTube IFrame API, `localStorage`, шрифтов и `/api/music/*`)
  - `MusicAPI.swift` — нативная реализация `/api/music/charts`, `/api/music/search` и `/api/music/resolve` через `URLSession`
  - `StateStore.swift` — сохранение `state.json`, история, закладки, быстрые ссылки, поисковые bangs (`!yt`, `!gh`, `!r`, `!w`, `!sp`, `!g`, `!ddg`, `!y`, `!b`) и 28 доменов **Щита от рекламы** (`WKContentRuleList` + CSS)
  - `BrowserViewController.swift` — мульти-вкладки `WKWebView`, свайп «Назад/Вперёд», мобильная вёрстка для iPhone и планшетная для iPad

---

## Как получить готовый `.ipa` за ~2 минуты (БЕСПЛАТНО, без Mac!)

Компилировать ARM64-бинарник iOS (`Mach-O`) можно только с Apple iOS SDK (Xcode на macOS), поэтому в проект уже встроен готовый workflow для **GitHub Actions** (бесплатный облачный `macos-15`):

1. Создай новый репозиторий на [GitHub](https://github.com/new) (можно приватный или публичный).
2. Загрузи туда всё содержимое папки `KuroMimi-iOS` (включая скрытую папку `.github/workflows/build-ipa.yml`).
3. Открой вкладку **Actions** → **Build KuroMimi iOS IPA** → подожди ~2 минуты → скачай артефакт **`KuroMimi-iOS-IPA`** (внутри лежит готовый **`KuroMimi.ipa`**).

### Установка `KuroMimi.ipa` на iPhone / iPad
Скачанный `.ipa` подписан ad-hoc и устанавливается через любой удобный сайдлоадер:
- **AltStore / SideStore**
- **Sideloadly** (с Windows/Mac по USB или Wi-Fi)
- **TrollStore** (устанавливается напрямую без переподписи)
- **ESign / Scarlet / Feather / LiveContainer**

---

## Сборка локально на Mac (если есть Xcode 15/16)

```bash
brew install xcodegen
xcodegen generate
open KuroMimi.xcodeproj
```

Выбери свой iPhone/iPad, укажи свой Apple ID в **Signing & Capabilities** и нажми **Run (⌘R)**.
