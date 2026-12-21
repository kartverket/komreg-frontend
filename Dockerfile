FROM dhi.io/caddy:2.11.9-debian13@sha256:30e5d672d8445178f6781ea16521bafaf672c40119bd866b22372c977441794a

COPY dist /srv
COPY build-config/caddy/Caddyfile /etc/caddy/Caddyfile

ENV PORT=8080
ENV TZ=Europe/Oslo
USER 65532
EXPOSE 8080
