# Проверка мобильного «Склада»

Из корня репозитория в тестовом окружении Linux

```sh
python -m pip install playwright pymupdf
python -m playwright install chromium
python mobile/bundle.py
python checks/audit.py
```

Можно задать путь к Chromium через переменную CHROMIUM. Скрипт запускает интерфейс из Android-сборки в отдельном профиле. Вместо хранилища телефона используется localStorage. Печать проверяется через PDF Chromium, экспорт проверяется до системного диалога выбора файла. Результаты записываются в /tmp/verification. Эмулятор проверяет опубликованный APK отдельно.
