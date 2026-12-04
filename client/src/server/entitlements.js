// Server-side plan & entitlement definitions (Free launch today, revenue-ready scaffolding).

export const PLAN_LIMITS = {
  free: {
    plan: "free",
    careCircleMaxMembers: 6,
    aiMonthlyQuota: 100,
    summaryTtlHours: 24,
    features: {
      vitalsTracking: true,
      medicationSafetyCheck: true,
      prescriptionScanner: true,
      lockScreenHealthId: true,
      bloodNetworkAlerts: true,
      bilingualEnBn: true,
    },
  },
  care_plus: {
    plan: "care_plus",
    careCircleMaxMembers: 20,
    aiMonthlyQuota: 1000,
    summaryTtlHours: 72,
    features: {
      vitalsTracking: true,
      medicationSafetyCheck: true,
      prescriptionScanner: true,
      lockScreenHealthId: true,
      bloodNetworkAlerts: true,
      bilingualEnBn: true,
    },
  },
  clinic_org: {
    plan: "clinic_org",
    careCircleMaxMembers: 100,
    aiMonthlyQuota: 5000,
    summaryTtlHours: 168,
    features: {
      vitalsTracking: true,
      medicationSafetyCheck: true,
      prescriptionScanner: true,
      lockScreenHealthId: true,
      bloodNetworkAlerts: true,
      bilingualEnBn: true,
    },
  },
};

export function getUserEntitlements(userDoc) {
  const planKey = userDoc?.plan && PLAN_LIMITS[userDoc.plan] ? userDoc.plan : "free";
  return PLAN_LIMITS[planKey];
}
