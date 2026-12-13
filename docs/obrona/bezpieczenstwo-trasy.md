# Trasy API z deklaracją dostępu

Załącznik do [przeglądu bezpieczeństwa](bezpieczenstwo.md). Spis wygenerowany 27 listopada 2026 skryptem z drzewa składni TypeScript kontrolerów w `apps/api/src` (dekoratory klasy i metody), commit `b6bdb8f`: 330 tras, wszystkie z deklaracją dostępu; liczba zgadza się z operacjami w `docs/kontrakty/openapi.json`.

| # | Metoda | Ścieżka | Dostęp | Uprawnienie | Poziom | Obsługa | Plik |
|---|---|---|---|---|---|---|---|
| 1 | GET | /admin/audit-log | RequirePermission | audit.read | method | list | apps/api/src/access/access.controllers.ts:222 |
| 2 | GET | /admin/audit-log/:id | RequirePermission | audit.read | method | details | apps/api/src/access/access.controllers.ts:240 |
| 3 | POST | /admin/audit-log/export | RequirePermission | audit.read | method | export | apps/api/src/access/access.controllers.ts:228 |
| 4 | GET | /admin/auth/invitations/:token | Public |  | method | invitation | apps/api/src/auth/staff-auth.controller.ts:81 |
| 5 | POST | /admin/auth/invitations/:token/accept | Public |  | method | acceptInvitation | apps/api/src/auth/staff-auth.controller.ts:88 |
| 6 | POST | /admin/auth/login | Public |  | method | login | apps/api/src/auth/staff-auth.controller.ts:32 |
| 7 | POST | /admin/auth/logout | Public |  | method | logout | apps/api/src/auth/staff-auth.controller.ts:66 |
| 8 | GET | /admin/auth/me | StaffAuth |  | method | me | apps/api/src/auth/staff-auth.controller.ts:74 |
| 9 | POST | /admin/auth/refresh | Public |  | method | refresh | apps/api/src/auth/staff-auth.controller.ts:52 |
| 10 | POST | /admin/auth/totp | Public |  | method | totp | apps/api/src/auth/staff-auth.controller.ts:40 |
| 11 | GET | /admin/company | RequirePermission | content.read | method | get | apps/api/src/content/content.controllers.ts:440 |
| 12 | PATCH | /admin/company | RequirePermission | company.write | method | update | apps/api/src/content/content.controllers.ts:453 |
| 13 | GET | /admin/company/history | RequirePermission | content.read | method | history | apps/api/src/content/content.controllers.ts:447 |
| 14 | GET | /admin/consents | RequirePermission | users.read | method | list | apps/api/src/access/account-lists.controllers.ts:41 |
| 15 | POST | /admin/consents/:id/revoke | RequirePermission | users.manage | method | revoke | apps/api/src/access/account-lists.controllers.ts:62 |
| 16 | POST | /admin/consents/export | RequirePermission | users.read | method | export | apps/api/src/access/account-lists.controllers.ts:50 |
| 17 | GET | /admin/content-blocks | RequirePermission | content.read | method | list | apps/api/src/content/content.controllers.ts:65 |
| 18 | POST | /admin/content-blocks/export | RequirePermission | content.read | method | export | apps/api/src/content/content.controllers.ts:72 |
| 19 | GET | /admin/content-sections | RequirePermission | content.read | method | list | apps/api/src/content/content.controllers.ts:91 |
| 20 | GET | /admin/content-sections/:key | RequirePermission | content.read | method | details | apps/api/src/content/content.controllers.ts:98 |
| 21 | PUT | /admin/content-sections/:key | RequirePermission | content.write | method | save | apps/api/src/content/content.controllers.ts:112 |
| 22 | GET | /admin/content-sections/:key/history | RequirePermission | content.read | method | history | apps/api/src/content/content.controllers.ts:105 |
| 23 | GET | /admin/dashboard/attention | RequirePermission | dashboard.read | method | attention | apps/api/src/operations/service.controller.ts:338 |
| 24 | GET | /admin/dashboard/summary | RequirePermission | dashboard.read | method | summary | apps/api/src/operations/service.controller.ts:348 |
| 25 | GET | /admin/data-exports | RequirePermission | users.read | method | list | apps/api/src/data-export/data-export.controllers.ts:55 |
| 26 | POST | /admin/data-exports/export | RequirePermission | users.read | method | export | apps/api/src/data-export/data-export.controllers.ts:62 |
| 27 | GET | /admin/document-templates | RequirePermission | templates.read | method | list | apps/api/src/documents/documents.controllers.ts:97 |
| 28 | POST | /admin/document-templates | RequirePermission | templates.write | method | create | apps/api/src/documents/documents.controllers.ts:118 |
| 29 | GET | /admin/document-templates/:id | RequirePermission | templates.read | method | details | apps/api/src/documents/documents.controllers.ts:130 |
| 30 | PATCH | /admin/document-templates/:id | RequirePermission | templates.write | method | update | apps/api/src/documents/documents.controllers.ts:137 |
| 31 | POST | /admin/document-templates/:id/deactivate | RequirePermission | templates.write | method | deactivate | apps/api/src/documents/documents.controllers.ts:151 |
| 32 | POST | /admin/document-templates/:id/default | RequirePermission | templates.write | method | setDefault | apps/api/src/documents/documents.controllers.ts:212 |
| 33 | POST | /admin/document-templates/:id/reactivate | RequirePermission | templates.write | method | reactivate | apps/api/src/documents/documents.controllers.ts:162 |
| 34 | POST | /admin/document-templates/:id/versions | RequirePermission | templates.write | method | upload | apps/api/src/documents/documents.controllers.ts:170 |
| 35 | DELETE | /admin/document-templates/:id/versions/:versionId | RequirePermission | templates.write | method | removeVersion | apps/api/src/documents/documents.controllers.ts:220 |
| 36 | POST | /admin/document-templates/:id/versions/:versionId/activate | RequirePermission | templates.write | method | activate | apps/api/src/documents/documents.controllers.ts:198 |
| 37 | GET | /admin/document-templates/:id/versions/:versionId/file | RequirePermission | templates.read | method | file | apps/api/src/documents/documents.controllers.ts:232 |
| 38 | GET | /admin/document-templates/:id/versions/:versionId/preview.pdf | RequirePermission | templates.read | method | preview | apps/api/src/documents/documents.controllers.ts:239 |
| 39 | POST | /admin/document-templates/export | RequirePermission | templates.read | method | export | apps/api/src/documents/documents.controllers.ts:106 |
| 40 | GET | /admin/document-types | StaffAuth |  | method | list | apps/api/src/documents/documents.controllers.ts:266 |
| 41 | GET | /admin/document-types/:type/fields | RequirePermission | templates.read | method | fields | apps/api/src/documents/documents.controllers.ts:273 |
| 42 | GET | /admin/document-types/:type/fields.docx | RequirePermission | templates.read | method | fieldsDocx | apps/api/src/documents/documents.controllers.ts:282 |
| 43 | POST | /admin/documents | RequirePermission | documents.generate | method | print | apps/api/src/documents/documents.controllers.ts:301 |
| 44 | GET | /admin/documents/:id | RequirePermission | documents.generate | method | details | apps/api/src/documents/documents.controllers.ts:312 |
| 45 | POST | /admin/documents/:id/retry | RequirePermission | documents.generate | method | retry | apps/api/src/documents/documents.controllers.ts:321 |
| 46 | GET | /admin/faq-categories | RequirePermission | content.read | method | list | apps/api/src/content/content.controllers.ts:210 |
| 47 | POST | /admin/faq-categories | RequirePermission | content.write | method | create | apps/api/src/content/content.controllers.ts:247 |
| 48 | DELETE | /admin/faq-categories/:id | RequirePermission | content.write | method | remove | apps/api/src/content/content.controllers.ts:263 |
| 49 | GET | /admin/faq-categories/:id | RequirePermission | content.read | method | details | apps/api/src/content/content.controllers.ts:235 |
| 50 | PATCH | /admin/faq-categories/:id | RequirePermission | content.write | method | update | apps/api/src/content/content.controllers.ts:253 |
| 51 | GET | /admin/faq-categories/:id/history | RequirePermission | content.read | method | history | apps/api/src/content/content.controllers.ts:241 |
| 52 | POST | /admin/faq-categories/export | RequirePermission | content.read | method | export | apps/api/src/content/content.controllers.ts:216 |
| 53 | PUT | /admin/faq-categories/order | RequirePermission | content.write | method | reorder | apps/api/src/content/content.controllers.ts:228 |
| 54 | GET | /admin/faq-items | RequirePermission | content.read | method | list | apps/api/src/content/content.controllers.ts:136 |
| 55 | POST | /admin/faq-items | RequirePermission | content.write | method | create | apps/api/src/content/content.controllers.ts:171 |
| 56 | DELETE | /admin/faq-items/:id | RequirePermission | content.write | method | remove | apps/api/src/content/content.controllers.ts:188 |
| 57 | GET | /admin/faq-items/:id | RequirePermission | content.read | method | details | apps/api/src/content/content.controllers.ts:159 |
| 58 | PATCH | /admin/faq-items/:id | RequirePermission | content.write | method | update | apps/api/src/content/content.controllers.ts:178 |
| 59 | GET | /admin/faq-items/:id/history | RequirePermission | content.read | method | history | apps/api/src/content/content.controllers.ts:165 |
| 60 | POST | /admin/faq-items/export | RequirePermission | content.read | method | export | apps/api/src/content/content.controllers.ts:142 |
| 61 | PUT | /admin/faq-items/order | RequirePermission | content.write | method | reorder | apps/api/src/content/content.controllers.ts:152 |
| 62 | GET | /admin/files | StaffAuth |  | method | list | apps/api/src/files/files.controller.ts:150 |
| 63 | DELETE | /admin/files/:id | StaffAuth |  | method | remove | apps/api/src/files/files.controller.ts:172 |
| 64 | POST | /admin/files/export | StaffAuth |  | method | export | apps/api/src/files/files.controller.ts:160 |
| 65 | GET | /admin/fleet/map | RequirePermission | scooters.read | method | map | apps/api/src/fleet/fleet-map.controller.ts:11 |
| 66 | GET | /admin/generated-documents | RequirePermission | documents.generate | method | list | apps/api/src/documents/documents.controllers.ts:342 |
| 67 | POST | /admin/generated-documents/export | RequirePermission | documents.generate | method | export | apps/api/src/documents/documents.controllers.ts:352 |
| 68 | GET | /admin/legal-documents | RequirePermission | content.read | method | list | apps/api/src/access/customers.controllers.ts:109 |
| 69 | GET | /admin/legal-documents/:id | RequirePermission | content.read | method | details | apps/api/src/access/customers.controllers.ts:115 |
| 70 | POST | /admin/legal-documents/:id/drafts | RequirePermission | content.write | method | startDraft | apps/api/src/access/customers.controllers.ts:134 |
| 71 | GET | /admin/legal-documents/:id/history | RequirePermission | content.read | method | historyOf | apps/api/src/access/customers.controllers.ts:122 |
| 72 | DELETE | /admin/legal-documents/versions/:versionId | RequirePermission | content.write | method | deleteDraft | apps/api/src/access/customers.controllers.ts:159 |
| 73 | GET | /admin/legal-documents/versions/:versionId | RequirePermission | content.read | method | version | apps/api/src/access/customers.controllers.ts:128 |
| 74 | PATCH | /admin/legal-documents/versions/:versionId | RequirePermission | content.write | method | updateDraft | apps/api/src/access/customers.controllers.ts:141 |
| 75 | POST | /admin/legal-documents/versions/:versionId/publish | RequirePermission | content.write | method | publish | apps/api/src/access/customers.controllers.ts:151 |
| 76 | GET | /admin/media | RequirePermission | content.read | method | list | apps/api/src/content/content.controllers.ts:355 |
| 77 | POST | /admin/media | RequirePermission | content.write | method | create | apps/api/src/content/content.controllers.ts:385 |
| 78 | DELETE | /admin/media/:id | RequirePermission | content.write | method | remove | apps/api/src/content/content.controllers.ts:421 |
| 79 | GET | /admin/media/:id | RequirePermission | content.read | method | details | apps/api/src/content/content.controllers.ts:372 |
| 80 | PATCH | /admin/media/:id | RequirePermission | content.write | method | update | apps/api/src/content/content.controllers.ts:395 |
| 81 | POST | /admin/media/:id/file | RequirePermission | content.write | method | replaceFile | apps/api/src/content/content.controllers.ts:406 |
| 82 | GET | /admin/media/:id/history | RequirePermission | content.read | method | history | apps/api/src/content/content.controllers.ts:379 |
| 83 | POST | /admin/media/export | RequirePermission | content.read | method | export | apps/api/src/content/content.controllers.ts:362 |
| 84 | GET | /admin/news | RequirePermission | content.read | method | list | apps/api/src/content/content.controllers.ts:285 |
| 85 | POST | /admin/news | RequirePermission | content.write | method | create | apps/api/src/content/content.controllers.ts:313 |
| 86 | DELETE | /admin/news/:id | RequirePermission | content.write | method | remove | apps/api/src/content/content.controllers.ts:334 |
| 87 | GET | /admin/news/:id | RequirePermission | content.read | method | details | apps/api/src/content/content.controllers.ts:301 |
| 88 | PATCH | /admin/news/:id | RequirePermission | content.write | method | update | apps/api/src/content/content.controllers.ts:323 |
| 89 | GET | /admin/news/:id/history | RequirePermission | content.read | method | history | apps/api/src/content/content.controllers.ts:307 |
| 90 | POST | /admin/news/export | RequirePermission | content.read | method | export | apps/api/src/content/content.controllers.ts:291 |
| 91 | GET | /admin/notification-templates | RequirePermission | content.read | method | list | apps/api/src/notifications/notifications.controller.ts:80 |
| 92 | GET | /admin/notification-templates/:id | RequirePermission | content.read | method | details | apps/api/src/notifications/notifications.controller.ts:99 |
| 93 | PATCH | /admin/notification-templates/:id | RequirePermission | content.write | method | update | apps/api/src/notifications/notifications.controller.ts:120 |
| 94 | POST | /admin/notification-templates/:id/preview | RequirePermission | content.read | method | preview | apps/api/src/notifications/notifications.controller.ts:106 |
| 95 | POST | /admin/notification-templates/:id/restore | RequirePermission | content.write | method | restore | apps/api/src/notifications/notifications.controller.ts:133 |
| 96 | POST | /admin/notification-templates/export | RequirePermission | content.read | method | export | apps/api/src/notifications/notifications.controller.ts:87 |
| 97 | GET | /admin/notifications | RequirePermission | content.read | method | list | apps/api/src/notifications/notifications.controller.ts:155 |
| 98 | POST | /admin/notifications/export | RequirePermission | content.read | method | exportNotifications | apps/api/src/notifications/notifications.controller.ts:164 |
| 99 | GET | /admin/otp-codes | RequirePermission | users.read | method | list | apps/api/src/access/account-lists.controllers.ts:131 |
| 100 | POST | /admin/otp-codes/export | RequirePermission | users.read | method | export | apps/api/src/access/account-lists.controllers.ts:138 |
| 101 | GET | /admin/otp-codes/purge | RequirePermission | users.manage | method | purgeable | apps/api/src/access/account-lists.controllers.ts:150 |
| 102 | POST | /admin/otp-codes/purge | RequirePermission | users.manage | method | purge | apps/api/src/access/account-lists.controllers.ts:157 |
| 103 | GET | /admin/payment-customers | RequirePermission | payments.read | method | customers | apps/api/src/payments/payment-customers.controller.ts:43 |
| 104 | POST | /admin/payment-customers/export | RequirePermission | payments.read | method | export | apps/api/src/payments/payment-customers.controller.ts:53 |
| 105 | GET | /admin/payment-methods | RequirePermission | payments.read | method | methods | apps/api/src/payments/admin-payments.controller.ts:140 |
| 106 | POST | /admin/payment-methods/export | RequirePermission | payments.read | method | exportMethods | apps/api/src/payments/admin-payments.controller.ts:149 |
| 107 | GET | /admin/payment-webhook-events | RequirePermission | payments.read | method | webhooks | apps/api/src/payments/admin-payments.controller.ts:161 |
| 108 | POST | /admin/payment-webhook-events/export | RequirePermission | payments.read | method | exportWebhooks | apps/api/src/payments/admin-payments.controller.ts:170 |
| 109 | GET | /admin/payments | RequirePermission | payments.read | method | list | apps/api/src/payments/admin-payments.controller.ts:40 |
| 110 | GET | /admin/payments/:id | RequirePermission | payments.read | method | payment | apps/api/src/payments/admin-payments.controller.ts:62 |
| 111 | POST | /admin/payments/export | RequirePermission | payments.read | method | exportPayments | apps/api/src/payments/admin-payments.controller.ts:50 |
| 112 | GET | /admin/permissions | RequirePermission | roles.manage | method | list | apps/api/src/access/account-lists.controllers.ts:305 |
| 113 | PATCH | /admin/permissions/:code | RequirePermission | roles.manage | method | update | apps/api/src/access/account-lists.controllers.ts:324 |
| 114 | GET | /admin/permissions/catalog | RequirePermission | staff.read | method | catalog | apps/api/src/access/access.controllers.ts:143 |
| 115 | POST | /admin/permissions/export | RequirePermission | roles.manage | method | export | apps/api/src/access/account-lists.controllers.ts:312 |
| 116 | GET | /admin/push-tokens | RequirePermission | users.read | method | pushTokens | apps/api/src/notifications/notifications.controller.ts:176 |
| 117 | POST | /admin/push-tokens/export | RequirePermission | users.read | method | exportPushTokens | apps/api/src/notifications/notifications.controller.ts:183 |
| 118 | GET | /admin/receipts | RequirePermission | payments.read | method | receipts | apps/api/src/payments/admin-payments.controller.ts:112 |
| 119 | GET | /admin/receipts/:id | RequirePermission | payments.read | method | receipt | apps/api/src/payments/admin-payments.controller.ts:131 |
| 120 | POST | /admin/receipts/export | RequirePermission | payments.read | method | exportReceipts | apps/api/src/payments/admin-payments.controller.ts:119 |
| 121 | GET | /admin/refunds | RequirePermission | payments.read | method | refunds | apps/api/src/payments/admin-payments.controller.ts:182 |
| 122 | POST | /admin/refunds/export | RequirePermission | payments.read | method | exportRefunds | apps/api/src/payments/admin-payments.controller.ts:191 |
| 123 | GET | /admin/rental-events | RequirePermission | rentals.read | method | events | apps/api/src/rentals/rental-events.controller.ts:43 |
| 124 | POST | /admin/rental-events/export | RequirePermission | rentals.read | method | export | apps/api/src/rentals/rental-events.controller.ts:56 |
| 125 | GET | /admin/rentals | RequirePermission | rentals.read | method | list | apps/api/src/rentals/admin-rentals.controller.ts:32 |
| 126 | GET | /admin/rentals/:id | RequirePermission | rentals.read | method | details | apps/api/src/rentals/admin-rentals.controller.ts:54 |
| 127 | POST | /admin/rentals/:id/end | RequirePermission | rentals.manage | method | end | apps/api/src/rentals/admin-rentals.controller.ts:63 |
| 128 | POST | /admin/rentals/:id/refund | RequirePermission | rentals.manage | method | refund | apps/api/src/rentals/admin-rentals.controller.ts:77 |
| 129 | POST | /admin/rentals/export | RequirePermission | rentals.read | method | export | apps/api/src/rentals/admin-rentals.controller.ts:42 |
| 130 | GET | /admin/report-definitions | RequirePermission | reports.manage | method | list | apps/api/src/reports/reports.controllers.ts:171 |
| 131 | GET | /admin/report-definitions/:code | RequirePermission | reports.manage | method | details | apps/api/src/reports/reports.controllers.ts:194 |
| 132 | PATCH | /admin/report-definitions/:code | RequirePermission | reports.manage | method | update | apps/api/src/reports/reports.controllers.ts:201 |
| 133 | POST | /admin/report-definitions/reorder | RequirePermission | reports.manage | method | reorder | apps/api/src/reports/reports.controllers.ts:180 |
| 134 | GET | /admin/report-runs | StaffAuth |  | method | list | apps/api/src/reports/reports.controllers.ts:106 |
| 135 | GET | /admin/report-runs/:id | StaffAuth |  | method | details | apps/api/src/reports/reports.controllers.ts:133 |
| 136 | GET | /admin/report-runs/:id/file | StaffAuth |  | method | file | apps/api/src/reports/reports.controllers.ts:143 |
| 137 | POST | /admin/report-runs/:id/retry | StaffAuth |  | method | retry | apps/api/src/reports/reports.controllers.ts:153 |
| 138 | POST | /admin/report-runs/export | StaffAuth |  | method | exportList | apps/api/src/reports/reports.controllers.ts:119 |
| 139 | GET | /admin/reports | StaffAuth |  | method | catalog | apps/api/src/reports/reports.controllers.ts:43 |
| 140 | GET | /admin/reports/:code/preview | StaffAuth |  | method | preview | apps/api/src/reports/reports.controllers.ts:53 |
| 141 | POST | /admin/reports/:code/runs | StaffAuth |  | method | export | apps/api/src/reports/reports.controllers.ts:79 |
| 142 | GET | /admin/roles | RequirePermission | staff.read | method | list | apps/api/src/access/access.controllers.ts:152 |
| 143 | POST | /admin/roles | RequirePermission | roles.manage | method | create | apps/api/src/access/access.controllers.ts:180 |
| 144 | DELETE | /admin/roles/:id | RequirePermission | roles.manage | method | remove | apps/api/src/access/access.controllers.ts:197 |
| 145 | GET | /admin/roles/:id | RequirePermission | staff.read | method | details | apps/api/src/access/access.controllers.ts:168 |
| 146 | PATCH | /admin/roles/:id | RequirePermission | roles.manage | method | update | apps/api/src/access/access.controllers.ts:186 |
| 147 | GET | /admin/roles/:id/history | RequirePermission | staff.read | method | historyOf | apps/api/src/access/access.controllers.ts:174 |
| 148 | POST | /admin/roles/export | RequirePermission | staff.read | method | exportRoles | apps/api/src/access/access.controllers.ts:158 |
| 149 | GET | /admin/saved-places | RequirePermission | users.read | method | list | apps/api/src/access/account-lists.controllers.ts:175 |
| 150 | DELETE | /admin/saved-places/:id | RequirePermission | users.manage | method | remove | apps/api/src/access/account-lists.controllers.ts:194 |
| 151 | POST | /admin/saved-places/export | RequirePermission | users.read | method | export | apps/api/src/access/account-lists.controllers.ts:182 |
| 152 | GET | /admin/scooter-commands | RequirePermission | scooters.read | method | list | apps/api/src/fleet/fleet-lists.controllers.ts:102 |
| 153 | POST | /admin/scooter-commands/export | RequirePermission | scooters.read | method | export | apps/api/src/fleet/fleet-lists.controllers.ts:111 |
| 154 | GET | /admin/scooter-models | RequirePermission | scooters.read | method | list | apps/api/src/fleet/scooter-models.controller.ts:32 |
| 155 | POST | /admin/scooter-models | RequirePermission | scooters.write | method | create | apps/api/src/fleet/scooter-models.controller.ts:63 |
| 156 | DELETE | /admin/scooter-models/:id | RequirePermission | scooters.write | method | remove | apps/api/src/fleet/scooter-models.controller.ts:79 |
| 157 | GET | /admin/scooter-models/:id | RequirePermission | scooters.read | method | details | apps/api/src/fleet/scooter-models.controller.ts:51 |
| 158 | PATCH | /admin/scooter-models/:id | RequirePermission | scooters.write | method | update | apps/api/src/fleet/scooter-models.controller.ts:69 |
| 159 | GET | /admin/scooter-models/:id/history | RequirePermission | scooters.read | method | historyOf | apps/api/src/fleet/scooter-models.controller.ts:57 |
| 160 | POST | /admin/scooter-models/export | RequirePermission | scooters.read | method | export | apps/api/src/fleet/scooter-models.controller.ts:39 |
| 161 | GET | /admin/scooter-status-history | RequirePermission | scooters.read | method | list | apps/api/src/fleet/fleet-lists.controllers.ts:133 |
| 162 | POST | /admin/scooter-status-history/export | RequirePermission | scooters.read | method | export | apps/api/src/fleet/fleet-lists.controllers.ts:143 |
| 163 | GET | /admin/scooters | RequirePermission | scooters.read | method | list | apps/api/src/fleet/scooters.controller.ts:38 |
| 164 | POST | /admin/scooters | RequirePermission | scooters.write | method | create | apps/api/src/fleet/scooters.controller.ts:64 |
| 165 | DELETE | /admin/scooters/:id | RequirePermission | scooters.write | method | remove | apps/api/src/fleet/scooters.controller.ts:81 |
| 166 | GET | /admin/scooters/:id | RequirePermission | scooters.read | method | details | apps/api/src/fleet/scooters.controller.ts:57 |
| 167 | PATCH | /admin/scooters/:id | RequirePermission | scooters.write | method | update | apps/api/src/fleet/scooters.controller.ts:70 |
| 168 | GET | /admin/scooters/:id/commands | RequirePermission | scooters.read | method | recentCommands | apps/api/src/fleet/scooters.controller.ts:99 |
| 169 | POST | /admin/scooters/:id/commands | RequirePermission | scooters.command | method | command | apps/api/src/fleet/scooters.controller.ts:106 |
| 170 | GET | /admin/scooters/:id/history | RequirePermission | scooters.read | method | historyOf | apps/api/src/fleet/scooters.controller.ts:92 |
| 171 | POST | /admin/scooters/:id/retire | RequirePermission | scooters.write | method | retire | apps/api/src/operations/service.controller.ts:206 |
| 172 | POST | /admin/scooters/:id/return-to-fleet | RequirePermission | service.manage | method | returnToFleet | apps/api/src/operations/service.controller.ts:193 |
| 173 | GET | /admin/scooters/:id/service | RequirePermission | service.read | method | summary | apps/api/src/operations/service.controller.ts:186 |
| 174 | GET | /admin/scooters/:id/status-time | RequirePermission | scooters.read | method | statusTime | apps/api/src/fleet/fleet-lists.controllers.ts:165 |
| 175 | POST | /admin/scooters/export | RequirePermission | scooters.read | method | export | apps/api/src/fleet/scooters.controller.ts:45 |
| 176 | GET | /admin/service-tasks | RequirePermission | service.read | method | list | apps/api/src/operations/service.controller.ts:61 |
| 177 | POST | /admin/service-tasks | RequirePermission | service.manage | method | create | apps/api/src/operations/service.controller.ts:101 |
| 178 | GET | /admin/service-tasks/:id | RequirePermission | service.read | method | details | apps/api/src/operations/service.controller.ts:87 |
| 179 | POST | /admin/service-tasks/:id/assign | RequirePermission | service.manage | method | assign | apps/api/src/operations/service.controller.ts:111 |
| 180 | POST | /admin/service-tasks/:id/cancel | RequirePermission | service.manage | method | cancel | apps/api/src/operations/service.controller.ts:168 |
| 181 | POST | /admin/service-tasks/:id/complete | RequirePermission | service.manage | method | complete | apps/api/src/operations/service.controller.ts:154 |
| 182 | GET | /admin/service-tasks/:id/history | RequirePermission | service.read | method | historyOf | apps/api/src/operations/service.controller.ts:94 |
| 183 | POST | /admin/service-tasks/:id/parts | RequirePermission | service.manage | method | addPart | apps/api/src/operations/service.controller.ts:132 |
| 184 | POST | /admin/service-tasks/:id/parts/remove | RequirePermission | service.manage | method | removePart | apps/api/src/operations/service.controller.ts:143 |
| 185 | POST | /admin/service-tasks/:id/start | RequirePermission | service.manage | method | start | apps/api/src/operations/service.controller.ts:121 |
| 186 | POST | /admin/service-tasks/export | RequirePermission | service.read | method | export | apps/api/src/operations/service.controller.ts:68 |
| 187 | GET | /admin/service-tasks/mine | RequirePermission | service.read | method | mine | apps/api/src/operations/service.controller.ts:80 |
| 188 | GET | /admin/sessions | RequirePermission | users.read | method | list | apps/api/src/access/account-lists.controllers.ts:87 |
| 189 | POST | /admin/sessions/:id/revoke | RequirePermission | users.manage | method | revoke | apps/api/src/access/account-lists.controllers.ts:106 |
| 190 | POST | /admin/sessions/export | RequirePermission | users.read | method | export | apps/api/src/access/account-lists.controllers.ts:94 |
| 191 | POST | /admin/simulator/commands | RequirePermission | simulator.manage | class | command | apps/api/src/simulator/simulator.controller.ts:18 |
| 192 | GET | /admin/simulator/status | RequirePermission | simulator.manage | class | status | apps/api/src/simulator/simulator.controller.ts:31 |
| 193 | GET | /admin/spare-part-movements | RequirePermission | service.read | method | movements | apps/api/src/operations/service.controller.ts:312 |
| 194 | POST | /admin/spare-part-movements/export | RequirePermission | service.read | method | exportMovements | apps/api/src/operations/service.controller.ts:319 |
| 195 | GET | /admin/spare-parts | RequirePermission | service.read | method | list | apps/api/src/operations/service.controller.ts:228 |
| 196 | POST | /admin/spare-parts | RequirePermission | service.manage | method | create | apps/api/src/operations/service.controller.ts:261 |
| 197 | DELETE | /admin/spare-parts/:id | RequirePermission | service.manage | method | remove | apps/api/src/operations/service.controller.ts:279 |
| 198 | GET | /admin/spare-parts/:id | RequirePermission | service.read | method | details | apps/api/src/operations/service.controller.ts:247 |
| 199 | PATCH | /admin/spare-parts/:id | RequirePermission | service.manage | method | update | apps/api/src/operations/service.controller.ts:268 |
| 200 | POST | /admin/spare-parts/:id/adjustments | RequirePermission | service.manage | method | adjust | apps/api/src/operations/service.controller.ts:301 |
| 201 | GET | /admin/spare-parts/:id/history | RequirePermission | service.read | method | historyOf | apps/api/src/operations/service.controller.ts:254 |
| 202 | POST | /admin/spare-parts/:id/receipts | RequirePermission | service.manage | method | receive | apps/api/src/operations/service.controller.ts:290 |
| 203 | POST | /admin/spare-parts/export | RequirePermission | service.read | method | exportParts | apps/api/src/operations/service.controller.ts:235 |
| 204 | GET | /admin/staff | RequirePermission | staff.read | method | list | apps/api/src/access/access.controllers.ts:45 |
| 205 | POST | /admin/staff | RequirePermission | staff.manage | method | invite | apps/api/src/access/access.controllers.ts:73 |
| 206 | GET | /admin/staff-invitations | RequirePermission | staff.read | method | list | apps/api/src/access/account-lists.controllers.ts:255 |
| 207 | POST | /admin/staff-invitations/:id/resend | RequirePermission | staff.manage | method | resend | apps/api/src/access/account-lists.controllers.ts:284 |
| 208 | POST | /admin/staff-invitations/:id/revoke | RequirePermission | staff.manage | method | revoke | apps/api/src/access/account-lists.controllers.ts:274 |
| 209 | POST | /admin/staff-invitations/export | RequirePermission | staff.read | method | export | apps/api/src/access/account-lists.controllers.ts:262 |
| 210 | GET | /admin/staff-sessions | RequirePermission | staff.read | method | list | apps/api/src/access/account-lists.controllers.ts:212 |
| 211 | POST | /admin/staff-sessions/:id/revoke | RequirePermission | staff.manage | method | revoke | apps/api/src/access/account-lists.controllers.ts:231 |
| 212 | POST | /admin/staff-sessions/export | RequirePermission | staff.read | method | export | apps/api/src/access/account-lists.controllers.ts:219 |
| 213 | DELETE | /admin/staff/:id | RequirePermission | staff.manage | method | deactivate | apps/api/src/access/access.controllers.ts:91 |
| 214 | GET | /admin/staff/:id | RequirePermission | staff.read | method | details | apps/api/src/access/access.controllers.ts:61 |
| 215 | PATCH | /admin/staff/:id | RequirePermission | staff.manage | method | update | apps/api/src/access/access.controllers.ts:80 |
| 216 | GET | /admin/staff/:id/history | RequirePermission | staff.read | method | historyOf | apps/api/src/access/access.controllers.ts:67 |
| 217 | POST | /admin/staff/:id/invitation | RequirePermission | staff.manage | method | resendInvitation | apps/api/src/access/access.controllers.ts:102 |
| 218 | POST | /admin/staff/:id/sessions/revoke | RequirePermission | staff.manage | method | revokeSessions | apps/api/src/access/access.controllers.ts:125 |
| 219 | POST | /admin/staff/:id/totp-reset | RequirePermission | staff.manage | method | resetTotp | apps/api/src/access/access.controllers.ts:113 |
| 220 | POST | /admin/staff/export | RequirePermission | staff.read | method | export | apps/api/src/access/access.controllers.ts:51 |
| 221 | GET | /admin/tariffs | RequirePermission | tariffs.read | method | list | apps/api/src/payments/admin-payments.controller.ts:239 |
| 222 | POST | /admin/tariffs | RequirePermission | tariffs.write | method | create | apps/api/src/payments/admin-payments.controller.ts:264 |
| 223 | DELETE | /admin/tariffs/:id | RequirePermission | tariffs.write | method | remove | apps/api/src/payments/admin-payments.controller.ts:271 |
| 224 | GET | /admin/tariffs/:id | RequirePermission | tariffs.read | method | details | apps/api/src/payments/admin-payments.controller.ts:258 |
| 225 | POST | /admin/tariffs/export | RequirePermission | tariffs.read | method | export | apps/api/src/payments/admin-payments.controller.ts:248 |
| 226 | GET | /admin/telemetry | RequirePermission | telemetry.read | method | list | apps/api/src/fleet/fleet-lists.controllers.ts:188 |
| 227 | POST | /admin/telemetry/export | RequirePermission | telemetry.read | method | export | apps/api/src/fleet/fleet-lists.controllers.ts:198 |
| 228 | GET | /admin/tickets | RequirePermission | tickets.read | method | list | apps/api/src/operations/tickets.controller.ts:79 |
| 229 | POST | /admin/tickets | RequirePermission | tickets.manage | method | create | apps/api/src/operations/tickets.controller.ts:107 |
| 230 | GET | /admin/tickets/:id | RequirePermission | tickets.read | method | details | apps/api/src/operations/tickets.controller.ts:100 |
| 231 | POST | /admin/tickets/:id/assign | RequirePermission | tickets.manage | method | assign | apps/api/src/operations/tickets.controller.ts:114 |
| 232 | POST | /admin/tickets/:id/photos | RequirePermission | tickets.manage | method | addPhoto | apps/api/src/operations/tickets.controller.ts:139 |
| 233 | DELETE | /admin/tickets/:id/photos/:fileId | RequirePermission | tickets.manage | method | removePhoto | apps/api/src/operations/tickets.controller.ts:150 |
| 234 | POST | /admin/tickets/:id/status | RequirePermission | tickets.manage | method | status | apps/api/src/operations/tickets.controller.ts:125 |
| 235 | POST | /admin/tickets/export | RequirePermission | tickets.read | method | export | apps/api/src/operations/tickets.controller.ts:88 |
| 236 | GET | /admin/users | RequirePermission | users.read | method | list | apps/api/src/access/customers.controllers.ts:38 |
| 237 | GET | /admin/users/:id | RequirePermission | users.read | method | details | apps/api/src/access/customers.controllers.ts:54 |
| 238 | PATCH | /admin/users/:id | RequirePermission | users.manage | method | update | apps/api/src/access/customers.controllers.ts:67 |
| 239 | POST | /admin/users/:id/block | RequirePermission | users.manage | method | block | apps/api/src/access/customers.controllers.ts:77 |
| 240 | GET | /admin/users/:id/history | RequirePermission | users.read | method | historyOf | apps/api/src/access/customers.controllers.ts:61 |
| 241 | POST | /admin/users/:id/sessions/revoke | RequirePermission | users.manage | method | revokeSessions | apps/api/src/access/customers.controllers.ts:92 |
| 242 | POST | /admin/users/:id/unblock | RequirePermission | users.manage | method | unblock | apps/api/src/access/customers.controllers.ts:85 |
| 243 | GET | /admin/users/:id/wallet | RequirePermission | payments.read | method | wallet | apps/api/src/payments/admin-payments.controller.ts:203 |
| 244 | POST | /admin/users/:id/wallet/adjustments | RequirePermission | wallet.adjust | method | adjust | apps/api/src/payments/admin-payments.controller.ts:210 |
| 245 | POST | /admin/users/:id/wallet/payout | RequirePermission | wallet.adjust | method | payout | apps/api/src/payments/admin-payments.controller.ts:221 |
| 246 | POST | /admin/users/export | RequirePermission | users.read | method | export | apps/api/src/access/customers.controllers.ts:44 |
| 247 | GET | /admin/wallet-ledger | RequirePermission | payments.read | method | ledger | apps/api/src/payments/admin-payments.controller.ts:69 |
| 248 | POST | /admin/wallet-ledger/export | RequirePermission | payments.read | method | exportLedger | apps/api/src/payments/admin-payments.controller.ts:78 |
| 249 | GET | /admin/wallets | RequirePermission | payments.read | method | wallets | apps/api/src/payments/admin-payments.controller.ts:90 |
| 250 | POST | /admin/wallets/export | RequirePermission | payments.read | method | exportWallets | apps/api/src/payments/admin-payments.controller.ts:100 |
| 251 | GET | /admin/zone-control | RequirePermission | zones.read | method | control | apps/api/src/zones/zone-lists.controller.ts:43 |
| 252 | POST | /admin/zone-control/export | RequirePermission | zones.read | method | exportControl | apps/api/src/zones/zone-lists.controller.ts:50 |
| 253 | GET | /admin/zone-presence | RequirePermission | zones.read | method | presence | apps/api/src/zones/zone-lists.controller.ts:24 |
| 254 | POST | /admin/zone-presence/export | RequirePermission | zones.read | method | exportPresence | apps/api/src/zones/zone-lists.controller.ts:31 |
| 255 | GET | /admin/zones | RequirePermission | zones.read | method | list | apps/api/src/zones/admin-zones.controller.ts:35 |
| 256 | POST | /admin/zones | RequirePermission | zones.write | method | create | apps/api/src/zones/admin-zones.controller.ts:59 |
| 257 | DELETE | /admin/zones/:id | RequirePermission | zones.write | method | remove | apps/api/src/zones/admin-zones.controller.ts:117 |
| 258 | GET | /admin/zones/:id | RequirePermission | zones.read | method | details | apps/api/src/zones/admin-zones.controller.ts:52 |
| 259 | PATCH | /admin/zones/:id | RequirePermission | zones.write | method | update | apps/api/src/zones/admin-zones.controller.ts:82 |
| 260 | POST | /admin/zones/:id/deactivate | RequirePermission | zones.write | method | deactivate | apps/api/src/zones/admin-zones.controller.ts:93 |
| 261 | POST | /admin/zones/:id/impact | RequirePermission | zones.read | method | impact | apps/api/src/zones/admin-zones.controller.ts:74 |
| 262 | POST | /admin/zones/:id/restore | RequirePermission | zones.write | method | restore | apps/api/src/zones/admin-zones.controller.ts:105 |
| 263 | POST | /admin/zones/export | RequirePermission | zones.read | method | export | apps/api/src/zones/admin-zones.controller.ts:42 |
| 264 | POST | /admin/zones/impact | RequirePermission | zones.read | method | impactNew | apps/api/src/zones/admin-zones.controller.ts:66 |
| 265 | POST | /auth/logout | Public |  | method | logout | apps/api/src/auth/customer-auth.controller.ts:59 |
| 266 | POST | /auth/otp | Public |  | method | requestOtp | apps/api/src/auth/customer-auth.controller.ts:28 |
| 267 | POST | /auth/otp/verify | Public |  | method | verifyOtp | apps/api/src/auth/customer-auth.controller.ts:36 |
| 268 | POST | /auth/refresh | Public |  | method | refresh | apps/api/src/auth/customer-auth.controller.ts:51 |
| 269 | GET | /content/:client | Public |  | class | get | apps/api/src/content/public-content.controller.ts:40 |
| 270 | POST | /files | CustomerOrStaffAuth |  | method | upload | apps/api/src/files/files.controller.ts:47 |
| 271 | GET | /files/:id | Public |  | method | read | apps/api/src/files/files.controller.ts:111 |
| 272 | GET | /health | Public |  | class | check | apps/api/src/health/health.controller.ts:17 |
| 273 | GET | /legal/:slug | Public |  | method | legal | apps/api/src/auth/customer-auth.controller.ts:98 |
| 274 | GET | /legal/:slug/versions | Public |  | class | legalVersions | apps/api/src/content/public-content.controller.ts:74 |
| 275 | GET | /legal/:slug/versions/:versionNo | Public |  | class | legalVersion | apps/api/src/content/public-content.controller.ts:80 |
| 276 | DELETE | /me | CustomerAuth |  | class | remove | apps/api/src/rentals/rentals.controller.ts:177 |
| 277 | GET | /me | CustomerAuth |  | method | me | apps/api/src/auth/customer-auth.controller.ts:66 |
| 278 | PATCH | /me | CustomerAuth |  | method | updateProfile | apps/api/src/auth/customer-auth.controller.ts:92 |
| 279 | POST | /me/consents | CustomerAuth |  | method | acceptDocuments | apps/api/src/auth/customer-auth.controller.ts:81 |
| 280 | POST | /me/data-exports | CustomerAuth |  | method | request | apps/api/src/data-export/data-export.controllers.ts:24 |
| 281 | GET | /me/data-exports/latest | CustomerAuth |  | method | latest | apps/api/src/data-export/data-export.controllers.ts:35 |
| 282 | GET | /me/documents/:id | CustomerAuth |  | method | document | apps/api/src/documents/documents.controllers.ts:387 |
| 283 | PATCH | /me/notifications | CustomerAuth |  | class | notifications | apps/api/src/rentals/rentals.controller.ts:169 |
| 284 | GET | /me/payment-methods | CustomerAuth |  | method | cards | apps/api/src/payments/payments.controller.ts:95 |
| 285 | DELETE | /me/payment-methods/:id | CustomerAuth |  | method | remove | apps/api/src/payments/payments.controller.ts:118 |
| 286 | POST | /me/payment-methods/:id/default | CustomerAuth |  | method | setDefault | apps/api/src/payments/payments.controller.ts:111 |
| 287 | POST | /me/payment-methods/setup | CustomerAuth |  | method | setup | apps/api/src/payments/payments.controller.ts:102 |
| 288 | GET | /me/profile | CustomerAuth |  | class | profile | apps/api/src/rentals/rentals.controller.ts:163 |
| 289 | POST | /me/push-tokens | CustomerAuth |  | class | register | apps/api/src/notifications/notifications.controller.ts:44 |
| 290 | DELETE | /me/push-tokens/:token | CustomerAuth |  | class | remove | apps/api/src/notifications/notifications.controller.ts:57 |
| 291 | GET | /me/receipts | CustomerAuth |  | method | receipts | apps/api/src/payments/payments.controller.ts:125 |
| 292 | GET | /me/receipts/:id | CustomerAuth |  | method | receipt | apps/api/src/payments/payments.controller.ts:135 |
| 293 | POST | /me/receipts/:id/pdf | CustomerAuth |  | method | receiptPdf | apps/api/src/documents/documents.controllers.ts:371 |
| 294 | POST | /me/registration | CustomerAuth |  | method | register | apps/api/src/auth/customer-auth.controller.ts:73 |
| 295 | GET | /me/tickets | CustomerAuth |  | class | list | apps/api/src/operations/tickets.controller.ts:55 |
| 296 | GET | /me/tickets/:id | CustomerAuth |  | class | details | apps/api/src/operations/tickets.controller.ts:61 |
| 297 | GET | /me/wallet | CustomerAuth |  | method | wallet | apps/api/src/payments/payments.controller.ts:74 |
| 298 | POST | /me/wallet/topups | CustomerAuth |  | method | topup | apps/api/src/payments/payments.controller.ts:84 |
| 299 | GET | /media/:id/:file | Public |  | class | read | apps/api/src/content/public-content.controller.ts:106 |
| 300 | GET | /news | Public |  | class | news | apps/api/src/content/public-content.controller.ts:62 |
| 301 | GET | /news/:slug | Public |  | class | article | apps/api/src/content/public-content.controller.ts:68 |
| 302 | GET | /payments/:id | CustomerAuth |  | method | payment | apps/api/src/payments/payments.controller.ts:67 |
| 303 | GET | /payments/config | Public |  | method | config | apps/api/src/payments/payments.controller.ts:53 |
| 304 | POST | /payments/fake/authenticate | CustomerAuth |  | class | authenticate | apps/api/src/payments/payments.controller.ts:213 |
| 305 | POST | /payments/fake/payment-intents/confirm | CustomerAuth |  | class | confirmPayment | apps/api/src/payments/payments.controller.ts:204 |
| 306 | POST | /payments/fake/setup-intents/confirm | CustomerAuth |  | class | confirmSetup | apps/api/src/payments/payments.controller.ts:197 |
| 307 | POST | /payments/webhooks/stripe | Public |  | method | stripe | apps/api/src/payments/payments.controller.ts:166 |
| 308 | GET | /places/destination | CustomerAuth |  | class | destination | apps/api/src/geo/geo.module.ts:59 |
| 309 | GET | /places/search | CustomerAuth |  | class | searchPlaces | apps/api/src/geo/geo.module.ts:46 |
| 310 | GET | /public/scooters/:number | Public |  | class | scooter | apps/api/src/content/public-content.controller.ts:89 |
| 311 | GET | /rentals | CustomerAuth |  | class | history | apps/api/src/rentals/rentals.controller.ts:143 |
| 312 | POST | /rentals | CustomerAuth |  | class | start | apps/api/src/rentals/rentals.controller.ts:85 |
| 313 | GET | /rentals/:id | CustomerAuth |  | class | details | apps/api/src/rentals/rentals.controller.ts:149 |
| 314 | POST | /rentals/:id/parking-photo | CustomerAuth |  | class | addParkingPhoto | apps/api/src/rentals/rentals.controller.ts:130 |
| 315 | POST | /rentals/:id/pay | CustomerAuth |  | method | pay | apps/api/src/payments/payments.controller.ts:142 |
| 316 | GET | /rentals/current | CustomerAuth |  | class | current | apps/api/src/rentals/rentals.controller.ts:100 |
| 317 | POST | /rentals/current/end | CustomerAuth |  | class | end | apps/api/src/rentals/rentals.controller.ts:120 |
| 318 | POST | /rentals/current/pause | CustomerAuth |  | class | pause | apps/api/src/rentals/rentals.controller.ts:106 |
| 319 | POST | /rentals/current/resume | CustomerAuth |  | class | resume | apps/api/src/rentals/rentals.controller.ts:113 |
| 320 | POST | /reservations | CustomerAuth |  | class | reserve | apps/api/src/rentals/rentals.controller.ts:64 |
| 321 | DELETE | /reservations/current | CustomerAuth |  | class | cancel | apps/api/src/rentals/rentals.controller.ts:79 |
| 322 | POST | /scooters/:id/ring | CustomerAuth |  | class | ring | apps/api/src/rentals/rentals.controller.ts:57 |
| 323 | GET | /scooters/:id/walk | CustomerAuth |  | class | walk | apps/api/src/rentals/rentals.controller.ts:46 |
| 324 | GET | /scooters/by-number/:number | CustomerAuth |  | class | byNumber | apps/api/src/rentals/rentals.controller.ts:40 |
| 325 | GET | /scooters/nearby | CustomerAuth |  | class | nearby | apps/api/src/rentals/rentals.controller.ts:34 |
| 326 | GET | /tariff | Public |  | method | tariff | apps/api/src/payments/payments.controller.ts:60 |
| 327 | POST | /tickets | CustomerAuth |  | class | create | apps/api/src/operations/tickets.controller.ts:43 |
| 328 | GET | /zones | Public |  | class | geoJson | apps/api/src/zones/zones.controller.ts:32 |
| 329 | GET | /zones/lookup | Public |  | class | lookup | apps/api/src/zones/zones.controller.ts:47 |
| 330 | GET | /zones/nearest-parking | CustomerAuth |  | class | nearestParking | apps/api/src/zones/zones.controller.ts:73 |

Razem: 330

- RequirePermission: 245
- Public: 25
- StaffAuth: 13
- CustomerOrStaffAuth: 1
- CustomerAuth: 46
