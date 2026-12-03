FROM ghcr.io/kartverket/caddy:2.11.9@sha256:c6191793afd135595cdc025b569d67444d248bc51a1ba34dd4afe39510e0c60c

COPY dist /srv
COPY build-config/caddy/Caddyfile /etc/caddy/Caddyfile

ENV PORT=8080
ENV TZ=Europe/Oslo
USER 65532
EXPOSE 8080
