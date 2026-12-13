# Build-Kontext: Projektordner (eine Ebene höher), damit auch die Karte aus dem Frontend kopiert werden kann.
#   docker compose build backend
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    CITY_MAP_PATH=/app/maps/city.tmj \
    SEED_REQUIRE_PASSWORDS=1

WORKDIR /app

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ .
# dieselbe Karte, die das Frontend anzeigt (Platzierungsregeln)
COPY frontend/public/maps/city.tmj /app/maps/city.tmj

# Quellcode nur für root schreibbar (ein Archiv aus Windows bringt sonst 0666/0777 mit);
# ohne root laufen; die Datenbank liegt im Volume /app/instance (codequest.db)
RUN chmod -R u=rwX,go=rX /app \
    && useradd --create-home --uid 1000 app \
    && mkdir -p /app/instance \
    && chown app:app /app/instance
USER app
VOLUME /app/instance

EXPOSE 5000

# --preload: create_app() (Tabellen + Katalog) läuft einmal vor dem Start der beiden Worker
CMD ["gunicorn", "-w", "2", "-b", "0.0.0.0:5000", "--preload", "app:create_app()"]
