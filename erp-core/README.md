# P1 ERP Core

P1Control is the application for employees. Apache OFBiz is the transactional
core for the new ERP capabilities. Work is organized in independently verified
stages on the ERP development branch.

## Build and validate locally

On Linux with JDK 17, curl, unzip and standard GNU utilities, run from the
repository root:

```bash
bash erp-core/test-upstream.sh
```

The check downloads the official Apache OFBiz 24.09.09 source release, verifies
its SHA-512 digest, initializes the Gradle wrapper, runs the build and upstream
test suites, and checks that a temporary OFBiz instance serves Order Manager.
The bundled Derby database and its test data live in the temporary directory.
To retain the extracted tree and reports, pass an empty directory as the first
argument. The smoke check uses loopback HTTPS on port 18443.

GitHub Actions runs the same command and retains test reports when available.
The next stage uses a local PostgreSQL integration environment and tests
database persistence. Production deployment is a separate activity.
