# ── Build stage: copy static files ──────────────────────────────────────────
FROM nginx:1.27-alpine AS production

# Remove default nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Copy custom nginx config
COPY nginx.conf /etc/nginx/conf.d/site.conf

# Copy static site files
COPY index.html /usr/share/nginx/html/ats/index.html
COPY styles.css /usr/share/nginx/html/ats/styles.css
COPY app.js /usr/share/nginx/html/ats/app.js
COPY CVs/ /usr/share/nginx/html/ats/CVs/
# nginx runs as non-root (nginx user)
EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
