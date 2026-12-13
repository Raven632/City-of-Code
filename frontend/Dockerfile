# Build-Kontext: frontend/  (siehe docker-compose.yml)

# Stufe 1: Frontend bauen; "npm run build" kopiert vorher Pyodide nach public/pyodide (prebuild)
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stufe 2: nur die fertigen Dateien mit nginx ausliefern
FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
# nur für root schreibbar (ein Archiv aus Windows bringt sonst 0666/0777 mit)
RUN chmod -R u=rwX,go=rX /usr/share/nginx/html /etc/nginx/conf.d

EXPOSE 80
