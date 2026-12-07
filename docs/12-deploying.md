# Deploying

This document covers the five ways fuzzydocs runs, from the file opened on a laptop to a cluster: what each needs,
the commands, and what each keeps where. From level 1 on, a server serves the page and keeps the dictionaries and the
registry files in PostgreSQL (the model is in [The repository](11-repository.md)). The documents are read in the browser
at every level, and are never sent to the server.

Previous: [The repository](11-repository.md). Back to the [Overview](01-overview.md).

| level | runs as | the repository | for |
|---|---|---|---|
| 0. The file | `index.html` opened from disk | the browser ([Keeping](10-keeping.md)) | one person, nothing installed |
| 1. A local process | Node on this computer | a PostgreSQL installed on it | trying the server, development |
| 2. A container | the image, `docker run` | a PostgreSQL elsewhere | a host that runs containers |
| 3. Compose | the image and PostgreSQL 17, one stack | a volume of the stack | a team's machine |
| 4. Kubernetes | two pods or more behind a Service | in the cluster (kind) or a managed server (AKS) | the company |

Every level from 1 runs the same server and reads the same environment:

| variable | default | what |
|---|---|---|
| `FUZZYDOCS_HOST` | `127.0.0.1` (the image: `0.0.0.0`) | where it listens |
| `FUZZYDOCS_PORT` | `8080` | the port |
| `DATABASE_URL` | none | `postgres://user:password@host:5432/db?sslmode=require`; or the libpq variables below |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`, `PGSSLMODE`, `PGSSLROOTCERT` | none | the database, a part each |
| `FUZZYDOCS_DB_SCHEMA` | `fuzzydocs` | the schema the repository's tables are made in |
| `FUZZYDOCS_DB_POOL` | `5` | the connections each server keeps |
| `FUZZYDOCS_TOKEN` | none | a token the API's writes must carry (`Authorization: Bearer`); unset, writes are open to whoever reaches the port |
| `FUZZYDOCS_PAGE` | the repository's `index.html` | the page it serves |

And answers the same paths: `/` the page, `/api/v1/` the repository, `/healthz` while the process runs (no database),
`/readyz` once the database is reached and its schema migrated. The schema is migrated at start, under an advisory
lock, so several servers started together wait for one another. The server keeps nothing on its disk; on SIGTERM it
stops taking calls, finishes those it has and closes its connections, within ten seconds. It logs a JSON line a request
to stdout, never a token, a password or a dictionary's contents.

## 0. The file

`index.html` opened from disk (or from any static host): the page reads the folder and keeps the dictionaries and the
registry files in the browser, as it always has ([Keeping](10-keeping.md)). No server and no database; nothing is
shared between people or browsers.

## 1. A local process

PostgreSQL on this computer, and the server started from the repository with Node 22 or later. The server is Node's
standard library alone, so there is nothing to install for it.

```sh
brew install postgresql@17 && brew services start postgresql@17      # macOS; Debian/Ubuntu: apt install postgresql
createuser --pwprompt fuzzydocs
createdb --owner fuzzydocs fuzzydocs
cp deploy/local/.env.example deploy/local/.env                         # set the password in DATABASE_URL
npm run start:local                                                    # node --env-file=deploy/local/.env src/server/main.mjs
```

The page is at http://127.0.0.1:8080/. The `.env` written beside `deploy/local/.env.example` is not committed
(`.gitignore`). `npm start` runs the same
server with the environment the shell has.

## 2. A container

The image holds the page, the package's description and the sources: no `npm install`, no `node_modules`
(`deploy/container/Dockerfile`, its context limited by `deploy/container/Dockerfile.dockerignore`). It runs as uid
10001, writes nothing (its root can be read-only), listens on `0.0.0.0:8080` and runs the server.

```sh
docker build -f deploy/container/Dockerfile -t fuzzydocs:dev .
docker run --init --read-only --tmpfs /tmp \
  -e DATABASE_URL='postgres://fuzzydocs:<password>@host.docker.internal:5432/fuzzydocs' \
  -p 127.0.0.1:8080:8080 fuzzydocs:dev
```

- **The database** is the host's (`host.docker.internal` from Docker Desktop; on Linux add
  `--add-host=host.docker.internal:host-gateway`), or any server the container reaches. The image has none built in.
- **`--init`** puts an init before Node, which passes SIGTERM on and reaps.
- **A closed network:** point the build at the internal registry's mirror,
  `--build-arg BASE_IMAGE=<registry>/node:22-slim`.
- **AKS nodes are `amd64`;** a Mac with Apple silicon builds `arm64` unless told otherwise:
  `docker buildx build --platform linux/amd64 -f deploy/container/Dockerfile -t <registry>/fuzzydocs:<tag> --push .`

## 3. Compose

The server and PostgreSQL 17 as one stack (`deploy/compose/compose.yaml`): the database's files in the volume
`fuzzydocs-pgdata`, its password from the `.env` written beside `deploy/compose/.env.example` (not committed), the server started once the database
answers and reported healthy once its `/readyz` does. Both ports are the machine's own (`127.0.0.1`): 8080 the page,
55432 the database, for psql and a BI tool reading the dictionaries' views.

```sh
cp deploy/compose/.env.example deploy/compose/.env       # set POSTGRES_PASSWORD
docker compose -f deploy/compose/compose.yaml up -d --build --wait
docker compose -f deploy/compose/compose.yaml logs -f fuzzydocs
docker compose -f deploy/compose/compose.yaml down        # the volume is kept; down -v deletes it
```

The server's container is read-only but for `/tmp`, without capabilities, behind an init. It reaches the database by
the libpq variables, so a password with any character needs no escaping in a URL.

## 4. Kubernetes

`deploy/k8s/` has what every cluster gets (`deploy/k8s/base`) and an overlay for each kind of cluster:

```
deploy/k8s/
  base/                  every cluster
    namespace.yaml       fuzzydocs, at the restricted Pod Security Standard
    configmap.yaml       the environment's defaults (not the database, not the token)
    deployment.yaml      two pods: probes, a read-only root, not root, no capability, SIGTERM's grace
    pdb.yaml             one pod always answers while nodes are drained
    service.yaml         port 80 to the pods' 8080
    networkpolicy.yaml   calls in on 8080; out only to PostgreSQL (5432) and DNS
  kind/cluster.yaml      a local cluster, its node port on 127.0.0.1:30081
  overlays/kind/         the image loaded, not pulled; PostgreSQL in the cluster; a NodePort
  overlays/aks/          the image from a registry; a Flexible Server; an ingress; the pods by their load
```

The pods read the database from the Secret `fuzzydocs-db` (its keys become their environment: `DATABASE_URL`, or the
libpq variables) and the API's token from the Secret `fuzzydocs-token`, if there is one. They are stateless: any pod
answers any call, so the Service needs no affinity, and a rolling update starts a new pod before it stops an old one.
A pod whose database is away leaves the Service (its readiness is `/readyz`) and is not restarted (its liveness is
`/healthz`).

### Local: kind

```sh
docker build -f deploy/container/Dockerfile -t fuzzydocs:dev .
kind create cluster --name fuzzydocs --config deploy/k8s/kind/cluster.yaml
kind load docker-image fuzzydocs:dev --name fuzzydocs
cp deploy/k8s/overlays/kind/db.env.example deploy/k8s/overlays/kind/db.env      # set PGPASSWORD
kubectl --context kind-fuzzydocs apply -k deploy/k8s/overlays/kind
kubectl --context kind-fuzzydocs -n fuzzydocs rollout status statefulset/fuzzydocs-postgres deploy/fuzzydocs
curl http://127.0.0.1:30081/readyz
```

The page is at http://127.0.0.1:30081/. PostgreSQL runs in the cluster as one pod (`overlays/kind/postgres.yaml`),
under the same restricted standard: as its image's postgres user, its files on the node's disk, reached by the server's
pods alone. The port is 30081, not 8080 (a server started on the laptop) nor 30080 (metchurial's kind cluster). After a
new build, load the image again and `kubectl -n fuzzydocs rollout restart deployment/fuzzydocs`. It all goes with the
cluster: `kind delete cluster --name fuzzydocs`.

### AKS

1. **The database.** An Azure Database for PostgreSQL Flexible Server, version 17, in the cluster's network (private
   access, or a firewall rule for the cluster's outbound address). Make a database and a user for fuzzydocs; the user
   needs to make its schema (`FUZZYDOCS_DB_SCHEMA`) and the dictionaries' view schemas.
2. **The Secrets,** never a file of the repository:

   ```sh
   kubectl create namespace fuzzydocs
   kubectl -n fuzzydocs create secret generic fuzzydocs-db \
     --from-literal=DATABASE_URL='postgres://fuzzydocs:<password>@<server>.postgres.database.azure.com:5432/fuzzydocs?sslmode=require'
   kubectl -n fuzzydocs create secret generic fuzzydocs-token --from-literal=FUZZYDOCS_TOKEN='<a token>'
   ```

3. **The image.** Push it to the registry the cluster pulls from, and set its name and tag in
   `deploy/k8s/overlays/aks/kustomization.yaml` (`images:`).
4. **The host.** Set the ingress's host in `deploy/k8s/overlays/aks/ingress.yaml` (application routing:
   `az aks approuting enable`); add `tls` where the network asks for HTTPS.
5. **Apply and check:**

   ```sh
   kubectl apply -k deploy/k8s/overlays/aks
   kubectl -n fuzzydocs rollout status deploy/fuzzydocs
   kubectl -n fuzzydocs logs deploy/fuzzydocs
   ```

The pods scale from two to eight by their CPU (`deploy/k8s/overlays/aks/hpa.yaml`). The NetworkPolicy holds where
network policy is on (Azure, Calico or Cilium).

## As run

Levels 1 to 4 were run end to end on a Mac (Apple silicon, Docker Desktop), each with the same round trip: the
Enterprise Business Dictionary (758 terms) put through the API, read back record by record the same, listed, deleted.

| level | how | readiness | the 758 terms put / read back |
|---|---|---|---|
| 1. A local process | `npm run start:local` against PostgreSQL 17 | `/readyz` ok; SIGTERM stops it at once | 138 ms / 39 ms |
| 2. A container | `docker run --init --read-only` against a PostgreSQL 17 container | `/readyz` ok; `docker stop` exits 0 | 156 ms / 26 ms |
| 3. Compose | `up -d --build --wait`: both services healthy | read-only root, init, no capability, uid 10001; the password SCRAM | 124 ms / 40 ms |
| 4. Kubernetes (kind) | two pods and PostgreSQL in the cluster at the restricted standard | rolled out; a pod deleted is gone in a second | 143 ms / 53 ms |

On kind the network policies held: a server's pod could not open a connection to an address on the internet, and a pod
without the server's labels could not reach PostgreSQL. The image is 365 MB (node:22-slim and 15 MB of the page and the
sources). The AKS overlay was rendered (`kubectl kustomize`), not applied.
