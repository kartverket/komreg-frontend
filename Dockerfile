FROM dhi.io/caddy:2.11.9-debian13@sha256:a715b73e58f86c4062f54fb1d12140bf1b1361302ece13ae495732e6ec140193

COPY dist /srv
COPY build-config/caddy/Caddyfile /etc/caddy/Caddyfile

ENV PORT=8080
ENV TZ=Europe/Oslo
USER 65532
EXPOSE 8080
