# The dependencies are plain JavaScript, so they are installed on the platform
# that builds, and no step of either target platform needs emulation.
FROM --platform=$BUILDPLATFORM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS dependencies
WORKDIR /opt/kitsuform
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts \
  && mkdir /opt/commands \
  && ln -s /opt/kitsuform/bin/kitsuform.js /opt/commands/kitsuform

# dist/ comes built from the context. Node.js brings its own certificate
# authorities and nothing runs git, so no system package is added.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
LABEL org.opencontainers.image.title="Kitsuform" \
  org.opencontainers.image.description="Declarative plan/apply governance for GitLab, from one YAML file" \
  org.opencontainers.image.source="https://github.com/hector-ae21/kitsuform" \
  org.opencontainers.image.licenses="MIT" \
  org.opencontainers.image.documentation="https://hector-ae21.github.io/kitsuform-docs/"
COPY --from=dependencies /opt/kitsuform/node_modules /opt/kitsuform/node_modules
COPY --from=dependencies /opt/commands/ /usr/local/bin/
COPY package.json LICENSE /opt/kitsuform/
COPY --chmod=755 bin /opt/kitsuform/bin
COPY dist /opt/kitsuform/dist
COPY schema /opt/kitsuform/schema
WORKDIR /work
USER 1000:1000
ENTRYPOINT ["node", "/opt/kitsuform/bin/kitsuform.js"]
