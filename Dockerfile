FROM dhi.io/caddy:2.11.9-debian13@sha256:d67b7562a326376821719201de02f46bcc900f890be22c179c3cef8cbb1d2699

COPY dist /srv
COPY build-config/caddy/Caddyfile /etc/caddy/Caddyfile

ENV PORT=8080
ENV TZ=Europe/Oslo
USER 65532
EXPOSE 8080
