FROM node:24-bookworm-slim
WORKDIR /srv/web
COPY web/package*.json ./
RUN npm ci
COPY web ./
COPY data/pose.task ../data/pose.task
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_API
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_DEMO_MODE=false
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run assets && npm run build && chown -R node:node .next
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npm","start"]
