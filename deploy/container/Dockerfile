# syntax=docker/dockerfile:1
# fuzzydocs: the page and its repository API on one port (8080), the repository in PostgreSQL. Built from the
# repository's root:
#
#   docker build -f deploy/container/Dockerfile -t fuzzydocs:dev .
#   docker buildx build --platform linux/amd64 -f deploy/container/Dockerfile -t <registry>/fuzzydocs:<tag> --push .
#
# The server is Node's standard library alone: nothing is installed (no npm install, no node_modules), so it builds
# wherever a Node image can be pulled. BASE_IMAGE names another one (an internal registry's mirror, on a closed
# network).
ARG BASE_IMAGE=node:22-slim
FROM ${BASE_IMAGE}

# what the server reads from the environment: every address of the container, port 8080. The database comes from
# DATABASE_URL (or PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE, PGSSLMODE), given where it runs, never built in
ENV NODE_ENV=production \
    FUZZYDOCS_HOST=0.0.0.0 \
    FUZZYDOCS_PORT=8080

WORKDIR /app
# the page (one built file), the server's code and the package's description (its "type": "module")
COPY package.json index.html /app/
COPY src /app/src

# a user that is not root, as the cluster's policy asks; it writes nothing: the root is read-only in a pod, and the
# repository is the database's
RUN useradd --uid 10001 --user-group --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin fuzzydocs
USER 10001:10001

EXPOSE 8080
# SIGTERM: the server stops taking calls, finishes those it has and closes its connections, within ten seconds. Run
# alone (docker run), give it --init, so that the signal reaches it from an init that is not Node
CMD ["node", "src/server/main.mjs"]
