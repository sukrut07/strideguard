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
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run assets && npm run build && chown -R node:node .next
USER node
EXPOSE 3000
CMD ["npm","start"]
