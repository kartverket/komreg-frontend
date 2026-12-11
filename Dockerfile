FROM dhi.io/caddy:2.11.9-debian13@sha256:8ac4d0caaf1f95a9d9a2e9ed115aef84cd0bfd4a289b0ebb80bc5f954b7867e5

COPY dist /srv
COPY build-config/caddy/Caddyfile /etc/caddy/Caddyfile

ENV PORT=8080
ENV TZ=Europe/Oslo
USER 65532
EXPOSE 8080
