# Glow Maze: static site served by nginx.
# The unprivileged image runs as a non-root user and listens on port 8080.
FROM nginxinc/nginx-unprivileged:stable-alpine

# Copy only the files the site needs (see .dockerignore).
COPY --chown=nginx:nginx index.html /usr/share/nginx/html/
COPY --chown=nginx:nginx css/ /usr/share/nginx/html/css/
COPY --chown=nginx:nginx js/ /usr/share/nginx/html/js/

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q -O /dev/null http://localhost:8080/ || exit 1
