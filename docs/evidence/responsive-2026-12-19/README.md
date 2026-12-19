# Responsive review · 19 December 2026

The **before** captures are from the 14 December hosted test. The **after** captures use local Microsoft Edge and controlled responses at 844 px height. Long fixture names and simulated statuses make these layout comparisons, not measurements of hosted service performance. No hosted data was used to populate the local views.

| Screen | Before · hosted | After · local |
| --- | --- | --- |
| Workspace and navigation | [Tablet overview](../hosted-2026-12-14/overview-768.png) | [Overview at 768](overview-768.png) · [Drawer at 320](drawer-320.png) |
| My Files | [360](../hosted-2026-12-14/list-360.png) | [320](list-320.png) · [360](list-360.png) · [1024](list-1024.png) |
| Shared With Me | [390](../hosted-2026-12-14/shared-390.png) · [1440](../hosted-2026-12-14/shared-1440.png) | [360](shared-360.png) · [390](shared-390.png) · [768](shared-768.png) · [1024](shared-1024.png) · [1440](shared-1440.png) |
| Details, chain and storage | [360](../hosted-2026-12-14/detail-360.png) · [1440](../hosted-2026-12-14/detail-1440.png) | [320](detail-320.png) · [360](detail-360.png) · [1024](detail-1024.png) · [1440](detail-1440.png) |
| Manage access | [360](../hosted-2026-12-14/share-360.png) | [360](share-360.png) · [Matched recipient](match-390.png) · [1440](share-1440.png) · [Actions](permissions-1440.png) · [Revocation](revocation-390.png) |
| Document viewer | [360](../hosted-2026-12-14/watermark-360.png) | [Loading](loading-360.png) · [320](watermark-320.png) · [360](watermark-360.png) · [1440](watermark-1440.png) · [Zoom](zoom-390.png) |
| Upload processing | [Desktop](../hosted-2026-12-14/processing.png) | [360](processing-360.png) · [1440](processing-1440.png) |
| Deletion confirmation | [360](../hosted-2026-12-14/delete-360.png) | [360](delete-360.png) |
| Activity | [Desktop](../hosted-2026-12-14/activity-1440.png) | [360](activity-360.png) · [1440](activity-1440.png) |

The viewer uses a PDF printed in Edge and rasterized by the actual Python preview worker. The fixture reuses that PNG for page transitions. Separate two-account checks used a real two-page PDF. The transfer indicator uses native browser progress against a loopback receiver. The server response was held to show the 100% transfer state before confirmation. The [test log](../../TESTING.md) records the commands and limitations.
