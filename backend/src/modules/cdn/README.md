# Asset management media

## Audit and scope

The existing Nest CdnModule had local and bearer-authenticated HTTP object drivers, UUID keys, signature checks, Multer buffers and an assets:write guard on generic uploads. There was no SFTP client, local public route, image decoder or thumbnail generator. The production Nginx mount cannot receive HTTP mutations. The old storage flow could publish invoices, generic deletes trusted a supplied key, and primary image replacement deleted the old object before updating the database.

RecordAttachmentsService already appended files under a database lock. React already queued multiple files and retried incomplete submissions. Asset, software (via assetId) and computer forms share that flow. Employee avatars are existing URL fields. The network JSON importer, report exports and employee sign-off downloads are separate from media storage. Development localhost URLs are for the API and CORS. No separate product, vendor or category media uploader was found.

## Data flow

- The browser posts multipart data to the authenticated backend. The global JWT guard authenticates. The existing assets:write grant is required for uploads, mutation, entity deletion and private downloads. This permission is application-wide. There is no new per-organisation access model.
- POST /api/record-attachments/{assets|systems}/{id} takes file, purpose (image or invoice) and optionally replaceId. The UI submits one request per file and displays queue progress. The response includes id, name, key, url, size, mimeType and purpose. GET on the same path lists files. DELETE adds /{attachmentId}. Private GET adds /{attachmentId}/download and needs a bearer token. Existing asset primary image routes use the same locked updates.
- Public JPEG, PNG and WebP images have a 5 MiB limit and a 25 megapixel decode limit. Sharp validates and re-encodes them without source metadata. UUID names use content-derived extensions. Only choose Image for material suitable for anyone on the internet. The system cannot detect confidential content inside a picture.
- The backend writes a hidden UUID .part file over SFTP, closes it and renames it. Example public key is assets/{id}/v2/images/{uuid}.jpg. Systems use systems/{id}/v2/images/. The chroot maps /uploads to /opt/asset-management-cdn/uploads/ on the host. The asset-management-cdn container reads that at /usr/share/nginx/html/uploads. HTTPS delivery uses https://media-asset-management.spsyndicate.net/uploads/{key}.
- PDFs and supported image invoices/documents up to 10 MiB use a private backend volume. A logical private/ prefix selects this store. Only the backend can read it. Responses force downloads with no-store and nosniff. File signatures are checked. There is no malware scanner.
- POST /api/cdn/upload and /api/cdn/assets/image remain standalone storage endpoints. Their keys include standalone/{authenticatedUserId}/. Generic DELETE /api/cdn/files and DELETE /api/cdn/assets/image/{encodedKey} are limited to that caller's standalone namespace. For standalone documents use the returned authenticated /api/cdn/private URL. Callers own the lifetime of unlinked standalone uploads. Legacy unscoped generic keys require separate ownership review.
- New files are written first. The backend locks the entity, checks attachment membership, updates attachments and the primary image together, and removes obsolete managed objects after commit. Failed writes trigger cleanup. An uncertain commit is checked before removing the new file. Deletion checks the resource, ID and versioned key. Legacy objects stay untouched. Failed cleanup retries once and logs the object basename. Reconcile warnings against the database and backups before manual removal. A process crash or persistent outage can leave orphaned files. There is no background sweeper.

## Configuration

Use backend/.env.example for the CDN block. Production Compose reads /opt/apps/asset-management-system/.env. Keep secrets there or inject equivalent backend environment values through the deployment secret manager. Restrict access to the file and Docker administration. Do not put secrets in Vite, source control, console output or tickets.

```dotenv
PORT=5000
CDN_STORAGE_DRIVER=sftp
CDN_BASE_URL=https://media-asset-management.spsyndicate.net
CDN_SFTP_HOST=66.116.204.81
CDN_SFTP_PORT=22
CDN_SFTP_USERNAME=assetcdn
CDN_SFTP_PASSWORD=
CDN_SFTP_HOST_KEY_SHA256=
CDN_SFTP_REMOTE_PATH=/uploads
CDN_PRIVATE_ROOT=/app/storage/private
```

Fill both blank values before starting. Use a dedicated SFTP password. Quote it as a literal in Compose's env file if it contains interpolation characters. The client preserves whitespace and rejects blank passwords. Login uses only username and password. The separate SHA256 fingerprint authenticates the server before credentials are sent. There is no client private key. The backend rejects missing settings at startup. The handshake timeout is 8 seconds and the operation deadline is 20 seconds.

### Local development

Keep the existing database, JWT and other app settings. In backend/.env set CDN_STORAGE_DRIVER=local, CDN_BASE_URL=http://localhost:4000, CDN_STORAGE_ROOT=./storage/cdn and CDN_PRIVATE_ROOT=./storage/private. Run npm ci and npm run start:dev in backend, then npm ci and npm run dev in frontend. Local mode serves only the new v2 image paths under /uploads. Keep the roots disjoint, free of symlinks and writable only by the backend. Run npm run test:cdn in backend for the local file, HTTP compatibility, multipart API and loopback SSH tests.

## Production deployment

1. Back up the database, existing upload stores, deployment configuration and the current image digest. Check that assets.image_key, assets.image_url and both assets.attachments and systems.attachments exist. The JSON columns were introduced in backend/migrations/008_record_attachments.sql. Do not rerun it against a populated schema. No new migration is required.
2. On the trusted VPS console, check the existing OpenSSH host keys and effective configuration. Preserve existing authentication for other accounts. If missing, provision an Ed25519 host key using the system's OpenSSH procedure (ssh-keygen -A creates missing default keys). Ensure sshd loads HostKey /etc/ssh/ssh_host_ed25519_key and the effective HostKeyAlgorithms includes ssh-ed25519. Keep other required host keys. Verify that the assetcdn account allows password authentication with its existing internal-sftp and chroot rules, has no shell or forwarding, and can create directories, write, rename and unlink inside /uploads. Restrict network access to the backend where possible. Do not enable password login globally for this task.
3. Validate with sudo sshd -t before reloading the appropriate SSH service. Keep a console session open. Obtain the public host fingerprint with sudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub -E sha256. Copy only the SHA256:... field from this trusted source to CDN_SFTP_HOST_KEY_SHA256. Never accept an unverified network fingerprint or enable ssh-rsa as a workaround. Coordinate pin changes during host key rotation. See [sshd_config](https://man.openbsd.org/sshd_config) and [ssh-keygen](https://man.openbsd.org/ssh-keygen).
4. Check that the read-only HTTPS virtual host permits file reads only, disables autoindex and script execution, denies hidden files and .part paths, and sets X-Content-Type-Options to nosniff. Verify that published files are readable by Nginx and that the API proxy permits multipart requests larger than 10 MiB including overhead. Keep the private volume outside all public mounts. Back it up with the database.
5. Before triggering the backend workflow, merge the updated repository docker-compose.yml into the VPS project directory and configure the existing .env there. The GitHub workflow builds ./backend and pulls the image on the VPS. It does not copy Compose or .env. Preserve the Compose project name to retain volumes. Set PORT=5000 for the existing host mapping 5005:5000. Run the following in the VPS project directory once the new image is published and the registry login is active. The workflow already performs pull and recreation when triggered.

```sh
cd /opt/apps/asset-management-system
chmod 600 .env
docker compose config --quiet
docker compose pull backend
docker compose up -d --force-recreate backend
docker compose ps backend
```

6. Build the frontend with npm ci and npm run build in frontend. Publish frontend/dist through the existing frontend hosting pipeline. Use an authorized test record and a non-sensitive image. Confirm the returned HTTPS URL loads without cookies, replace it and check that only the superseded managed key disappears. Test two images and a private invoice. Verify the invoice downloads only through the authenticated API, a different record cannot retrieve it, and the private file persists across a backend restart. Clean up only test attachments. Check legacy images and inspect cleanup warnings. No production verification is implied by loopback tests.

## Compatibility and troubleshooting

The attachment JSON and asset image fields retain the relative key and a materialized URL for existing consumers. Attachment listing regenerates new managed image URLs from the active base. Asset thumbnails and legacy links can still use their saved absolute URLs. Keep old origins reachable during migration. Review any old public invoice URLs urgently and arrange a backed-up, verified private migration and access revocation separately. Switching drivers does not copy bytes. Never mount the entire old public directory as the private store.

CDN_PUBLIC_BASE_URL remains a legacy full delivery prefix. The legacy http driver needs a separate HTTPS object API with CDN_API_URL and CDN_API_TOKEN. The new CDN domain is rejected as an HTTP write endpoint. Production uses sftp.

For 403 check assets:write. For 413 check proxy and Multer limits. For 503 check port reachability from the backend container, the independently verified pin, password policy, username, chroot, directory permissions and free space. Never log credentials. For a public 404 check the chroot and read-only mount mapping and avoid a duplicate /uploads in CDN_BASE_URL. For recovery, pause writes, preserve both stores and restore the previous deployment configuration and image digest with private downloads disabled until verified. Never remove volumes during rollback.
