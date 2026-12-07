# Alma Security Supplier Criticality Register — Q1 2026

| Field | Value |
|-------|-------|
| **Document ID** | ALMA-INV-TPRM-2026-Q1 |
| **Version** | Q1 2026 |
| **Snapshot Date** | March 10, 2026 |
| **Maintained By** | Leila Haddad, Security GRC Lead |
| **Source** | ServiceNow supplier inventory (representative case-study extract) |
| **Classification** | Internal Use Only |

---

## Purpose and Scope

This representative extract shows how Alma Security prioritizes suppliers using data sensitivity, system access, and importance to the continuous-authentication mission. It is not the complete ServiceNow supplier inventory. The ServiceNow record remains authoritative; assessors should reconcile these sample entries to the live inventory and supporting review records.

## Criticality Criteria

| Tier | Rating | Application |
|------|--------|-------------|
| Tier 1 | Critical | Supplier processes confidential customer data or has privileged network access; documented mission-critical dependency also informs prioritization |
| Tier 2 | High | Supplier handles internal data, has non-privileged network access, or supports an important business function |
| Tier 3 | Medium | Supplier has limited integration or access and supports a standard business function |
| Tier 4 | Low | Supplier has no access to Alma data or systems and provides a convenience service |

The tier definitions follow the [Third Party Risk Management Policy](../Policies/POL-third-party-risk.md); mission importance is also considered under the GV.SC-04 criticality criteria. When a record's access or data scope changes, the business owner should request re-tiering through the ServiceNow vendor workflow rather than wait for the next quarterly review.

## Representative Supplier Records

| Supplier | Service / relationship | Data sensitivity | System access | Mission importance | Tier / status | Review action |
|----------|------------------------|------------------|---------------|--------------------|---------------|---------------|
| Amazon Web Services (AWS) | Hosts Alma's multi-AZ AWS environment, including Kubernetes/EKS and S3 | Production and customer-service data; confirm exact data classes in the ServiceNow record | Production cloud services | Critical to the continuous-authentication service | Tier 1 — Critical | Confirm current data flows, privileged access, and latest assurance review |
| ServiceNow | ITSM, supplier inventory, vendor workflows, and strategic risk register | Internal supplier, workflow, and risk records | Corporate workflows; no product-production access identified in this extract | Important to TPRM and security-risk administration | Tier 2 — High | Verify record owner, current access scope, and quarterly review sign-off |
| Microsoft 365 / SharePoint Online | Corporate email, collaboration, and document storage | Internal business information | Corporate collaboration services | Important to company operations | Tier 2 — High | Confirm data classification and latest supplier assessment |
| PagerDuty | After-hours paging | Operational alert and escalation context | Alerting workflow integration | Supports security response coverage | Tier 2 — High | Confirm integration permissions and current assurance evidence |
| Apple Passkeys integration | Planned partner integration, with launch targeted for June 2026 | Product and authentication data scope not yet confirmed | Production access not established in this pre-launch snapshot | Strategically important partnership | Pending — onboarding assessment | Complete due diligence and approve a tier before production access or launch |

## Review Notes

- Supplier population completeness is anchored by Alma's "No PO, No Pay" process and the ServiceNow supplier inventory.
- The Q1 assessment reports that supplier reviews are performed quarterly; this representative extract does not replace the underlying review records or CISO and Procurement sign-off.
- The Apple Passkeys entry is a planned relationship, not an active supplier record with production access. Its criticality and data handling must be confirmed during onboarding.
- Re-tier when supplier access, data handled, or business dependency materially changes.

## Related

- **Policy:** [Third Party Risk Management Policy](../Policies/POL-third-party-risk.md)
- **Test Procedure:** [GV.SC-04 Supplier Criticality Test Procedures](../../3_Test_Procedures/GV/GV.SC-04.md)
- **Controls:** [GV.SC-04_Ex1](../../2_Controls/GV/GV.SC-04_Ex1.md), [GV.SC-04_Ex2](../../2_Controls/GV/GV.SC-04_Ex2.md)

---

*Fictional training artifact for the Alma Security case study. The ServiceNow supplier inventory is the system of record.*
