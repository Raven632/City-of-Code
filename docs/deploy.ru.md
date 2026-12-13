# Запуск City of Code на VPS с доменом cityofcode.de

После этих шагов игра откроется по адресу **https://cityofcode.de**, с настоящим HTTPS-сертификатом. Данные учеников переживают перезапуски и обновления.

Как всё устроено на сервере (всё в Docker, запускается одной командой):

```
браузер ──https──> Caddy (сертификат, порты 80/443)
                     └──> nginx (сайт и Pyodide, /api)
                            └──> Flask + gunicorn ──> SQLite (в томе Docker)
```

Caddy сам получает и продлевает сертификат Let's Encrypt, ничего настраивать вручную не нужно.

---

## 0. Что нужно

- **VPS** с Ubuntu 24.04 LTS. Минимум 1 vCPU, **2 ГБ RAM** и 20 ГБ диска. С 1 ГБ тоже получится, но тогда обязательно включить swap (шаг 3).
- **IP-адрес** сервера и вход по SSH: `root` или пользователь с `sudo` (как быть во втором случае, написано в шаге 2).
- Доступ к **настройкам DNS** домена cityofcode.de у регистратора.

Ниже `ВАШ_IP` везде означает IP-адрес сервера.

## Oracle Cloud: бесплатная машина E2.1.Micro

Если сервер — бесплатная машина Oracle Cloud **VM.Standard.E2.1.Micro** (1 ГБ памяти), всё делается по шагам ниже, но с шестью отличиями. Собрать сайт на сервере с 1 ГБ памяти не получится, поэтому он собирается на твоём компьютере, а сервер только запускает готовое.

1. **Порты в облаке (вместо файрвола хостера).** Oracle по умолчанию пропускает только порт 22. ☰ → Networking → Virtual cloud networks → твоя сеть → Security Lists → Default Security List → **Add Ingress Rules**. Добавь два правила: Source CIDR `0.0.0.0/0`, IP Protocol TCP, Destination Port `80`, и такое же с портом `443`.
2. **Вход (шаг 2).** У Oracle вход только по ключу и пользователем `ubuntu`:

   ```powershell
   ssh -i $env:USERPROFILE\.ssh\oracle-city.key ubuntu@ВАШ_IP
   ```

   Затем `sudo -i`. Путь к скачанному ключу укажи свой. Если ssh пишет `bad permissions`, выполни:
   `icacls $env:USERPROFILE\.ssh\oracle-city.key /inheritance:r /grant:r "$($env:USERDOMAIN)\$($env:USERNAME):(R)"` (имя вместе с именем компьютера: если они совпадают, иначе права получит компьютер)
3. **Подготовка (шаг 3), другой порядок.** С 1 ГБ памяти обновление системы может упасть без swap, поэтому сразу после `sudo -i`:
   1. **swap** — две команды из конца шага 3 (`fallocate ...` и `echo '/swapfile ...'`);
   2. **порты в iptables** — команды `ufw` **не выполнять**: в образах Oracle свой файрвол, и ufw может отрезать SSH. Вместо них:

      ```bash
      iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
      iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
      netfilter-persistent save
      ```

   3. только потом `apt update && apt upgrade -y` и установка Docker из шага 3.
4. **Упаковка (шаг 4).** Добавь `-Prebuilt`: сайт соберётся у тебя, и готовая сборка уйдёт в архив (около 26 МБ):

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\deploy\pack.ps1 -Prebuilt
   scp -i $env:USERPROFILE\.ssh\oracle-city.key ..\city-of-code.tgz ubuntu@ВАШ_IP:~/
   ```

   На сервере (под root) перед распаковкой: `mv /home/ubuntu/city-of-code.tgz /opt/`.
5. **Настройка (шаг 5).** В `.env` добавь ещё одну строку, чтобы сервер брал готовую сборку:

   ```
   COMPOSE_FILE=docker-compose.yml:docker-compose.micro.yml
   ```

   Все остальные команды (`docker compose up`, `ps`, `logs`, бэкапы) остаются прежними.
6. **Обновление (шаг 8).** Тоже с `-Prebuilt` и тем же `scp -i ...`. На сервере под root **сначала** `mv /home/ubuntu/city-of-code.tgz /opt/` (заменит старый архив, иначе распакуется прежняя версия), дальше команды шага 8 без изменений.
7. **Копии базы к себе (шаг 9).** Под root у Oracle войти нельзя, поэтому качать так:

   ```powershell
   scp -i $env:USERPROFILE\.ssh\oracle-city.key "ubuntu@ВАШ_IP:/opt/city-of-code/backups/*.db" .
   ```

   Раздел «SSH-ключ вместо пароля» в конце пропусти: у Oracle вход и так только по ключу.

Ещё про бесплатный Oracle:
- **Простаивающая машина.** Если машина неделю почти простаивает, Oracle может её **остановить**. Данные не пропадают: Compute → Instances → твой инстанс → **Start**, сайт поднимется сам. Перед экзаменом проверь, что статус `Running`.
- **Скорость.** У бесплатной машины до 50 Мбит/с в интернет. При первом входе каждый ученик скачивает около 7 МБ (Python для браузера). Если 30 учеников откроют сайт одновременно, первая загрузка займёт около минуты. Попроси класс открыть сайт в начале урока, дальше браузер берёт файлы из кэша.
- **Неактивный аккаунт.** Бесплатный аккаунт нужно открывать хотя бы раз в 60 дней.
- **Не создавай ничего без метки «Always Free-eligible».** Upgrade не нажимай.
- **Переезд на A1.** Если когда-нибудь получится создать A1 (2 OCPU / 12 ГБ, больше бесплатно нельзя), можно переехать без `-Prebuilt` и без строки `COMPOSE_FILE`. Данные переносятся через `backup.sh` и `restore.sh`.

## 1. Направить домен на сервер (DNS)

В панели регистратора домена создайте две записи:

| Тип | Имя | Значение |
|-----|-----|----------|
| A | `@` (сам cityofcode.de) | `ВАШ_IP` |
| A | `www` | `ВАШ_IP` |

Если у регистратора уже есть другие A-записи для `@` или `www` (например, страница-заглушка), удалите их.

**Если домен обслуживает Cloudflare** (у регистратора в «Nameserver» стоят `*.ns.cloudflare.com`), записи создаются не у регистратора, а в Cloudflare: Dashboard → домен → **DNS → Records**. У обеих A-записей поставьте **Proxy status: DNS only** (серое облако). С оранжевым облаком все посетители пришли бы к серверу с адресов Cloudflare, и защита от подбора паролей считала бы весь класс одним человеком.

**AAAA-записи (IPv6) не создавайте**, а уже существующие для `@` и `www` удалите, даже если у сервера есть IPv6. В этой настройке Docker видит всех посетителей по IPv6 как один адрес. Тогда защита от подбора паролей считала бы их одним человеком и могла бы не пускать целые классы. По IPv4 сайт доступен всем.

Проверка в PowerShell на своём компьютере (через несколько минут, иногда до пары часов):

```powershell
nslookup cityofcode.de
```

В ответе должен быть `ВАШ_IP`. Пока его нет, дальше шаг 6 не получит сертификат.

## 2. Подключиться к серверу

```powershell
ssh root@ВАШ_IP
```

При первом подключении ответьте `yes`. Все команды из шагов 3, 5–10 выполняются **на сервере** от имени root.

Если хостер дал не `root`, а пользователя (например, `ubuntu`), войдите под ним и сразу станьте root:

```powershell
ssh ubuntu@ВАШ_IP
```

```bash
sudo -i
```

Дальше всё как написано. Отличается только загрузка архива в шаге 4.

## 3. Подготовить сервер (один раз)

Обновить систему и поставить Docker (официальный скрипт установки):

```bash
apt update && apt upgrade -y
curl -fsSL https://get.docker.com | sh
docker compose version
```

Открыть в файрволе только SSH и веб:

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw enable
```

Если у хостера есть свой файрвол в панели (Hetzner, Netcup и т. п.), откройте там те же порты: 22, 80 и 443.

Swap на 2 ГБ: нужен при 1–2 ГБ RAM, иначе сборка сайта может оборваться с `Killed`.

```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

## 4. Загрузить проект на сервер (с Windows)

На своём компьютере, в PowerShell, в папке проекта (там, где лежит `docker-compose.yml`):

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy\pack.ps1
```

Скрипт создаст рядом с папкой проекта архив `city-of-code.tgz`, около 10 МБ. В архив не попадают `node_modules`, `venv`, база данных и сборка: всё это сервер сделает сам.

Отправить архив на сервер:

```powershell
scp ..\city-of-code.tgz root@ВАШ_IP:/opt/
```

Если вход не под root (шаг 2), отправьте архив в домашнюю папку: `scp ..\city-of-code.tgz ubuntu@ВАШ_IP:~/`. Потом на сервере в root-оболочке перенесите его: `mv /home/ubuntu/city-of-code.tgz /opt/`.

На сервере распаковать:

```bash
mkdir -p /opt/city-of-code
tar --no-same-permissions --no-same-owner -xzf /opt/city-of-code.tgz -C /opt/city-of-code
cd /opt/city-of-code
```

Флаг `--no-same-permissions` важен. Windows записывает в архив права «всем можно писать», а с ним файлы получают обычные права: писать может только root.

Предупреждения вида `Ignoring unknown extended header keyword` можно не обращать внимания: архив сделан в Windows, на результат они не влияют.

## 5. Настроить домен

```bash
cp .env.example .env
nano .env
```

В файле должна быть строка:

```
SITE_ADDRESS=cityofcode.de, www.cityofcode.de
```

`JWT_SECRET_KEY` можно оставить пустым: сервер сам создаст случайный ключ и сохранит его. Сохранить файл и выйти: `Ctrl+O`, `Enter`, `Ctrl+X`. Затем закрыть файл от чужих глаз:

```bash
chmod 600 .env
```

## 6. Запустить

```bash
docker compose up -d --build
```

Первая сборка занимает 3–10 минут. Проверка:

```bash
docker compose ps
```

У сервисов `backend`, `web` и `caddy` должен быть статус `Up`, у `backend` ещё `(healthy)`. Получение сертификата видно в логе:

```bash
docker compose logs -f caddy
```

Ищите строку `certificate obtained successfully`, выход из лога — `Ctrl+C`. Теперь откройте **https://cityofcode.de**.

## 7. Тестовые аккаунты (по желанию)

На публичном сервере не оставляйте пароли из README: они всем известны. Задайте свои:

```bash
docker compose exec -e SEED_TEACHER_PASSWORD='СвойПароль1' -e SEED_STUDENT_PASSWORD='СвойПароль2' backend python seed.py
```

Будут созданы учитель `herr_mueller`, ученик `Khalil` и класс «HBFI 12» со **случайным кодом класса**: скрипт выведет его в конце. Известный из README код `AB12CD` и пароли `lehrer123`/`schueler123` на сервере не используются: без своих паролей скрипт откажется работать.

Скрипт работает только на пустой базе. Если аккаунты уже есть, он откажется, потому что `--force` удалил бы всех учеников и весь прогресс.

Без тестовых аккаунтов учитель просто регистрируется на сайте, создаёт класс и раздаёт ученикам код класса.

## 8. Обновить сайт после изменений

На Windows снова выполнить шаг 4 (`pack.ps1` и `scp`), затем на сервере:

```bash
cd /opt/city-of-code
tar --no-same-permissions --no-same-owner -xzf /opt/city-of-code.tgz -C /opt/city-of-code
docker compose build --pull
docker compose pull caddy
docker compose up -d
docker compose restart caddy
```

`--pull` и `pull caddy` заодно подтягивают обновления безопасности для Caddy, nginx и Python. `restart caddy` нужен, чтобы Caddy перечитал `deploy/Caddyfile`, если он изменился. Файл `.env`, база данных и сертификаты остаются.

## 9. Резервные копии базы

Сделать копию сейчас:

```bash
bash deploy/backup.sh
```

Копия появится в `/opt/city-of-code/backups/`. Чтобы делать её каждую ночь в 3:00, откройте `crontab -e` и добавьте строку:

```
0 3 * * * cd /opt/city-of-code && mkdir -p backups && bash deploy/backup.sh >> backups/backup.log 2>&1
```

Копии старше 14 дней удаляются автоматически. Иногда забирайте их к себе на компьютер (PowerShell):

```powershell
scp "root@ВАШ_IP:/opt/city-of-code/backups/*.db" .
```

Восстановить копию (текущие данные будут заменены):

```bash
bash deploy/restore.sh backups/codequest-2026-12-13-0300.db
```

Файл может лежать где угодно на сервере, например загруженный обратно через `scp`. На время восстановления бэкенд останавливается и потом сам запускается снова, даже если что-то пошло не так.

## 10. Полезные команды

| Что | Команда (в `/opt/city-of-code`) |
|-----|---------------------------------|
| Состояние | `docker compose ps` |
| Логи бэкенда | `docker compose logs -f backend` |
| Перезапуск | `docker compose restart` |
| Остановить | `docker compose down` (данные остаются) |
| Запустить снова | `docker compose up -d` |

**Осторожно:** `docker compose down -v` удаляет тома, то есть всю базу учеников и сертификаты.

## Если что-то не работает

- **Сайт не открывается по https, а в логе Caddy есть `challenge failed`, `NXDOMAIN` или `timeout`.** Домен ещё не указывает на сервер, или закрыты порты 80/443. Проверьте `nslookup cityofcode.de` и файрволы (шаг 3; у Oracle главное — правила Security List из пункта 1 раздела про Oracle: TCP, порты 80 и 443, Source `0.0.0.0/0`), затем выполните `docker compose restart caddy`.
- **Caddy пишет `too many failed authorizations` или `rateLimited`.** Let's Encrypt временно блокирует частые неудачные попытки. Исправьте DNS или порты и подождите около часа.
- **В браузере `502 Bad Gateway`.** Бэкенд ещё стартует или упал. Смотрите `docker compose logs backend`.
- **Сборка обрывается с `Killed`.** Не хватает памяти: включите swap (шаг 3) и повторите шаг 6.
- **«Zu viele Versuche» при входе.** Сработала защита от подбора паролей: с одного IP можно 40 попыток сразу, потом 20 в минуту. Через минуту снова работает.
- **Python в браузере долго грузится в первый раз.** Это нормально: Pyodide весит около 13 МБ. Дальше браузер берёт его из кэша.

## Безопасность, коротко

- Наружу открыты только 80 и 443 (Caddy). Бэкенд и nginx снаружи не видны.
- Ключ для входа (JWT) случайный и лежит в томе с базой; без `.env` он тоже безопасен.
- Регистрация: пароль от 6 символов, имя до 32 символов. Вход и регистрация ограничены по частоте.
- Вход на сервер лучше перевести на SSH-ключ вместо пароля (см. ниже).
- Как и в прототипе, учителем может зарегистрироваться любой. Для настоящей школы стоит добавить приглашения для учителей.

### SSH-ключ вместо пароля (рекомендуется)

1. На своём компьютере в PowerShell создать ключ (на все вопросы можно нажать `Enter`):

   ```powershell
   ssh-keygen -t ed25519
   ```

2. Передать открытый ключ на сервер (последний раз с паролем):

   ```powershell
   type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh root@ВАШ_IP "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
   ```

3. **В новом окне** PowerShell проверить вход: `ssh root@ВАШ_IP` должен пустить без пароля.
4. Только после этого отключить вход по паролю (на сервере):

   ```bash
   echo 'PasswordAuthentication no' > /etc/ssh/sshd_config.d/00-keys-only.conf
   systemctl reload ssh
   ```

   Старое окно с подключением не закрывайте, пока не убедитесь, что вход по ключу работает.
