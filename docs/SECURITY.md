# Security model (server decides)
Sessions: httpOnly SameSite=Lax cookie, bcrypt, login rate limit, helmet, same-origin check on writes, parameterised SQL.
Access: contractor queries always filter by company_id; other company's records and internal data return 404; contractor serializers use an allow list.
Internal data: separate tables; never in outbox, audit views, errors, logs, search or exports for contractors.
Uploads: type checked by content, size limit, random stored name, served only after authorisation, as attachment.
Audit: restricted database role (INSERT, SELECT only) plus a trigger blocking UPDATE, DELETE and TRUNCATE. Limit: a database owner could bypass it.
Test clock: only when DEV_MODE=true and admin; visible banner.
