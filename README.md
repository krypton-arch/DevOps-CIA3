# Kubernetes Web Application Deployment & Automation (CIA3)

## Overview

This project builds and deploys a containerized Node.js web application (`cia3-webapp:1.0`) on a local 3-node Kubernetes cluster (`docker-desktop`, v1.36.1), injects non-sensitive configuration via a `ConfigMap`, stores sensitive credentials in a `Secret`, exposes the application through a `Service`, automates one-time and recurring background tasks using a `Job` and `CronJob`, and demonstrates troubleshooting and restoring a deliberately introduced application failure.

---

## Project Structure

```text
CIA3/
├── app/
│   ├── Dockerfile              # Multi-purpose image (web server + task runner)
│   ├── server.js               # HTTP server rendering Pod, ConfigMap, and masked Secret state
│   └── tasks.js                # Background task script for Job ("init") and CronJob ("heartbeat")
├── manifests/
│   ├── 01-configmap.yaml       # Task 3: ConfigMap (env vars + app.properties file)
│   ├── 02-secret.yaml          # Task 4: Opaque Secret (API_KEY, DB_USERNAME, DB_PASSWORD)
│   ├── 03-deployment.yaml      # Task 1: 2-replica Deployment with probes & config/secret injection
│   ├── 04-service.yaml         # Task 2: NodePort Service (80 -> 8080, nodePort 30088)
│   ├── 05-job.yaml             # Task 5: One-time initialization Job
│   ├── 06-cronjob.yaml         # Task 6: Every-minute heartbeat CronJob (*/1 * * * *)
│   └── 07-broken-deployment.yaml # Task 7: Deliberately broken Deployment (FORCE_STARTUP_ERROR=true)
└── README.md                   # Implementation explanation & verified kubectl outputs
```

---

## Implementation Summary by Task

### Task 1 — Deployment (`manifests/03-deployment.yaml`)
- Built `cia3-webapp:1.0` from `app/Dockerfile` (base image `node:22-alpine`).
- Created the `cia3-webapp` `Deployment` with `replicas: 2`, `readinessProbe` and `livenessProbe` targeting `GET /health` on port `8080`, and CPU/memory resource requests and limits.
- Both Pods (`cia3-webapp-689fcd65b7-fr454` and `cia3-webapp-689fcd65b7-t5qqq`) scheduled across `desktop-worker` and `desktop-worker2` and reached `1/1 Running`.

### Task 2 — Service (`manifests/04-service.yaml`)
- Created `cia3-webapp-service` (`type: NodePort`) mapping port `80` to container `targetPort: 8080` (`nodePort: 30088`), selecting pods with label `app: cia3-webapp`.
- Verified both endpoints (`10.244.1.6:8080, 10.244.2.9:8080`), internal cluster DNS resolution (`http://cia3-webapp-service/api/info`), and local browser/HTTP access via `kubectl port-forward svc/cia3-webapp-service 8088:80`.

### Task 3 — ConfigMap (`manifests/01-configmap.yaml`)
- Created `webapp-config` storing `APP_NAME`, `APP_ENV`, `WELCOME_MESSAGE`, `LOG_LEVEL`, `PORT`, `CONFIG_FILE_PATH`, and `app.properties`.
- Injected into the Deployment in two ways:
  1. As environment variables via `envFrom.configMapRef`.
  2. As a mounted read-only configuration file at `/etc/webapp-config/app.properties` via `volumes` / `volumeMounts`.

### Task 4 — Secret (`manifests/02-secret.yaml`)
- Created `webapp-secret` (`type: Opaque`) containing `API_KEY`, `DB_USERNAME`, and `DB_PASSWORD`.
- Injected via `envFrom.secretRef`. The web application validates the presence of `API_KEY` and `DB_PASSWORD` at startup and displays masked values (e.g., `************************9876`) on the dashboard without exposing plaintext secrets.

### Task 5 — Job (`manifests/05-job.yaml`)
- Created `webapp-init-job` (`backoffLimit: 3`, `restartPolicy: OnFailure`) executing `node /app/tasks.js init`.
- Verified `APP_NAME` and `APP_ENV` from `webapp-config` and checked `http://cia3-webapp-service/health` (HTTP `200`), completing with `1/1` (`Duration: 3s`).

### Task 6 — CronJob (`manifests/06-cronjob.yaml`)
- Created `webapp-heartbeat-cronjob` with schedule `*/1 * * * *` executing `node /app/tasks.js heartbeat` against `http://cia3-webapp-service/health`.
- Confirmed multiple automated runs completed (`1/1` completions) and logged healthy HTTP `200` responses from the web service Pods.

### Task 7 — Troubleshooting & Restoration (`manifests/07-broken-deployment.yaml`)
- Applied `manifests/07-broken-deployment.yaml`, which introduced `FORCE_STARTUP_ERROR=true` in the container environment.
- Diagnosed the issue:
  - `kubectl rollout status deployment/cia3-webapp --timeout=10s` timed out (`1 out of 2 new replicas have been updated`).
  - `kubectl get pods` showed new pod `cia3-webapp-75889fc44f-7p5j5` in `CrashLoopBackOff` (`3` restarts).
  - `kubectl logs cia3-webapp-75889fc44f-7p5j5` showed: `[FATAL] FORCE_STARTUP_ERROR=true detected. Failing startup deliberately for troubleshooting demo.`
  - `kubectl describe pod cia3-webapp-75889fc44f-7p5j5` showed `Back-off restarting failed container cia3-webapp`.
- Restored the healthy Deployment with `kubectl apply -f manifests/03-deployment.yaml` and verified `deployment "cia3-webapp" successfully rolled out` with `2/2` Ready replicas.

### Task 8 — Kubernetes Resources Used
- **Deployment / ReplicaSet / Pod**: Manages desired replica count (`2`), rolling updates, self-healing, and health probes for the stateless web app.
- **Service (`NodePort` + `ClusterIP`)**: Provides stable DNS (`cia3-webapp-service`) and load-balances traffic across healthy Pod endpoints.
- **ConfigMap**: Decouples non-sensitive configuration and property files from the container image.
- **Secret (`Opaque`)**: Stores sensitive credentials (`API_KEY`, `DB_USERNAME`, `DB_PASSWORD`) separately from application code and ConfigMaps.
- **Job**: Executes a finite one-time initialization/verification task to completion (`Exit Code: 0`).
- **CronJob**: Schedules recurring `Job` executions every minute (`*/1 * * * *`) for automated health monitoring.

---

## Verified `kubectl` Commands & Captured Outputs

### 1. Apply Manifests
```powershell
kubectl apply -f manifests/01-configmap.yaml
kubectl apply -f manifests/02-secret.yaml
kubectl apply -f manifests/03-deployment.yaml
kubectl apply -f manifests/04-service.yaml
kubectl apply -f manifests/05-job.yaml
kubectl apply -f manifests/06-cronjob.yaml
```

### 2. Cluster Resources (`kubectl get all`)
```text
NAME                                          READY   STATUS      RESTARTS   AGE
pod/cia3-webapp-689fcd65b7-fr454              1/1     Running     0          4m58s
pod/cia3-webapp-689fcd65b7-t5qqq              1/1     Running     0          4m58s
pod/webapp-heartbeat-cronjob-29936422-flchw   0/1     Completed   0          2m27s
pod/webapp-heartbeat-cronjob-29936423-sq4jp   0/1     Completed   0          87s
pod/webapp-heartbeat-cronjob-29936424-6lwk7   0/1     Completed   0          27s
pod/webapp-init-job-gp6d6                     0/1     Completed   0          2m59s

NAME                          TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)        AGE
service/cia3-webapp-service   NodePort    10.96.121.47   <none>        80:30088/TCP   4m15s
service/kubernetes            ClusterIP   10.96.0.1      <none>        443/TCP        17d

NAME                          READY   UP-TO-DATE   AVAILABLE   AGE
deployment.apps/cia3-webapp   2/2     2            2           4m58s

NAME                                     DESIRED   CURRENT   READY   AGE
replicaset.apps/cia3-webapp-689fcd65b7   2         2         2       4m58s
replicaset.apps/cia3-webapp-75889fc44f   0         0         0       93s

NAME                                     SCHEDULE      TIMEZONE   SUSPEND   ACTIVE   LAST SCHEDULE   AGE
cronjob.batch/webapp-heartbeat-cronjob   */1 * * * *   <none>     False     0        27s             2m59s

NAME                                          STATUS     COMPLETIONS   DURATION   AGE
job.batch/webapp-heartbeat-cronjob-29936422   Complete   1/1           3s         2m27s
job.batch/webapp-heartbeat-cronjob-29936423   Complete   1/1           4s         87s
job.batch/webapp-heartbeat-cronjob-29936424   Complete   1/1           3s         27s
job.batch/webapp-init-job                     Complete   1/1           3s         2m59s
```

### 3. ConfigMap & Secret Verification
```powershell
kubectl get configmap webapp-config
kubectl get secret webapp-secret
```
```text
NAME            DATA   AGE
webapp-config   7      4m58s
NAME            TYPE     DATA   AGE
webapp-secret   Opaque   3      4m58s
```

### 4. Job & CronJob Logs
```powershell
kubectl logs job/webapp-init-job
```
```text
[2026-12-02T04:21:29.213Z] Running background task mode='init' on pod=webapp-init-job-gp6d6
Step 1/3: Verifying required environment configuration...
  APP_NAME=CIA3 Cloud Portal
  APP_ENV=production
Step 2/3: Checking web application service availability...
  GET http://cia3-webapp-service/health -> HTTP 200
  Response: {"status":"healthy","app":"CIA3 Cloud Portal","env":"production","pod":"cia3-webapp-689fcd65b7-t5qqq","secretsLoaded":true,"timestamp":"2026-12-02T04:21:29.244Z"}
Step 3/3: One-time initialization task completed successfully.
```

```powershell
kubectl logs pod/webapp-heartbeat-cronjob-29936424-6lwk7
```
```text
[2026-12-02T04:24:00.886Z] Running background task mode='heartbeat' on pod=webapp-heartbeat-cronjob-29936424-6lwk7
[HEARTBEAT] http://cia3-webapp-service/health -> HTTP 200 | {"status":"healthy","app":"CIA3 Cloud Portal","env":"production","pod":"cia3-webapp-689fcd65b7-fr454","secretsLoaded":true,"timestamp":"2026-12-02T04:24:00.907Z"}
```

### 5. Troubleshooting Output (Task 7)
```powershell
kubectl apply -f manifests/07-broken-deployment.yaml
kubectl get pods -l app=cia3-webapp -o wide
kubectl logs cia3-webapp-75889fc44f-7p5j5
kubectl apply -f manifests/03-deployment.yaml
kubectl rollout status deployment/cia3-webapp --timeout=60s
```
```text
NAME                           READY   STATUS             RESTARTS     AGE   IP            NODE
cia3-webapp-689fcd65b7-fr454   1/1     Running            0            4m9s  10.244.1.6    desktop-worker
cia3-webapp-689fcd65b7-t5qqq   1/1     Running            0            4m9s  10.244.2.9    desktop-worker2
cia3-webapp-75889fc44f-7p5j5   0/1     CrashLoopBackOff   3 (7s ago)   44s   10.244.2.17   desktop-worker2

[FATAL] FORCE_STARTUP_ERROR=true detected. Failing startup deliberately for troubleshooting demo.

deployment.apps/cia3-webapp configured
deployment "cia3-webapp" successfully rolled out
```

---

## How to Open the Live Web App for Screenshots

Run port-forwarding in a terminal:
```powershell
kubectl port-forward svc/cia3-webapp-service 8088:80
```
Then open `http://localhost:8088` in your browser to screenshot the live dashboard showing Pod info, ConfigMap values, masked Secret status, and mounted `app.properties`.
