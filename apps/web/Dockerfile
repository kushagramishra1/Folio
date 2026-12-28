FROM node:24-slim
WORKDIR /service
COPY package*.json ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_API_URL=http://127.0.0.1:8126
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build
USER node
CMD ["npm","run","start","--","-p","3126"]
